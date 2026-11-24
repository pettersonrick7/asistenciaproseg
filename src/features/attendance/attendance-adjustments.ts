import type { AttendanceKind, AttendanceResult } from "@/types/database";

export type AttendanceEventForResolution = {
  id: string;
  kind: AttendanceKind;
  server_time: string;
  result: AttendanceResult;
  late_minutes?: number | null;
  site_id: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  distance_m: number | null;
  reason: string | null;
};

export type AttendanceAdjustmentForResolution = {
  id: string;
  adjustment_kind: "add_event" | "replace_event" | "void_event" | "justify_absence";
  target_event_id: string | null;
  proposed_kind: "in" | "out" | null;
  proposed_server_time: string | null;
  status: "pending" | "approved" | "rejected";
};

export type EffectiveEvent = AttendanceEventForResolution & {
  sourceAdjustmentId?: string;
};

/**
 * Apply approved operational corrections to the effective view without
 * mutating or copying immutable attendance events.
 */
export function applyApprovedAttendanceAdjustments(
  events: AttendanceEventForResolution[],
  adjustments: AttendanceAdjustmentForResolution[],
): EffectiveEvent[] {
  let effective: EffectiveEvent[] = events.map((event) => ({ ...event }));
  const approved = adjustments
    .filter((adjustment) => adjustment.status === "approved")
    .sort((a, b) => a.id.localeCompare(b.id));

  for (const adjustment of approved) {
    if (adjustment.adjustment_kind === "add_event") {
      if (!adjustment.proposed_kind || !adjustment.proposed_server_time) continue;
      effective.push({
        id: `adjustment:${adjustment.id}`,
        kind: adjustment.proposed_kind,
        server_time: adjustment.proposed_server_time,
        result: "accepted",
        site_id: null,
        lat: null,
        lng: null,
        accuracy_m: null,
        distance_m: null,
        reason: null,
        sourceAdjustmentId: adjustment.id,
      });
      continue;
    }

    if (adjustment.adjustment_kind === "void_event" && adjustment.target_event_id) {
      effective = effective.filter((event) => event.id !== adjustment.target_event_id);
      continue;
    }

    if (
      adjustment.adjustment_kind === "replace_event" &&
      adjustment.target_event_id &&
      adjustment.proposed_kind &&
      adjustment.proposed_server_time
    ) {
      const targetEventId = adjustment.target_event_id;
      const proposedKind = adjustment.proposed_kind;
      const proposedServerTime = adjustment.proposed_server_time;
      effective = effective.map((event) =>
        event.id === targetEventId
          ? {
              ...event,
              id: `adjustment:${adjustment.id}`,
              kind: proposedKind,
              server_time: proposedServerTime,
              sourceAdjustmentId: adjustment.id,
            }
          : event,
      );
    }
  }

  return effective.sort((a, b) => Date.parse(a.server_time) - Date.parse(b.server_time));
}
