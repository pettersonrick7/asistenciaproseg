import { describe, expect, it } from "vitest";

import {
  attendanceMessage,
  ATTENDANCE_MESSAGES,
} from "@/features/attendance/messages";

describe("attendanceMessage", () => {
  it("returns the mapped Spanish message", () => {
    expect(attendanceMessage("out_of_range")).toBe(
      "Estás fuera del radio permitido de la estación.",
    );
    expect(attendanceMessage("ok")).toBe("Registro aceptado.");
  });

  it("falls back for unknown codes", () => {
    expect(attendanceMessage("unknown_code")).toBe(
      "El registro no fue aceptado.",
    );
  });

  it("handles empty values", () => {
    expect(attendanceMessage(null)).toBe("Sin detalle.");
    expect(attendanceMessage(undefined)).toBe("Sin detalle.");
    expect(attendanceMessage("")).toBe("Sin detalle.");
  });

  it("keeps every message non-empty", () => {
    Object.values(ATTENDANCE_MESSAGES).forEach((message) => {
      expect(message.trim().length).toBeGreaterThan(0);
    });
  });
});
