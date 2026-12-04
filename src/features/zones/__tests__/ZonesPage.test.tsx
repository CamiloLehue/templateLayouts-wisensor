import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthPermissions } from "@/features/auth";
import type { Zone } from "../types/zone.types";

type MapEventHandler = (event?: unknown) => void;
type AnyFn = (...args: unknown[]) => unknown;

const mockMapState = vi.hoisted(() => {
  const listeners = new Map<string, Set<MapEventHandler>>();
  const canvas = { style: { cursor: "" } };
  const mapInstance = {
    getSource: vi.fn<AnyFn>(),
    addSource: vi.fn<AnyFn>(),
    getLayer: vi.fn<AnyFn>(),
    addLayer: vi.fn<AnyFn>(),
    removeLayer: vi.fn<AnyFn>(),
    getTerrain: vi.fn<AnyFn>(() => null),
    setTerrain: vi.fn<AnyFn>(),
    queryRenderedFeatures: vi.fn<AnyFn>(() => []),
    fitBounds: vi.fn<AnyFn>(),
    isStyleLoaded: vi.fn<() => boolean>(() => true),
    on: vi.fn(
      (
        event: string,
        layerOrCb: string | MapEventHandler,
        cb?: MapEventHandler,
      ) => {
        const key =
          typeof layerOrCb === "string" ? `${event}:${layerOrCb}` : event;
        const handler = typeof layerOrCb === "string" ? cb : layerOrCb;
        if (!handler) return;
        if (!listeners.has(key)) listeners.set(key, new Set());
        listeners.get(key)!.add(handler);
      },
    ),
    off: vi.fn(
      (
        event: string,
        layerOrCb: string | MapEventHandler,
        cb?: MapEventHandler,
      ) => {
        const key =
          typeof layerOrCb === "string" ? `${event}:${layerOrCb}` : event;
        const handler = typeof layerOrCb === "string" ? cb : layerOrCb;
        if (!handler) return;
        listeners.get(key)?.delete(handler);
      },
    ),
    resize: vi.fn<AnyFn>(),
    getCanvas: vi.fn(() => canvas),
    easeTo: vi.fn<AnyFn>(),
    flyTo: vi.fn<AnyFn>(),
    zoomIn: vi.fn<AnyFn>(),
    zoomOut: vi.fn<AnyFn>(),
  };

  return {
    listeners,
    canvas,
    mapInstance,
    emit(event: string, payload?: unknown) {
      listeners.get(event)?.forEach((fn) => fn(payload));
    },
    reset() {
      listeners.clear();
      canvas.style.cursor = "";
      mapInstance.getSource.mockReset().mockReturnValue(undefined);
      mapInstance.addSource.mockReset();
      mapInstance.getLayer.mockReset().mockReturnValue(undefined);
      mapInstance.addLayer.mockReset();
      mapInstance.removeLayer.mockReset();
      mapInstance.getTerrain.mockReset().mockReturnValue(null);
      mapInstance.setTerrain.mockReset();
      mapInstance.queryRenderedFeatures.mockReset().mockReturnValue([]);
      mapInstance.fitBounds.mockReset();
      mapInstance.isStyleLoaded.mockReset().mockReturnValue(true);
      mapInstance.on.mockClear();
      mapInstance.off.mockClear();
      mapInstance.resize.mockReset();
      mapInstance.getCanvas.mockReset().mockReturnValue(canvas);
    },
  };
});

vi.mock("react-map-gl", () => {
  const MapRefWrapper = {
    getMap: () => mockMapState.mapInstance,
    resize: () => mockMapState.mapInstance.resize(),
    easeTo: (...args: unknown[]) => mockMapState.mapInstance.easeTo(...args),
    flyTo: (...args: unknown[]) => mockMapState.mapInstance.flyTo(...args),
    fitBounds: (...args: unknown[]) =>
      mockMapState.mapInstance.fitBounds(...args),
    zoomIn: (...args: unknown[]) => mockMapState.mapInstance.zoomIn(...args),
    zoomOut: (...args: unknown[]) => mockMapState.mapInstance.zoomOut(...args),
  };

  const ReactMapGL = React.forwardRef<
    typeof MapRefWrapper,
    { children?: React.ReactNode; onLoad?: () => void }
  >(({ children, onLoad }, ref) => {
    React.useImperativeHandle(ref, () => MapRefWrapper, []);
    React.useEffect(() => {
      onLoad?.();
    }, [onLoad]);
    return <div data-testid="mock-react-map-gl">{children}</div>;
  });
  ReactMapGL.displayName = "MockReactMapGL";

  const Source = ({
    id,
    type,
    data,
    children,
  }: {
    id?: string;
    type: string;
    data?: unknown;
    children?: React.ReactNode;
  }) => (
    <div
      data-testid={`source-${id ?? "unnamed"}`}
      data-source-id={id}
      data-source-type={type}
      data-geojson={JSON.stringify(data ?? null)}
    >
      {children}
    </div>
  );

  const Layer = ({
    id,
    type,
    paint,
  }: {
    id?: string;
    type: string;
    paint?: unknown;
  }) => (
    <div
      data-testid={`layer-${id ?? type}`}
      data-layer-id={id}
      data-layer-type={type}
      data-paint={JSON.stringify(paint ?? {})}
    />
  );

  return {
    default: ReactMapGL,
    Source,
    Layer,
    useMap: () => ({
      current: MapRefWrapper,
    }),
  };
});

const mockPermissionsState = vi.hoisted<{ current: AuthPermissions }>(() => ({
  current: {
    role: "admin",
    isSuperAdmin: false,
    isAdmin: true,
    isReadOnly: false,
    canMutate: true,
  },
}));

vi.mock("@/features/auth", () => ({
  usePermissions: () => mockPermissionsState.current,
  AnalyzerSessionBridge: () => null,
}));

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  promise: vi.fn(),
  dismiss: vi.fn(),
  dismissAll: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

import { ZoneMap3D } from "../components/ZoneMap3D";
import { computeZonesBounds } from "../libs/zoneGeometry";
import { ZonesPage } from "../pages/ZonesPage";
import { zonesService } from "../services/zones.service";

const zonePolygon: Zone = {
  id: "z-1",
  name: "Peaje Norte",
  color: "#3b82f6",
  kind: "polygon",
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [-73.0, -41.5],
        [-72.9, -41.5],
        [-72.9, -41.4],
        [-73.0, -41.4],
        [-73.0, -41.5],
      ],
    ],
  },
  properties: { centro_id: 232, categoria: "ZONA" },
};

const zoneCircle: Zone = {
  id: "z-2",
  name: "Fondeo Sur",
  color: "#10b981",
  kind: "circle",
  geometry: {
    type: "Point",
    coordinates: [-72.95, -41.48],
  },
  properties: { radius_m: 800, categoria: "FONDEO" },
};

const zoneCorridor: Zone = {
  id: "z-3",
  name: "Canal Principal",
  color: "#f59e0b",
  kind: "corridor",
  geometry: {
    type: "LineString",
    coordinates: [
      [-73.02, -41.52],
      [-72.92, -41.51],
    ],
  },
  properties: { buffer_m: 250 },
};

function renderZonesPage(queryClient: QueryClient) {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <ZonesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("ZonesPage & ZoneMap3D integration", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockMapState.reset();
    mockPermissionsState.current = {
      role: "admin",
      isSuperAdmin: false,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    };
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it("lists zones, filters by text using zoneMatches, and bulk-deletes filtered zones", async () => {
    vi.spyOn(zonesService, "list").mockResolvedValue([
      zonePolygon,
      zoneCircle,
      zoneCorridor,
    ]);
    const bulkDeleteSpy = vi
      .spyOn(zonesService, "bulkDelete")
      .mockResolvedValueOnce({ deleted: 1 });
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    renderZonesPage(queryClient);

    expect(await screen.findByText("Peaje Norte")).toBeInTheDocument();
    expect(screen.getByText("Fondeo Sur")).toBeInTheDocument();
    expect(screen.getByText("Canal Principal")).toBeInTheDocument();
    expect(screen.getByText("Zonas (3)")).toBeInTheDocument();

    const datasetBtn = screen.getByRole("button", {
      name: /desde dataset \/ tabla/i,
    });
    expect(datasetBtn).not.toBeDisabled();
    expect(datasetBtn).toHaveAttribute(
      "title",
      "Convertir filas de un dataset del Workspace en zonas",
    );

    const filterInput = screen.getByPlaceholderText(/filtrar por nombre/i);
    fireEvent.change(filterInput, { target: { value: "232 ZONA" } });

    expect(screen.getByText("Peaje Norte")).toBeInTheDocument();
    expect(screen.queryByText("Fondeo Sur")).not.toBeInTheDocument();
    expect(screen.queryByText("Canal Principal")).not.toBeInTheDocument();
    expect(screen.getByText("Zonas (1 de 3)")).toBeInTheDocument();

    const bulkBtn = screen.getByRole("button", { name: /eliminar filtradas/i });
    fireEvent.click(bulkBtn);

    await waitFor(() => {
      expect(bulkDeleteSpy).toHaveBeenCalledWith(["z-1"]);
    });
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalled();
  });

  it("creates a circle zone by clicking the map and calling zonesService.create", async () => {
    vi.spyOn(zonesService, "list").mockResolvedValue([zonePolygon]);
    const createSpy = vi
      .spyOn(zonesService, "create")
      .mockResolvedValueOnce({
        id: "z-new-circle",
        name: "Jaula Alpha",
        color: "#3b82f6",
        kind: "circle",
        geometry: { type: "Point", coordinates: [-72.95, -41.45] },
        properties: { radius_m: 1200 },
      });

    renderZonesPage(queryClient);
    await screen.findByText("Peaje Norte");

    fireEvent.click(screen.getByRole("button", { name: "Círculo" }));

    const saveBtn = screen.getByRole("button", { name: /guardar zona/i });
    expect(saveBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/nombre/i), {
      target: { value: "Jaula Alpha" },
    });
    fireEvent.change(screen.getByLabelText(/radio \(m\)/i), {
      target: { value: "1200" },
    });

    mockMapState.emit("click", { lngLat: { lat: -41.45, lng: -72.95 } });

    await waitFor(() => {
      expect(saveBtn).toBeEnabled();
    });

    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: "Jaula Alpha",
        color: "#3b82f6",
        geometry: {
          type: "Point",
          coordinates: [-72.95, -41.45],
        },
        properties: { radius_m: 1200 },
      });
    });
  });

  it("creates a polygon zone only after 3+ points and closes the ring", async () => {
    vi.spyOn(zonesService, "list").mockResolvedValue([]);
    const createSpy = vi
      .spyOn(zonesService, "create")
      .mockResolvedValueOnce(zonePolygon);

    renderZonesPage(queryClient);
    await waitFor(() => {
      expect(screen.getByText("Zonas (0)")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Polígono" }));
    fireEvent.change(screen.getByLabelText(/nombre/i), {
      target: { value: "Bahia Cerrada" },
    });

    const saveBtn = screen.getByRole("button", { name: /guardar zona/i });
    mockMapState.emit("click", { lngLat: { lat: -41.5, lng: -73.0 } });
    mockMapState.emit("click", { lngLat: { lat: -41.5, lng: -72.9 } });
    expect(saveBtn).toBeDisabled();

    mockMapState.emit("click", { lngLat: { lat: -41.4, lng: -72.9 } });
    await waitFor(() => {
      expect(saveBtn).toBeEnabled();
    });

    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: "Bahia Cerrada",
        color: "#3b82f6",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-73.0, -41.5],
              [-72.9, -41.5],
              [-72.9, -41.4],
              [-73.0, -41.5],
            ],
          ],
        },
        properties: {},
      });
    });
  });

  it("blocks all mutations when usePermissions returns isReadOnly: true and canMutate: false", async () => {
    mockPermissionsState.current = {
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    };
    vi.spyOn(zonesService, "list").mockResolvedValue([zonePolygon]);
    const createSpy = vi.spyOn(zonesService, "create");
    const removeSpy = vi.spyOn(zonesService, "remove");
    const updateSpy = vi.spyOn(zonesService, "update");

    renderZonesPage(queryClient);
    await screen.findByText("Peaje Norte");

    expect(screen.getByRole("button", { name: "Polígono" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Círculo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Corredor" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /pegar json/i })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /eliminar peaje norte/i }),
    ).toBeDisabled();

    fireEvent.click(screen.getByText("Peaje Norte"));
    const editorSaveBtn = await screen.findByRole("button", {
      name: /guardar cambios/i,
    });
    expect(editorSaveBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(/filtrar por nombre/i), {
      target: { value: "Peaje" },
    });
    expect(
      screen.getByRole("button", { name: /eliminar filtradas/i }),
    ).toBeDisabled();

    expect(createSpy).not.toHaveBeenCalled();
    expect(removeSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("shows inline Alert error on invalid JSON in ZoneImportModal without closing, and calls importJson on valid JSON", async () => {
    vi.spyOn(zonesService, "list").mockResolvedValue([]);
    const importJsonSpy = vi
      .spyOn(zonesService, "importJson")
      .mockResolvedValueOnce({ imported: 1, total: 1 });

    renderZonesPage(queryClient);
    await waitFor(() => {
      expect(screen.getByText("Zonas (0)")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /pegar json/i }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();

    const textarea = within(dialog).getByLabelText(/geojson/i);
    fireEvent.change(textarea, { target: { value: "{not-valid-json" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /^importar$/i }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(importJsonSpy).not.toHaveBeenCalled();

    const validFc = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: zonePolygon.geometry,
          properties: { name: "Importada" },
        },
      ],
    };
    fireEvent.change(textarea, {
      target: { value: JSON.stringify(validFc) },
    });
    fireEvent.click(screen.getByRole("button", { name: /^importar$/i }));

    await waitFor(() => {
      expect(importJsonSpy).toHaveBeenCalledWith(validFc, false);
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("renders 3D/2D toggle, selects zone via queryRenderedFeatures, fits bounds, and updates zone in ZoneEditorCard", async () => {
    vi.spyOn(zonesService, "list").mockResolvedValue([
      zonePolygon,
      zoneCircle,
    ]);
    const updateSpy = vi
      .spyOn(zonesService, "update")
      .mockResolvedValueOnce({ ...zonePolygon, name: "Peaje Renombrado" });

    renderZonesPage(queryClient);
    await screen.findByText("Peaje Norte");

    const extrusionLayer = screen.getByTestId("layer-zones-extrusion-layer");
    expect(extrusionLayer).toHaveAttribute("data-layer-type", "fill-extrusion");

    const toggle3DBtn = screen.getByRole("button", {
      name: /^modo (3d|2d)$/i,
    });
    fireEvent.click(toggle3DBtn);

    expect(
      screen.getByTestId("layer-zones-extrusion-layer"),
    ).toHaveAttribute("data-layer-type", "fill");

    mockMapState.mapInstance.queryRenderedFeatures.mockReturnValueOnce([
      {
        layer: { id: "zones-extrusion-layer" },
        properties: { id: "z-1" },
      },
    ]);
    mockMapState.emit("click", { point: { x: 50, y: 60 } });

    await waitFor(() => {
      expect(mockMapState.mapInstance.fitBounds).toHaveBeenCalled();
    });

    const editNameInput = await screen.findByDisplayValue("Peaje Norte");
    fireEvent.change(editNameInput, { target: { value: "Peaje Renombrado" } });
    fireEvent.click(screen.getByRole("button", { name: /guardar cambios/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith("z-1", {
        name: "Peaje Renombrado",
        color: "#3b82f6",
        geometry: zonePolygon.geometry,
        properties: zonePolygon.properties,
      });
    });
  });

  it("auto-fits bounds once when initial empty zones become populated without refitting on property edits", () => {
    const { rerender } = render(
      <ZoneMap3D
        zones={[]}
        selectedId={null}
        onSelectZone={vi.fn()}
        drawMode={null}
        draftPoints={[]}
        draftColor="#3b82f6"
        draftRadiusM={500}
        draftBufferM={200}
        onAddDraftPoint={vi.fn()}
        fitKey={0}
        is3D={true}
        onToggle3D={vi.fn()}
      />,
    );

    expect(mockMapState.mapInstance.fitBounds).not.toHaveBeenCalled();

    rerender(
      <ZoneMap3D
        zones={[zonePolygon, zoneCircle]}
        selectedId={null}
        onSelectZone={vi.fn()}
        drawMode={null}
        draftPoints={[]}
        draftColor="#3b82f6"
        draftRadiusM={500}
        draftBufferM={200}
        onAddDraftPoint={vi.fn()}
        fitKey={0}
        is3D={true}
        onToggle3D={vi.fn()}
      />,
    );

    expect(mockMapState.mapInstance.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockMapState.mapInstance.fitBounds).toHaveBeenCalledWith(
      computeZonesBounds([zonePolygon, zoneCircle]),
      expect.objectContaining({ padding: 48 }),
    );

    rerender(
      <ZoneMap3D
        zones={[{ ...zonePolygon, name: "Renombrado" }, zoneCircle]}
        selectedId={null}
        onSelectZone={vi.fn()}
        drawMode={null}
        draftPoints={[]}
        draftColor="#3b82f6"
        draftRadiusM={500}
        draftBufferM={200}
        onAddDraftPoint={vi.fn()}
        fitKey={0}
        is3D={true}
        onToggle3D={vi.fn()}
      />,
    );

    expect(mockMapState.mapInstance.fitBounds).toHaveBeenCalledTimes(1);
  });

  it("renders zone selection and delete as sibling buttons without nested interactive elements", async () => {
    vi.spyOn(zonesService, "list").mockResolvedValue([zonePolygon]);
    const removeSpy = vi
      .spyOn(zonesService, "remove")
      .mockResolvedValueOnce({ ok: true });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderZonesPage(queryClient);
    await screen.findByText("Peaje Norte");

    const selectBtn = screen.getByRole("button", { name: /^peaje norte/i });
    const deleteBtn = screen.getByRole("button", {
      name: /eliminar peaje norte/i,
    });

    expect(selectBtn).toHaveAttribute("aria-pressed", "false");
    expect(selectBtn.contains(deleteBtn)).toBe(false);
    expect(deleteBtn.contains(selectBtn)).toBe(false);

    fireEvent.click(selectBtn);
    expect(selectBtn).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByDisplayValue("Peaje Norte")).toBeInTheDocument();

    fireEvent.click(deleteBtn);
    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith("z-1");
    });
  });

  it("clamps negative radius_m and buffer_m to 0 when submitting ZoneEditorCard", async () => {
    vi.spyOn(zonesService, "list").mockResolvedValue([
      zoneCircle,
      zoneCorridor,
    ]);
    const updateSpy = vi
      .spyOn(zonesService, "update")
      .mockResolvedValueOnce({
        ...zoneCircle,
        properties: { ...zoneCircle.properties, radius_m: 0 },
      })
      .mockResolvedValueOnce({
        ...zoneCorridor,
        properties: { ...zoneCorridor.properties, buffer_m: 0 },
      });

    renderZonesPage(queryClient);
    await screen.findByText("Fondeo Sur");

    // Select circle zone and submit negative radius_m
    fireEvent.click(screen.getByRole("button", { name: /^Fondeo Sur/i }));
    const radiusInput = await screen.findByLabelText(/radio \(m\)/i);
    fireEvent.change(radiusInput, { target: { value: "-150" } });
    fireEvent.click(screen.getByRole("button", { name: /guardar cambios/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenNthCalledWith(1, "z-2", {
        name: "Fondeo Sur",
        color: "#10b981",
        geometry: zoneCircle.geometry,
        properties: { radius_m: 0, categoria: "FONDEO" },
      });
    });

    // Select corridor zone and submit negative buffer_m
    fireEvent.click(screen.getByRole("button", { name: /^Canal Principal/i }));
    const bufferInput = await screen.findByLabelText(/ancho \(m\)/i);
    fireEvent.change(bufferInput, { target: { value: "-45" } });
    fireEvent.click(screen.getByRole("button", { name: /guardar cambios/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenNthCalledWith(2, "z-3", {
        name: "Canal Principal",
        color: "#f59e0b",
        geometry: zoneCorridor.geometry,
        properties: { buffer_m: 0 },
      });
    });
  });
});
