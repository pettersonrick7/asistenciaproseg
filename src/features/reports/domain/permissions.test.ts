import { describe, expect, it } from "vitest";

import {
  canAccessAttendanceReports,
  canAccessPayrollArtifacts,
} from "@/lib/auth/permissions";

describe("report artifact permissions", () => {
  it("allows admin and RH to access payroll artifacts", () => {
    expect(canAccessPayrollArtifacts("admin")).toBe(true);
    expect(canAccessPayrollArtifacts("rh")).toBe(true);
    expect(canAccessPayrollArtifacts("supervisor")).toBe(false);
    expect(canAccessPayrollArtifacts("employee")).toBe(false);
  });

  it("allows supervisors to reach attendance reports but not employees", () => {
    expect(canAccessAttendanceReports("supervisor")).toBe(true);
    expect(canAccessAttendanceReports("admin")).toBe(true);
    expect(canAccessAttendanceReports("rh")).toBe(true);
    expect(canAccessAttendanceReports("employee")).toBe(false);
  });
});
