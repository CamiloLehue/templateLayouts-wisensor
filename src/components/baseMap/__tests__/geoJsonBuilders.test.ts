import { describe, expect, it } from "vitest";
import { colorFor } from "@/utils/format";
import {
  buildHeatmapFeatureCollection,
  buildTrackHeadsFeatureCollection,
  buildTracksFeatureCollection,
  buildZonesFeatureCollection,
} from "../libs/geoJsonBuilders";
import type {
  GeoJsonZoneInput,
  HeatmapPointInput,
  TrackPathItem,
} from "../types";

describe("geoJsonBuilders", () => {
  describe("buildZonesFeatureCollection", () => {
    it("converts Polygon and MultiPolygon zones preserving properties and defaults", () => {
      const zones: GeoJsonZoneInput[] = [
        {
          id: "zone-alpha",
          name: "Zona Alpha",
          color: "#ff0000",
          height: 250,
          baseHeight: 15,
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [-72.95, -41.47],
                [-72.94, -41.47],
                [-72.94, -41.46],
                [-72.95, -41.46],
                [-72.95, -41.47],
              ],
            ],
          },
        },
        {
          id: "zone-beta",
          geometry: {
            type: "MultiPolygon",
            coordinates: [
              [
                [
                  [-73.0, -41.5],
                  [-72.99, -41.5],
                  [-72.99, -41.49],
                  [-73.0, -41.5],
                ],
              ],
            ],
          },
        },
      ];

      const fc = buildZonesFeatureCollection(zones);

      expect(fc.type).toBe("FeatureCollection");
      expect(fc.features).toHaveLength(2);

      expect(fc.features[0]).toMatchObject({
        type: "Feature",
        id: "zone-alpha",
        properties: {
          id: "zone-alpha",
          name: "Zona Alpha",
          color: "#ff0000",
          height: 250,
          baseHeight: 15,
        },
      });
      expect(fc.features[0].geometry.type).toBe("Polygon");

      expect(fc.features[1]).toMatchObject({
        type: "Feature",
        id: "zone-beta",
        properties: {
          id: "zone-beta",
          name: "zone-beta",
          color: colorFor("zone-beta"),
          height: 120,
          baseHeight: 0,
        },
      });
      expect(fc.features[1].geometry.type).toBe("MultiPolygon");
    });
  });

  describe("buildTracksFeatureCollection", () => {
    it("filters tracks with fewer than 2 valid points, uses [lon, lat] order, and assigns deterministic color", () => {
      const tracks: TrackPathItem[] = [
        {
          key: "vessel-1",
          label: "Barco 1",
          points: [
            { lat: -41.47, lon: -72.95, speed: 10 },
            { lat: -41.46, lon: -72.94, speed: 12 },
          ],
        },
        {
          key: "vessel-2",
          color: "#00ffaa",
          points: [{ lat: -41.48, lon: -72.96 }],
        },
        {
          key: "vessel-3",
          points: [
            { lat: -41.48, lon: -72.96 },
            { lat: Number.NaN, lon: -72.95 },
          ],
        },
      ];

      const fc = buildTracksFeatureCollection(tracks);

      expect(fc.type).toBe("FeatureCollection");
      expect(fc.features).toHaveLength(1);

      const feature = fc.features[0];
      expect(feature.geometry.type).toBe("LineString");
      expect(feature.geometry.coordinates).toEqual([
        [-72.95, -41.47],
        [-72.94, -41.46],
      ]);
      expect(feature.properties).toEqual({
        key: "vessel-1",
        label: "Barco 1",
        color: colorFor("vessel-1"),
        pointCount: 2,
      });
    });

    it("preserves explicit track color when provided", () => {
      const tracks: TrackPathItem[] = [
        {
          key: "vessel-explicit",
          color: "#123456",
          points: [
            { lat: -41.47, lon: -72.95 },
            { lat: -41.46, lon: -72.94 },
          ],
        },
      ];

      const fc = buildTracksFeatureCollection(tracks);
      expect(fc.features[0].properties.color).toBe("#123456");
    });
  });

  describe("buildTrackHeadsFeatureCollection", () => {
    it("extracts the last valid point of each track with bearing, speed, and label", () => {
      const tracks: TrackPathItem[] = [
        {
          key: "cam-01",
          label: "Embarcación Norte",
          points: [
            { lat: -41.47, lon: -72.95, speed: 8, bearing: 90 },
            { lat: -41.45, lon: -72.92, speed: 14.5, bearing: 45 },
          ],
        },
        {
          key: "empty-track",
          points: [],
        },
      ];

      const fc = buildTrackHeadsFeatureCollection(tracks);

      expect(fc.type).toBe("FeatureCollection");
      expect(fc.features).toHaveLength(1);
      expect(fc.features[0]).toMatchObject({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [-72.92, -41.45],
        },
        properties: {
          key: "cam-01",
          label: "Embarcación Norte",
          color: colorFor("cam-01"),
          speed: 14.5,
          bearing: 45,
        },
      });
    });
  });

  describe("buildHeatmapFeatureCollection", () => {
    it("converts points to GeoJSON Points with default weight 1 and filters invalid coords", () => {
      const points: HeatmapPointInput[] = [
        { lat: -41.47, lon: -72.95 },
        { lat: -41.46, lon: -72.94, weight: 0.75 },
        { lat: -41.45, lon: -72.93, weight: 0 },
        { lat: Number.NaN, lon: -72.91, weight: 2 },
      ];

      const fc = buildHeatmapFeatureCollection(points);

      expect(fc.type).toBe("FeatureCollection");
      expect(fc.features).toHaveLength(3);
      expect(fc.features[0]).toEqual({
        type: "Feature",
        geometry: { type: "Point", coordinates: [-72.95, -41.47] },
        properties: { weight: 1 },
      });
      expect(fc.features[1].properties).toEqual({ weight: 0.75 });
      expect(fc.features[2].properties).toEqual({ weight: 0 });
    });
  });
});
