import { describe, expect, it } from "vitest";

import { getLocalDateKey, haversineM } from "./geo";

describe("haversineM", () => {
  it("returns ~0 for the same point", () => {
    const p = { lat: 29.0728, lng: -110.9559 };
    expect(haversineM(p, p)).toBeLessThan(1);
  });

  it("computes ~111m for 0.001 degrees of latitude", () => {
    const d = haversineM(
      { lat: 29.0728, lng: -110.9559 },
      { lat: 29.0738, lng: -110.9559 },
    );
    expect(d).toBeGreaterThan(100);
    expect(d).toBeLessThan(125);
  });

  it("computes kilometers between distant points", () => {
    const d = haversineM(
      { lat: 29.0728, lng: -110.9559 },
      { lat: 29.1228, lng: -110.9559 },
    );
    expect(d).toBeGreaterThan(5400);
    expect(d).toBeLessThan(5700);
  });
});

describe("getLocalDateKey", () => {
  it("uses America/Hermosillo date, not UTC", () => {
    // 2026-01-15T06:30Z is still 2026-01-14 in Hermosillo (UTC-7)
    expect(getLocalDateKey(new Date("2026-01-15T06:30:00Z"))).toBe("2026-01-14");
    expect(getLocalDateKey(new Date("2026-01-15T08:00:00Z"))).toBe("2026-01-15");
  });
});
