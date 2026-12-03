import { memo, useEffect, useMemo, useRef } from "react";
import { Layer, Source, useMap } from "react-map-gl";
import type { MapMouseEvent } from "mapbox-gl";
import {
  buildTrackHeadsFeatureCollection,
  buildTracksFeatureCollection,
} from "../libs/geoJsonBuilders";
import { resolveMapInstance } from "../libs/mapInstance";
import type { TrackPath3DLayerProps } from "../types";

/**
 * Renders multi-point GeoJSON track trajectories (`line`) and optional current
 * head position markers (`circle`) with deterministic per-track colors and click selection.
 */
const TrackPath3DLayer: React.FC<TrackPath3DLayerProps> = ({
  tracks,
  sourceId = "track-paths-source",
  headSourceId = "track-heads-source",
  lineLayerId = "track-paths-layer",
  headLayerId = "track-heads-layer",
  lineWidth = 3,
  lineOpacity = 0.9,
  headRadius = 6,
  showHeads = true,
  onTrackClick,
  onSelectTrack,
  beforeId,
}) => {
  const maps = useMap();
  const map = resolveMapInstance(maps.current);
  const handleSelectRef = useRef(onSelectTrack ?? onTrackClick);
  const hasSelectHandler = Boolean(onSelectTrack ?? onTrackClick);

  useEffect(() => {
    handleSelectRef.current = onSelectTrack ?? onTrackClick;
  }, [onSelectTrack, onTrackClick]);

  const tracksData = useMemo(
    () => buildTracksFeatureCollection(tracks),
    [tracks],
  );
  const headsData = useMemo(
    () => buildTrackHeadsFeatureCollection(tracks),
    [tracks],
  );

  useEffect(() => {
    if (!map || !hasSelectHandler) {
      return;
    }

    const interactiveLayers = showHeads
      ? [headLayerId, lineLayerId]
      : [lineLayerId];

    const onMapClick = (event: MapMouseEvent) => {
      if (typeof map.queryRenderedFeatures !== "function") {
        return;
      }

      try {
        const features = map.queryRenderedFeatures(event.point, {
          layers: interactiveLayers,
        });
        if (!features.length) {
          return;
        }

        const headFeature = showHeads
          ? features.find((feature) => feature.layer?.id === headLayerId)
          : undefined;
        const lineFeature = features.find(
          (feature) => feature.layer?.id === lineLayerId,
        );
        const selectedFeature = headFeature ?? lineFeature ?? features[0];
        const key = selectedFeature?.properties?.key as
          | string
          | number
          | undefined;
        if (key !== undefined && key !== null) {
          handleSelectRef.current?.(key);
        }
      } catch {
        return;
      }
    };

    const onMouseEnter = () => {
      const canvas = map.getCanvas?.();
      if (canvas) {
        canvas.style.cursor = "pointer";
      }
    };

    const onMouseLeave = () => {
      const canvas = map.getCanvas?.();
      if (canvas) {
        canvas.style.cursor = "";
      }
    };

    map.on("click", onMapClick);
    for (const id of interactiveLayers) {
      map.on("mouseenter", id, onMouseEnter);
      map.on("mouseleave", id, onMouseLeave);
    }

    return () => {
      map.off("click", onMapClick);
      for (const id of interactiveLayers) {
        map.off("mouseenter", id, onMouseEnter);
        map.off("mouseleave", id, onMouseLeave);
      }
      const canvas = map.getCanvas?.();
      if (canvas) {
        canvas.style.cursor = "";
      }
    };
  }, [map, hasSelectHandler, lineLayerId, headLayerId, showHeads]);

  return (
    <>
      <Source id={sourceId} type="geojson" data={tracksData}>
        <Layer
          id={lineLayerId}
          type="line"
          beforeId={beforeId}
          layout={{
            "line-join": "round",
            "line-cap": "round",
          }}
          paint={{
            "line-color": ["coalesce", ["get", "color"], "#3b82f6"],
            "line-width": lineWidth,
            "line-opacity": lineOpacity,
          }}
        />
      </Source>

      {showHeads && (
        <Source id={headSourceId} type="geojson" data={headsData}>
          <Layer
            id={headLayerId}
            type="circle"
            beforeId={beforeId}
            paint={{
              "circle-radius": headRadius,
              "circle-color": ["coalesce", ["get", "color"], "#3b82f6"],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>
      )}
    </>
  );
};

export default memo(TrackPath3DLayer);
