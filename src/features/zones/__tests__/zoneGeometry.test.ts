import { describe, expect, it } from "vitest";
import {
  circleToPolygon,
  computeZonesBounds,
  corridorToPolygon,
  formatZoneKindLabel,
  visibleZoneColor,
  zoneMatches,
  zoneToExtrusionInput,
} from "../libs/zoneGeometry";
import type { Zone } from "../types/zone.types";

const EARTH_R = 6_371_008.8;

const samplePolygonZone: Zone = {
  id: "z-poly",
  name: "Centro Norte",
  color: "#10b981",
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
  properties: {
    centro_id: 101,
    categoria: "cultivo",
  },
};

const sampleCircleZone: Zone = {
  id: "z-circle",
  name: "Jaula Sur",
  color: "#111827",
  kind: "circle",
  geometry: {
    type: "Point",
    coordinates: [-72.94, -41.47],
  },
  properties: {
    radius_m: 1000,
    categoria: "fondeo",
  },
};

const sampleCorridorZone: Zone = {
  id: "z-corridor",
  name: "Ruta Canal",
  color: "#f59e0b",
  kind: "corridor",
  geometry: {
    type: "LineString",
    coordinates: [
      [-73.0, -41.5],
      [-72.9, -41.5],
    ],
  },
  properties: {
    buffer_m: 200,
  },
};

describe("zoneMatches", () => {
  it("returns true for empty or whitespace-only filters", () => {
    expect(zoneMatches(samplePolygonZone, "")).toBe(true);
    expect(zoneMatches(samplePolygonZone, "   \t  ")).toBe(true);
  });

  it("matches case-insensitively across name and property values", () => {
    expect(zoneMatches(samplePolygonZone, "centro")).toBe(true);
    expect(zoneMatches(samplePolygonZone, "CULTIVO 101")).toBe(true);
    expect(zoneMatches(samplePolygonZone, "norte cultivo")).toBe(true);
    expect(zoneMatches(samplePolygonZone, "norte inexistente")).toBe(false);
  });

  it("handles zones with undefined properties", () => {
    const bareZone: Zone = {
      id: "z-bare",
      name: "Bahia",
      color: "#3b82f6",
      kind: "polygon",
      geometry: samplePolygonZone.geometry,
    };
    expect(zoneMatches(bareZone, "bahia")).toBe(true);
    expect(zoneMatches(bareZone, "cultivo")).toBe(false);
  });
});

describe("visibleZoneColor", () => {
  it("defaults to #3b82f6 when color is missing or empty", () => {
    expect(visibleZoneColor()).toBe("#3b82f6");
    expect(visibleZoneColor("")).toBe("#3b82f6");
  });

  it("replaces dark #rrggbb colors (luminance < 0.2) with #cbd5e1", () => {
    expect(visibleZoneColor("#000000")).toBe("#cbd5e1");
    expect(visibleZoneColor("#111827")).toBe("#cbd5e1");
    expect(visibleZoneColor("#0f172a")).toBe("#cbd5e1");
  });

  it("keeps sufficiently bright #rrggbb colors and non-hex strings unchanged", () => {
    expect(visibleZoneColor("#3b82f6")).toBe("#3b82f6");
    expect(visibleZoneColor("#10b981")).toBe("#10b981");
    expect(visibleZoneColor("#ffffff")).toBe("#ffffff");
    expect(visibleZoneColor("rgb(10, 20, 30)")).toBe("rgb(10, 20, 30)");
  });
});

describe("circleToPolygon", () => {
  it("creates a closed geodesic polygon ring with default 48 steps", () => {
    const poly = circleToPolygon(-72.94, -41.47, 1000);
    expect(poly.type).toBe("Polygon");
    expect(poly.coordinates).toHaveLength(1);
    const ring = poly.coordinates[0];
    expect(ring).toHaveLength(49);
    expect(ring[0]).toEqual(ring[ring.length - 1]);

    const expectedDLat = (1000 / EARTH_R) * (180 / Math.PI);
    const expectedDLon = expectedDLat / Math.cos((-41.47 * Math.PI) / 180);
    expect(ring[0][0]).toBeCloseTo(-72.94 + expectedDLon, 6);
    expect(ring[0][1]).toBeCloseTo(-41.47, 6);
    expect(ring[12][0]).toBeCloseTo(-72.94, 6);
    expect(ring[12][1]).toBeCloseTo(-41.47 + expectedDLat, 6);
  });

  it("respects custom step counts", () => {
    const poly = circleToPolygon(0, 0, 500, 16);
    expect(poly.coordinates[0]).toHaveLength(17);
    expect(poly.coordinates[0][0]).toEqual(poly.coordinates[0][16]);
  });
});

describe("corridorToPolygon", () => {
  it("returns null when fewer than 2 coordinates are provided", () => {
    expect(corridorToPolygon([], 200)).toBeNull();
    expect(corridorToPolygon([[-73.0, -41.5]], 200)).toBeNull();
  });

  it("builds a closed offset polygon perpendicular to the path", () => {
    const poly = corridorToPolygon(
      [
        [-73.0, 0],
        [-72.9, 0],
      ],
      111.32,
    );
    expect(poly).not.toBeNull();
    expect(poly!.type).toBe("Polygon");
    const ring = poly!.coordinates[0];
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[ring.length - 1]);

    // Path goes east along equator: left offset is +lat, right offset is -lat
    expect(ring[0][1]).toBeCloseTo(0.001, 5);
    expect(ring[1][1]).toBeCloseTo(0.001, 5);
    expect(ring[2][1]).toBeCloseTo(-0.001, 5);
    expect(ring[3][1]).toBeCloseTo(-0.001, 5);
  });
});

describe("zoneToExtrusionInput", () => {
  it("passes Polygon and MultiPolygon through with default height/baseHeight and visible color", () => {
    const out = zoneToExtrusionInput(samplePolygonZone);
    expect(out).toEqual({
      id: "z-poly",
      name: "Centro Norte",
      color: "#10b981",
      height: 120,
      baseHeight: 0,
      geometry: samplePolygonZone.geometry,
      properties: samplePolygonZone.properties,
    });
  });

  it("converts circle zones using properties.radius_m (or default 500) and lightens dark colors", () => {
    const out = zoneToExtrusionInput(sampleCircleZone);
    expect(out).not.toBeNull();
    expect(out!.color).toBe("#cbd5e1");
    expect(out!.geometry.type).toBe("Polygon");
    expect(out!.geometry.coordinates[0]).toHaveLength(49);

    const defaultRadiusOut = zoneToExtrusionInput({
      ...sampleCircleZone,
      properties: undefined,
    });
    expect(defaultRadiusOut).not.toBeNull();
    expect(defaultRadiusOut!.geometry.type).toBe("Polygon");
    const eastDefault = (defaultRadiusOut!.geometry as GeoJSON.Polygon).coordinates[0][0][0];
    const east1000 = (out!.geometry as GeoJSON.Polygon).coordinates[0][0][0];
    expect(Math.abs(east1000 - -72.94)).toBeCloseTo(Math.abs(eastDefault - -72.94) * 2, 5);
  });

  it("converts LineString and MultiLineString corridor zones and applies overrides", () => {
    const singleOut = zoneToExtrusionInput(sampleCorridorZone, {
      colorOverride: "#ef4444",
      height: 250,
      baseHeight: 15,
    });
    expect(singleOut).not.toBeNull();
    expect(singleOut!.color).toBe("#ef4444");
    expect(singleOut!.height).toBe(250);
    expect(singleOut!.baseHeight).toBe(15);
    expect(singleOut!.geometry.type).toBe("Polygon");

    const multiZone: Zone = {
      id: "z-multi-corridor",
      name: "Red Canales",
      color: "#06b6d4",
      kind: "corridor",
      geometry: {
        type: "MultiLineString",
        coordinates: [
          [
            [-73.0, -41.5],
            [-72.95, -41.5],
          ],
          [
            [-72.95, -41.45],
            [-72.9, -41.45],
          ],
        ],
      },
      properties: { buffer_m: 150 },
    };
    const multiOut = zoneToExtrusionInput(multiZone);
    expect(multiOut).not.toBeNull();
    expect(multiOut!.geometry.type).toBe("MultiPolygon");
    expect((multiOut!.geometry as GeoJSON.MultiPolygon).coordinates).toHaveLength(2);
  });

  it("returns null when a corridor has fewer than 2 points", () => {
    const invalidCorridor: Zone = {
      id: "z-bad",
      name: "Incompleto",
      color: "#3b82f6",
      kind: "corridor",
      geometry: {
        type: "LineString",
        coordinates: [[-73.0, -41.5]],
      },
    };
    expect(zoneToExtrusionInput(invalidCorridor)).toBeNull();
  });
});

describe("computeZonesBounds", () => {
  it("returns null for empty input or zones without valid coordinates", () => {
    expect(computeZonesBounds([])).toBeNull();
    expect(
      computeZonesBounds([
        {
          id: "empty",
          name: "Vacía",
          color: "#3b82f6",
          kind: "polygon",
          geometry: { type: "Polygon", coordinates: [] },
        },
      ]),
    ).toBeNull();
  });

  it("computes combined [[minLon, minLat], [maxLon, maxLat]] bounds across polygons, circles, and corridors", () => {
    const bounds = computeZonesBounds([
      samplePolygonZone,
      sampleCircleZone,
      sampleCorridorZone,
    ]);
    expect(bounds).not.toBeNull();
    const [[minLon, minLat], [maxLon, maxLat]] = bounds!;
    expect(minLon).toBeLessThanOrEqual(-73.0);
    expect(maxLon).toBeGreaterThanOrEqual(-72.9);
    expect(minLat).toBeLessThan(-41.5);
    expect(maxLat).toBeGreaterThanOrEqual(-41.4);
  });

  it("expands bounds around a single circle zone using its radius_m", () => {
    const bounds = computeZonesBounds([sampleCircleZone]);
    expect(bounds).not.toBeNull();
    const [[minLon, minLat], [maxLon, maxLat]] = bounds!;
    expect(minLon).toBeLessThan(-72.94);
    expect(maxLon).toBeGreaterThan(-72.94);
    expect(minLat).toBeLessThan(-41.47);
    expect(maxLat).toBeGreaterThan(-41.47);
  });
});

describe("formatZoneKindLabel", () => {
  it("formats known zone kinds in Spanish and falls back to the raw value", () => {
    expect(formatZoneKindLabel("polygon")).toBe("polígono");
    expect(formatZoneKindLabel("circle")).toBe("círculo");
    expect(formatZoneKindLabel("corridor")).toBe("corredor");
    expect(formatZoneKindLabel("custom_kind")).toBe("custom_kind");
  });
});
