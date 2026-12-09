import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

type MapEventHandler = (event?: unknown) => void;
type AnyFn = (...args: unknown[]) => unknown;

interface MockMapInstance {
  getSource: ReturnType<typeof vi.fn<AnyFn>>;
  addSource: ReturnType<typeof vi.fn<AnyFn>>;
  getLayer: ReturnType<typeof vi.fn<AnyFn>>;
  addLayer: ReturnType<typeof vi.fn<AnyFn>>;
  removeLayer: ReturnType<typeof vi.fn<AnyFn>>;
  getTerrain: ReturnType<typeof vi.fn<AnyFn>>;
  setTerrain: ReturnType<typeof vi.fn<AnyFn>>;
  queryRenderedFeatures: ReturnType<typeof vi.fn<AnyFn>>;
  isStyleLoaded: ReturnType<typeof vi.fn<() => boolean>>;
  on: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn<AnyFn>>;
  getCanvas: ReturnType<typeof vi.fn<() => { style: { cursor: string } }>>;
  easeTo: ReturnType<typeof vi.fn<AnyFn>>;
  flyTo: ReturnType<typeof vi.fn<AnyFn>>;
  zoomIn: ReturnType<typeof vi.fn<AnyFn>>;
  zoomOut: ReturnType<typeof vi.fn<AnyFn>>;
}

const mockState = vi.hoisted(() => {
  const listeners = new Map<string, Set<MapEventHandler>>();
  const canvas = { style: { cursor: "" } };
  const mapInstance: MockMapInstance = {
    getSource: vi.fn(),
    addSource: vi.fn(),
    getLayer: vi.fn(),
    addLayer: vi.fn(),
    removeLayer: vi.fn(),
    getTerrain: vi.fn(() => null),
    setTerrain: vi.fn(),
    queryRenderedFeatures: vi.fn(() => []),
    isStyleLoaded: vi.fn(() => true),
    on: vi.fn((event: string, layerOrCb: string | MapEventHandler, cb?: MapEventHandler) => {
      const key = typeof layerOrCb === "string" ? `${event}:${layerOrCb}` : event;
      const handler = typeof layerOrCb === "string" ? cb : layerOrCb;
      if (!handler) return;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(handler);
    }),
    off: vi.fn((event: string, layerOrCb: string | MapEventHandler, cb?: MapEventHandler) => {
      const key = typeof layerOrCb === "string" ? `${event}:${layerOrCb}` : event;
      const handler = typeof layerOrCb === "string" ? cb : layerOrCb;
      if (!handler) return;
      listeners.get(key)?.delete(handler);
    }),
    resize: vi.fn(),
    getCanvas: vi.fn(() => canvas),
    easeTo: vi.fn(),
    flyTo: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
  };

  return {
    listeners,
    canvas,
    mapInstance,
    lastMapProps: null as Record<string, unknown> | null,
    layerLifecycle: [] as Array<{ action: "mount" | "unmount"; id?: string; type: string }>,
    emit(event: string, payload?: unknown) {
      listeners.get(event)?.forEach((fn) => fn(payload));
    },
    reset() {
      listeners.clear();
      this.lastMapProps = null;
      this.layerLifecycle.length = 0;
      canvas.style.cursor = "";
      mapInstance.getSource.mockReset().mockReturnValue(undefined);
      mapInstance.addSource.mockReset();
      mapInstance.getLayer.mockReset().mockReturnValue(undefined);
      mapInstance.addLayer.mockReset();
      mapInstance.removeLayer.mockReset();
      mapInstance.getTerrain.mockReset().mockReturnValue(null);
      mapInstance.setTerrain.mockReset();
      mapInstance.queryRenderedFeatures.mockReset().mockReturnValue([]);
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
    getMap: () => mockState.mapInstance,
    resize: () => mockState.mapInstance.resize(),
    easeTo: (...args: unknown[]) => mockState.mapInstance.easeTo(...args),
    flyTo: (...args: unknown[]) => mockState.mapInstance.flyTo(...args),
    zoomIn: (...args: unknown[]) => mockState.mapInstance.zoomIn(...args),
    zoomOut: (...args: unknown[]) => mockState.mapInstance.zoomOut(...args),
  };

  const ReactMapGL = React.forwardRef<
    typeof MapRefWrapper,
    { children?: React.ReactNode; onLoad?: () => void; reuseMaps?: boolean }
  >(({ children, onLoad, reuseMaps }, ref) => {
    React.useEffect(() => {
      mockState.lastMapProps = { reuseMaps };
    }, [reuseMaps]);
    React.useImperativeHandle(ref, () => MapRefWrapper, []);
    React.useEffect(() => {
      onLoad?.();
    }, [onLoad]);
    return (
      <div data-testid="mock-react-map-gl">
        {children}
      </div>
    );
  });
  ReactMapGL.displayName = "MockReactMapGL";

  const Source = ({ id, type, data, children }: { id?: string; type: string; data?: unknown; children?: React.ReactNode }) => (
    <div
      data-testid={`source-${id ?? "unnamed"}`}
      data-source-id={id}
      data-source-type={type}
      data-has-data={data ? "true" : "false"}
    >
      {children}
    </div>
  );

  const Layer = ({ id, type, paint, layout }: { id?: string; type: string; paint?: unknown; layout?: unknown }) => {
    React.useEffect(() => {
      mockState.layerLifecycle.push({ action: "mount", id, type });
      return () => {
        mockState.layerLifecycle.push({ action: "unmount", id, type });
      };
      // Intentional mount/unmount tracking to verify React key-based remounts.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
      <div
        data-testid={`layer-${id ?? type}`}
        data-layer-id={id}
        data-layer-type={type}
        data-paint={JSON.stringify(paint ?? {})}
        data-layout={JSON.stringify(layout ?? {})}
      />
    );
  };

  return {
    default: ReactMapGL,
    Source,
    Layer,
    useMap: () => ({
      current: MapRefWrapper,
    }),
  };
});

import BaseMap from "../components/BaseMap";
import GeoJsonExtrusionLayer from "../components/GeoJsonExtrusionLayer";
import HeatmapLayer from "../components/HeatmapLayer";
import Terrain3DLayer from "../components/Terrain3DLayer";
import TrackPath3DLayer from "../components/TrackPath3DLayer";

describe("Mapbox 3D layers", () => {
  beforeEach(() => {
    mockState.reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe("GeoJsonExtrusionLayer", () => {
    const sampleZones = [
      {
        id: "z-1",
        name: "Zona 1",
        height: 180,
        geometry: {
          type: "Polygon" as const,
          coordinates: [
            [
              [-72.95, -41.47],
              [-72.94, -41.47],
              [-72.94, -41.46],
              [-72.95, -41.47],
            ],
          ],
        },
      },
    ];

    it("renders fill-extrusion and line outline layers when extrude is true by default", () => {
      render(<GeoJsonExtrusionLayer zones={sampleZones} />);

      const source = screen.getByTestId("source-zones-extrusion-source");
      expect(source).toHaveAttribute("data-source-type", "geojson");

      const extrusionLayer = screen.getByTestId("layer-zones-extrusion-layer");
      expect(extrusionLayer).toHaveAttribute("data-layer-type", "fill-extrusion");

      const outlineLayer = screen.getByTestId("layer-zones-extrusion-layer-outline");
      expect(outlineLayer).toHaveAttribute("data-layer-type", "line");
    });

    it("renders flat fill and line outline layers when extrude is false", () => {
      render(<GeoJsonExtrusionLayer zones={sampleZones} extrude={false} />);

      const fillLayer = screen.getByTestId("layer-zones-extrusion-layer");
      expect(fillLayer).toHaveAttribute("data-layer-type", "fill");

      const outlineLayer = screen.getByTestId("layer-zones-extrusion-layer-outline");
      expect(outlineLayer).toHaveAttribute("data-layer-type", "line");
    });

    it("unmounts and remounts the layer with the new type when extrude toggles", () => {
      const { rerender } = render(
        <GeoJsonExtrusionLayer zones={sampleZones} extrude={true} />,
      );

      const initialNode = screen.getByTestId("layer-zones-extrusion-layer");
      expect(initialNode).toHaveAttribute("data-layer-type", "fill-extrusion");

      mockState.layerLifecycle.length = 0;
      rerender(<GeoJsonExtrusionLayer zones={sampleZones} extrude={false} />);

      const toggledNode = screen.getByTestId("layer-zones-extrusion-layer");
      expect(toggledNode).toHaveAttribute("data-layer-type", "fill");
      expect(toggledNode).not.toBe(initialNode);
      expect(mockState.layerLifecycle).toEqual([
        { action: "unmount", id: "zones-extrusion-layer", type: "fill-extrusion" },
        { action: "mount", id: "zones-extrusion-layer", type: "fill" },
      ]);

      mockState.layerLifecycle.length = 0;
      rerender(<GeoJsonExtrusionLayer zones={sampleZones} extrude={true} />);

      const restoredNode = screen.getByTestId("layer-zones-extrusion-layer");
      expect(restoredNode).toHaveAttribute("data-layer-type", "fill-extrusion");
      expect(restoredNode).not.toBe(toggledNode);
      expect(mockState.layerLifecycle).toEqual([
        { action: "unmount", id: "zones-extrusion-layer", type: "fill" },
        { action: "mount", id: "zones-extrusion-layer", type: "fill-extrusion" },
      ]);
    });
  });

  describe("TrackPath3DLayer", () => {
    const sampleTracks = [
      {
        key: "track-a",
        label: "Track A",
        points: [
          { lat: -41.47, lon: -72.95, speed: 12 },
          { lat: -41.46, lon: -72.94, speed: 14, bearing: 30 },
        ],
      },
    ];

    it("renders line and circle layers and triggers onSelectTrack on layer click", () => {
      const onSelectTrack = vi.fn();
      const { unmount } = render(
        <TrackPath3DLayer tracks={sampleTracks} onSelectTrack={onSelectTrack} />,
      );

      expect(screen.getByTestId("layer-track-paths-layer")).toHaveAttribute(
        "data-layer-type",
        "line",
      );
      expect(screen.getByTestId("layer-track-heads-layer")).toHaveAttribute(
        "data-layer-type",
        "circle",
      );

      mockState.mapInstance.queryRenderedFeatures.mockReturnValueOnce([
        { layer: { id: "track-heads-layer" }, properties: { key: "track-a" } },
      ]);
      mockState.emit("click", { point: { x: 10, y: 20 } });
      expect(onSelectTrack).toHaveBeenCalledTimes(1);
      expect(onSelectTrack).toHaveBeenCalledWith("track-a");

      unmount();
      expect(mockState.mapInstance.off).toHaveBeenCalledWith("click", expect.any(Function));
    });

    it("triggers onSelectTrack once when head and line overlap (prioritizing head) and resets cursor on unmount", () => {
      const onSelectTrack = vi.fn();
      const { unmount } = render(
        <TrackPath3DLayer tracks={sampleTracks} onSelectTrack={onSelectTrack} />,
      );

      mockState.emit("mouseenter:track-heads-layer");
      expect(mockState.canvas.style.cursor).toBe("pointer");

      mockState.mapInstance.queryRenderedFeatures.mockReturnValueOnce([
        { layer: { id: "track-paths-layer" }, properties: { key: "track-line" } },
        { layer: { id: "track-heads-layer" }, properties: { key: "track-head" } },
      ]);
      mockState.emit("click", { point: { x: 100, y: 120 } });

      expect(mockState.mapInstance.queryRenderedFeatures).toHaveBeenCalledWith(
        { x: 100, y: 120 },
        { layers: expect.arrayContaining(["track-heads-layer", "track-paths-layer"]) },
      );
      expect(onSelectTrack).toHaveBeenCalledTimes(1);
      expect(onSelectTrack).toHaveBeenCalledWith("track-head");

      unmount();
      expect(mockState.canvas.style.cursor).toBe("");
    });

    it("hides circle head layer when showHeads is false", () => {
      render(<TrackPath3DLayer tracks={sampleTracks} showHeads={false} />);

      expect(screen.getByTestId("layer-track-paths-layer")).toHaveAttribute(
        "data-layer-type",
        "line",
      );
      expect(screen.queryByTestId("layer-track-heads-layer")).not.toBeInTheDocument();
    });
  });

  describe("HeatmapLayer", () => {
    it("renders geojson source and heatmap layer with configured paint properties", () => {
      render(
        <HeatmapLayer
          points={[
            { lat: -41.47, lon: -72.95, weight: 2 },
            { lat: -41.46, lon: -72.94 },
          ]}
          intensity={1.8}
          radius={32}
          opacity={0.7}
        />,
      );

      const source = screen.getByTestId("source-heatmap-source");
      expect(source).toHaveAttribute("data-source-type", "geojson");

      const layer = screen.getByTestId("layer-heatmap-layer");
      expect(layer).toHaveAttribute("data-layer-type", "heatmap");
      const paint = JSON.parse(layer.getAttribute("data-paint") || "{}");
      expect(paint["heatmap-intensity"]).toBe(1.8);
      expect(paint["heatmap-radius"]).toBe(32);
      expect(paint["heatmap-opacity"]).toBe(0.7);
      expect(paint["heatmap-weight"]).toEqual(["coalesce", ["get", "weight"], 1]);
    });
  });

  describe("Terrain3DLayer", () => {
    it("adds mapbox-dem source, calls setTerrain, and adds sky layer when enabled", () => {
      render(<Terrain3DLayer enabled={true} exaggeration={1.6} />);

      expect(mockState.mapInstance.addSource).toHaveBeenCalledWith("mapbox-dem", {
        type: "raster-dem",
        url: "mapbox://mapbox.mapbox-terrain-dem-v1",
        tileSize: 512,
        maxzoom: 14,
      });
      expect(mockState.mapInstance.setTerrain).toHaveBeenCalledWith({
        source: "mapbox-dem",
        exaggeration: 1.6,
      });
      expect(mockState.mapInstance.addLayer).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "sky",
        }),
      );
    });

    it("waits for style.load when style is not yet loaded", () => {
      mockState.mapInstance.isStyleLoaded.mockReturnValue(false);
      render(<Terrain3DLayer enabled={true} />);

      expect(mockState.mapInstance.setTerrain).not.toHaveBeenCalled();

      mockState.mapInstance.isStyleLoaded.mockReturnValue(true);
      mockState.emit("style.load");

      expect(mockState.mapInstance.addSource).toHaveBeenCalled();
      expect(mockState.mapInstance.setTerrain).toHaveBeenCalledWith({
        source: "mapbox-dem",
        exaggeration: 1.5,
      });
    });

    it("calls setTerrain(null) and removes sky layer when enabled is false", () => {
      mockState.mapInstance.getTerrain.mockReturnValue({ source: "mapbox-dem", exaggeration: 1.5 });
      mockState.mapInstance.getLayer.mockReturnValue({ id: "sky-atmosphere" });
      render(<Terrain3DLayer enabled={false} />);

      expect(mockState.mapInstance.setTerrain).toHaveBeenCalledWith(null);
      expect(mockState.mapInstance.removeLayer).toHaveBeenCalledWith("sky-atmosphere");
    });

    it("does not call setTerrain(null) when getTerrain returns null", () => {
      mockState.mapInstance.getTerrain.mockReturnValue(null);
      render(<Terrain3DLayer enabled={false} />);

      expect(mockState.mapInstance.setTerrain).not.toHaveBeenCalled();
    });

    it("clears terrain and sky layer on unmount when enabled was true", () => {
      mockState.mapInstance.getTerrain.mockReturnValue({ source: "mapbox-dem", exaggeration: 1.5 });
      mockState.mapInstance.getLayer.mockReturnValue({ id: "sky-atmosphere" });

      const { unmount } = render(<Terrain3DLayer enabled={true} />);
      mockState.mapInstance.setTerrain.mockClear();
      mockState.mapInstance.removeLayer.mockClear();

      unmount();

      expect(mockState.mapInstance.off).toHaveBeenCalledWith("style.load", expect.any(Function));
      expect(mockState.mapInstance.setTerrain).toHaveBeenCalledWith(null);
      expect(mockState.mapInstance.removeLayer).toHaveBeenCalledWith("sky-atmosphere");
    });

    it("skips clearing terrain on unmount when style is not loaded", () => {
      const { unmount } = render(<Terrain3DLayer enabled={true} />);
      mockState.mapInstance.setTerrain.mockClear();
      mockState.mapInstance.isStyleLoaded.mockReturnValue(false);
      mockState.mapInstance.getTerrain.mockReturnValue({ source: "mapbox-dem", exaggeration: 1.5 });

      unmount();

      expect(mockState.mapInstance.setTerrain).not.toHaveBeenCalled();
    });
  });

  describe("BaseMap 3D & ResizeObserver", () => {
    it("does not mount Terrain3DLayer when enable3DTerrain is false and cleans up when toggled true -> false", () => {
      const { rerender } = render(<BaseMap />);
      expect(mockState.mapInstance.setTerrain).not.toHaveBeenCalled();
      expect(mockState.mapInstance.addSource).not.toHaveBeenCalled();
      expect(mockState.listeners.get("style.load")?.size ?? 0).toBe(0);

      rerender(<BaseMap enable3DTerrain={true} />);
      expect(mockState.mapInstance.addSource).toHaveBeenCalledWith(
        "mapbox-dem",
        expect.objectContaining({ type: "raster-dem" }),
      );
      expect(mockState.mapInstance.setTerrain).toHaveBeenCalledWith({
        source: "mapbox-dem",
        exaggeration: 1.5,
      });

      mockState.mapInstance.getTerrain.mockReturnValue({ source: "mapbox-dem", exaggeration: 1.5 });
      mockState.mapInstance.getLayer.mockReturnValue({ id: "sky-atmosphere" });
      mockState.mapInstance.setTerrain.mockClear();

      rerender(<BaseMap enable3DTerrain={false} />);
      expect(mockState.mapInstance.setTerrain).toHaveBeenCalledWith(null);
      expect(mockState.mapInstance.removeLayer).toHaveBeenCalledWith("sky-atmosphere");
      expect(mockState.listeners.get("style.load")?.size ?? 0).toBe(0);
    });

    it("resizes the map when the container is observed by ResizeObserver", () => {
      const holder: { cb: ResizeObserverCallback | null } = { cb: null };
      const observeSpy = vi.fn();
      const disconnectSpy = vi.fn();

      class MockResizeObserver {
        constructor(cb: ResizeObserverCallback) {
          holder.cb = cb;
        }
        observe = observeSpy;
        unobserve = vi.fn();
        disconnect = disconnectSpy;
      }

      vi.stubGlobal("ResizeObserver", MockResizeObserver);

      const { unmount } = render(<BaseMap />);
      expect(observeSpy).toHaveBeenCalledTimes(1);

      holder.cb?.([], {} as ResizeObserver);
      expect(mockState.mapInstance.resize).toHaveBeenCalledTimes(1);

      unmount();
      expect(disconnectSpy).toHaveBeenCalledTimes(1);
    });

    it("does not enable reuseMaps so WebGL map contexts are destroyed on route unmount", () => {
      render(<BaseMap />);
      expect(mockState.lastMapProps?.reuseMaps).toBeFalsy();
    });

    it("coalesces burst ResizeObserver notifications within one animation frame", () => {
      const holder: { cb: ResizeObserverCallback | null } = { cb: null };
      class MockResizeObserver {
        constructor(cb: ResizeObserverCallback) {
          holder.cb = cb;
        }
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
      let rafCb: FrameRequestCallback | null = null;
      vi.stubGlobal("ResizeObserver", MockResizeObserver);
      vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
        rafCb = cb;
        return 7;
      });
      const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

      const { unmount } = render(<BaseMap />);
      holder.cb?.([], {} as ResizeObserver);
      holder.cb?.([], {} as ResizeObserver);
      holder.cb?.([], {} as ResizeObserver);

      expect(mockState.mapInstance.resize).toHaveBeenCalledTimes(1);
      (rafCb as FrameRequestCallback | null)?.(16);
      expect(mockState.mapInstance.resize).toHaveBeenCalledTimes(2);

      // Schedule a pending frame and verify unmount cancels it
      holder.cb?.([], {} as ResizeObserver);
      unmount();
      expect(cancelSpy).toHaveBeenCalledWith(7);
    });

    it("keeps TrackPath3DLayer click listener stable when callback identity changes", () => {
      const tracks = [
        {
          key: "t-1",
          points: [
            { lat: -42, lon: -73 },
            { lat: -42.01, lon: -73.01 },
          ],
        },
      ];
      const { rerender } = render(
        <TrackPath3DLayer tracks={tracks} onSelectTrack={() => {}} />,
      );
      const initialOnCalls = mockState.mapInstance.on.mock.calls.length;
      rerender(<TrackPath3DLayer tracks={tracks} onSelectTrack={() => {}} />);
      expect(mockState.mapInstance.on.mock.calls.length).toBe(initialOnCalls);
    });
  });
});
