import { memo, useEffect, useMemo, useRef } from "react";
import { Layer, Source, useMap } from "react-map-gl";
import type { GeoJSONSource, MapMouseEvent } from "mapbox-gl";
import { resolveMapInstance } from "@/components/baseMap";
import { buildLivePlaybackFeatureCollections } from "../libs/liveHelpers";
import type { LivePlaybackClock, LiveTrailItem } from "../types/live.types";

const FRAME_MS = 110;
const LAG_WINDOW_S = 150;
// El reloj de reproducción nunca retrocede: el retraso cambia como máximo 0,3 s por segundo.
const MAX_DRIFT = 0.3;

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** Props for `LiveTracksLayer3D`. */
export interface LiveTracksLayer3DProps {
  trails: LiveTrailItem[];
  latest: number | null;
  minDelay?: number;
  tailS?: number;
  hotTrackKeys?: Set<string>;
  sourcePrefix?: string;
  onSelectTrack?: (track: LiveTrailItem) => void;
  onClock?: (clock: LivePlaybackClock) => void;
}

/**
 * Renders animated live radar trajectories using imperative Mapbox GPU
 * `GeoJSONSource.setData()` updates inside `requestAnimationFrame` (~110 ms),
 * avoiding React re-renders per animation frame while supporting alert
 * highlights, directional bearing badges, and click selection.
 */
export const LiveTracksLayer3D = memo(function LiveTracksLayer3D({
  trails,
  latest,
  minDelay = 6,
  tailS = 120,
  hotTrackKeys,
  sourcePrefix = "live-playback",
  onSelectTrack,
  onClock,
}: LiveTracksLayer3DProps) {
  const maps = useMap();
  const map = resolveMapInstance(maps.current);

  const lineSourceId = `${sourcePrefix}-lines`;
  const headSourceId = `${sourcePrefix}-heads`;
  const lineLayerId = `${sourcePrefix}-lines-layer`;
  const headLayerId = `${sourcePrefix}-heads-layer`;
  const headingLayerId = `${sourcePrefix}-heading-layer`;

  const stateRef = useRef<{
    trails: LiveTrailItem[];
    absTimes: number[][];
    trailsByKey: Map<string, LiveTrailItem>;
    hotKeys: Set<string> | undefined;
    lags: Array<[number, number]>;
    delay: number | null;
    target: number;
    hadNonEmptyFrame: boolean;
  }>({
    trails: [],
    absTimes: [],
    trailsByKey: new Map(),
    hotKeys: undefined,
    lags: [],
    delay: null,
    target: Math.max(6, minDelay),
    hadNonEmptyFrame: false,
  });

  const onSelectRef = useRef(onSelectTrack);
  const onClockRef = useRef(onClock);

  useEffect(() => {
    onSelectRef.current = onSelectTrack;
    onClockRef.current = onClock;
  }, [onSelectTrack, onClock]);

  const trailsMap = useMemo(
    () => new Map(trails.map((tr) => [tr.track_key, tr])),
    [trails],
  );
  const preparedAbsTimes = useMemo(
    () => trails.map((tr) => (tr.ts ?? []).map((offset) => tr.t0 + offset)),
    [trails],
  );

  useEffect(() => {
    const st = stateRef.current;
    st.trails = trails;
    st.absTimes = preparedAbsTimes;
    st.trailsByKey = trailsMap;
    st.hotKeys = hotTrackKeys;

    const now = Date.now() / 1000;
    if (latest) {
      st.lags = [
        ...st.lags.filter(([recordedAt]) => now - recordedAt < LAG_WINDOW_S),
        [now, Math.max(0, now - latest)],
      ];
      st.target = Math.max(
        6,
        minDelay,
        ...st.lags.map(([, lagVal]) => lagVal + 3),
      );
      if (st.delay == null) {
        st.delay = st.target;
      }
    } else if (st.delay == null) {
      st.delay = Math.max(6, minDelay);
    }
  }, [trails, preparedAbsTimes, trailsMap, latest, minDelay, hotTrackKeys]);

  // Imperative GeoJSONSource.setData loop (~110 ms tick)
  useEffect(() => {
    let rafId = 0;
    let lastFrameTs = 0;
    let lastReportTs = 0;

    const step = (ts: number) => {
      rafId = window.requestAnimationFrame(step);
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      if (ts - lastFrameTs < FRAME_MS) {
        return;
      }
      const dt = lastFrameTs > 0 ? Math.min(1, (ts - lastFrameTs) / 1000) : 0.1;
      lastFrameTs = ts;

      const st = stateRef.current;
      if (st.delay == null) {
        return;
      }

      if (st.trails.length === 0) {
        if (st.hadNonEmptyFrame && map) {
          const styleReady =
            typeof map.isStyleLoaded !== "function" || map.isStyleLoaded();
          if (styleReady) {
            try {
              (map.getSource(lineSourceId) as GeoJSONSource | undefined)?.setData(EMPTY_FC);
              (map.getSource(headSourceId) as GeoJSONSource | undefined)?.setData(EMPTY_FC);
              st.hadNonEmptyFrame = false;
            } catch {
              // Ignore transient teardown/style-reload errors
            }
          }
        }
        return;
      }

      const maxStep = MAX_DRIFT * dt;
      st.delay += Math.max(-maxStep, Math.min(maxStep, st.target - st.delay));
      const clockEpoch = Date.now() / 1000 - st.delay;

      const frame = buildLivePlaybackFeatureCollections(
        st.trails,
        clockEpoch,
        tailS,
        st.hotKeys,
        st.absTimes,
      );

      if (map) {
        const styleReady =
          typeof map.isStyleLoaded !== "function" || map.isStyleLoaded();
        if (styleReady) {
          try {
            const lineSrc = map.getSource(lineSourceId) as
              | GeoJSONSource
              | undefined;
            const headSrc = map.getSource(headSourceId) as
              | GeoJSONSource
              | undefined;
            lineSrc?.setData(frame.lines);
            headSrc?.setData(frame.heads);
            st.hadNonEmptyFrame = frame.lines.features.length > 0 || frame.heads.features.length > 0;
          } catch {
            // Ignore transient teardown/style-reload source lookup errors
          }
        }
      }

      if (ts - lastReportTs > 1000) {
        lastReportTs = ts;
        onClockRef.current?.({
          clock: clockEpoch,
          delay: st.delay,
          active: frame.activeCount,
        });
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [headSourceId, lineSourceId, map, tailS]);

  // Interactive click & cursor feedback on moving head markers
  useEffect(() => {
    if (!map) {
      return;
    }

    const handleClick = (event: MapMouseEvent) => {
      const feature = event.features?.[0];
      const key = feature?.properties?.track_key as string | undefined;
      if (!key) {
        return;
      }
      const matched = stateRef.current.trailsByKey.get(key);
      if (matched) {
        onSelectRef.current?.(matched);
      }
    };

    const handleEnter = () => {
      const canvas = map.getCanvas?.();
      if (canvas) {
        canvas.style.cursor = "pointer";
      }
    };
    const handleLeave = () => {
      const canvas = map.getCanvas?.();
      if (canvas) {
        canvas.style.cursor = "";
      }
    };

    map.on("click", headLayerId, handleClick);
    map.on("mouseenter", headLayerId, handleEnter);
    map.on("mouseleave", headLayerId, handleLeave);

    return () => {
      try {
        const canvas = map.getCanvas?.();
        if (canvas) {
          canvas.style.cursor = "";
        }
      } catch {
        // Map instance may already be destroyed on unmount
      }
      map.off("click", headLayerId, handleClick);
      map.off("mouseenter", headLayerId, handleEnter);
      map.off("mouseleave", headLayerId, handleLeave);
    };
  }, [headLayerId, map]);

  return (
    <>
      <Source id={lineSourceId} type="geojson" data={EMPTY_FC}>
        <Layer
          id={lineLayerId}
          type="line"
          paint={{
            "line-color": ["coalesce", ["get", "color"], "#38bdf8"],
            "line-width": 2.6,
            "line-opacity": ["coalesce", ["get", "opacity"], 0.92],
          }}
        />
      </Source>

      <Source id={headSourceId} type="geojson" data={EMPTY_FC}>
        <Layer
          id={headLayerId}
          type="circle"
          paint={{
            "circle-radius": [
              "case",
              ["boolean", ["get", "isHot"], false],
              8,
              6,
            ],
            "circle-color": ["coalesce", ["get", "color"], "#38bdf8"],
            "circle-stroke-width": [
              "case",
              ["boolean", ["get", "isHot"], false],
              3,
              2,
            ],
            "circle-stroke-color": [
              "case",
              ["boolean", ["get", "isHot"], false],
              "#ef4444",
              "#ffffff",
            ],
          }}
        />
        <Layer
          id={headingLayerId}
          type="symbol"
          layout={{
            "text-field": "▲",
            "text-size": 10,
            "text-rotate": ["coalesce", ["get", "bearing"], 0],
            "text-rotation-alignment": "map",
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          }}
          paint={{
            "text-color": "#ffffff",
            "text-halo-color": "#0f172a",
            "text-halo-width": 0.75,
          }}
        />
      </Source>
    </>
  );
});
