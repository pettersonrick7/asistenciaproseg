import { describe, expect, it } from "vitest";

import {
  MAX_REPORT_DAYS,
  paginate,
  parseReportDateRange,
  reportDateList,
} from "@/features/reports/domain/filters";

describe("report filters", () => {
  it("uses inclusive date boundaries", () => {
    const range = parseReportDateRange(
      "2026-01-05",
      "2026-01-07",
      new Date("2026-02-01T12:00:00Z"),
    );

    expect(range.error).toBeNull();
    expect(range.days).toBe(3);
    expect(reportDateList(range.from, range.to)).toEqual([
      "2026-01-05",
      "2026-01-06",
      "2026-01-07",
    ]);
  });

  it("rejects reversed and over-bounded ranges", () => {
    expect(
      parseReportDateRange(
        "2026-01-07",
        "2026-01-05",
        new Date("2026-02-01T12:00:00Z"),
      ).error,
    ).toContain("posterior");
    expect(
      parseReportDateRange(
        "2026-01-01",
        "2026-03-01",
        new Date("2026-02-01T12:00:00Z"),
      ).error,
    ).toContain(`${MAX_REPORT_DAYS} días`);
  });

  it("paginates on the server and reports the exact result count", () => {
    const items = Array.from({ length: 53 }, (_, index) => index + 1);
    const first = paginate(items, 1, 50);
    const last = paginate(items, 2, 50);

    expect(first.total).toBe(53);
    expect(first.pageCount).toBe(2);
    expect(first.items).toHaveLength(50);
    expect(first.hasPrevious).toBe(false);
    expect(first.hasNext).toBe(true);
    expect(last.items).toEqual([51, 52, 53]);
    expect(last.hasPrevious).toBe(true);
    expect(last.hasNext).toBe(false);
  });
});
