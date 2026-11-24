import { describe, it, expect } from "vitest";

import { toIsoWeekday, toJsWeekday, isoWeekdayLabel } from "@/features/payroll/domain/weekday";

describe("weekday conversion", () => {
  it("converts JS Sunday (0) to ISO Sunday (7)", () => {
    expect(toIsoWeekday(0)).toBe(7);
  });

  it("converts JS Monday (1) to ISO Monday (1)", () => {
    expect(toIsoWeekday(1)).toBe(1);
  });

  it("converts JS Saturday (6) to ISO Saturday (6)", () => {
    expect(toIsoWeekday(6)).toBe(6);
  });

  it("converts ISO Sunday (7) to JS Sunday (0)", () => {
    expect(toJsWeekday(7)).toBe(0);
  });

  it("converts ISO Monday (1) to JS Monday (1)", () => {
    expect(toJsWeekday(1)).toBe(1);
  });

  it("round-trips all days", () => {
    for (let js = 0; js <= 6; js++) {
      const iso = toIsoWeekday(js);
      expect(toJsWeekday(iso)).toBe(js);
    }
  });

  it("returns correct labels", () => {
    expect(isoWeekdayLabel(1)).toBe("Lunes");
    expect(isoWeekdayLabel(7)).toBe("Domingo");
  });
});