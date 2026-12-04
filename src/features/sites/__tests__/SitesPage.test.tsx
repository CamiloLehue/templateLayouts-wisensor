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
import type {
  NvrOption,
  SiteDetail,
  SitePin,
  SiteProvenance,
  SiteSummary,
} from "../types/site.types";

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

const mockNavigate = vi.hoisted(() => vi.fn());

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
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

import { SitesPage } from "../pages/SitesPage";
import { sitesService } from "../services/sites.service";

const siteAlpha: SiteSummary = {
  id: 101,
  name: "Centro Alpha",
  empresa: "Salmonera Austral",
  tracks_24h: 320,
  last_seen: 1700000500,
  nvr_id: "nvr-1",
  nvr_name: "NVR Alpha",
  zones_by_category: { MODULO: 1, ZONA: 1 },
};

const siteBeta: SiteSummary = {
  id: 202,
  name: "Centro Beta",
  empresa: "Acuícola Norte",
  tracks_24h: 85,
  last_seen: 1700000100,
  nvr_id: null,
  nvr_name: null,
  zones_by_category: { ZONA: 1 },
};

const sampleNvrs: NvrOption[] = [
  { id: "nvr-1", name: "NVR Alpha", host: "10.10.0.2" },
  { id: "nvr-2", name: "NVR Respaldo", host: "10.10.0.3" },
];

const detailAlpha: SiteDetail = {
  ...siteAlpha,
  layers: {
    categories: { MODULO: true, ZONA: true },
    excluded_zone_ids: ["z-zona-1"],
  },
  zones: [
    {
      id: "z-mod-1",
      name: "Módulo Central",
      color: "#ef4444",
      kind: "polygon",
      category: "MODULO",
      active: true,
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-73.0, -41.5],
            [-72.99, -41.5],
            [-72.99, -41.49],
            [-73.0, -41.49],
            [-73.0, -41.5],
          ],
        ],
      },
      properties: { centro_id: 101, categoria: "MODULO" },
    },
    {
      id: "z-zona-1",
      name: "Perímetro Bahía",
      color: "#10b981",
      kind: "polygon",
      category: "ZONA",
      active: false,
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-73.02, -41.52],
            [-72.98, -41.52],
            [-72.98, -41.48],
            [-73.02, -41.48],
            [-73.02, -41.52],
          ],
        ],
      },
      properties: { centro_id: 101, categoria: "ZONA" },
    },
  ],
  pins: [{ type: "radar", name: "Radar Base", lat: -41.495, lon: -72.995 }],
  channels: [
    {
      channel: 1,
      name: "Cámara Sur",
      zone_ids: ["z-mod-1"],
      default: true,
    },
  ],
  pre_s: 10,
  post_s: 20,
  notes: "Operación normal",
};

const sampleProvenance: SiteProvenance = {
  display_name: "Centro Alpha",
  source_name: "ALPHA_SRC",
  renamed: true,
  empresa: "Salmonera Austral",
  source: {
    engine: "mongodb",
    connection: "prod-cluster",
    host: "10.0.0.10",
    port: 27017,
    database: "analyzer",
    mode: "polling",
    interval_s: 15,
    filter: "centro_id=101",
    collections: { tracks: "rt_detalle", events: "alertas" },
  },
  replica: {
    rt_detalle: { rows: 2400, from: 1700000000, to: 1700003600 },
  },
  source_names: [
    { name: "ALPHA_SRC", tracks: 320, first: 1700000000, last: 1700003600 },
  ],
  zones: { origin: "zonas.sql", total: 2, by_category: { MODULO: 1, ZONA: 1 } },
  sensors: [
    {
      model: "Navtech W300",
      serial: "SN-991",
      artefacto: "radar-alpha",
      tracks: 320,
      last: 1700003600,
    },
  ],
  sync: { enabled: true, lag_s: 1.4, last_ok: 1700003600, last_error: null },
};

function renderSitesPage(queryClient: QueryClient, initialEntry = "/sitios") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={queryClient}>
        <SitesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("SitesPage integration", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockMapState.reset();
    mockNavigate.mockReset();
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

  it("lists sites, filters by search query, navigates to /360, and performs inline rename without nested buttons", async () => {
    vi.spyOn(sitesService, "list").mockResolvedValue([siteAlpha, siteBeta]);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValue(sampleNvrs);
    const renameSpy = vi
      .spyOn(sitesService, "rename")
      .mockResolvedValueOnce({ ...detailAlpha, name: "Centro Alpha Editado" });

    renderSitesPage(queryClient);

    expect(await screen.findByText("Centro Alpha")).toBeInTheDocument();
    expect(screen.getByText("Centro Beta")).toBeInTheDocument();
    expect(screen.getByText("Seleccione un centro.")).toBeInTheDocument();

    // Ensure no nested buttons exist in the site list
    const allButtons = screen.getAllByRole("button");
    for (const btn of allButtons) {
      expect(btn.querySelector("button")).toBeNull();
    }

    // Filter sites by empresa
    const searchInput = screen.getByPlaceholderText("Buscar centro…");
    fireEvent.change(searchInput, { target: { value: "norte" } });
    expect(screen.queryByText("Centro Alpha")).not.toBeInTheDocument();
    expect(screen.getByText("Centro Beta")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });
    expect(screen.getByText("Centro Alpha")).toBeInTheDocument();

    // Navigate to 360 for Centro Beta
    const go360Buttons = screen.getAllByRole("button", { name: "360" });
    fireEvent.click(go360Buttons[1]);
    expect(mockNavigate).toHaveBeenCalledWith("/360?site=202");

    // Inline rename: Escape cancels, Enter commits
    const editBtn = screen.getByRole("button", {
      name: /Renombrar Centro Alpha/i,
    });
    fireEvent.click(editBtn);

    const inlineInput = screen.getByDisplayValue("Centro Alpha");
    fireEvent.change(inlineInput, { target: { value: "Cambio Temporal" } });
    fireEvent.keyDown(inlineInput, { key: "Escape" });
    expect(renameSpy).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /Renombrar Centro Alpha/i }),
    );
    const inlineInput2 = screen.getByDisplayValue("Centro Alpha");
    fireEvent.change(inlineInput2, {
      target: { value: "Centro Alpha Editado" },
    });
    fireEvent.keyDown(inlineInput2, { key: "Enter" });

    await waitFor(() => {
      expect(renameSpy).toHaveBeenCalledWith(101, "Centro Alpha Editado");
    });
  });

  it("loads SiteEditor on site selection, renders 3D/2D map layers + pins, and toggles zones via checkbox and map click", async () => {
    vi.spyOn(sitesService, "list").mockResolvedValue([siteAlpha]);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValue(sampleNvrs);
    vi.spyOn(sitesService, "getById").mockResolvedValue(detailAlpha);
    const updateSpy = vi
      .spyOn(sitesService, "update")
      .mockResolvedValueOnce(detailAlpha);

    renderSitesPage(queryClient);

    const selectBtn = await screen.findByRole("button", {
      name: /^Centro Alpha/i,
    });
    fireEvent.click(selectBtn);

    expect(
      await screen.findByDisplayValue("Centro Alpha"),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("Salmonera Austral")).toBeInTheDocument();

    // Auto fitBounds called for initial site zones
    await waitFor(() => {
      expect(mockMapState.mapInstance.fitBounds).toHaveBeenCalledTimes(1);
    });

    // Active layer (MODULO #ef4444, height 120) vs inactive layer (#64748b, height 40)
    const activeSource = screen.getByTestId("source-site-zones-active-source");
    const activeFc = JSON.parse(
      activeSource.getAttribute("data-geojson") || "{}",
    );
    expect(activeFc.features).toHaveLength(1);
    expect(activeFc.features[0].properties.color).toBe("#ef4444");
    expect(activeFc.features[0].properties.height).toBe(120);

    const inactiveSource = screen.getByTestId(
      "source-site-zones-inactive-source",
    );
    const inactiveFc = JSON.parse(
      inactiveSource.getAttribute("data-geojson") || "{}",
    );
    expect(inactiveFc.features).toHaveLength(1);
    expect(inactiveFc.features[0].properties.color).toBe("#64748b");
    expect(inactiveFc.features[0].properties.height).toBe(40);

    // Pins layer (#fbbf24, radius 7)
    const pinsLayer = screen.getByTestId("layer-site-pins-layer");
    const pinsPaint = JSON.parse(
      pinsLayer.getAttribute("data-paint") || "{}",
    );
    expect(pinsPaint["circle-color"]).toBe("#fbbf24");
    expect(pinsPaint["circle-radius"]).toBe(7);

    // Toggle 3D/2D
    const toggle3dBtn = screen.getByRole("button", { name: /Modo 3D/i });
    fireEvent.click(toggle3dBtn);
    expect(
      screen.getByRole("button", { name: /Modo 2D/i }),
    ).toBeInTheDocument();

    // Click zone on map to activate z-zona-1 (remove from excluded_zone_ids)
    mockMapState.mapInstance.queryRenderedFeatures.mockReturnValueOnce([
      { properties: { id: "z-zona-1" } },
    ]);
    mockMapState.emit("click", { point: { x: 120, y: 80 } });

    await waitFor(() => {
      const updatedActive = JSON.parse(
        screen
          .getByTestId("source-site-zones-active-source")
          .getAttribute("data-geojson") || "{}",
      );
      expect(updatedActive.features).toHaveLength(2);
    });

    // Active ZONA non-MODULO uses #3b82f6
    const updatedActive = JSON.parse(
      screen
        .getByTestId("source-site-zones-active-source")
        .getAttribute("data-geojson") || "{}",
    );
    const zonaFeature = updatedActive.features.find(
      (f: { properties: { id: string } }) => f.properties.id === "z-zona-1",
    );
    expect(zonaFeature.properties.color).toBe("#3b82f6");

    // Add a channel and save
    fireEvent.click(screen.getByRole("button", { name: /\+ Canal/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Guardar$/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
    expect(updateSpy).toHaveBeenCalledWith(
      101,
      expect.objectContaining({
        name: "Centro Alpha",
        empresa: "Salmonera Austral",
        layers: {
          categories: { MODULO: true, ZONA: true },
          excluded_zone_ids: [],
        },
      }),
    );
  });

  it("estimates radar position and displays provenance modal with flow and sensors", async () => {
    vi.spyOn(sitesService, "list").mockResolvedValue([siteAlpha]);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValue(sampleNvrs);
    vi.spyOn(sitesService, "getById").mockResolvedValue(detailAlpha);
    const estimatedPins: SitePin[] = [
      {
        type: "radar",
        name: "Radar Estimado",
        lat: -41.491,
        lon: -72.991,
        estimated: true,
        median_error_m: 18,
        points: 120,
      },
    ];
    const estimateSpy = vi
      .spyOn(sitesService, "estimateRadar")
      .mockResolvedValueOnce(estimatedPins);
    const provSpy = vi
      .spyOn(sitesService, "getProvenance")
      .mockResolvedValueOnce(sampleProvenance);

    renderSitesPage(queryClient);

    fireEvent.click(
      await screen.findByRole("button", { name: /^Centro Alpha/i }),
    );
    expect(
      await screen.findByRole("button", {
        name: /Estimar posición del radar/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Estimar posición del radar/i }),
    );

    await waitFor(() => {
      expect(estimateSpy).toHaveBeenCalledWith(101);
    });
    expect(mockToast.success).toHaveBeenCalled();

    // Open Provenance modal
    fireEvent.click(screen.getByRole("button", { name: /Origen de datos/i }));

    await waitFor(() => {
      expect(provSpy).toHaveBeenCalledWith(101, expect.any(AbortSignal));
    });

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("FUENTE")).toBeInTheDocument();
    expect(within(dialog).getByText(/RÉPLICA LOCAL/i)).toBeInTheDocument();
    expect(within(dialog).getByText("VISTA")).toBeInTheDocument();
    expect(within(dialog).getByText("Navtech W300")).toBeInTheDocument();
    expect(within(dialog).getByText("SN-991")).toBeInTheDocument();
  });

  it("disables all write actions and hides inline rename button when isReadOnly is true", async () => {
    mockPermissionsState.current = {
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    };
    vi.spyOn(sitesService, "list").mockResolvedValue([siteAlpha]);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValue(sampleNvrs);
    vi.spyOn(sitesService, "getById").mockResolvedValue(detailAlpha);
    const updateSpy = vi.spyOn(sitesService, "update");
    const estimateSpy = vi.spyOn(sitesService, "estimateRadar");

    renderSitesPage(queryClient);

    expect(await screen.findByText("Centro Alpha")).toBeInTheDocument();
    expect(screen.getByText("Solo lectura")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Renombrar Centro Alpha/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Centro Alpha/i }));

    const saveBtn = await screen.findByRole("button", { name: /^Guardar$/i });
    expect(saveBtn).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /Estimar posición del radar/i }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: /\+ Canal/i })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /Guardar sitio/i }),
    ).toBeDisabled();

    // Map click does not mutate layers in read-only mode
    mockMapState.mapInstance.queryRenderedFeatures.mockReturnValueOnce([
      { properties: { id: "z-zona-1" } },
    ]);
    mockMapState.emit("click", { point: { x: 100, y: 100 } });

    const inactiveFc = JSON.parse(
      screen
        .getByTestId("source-site-zones-inactive-source")
        .getAttribute("data-geojson") || "{}",
    );
    expect(inactiveFc.features).toHaveLength(1);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(estimateSpy).not.toHaveBeenCalled();
  });

  it("preserves DOM input node and focus when editing a channel number", async () => {
    vi.spyOn(sitesService, "list").mockResolvedValue([siteAlpha]);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValue(sampleNvrs);
    vi.spyOn(sitesService, "getById").mockResolvedValue(detailAlpha);

    renderSitesPage(queryClient);

    fireEvent.click(
      await screen.findByRole("button", { name: /^Centro Alpha/i }),
    );

    const channelInput = (await screen.findByLabelText(
      "Número de canal 1",
    )) as HTMLInputElement;
    channelInput.focus();
    expect(document.activeElement).toBe(channelInput);

    fireEvent.change(channelInput, { target: { value: "12" } });

    const channelInputAfter = screen.getByLabelText(
      "Número de canal 1",
    ) as HTMLInputElement;
    expect(channelInputAfter).toBe(channelInput);
    expect(channelInputAfter.value).toBe("12");
    expect(document.activeElement).toBe(channelInput);
  });

  it("keeps SiteInlineName open with preserved draft and shows error toast when rename rejects", async () => {
    vi.spyOn(sitesService, "list").mockResolvedValue([siteAlpha]);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValue(sampleNvrs);
    const renameSpy = vi
      .spyOn(sitesService, "rename")
      .mockRejectedValueOnce(new Error("Fallo de red al renombrar"));

    renderSitesPage(queryClient);

    expect(await screen.findByText("Centro Alpha")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Renombrar Centro Alpha/i }),
    );

    const inlineInput = screen.getByDisplayValue("Centro Alpha");
    fireEvent.change(inlineInput, {
      target: { value: "Centro Alpha Borrador" },
    });
    fireEvent.keyDown(inlineInput, { key: "Enter" });

    await waitFor(() => {
      expect(renameSpy).toHaveBeenCalledWith(101, "Centro Alpha Borrador");
    });
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith("Fallo de red al renombrar");
    });

    const inputAfterError = screen.getByLabelText(
      "Nuevo nombre para Centro Alpha",
    ) as HTMLInputElement;
    expect(inputAfterError).toBeInTheDocument();
    expect(inputAfterError.value).toBe("Centro Alpha Borrador");
  });

  it("renders WorkflowContextBar linking Sites, Zones and 360 views plus HelpHint and honors ?site= deep-link", async () => {
    vi.spyOn(sitesService, "list").mockResolvedValue([siteAlpha]);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValue(sampleNvrs);
    const getByIdSpy = vi
      .spyOn(sitesService, "getById")
      .mockResolvedValue(detailAlpha);

    renderSitesPage(queryClient, "/sitios?site=101");

    expect(
      await screen.findByText(/Configuración de centros/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /2\. Zonas geográficas/i }),
    ).toHaveAttribute("href", "/zonas");
    expect(
      screen.getByRole("button", {
        name: /¿Cómo se vinculan centros, zonas y NVR\?/i,
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(getByIdSpy).toHaveBeenCalledWith(101, expect.any(AbortSignal));
    });
  });
});
