import { describe, expect, it } from "vitest";

import { resolveEffectiveDay } from "@/features/attendance/effective-day";

const schedule = {
  id: "schedule-1",
  start_time: "22:00:00",
  end_time: "06:00:00",
  site_id: null,
  grace_minutes: 10,
};

describe("resolveEffectiveDay", () => {
  it("calculates an overnight shift from the immutable event timestamps", () => {
    const result = resolveEffectiveDay({
      workDate: "2026-01-05",
      shift: { schedule },
      acceptedEvents: [
        { id: "in-1", kind: "in", server_time: "2026-01-05T23:00:00.000Z" },
        { id: "out-1", kind: "out", server_time: "2026-01-06T07:00:00.000Z" },
      ],
    });

    expect(result.state).toBe("worked");
    expect(result.workedMinutes).toBe(480);
    expect(result.scheduledMinutes).toBe(480);
  });

  it("keeps a missing exit incomplete instead of treating it as zero work", () => {
    const result = resolveEffectiveDay({
      workDate: "2026-01-05",
      shift: { schedule },
      acceptedEvents: [
        { id: "in-1", kind: "in", server_time: "2026-01-05T23:00:00.000Z" },
      ],
    });

    expect(result.state).toBe("incomplete");
    expect(result.workedMinutes).toBe(0);
    expect(result.warnings).toContain("Falta registro de entrada o salida.");
  });

  it("keeps rejected-only attempts distinct from an accepted absence", () => {
    const result = resolveEffectiveDay({
      workDate: "2026-01-05",
      shift: { schedule },
      hasRejectedEvents: true,
    });

    expect(result.state).toBe("rejected_only");
    expect(result.sourceEventIds).toEqual([]);
  });
});
