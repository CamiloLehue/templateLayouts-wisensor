import { describe, expect, it } from "vitest";
import {
  PALETTE,
  colorFor,
  fmtDate,
  fmtDist,
  fmtDur,
  fmtEpoch,
  fmtNum,
} from "../format";

describe("format utilities", () => {
  describe("fmtNum", () => {
    it("returns em-dash for null, undefined, and NaN", () => {
      expect(fmtNum(null)).toBe("—");
      expect(fmtNum(undefined)).toBe("—");
      expect(fmtNum(Number.NaN)).toBe("—");
    });

    it("formats numbers using es-CL locale and maximumFractionDigits", () => {
      expect(fmtNum(0)).toBe((0).toLocaleString("es-CL", { maximumFractionDigits: 0 }));
      expect(fmtNum(1234)).toBe(
        (1234).toLocaleString("es-CL", { maximumFractionDigits: 0 }),
      );
      expect(fmtNum(12.3456, 2)).toBe(
        (12.3456).toLocaleString("es-CL", { maximumFractionDigits: 2 }),
      );
      expect(fmtNum(12.3456)).toBe(
        (12.3456).toLocaleString("es-CL", { maximumFractionDigits: 0 }),
      );
    });
  });

  describe("fmtDur", () => {
    it("returns em-dash for null and undefined", () => {
      expect(fmtDur(null)).toBe("—");
      expect(fmtDur(undefined)).toBe("—");
    });

    it("formats durations under 60 seconds", () => {
      expect(fmtDur(0)).toBe("0s");
      expect(fmtDur(45.4)).toBe("45s");
      expect(fmtDur(59)).toBe("59s");
    });

    it("formats durations between 1 minute and 1 hour", () => {
      expect(fmtDur(59.6)).toBe("1m 0s");
      expect(fmtDur(125)).toBe("2m 5s");
      expect(fmtDur(3599)).toBe("59m 59s");
    });

    it("formats durations from 1 hour up to 47 hours", () => {
      expect(fmtDur(3600)).toBe("1h 0m");
      expect(fmtDur(3665)).toBe("1h 1m");
      expect(fmtDur(47 * 3600 + 1800)).toBe("47h 30m");
    });

    it("formats durations of 48 hours or more in days and hours", () => {
      expect(fmtDur(48 * 3600)).toBe("2d 0h");
      expect(fmtDur(50 * 3600)).toBe("2d 2h");
    });
  });

  describe("fmtEpoch", () => {
    it("returns em-dash for null and undefined", () => {
      expect(fmtEpoch(null)).toBe("—");
      expect(fmtEpoch(undefined)).toBe("—");
    });

    it("formats epoch 0 and positive timestamps with es-CL locale", () => {
      expect(fmtEpoch(0)).toBe(new Date(0).toLocaleString("es-CL"));
      expect(fmtEpoch(1700000000)).toBe(
        new Date(1700000000 * 1000).toLocaleString("es-CL"),
      );
    });
  });

  describe("fmtDate", () => {
    it("returns em-dash for null, undefined, and 0", () => {
      expect(fmtDate(null)).toBe("—");
      expect(fmtDate(undefined)).toBe("—");
      expect(fmtDate(0)).toBe("—");
    });

    it("formats non-zero timestamps with es-CL locale", () => {
      expect(fmtDate(1700000000)).toBe(
        new Date(1700000000 * 1000).toLocaleString("es-CL"),
      );
    });
  });

  describe("fmtDist", () => {
    it("returns em-dash for null and undefined", () => {
      expect(fmtDist(null)).toBe("—");
      expect(fmtDist(undefined)).toBe("—");
    });

    it("formats distances under 1000 in meters", () => {
      expect(fmtDist(0)).toBe("0 m");
      expect(fmtDist(450.4)).toBe(`${fmtNum(450.4, 0)} m`);
      expect(fmtDist(999)).toBe(`${fmtNum(999, 0)} m`);
    });

    it("formats distances >= 1000 in kilometers with up to 2 decimals", () => {
      expect(fmtDist(1000)).toBe(`${fmtNum(1, 2)} km`);
      expect(fmtDist(1550)).toBe(`${fmtNum(1.55, 2)} km`);
      expect(fmtDist(12345)).toBe(`${fmtNum(12.345, 2)} km`);
    });
  });

  describe("PALETTE & colorFor", () => {
    it("exports the exact 12-color hex palette", () => {
      expect(PALETTE).toEqual([
        "#3b82f6",
        "#ef4444",
        "#10b981",
        "#f59e0b",
        "#8b5cf6",
        "#06b6d4",
        "#ec4899",
        "#84cc16",
        "#f97316",
        "#14b8a6",
        "#6366f1",
        "#e11d48",
      ]);
      expect(PALETTE).toHaveLength(12);
    });

    it("deterministically maps string and number keys into PALETTE", () => {
      const c1 = colorFor("cam-01");
      const c2 = colorFor("cam-01");
      expect(c1).toBe(c2);
      expect(PALETTE).toContain(c1);

      const expectedNumeric = (() => {
        let h = 0;
        for (const ch of "42") {
          h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        }
        return PALETTE[h % PALETTE.length];
      })();
      expect(colorFor(42)).toBe(expectedNumeric);
      expect(colorFor("")).toBe(PALETTE[0]);
    });
  });
});
