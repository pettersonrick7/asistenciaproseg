import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Profile, SupervisorAssignment } from "@/types/database";

export type ReportScope = {
  employeeIds: Set<string>;
  assignments: SupervisorAssignment[];
  supervisorIds: Set<string>;
};

export async function getReportScope(
  actor: Pick<Profile, "id" | "role">,
  from: string,
  to: string,
): Promise<ReportScope> {
  if (actor.role === "admin" || actor.role === "rh") {
    const supabase = await createClient();
    const [profilesResult, assignmentsResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id")
        .eq("role", "employee")
        .limit(2000),
      supabase
        .from("supervisor_assignments")
        .select("*")
        .lte("active_from", to)
        .order("active_from"),
    ]);
    if (profilesResult.error || assignmentsResult.error) {
      throw new Error("No se pudo determinar el alcance de empleados.");
    }
    const assignments = ((assignmentsResult.data ?? []) as SupervisorAssignment[]).filter(
      (assignment) => assignment.active_to === null || assignment.active_to >= from,
    );
    return {
      employeeIds: new Set((profilesResult.data ?? []).map((row) => row.id)),
      assignments,
      supervisorIds: new Set(
        assignments.map((assignment) => assignment.supervisor_id),
      ),
    };
  }

  if (actor.role !== "supervisor") {
    return {
      employeeIds: new Set(),
      assignments: [],
      supervisorIds: new Set(),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("supervisor_assignments")
    .select("*")
    .eq("supervisor_id", actor.id)
    .lte("active_from", to)
    .order("active_from");
  if (error) {
    throw new Error("No se pudo determinar la autorización de supervisión.");
  }

  const assignments = ((data ?? []) as SupervisorAssignment[]).filter(
    (assignment) => assignment.active_to === null || assignment.active_to >= from,
  );
  return {
    employeeIds: new Set(assignments.map((assignment) => assignment.employee_id)),
    assignments,
    supervisorIds: new Set([actor.id]),
  };
}

export function scopeAllowsEmployeeOnDate(
  actor: Pick<Profile, "id" | "role">,
  scope: ReportScope,
  employeeId: string,
  workDate: string,
): boolean {
  if (actor.role === "admin" || actor.role === "rh") {
    return scope.employeeIds.has(employeeId);
  }
  if (actor.role !== "supervisor") return false;
  return scope.assignments.some(
    (assignment) =>
      assignment.employee_id === employeeId &&
      assignment.supervisor_id === actor.id &&
      assignment.active_from <= workDate &&
      (assignment.active_to === null || assignment.active_to >= workDate),
  );
}

export function supervisorIdsForEmployeeOnDate(
  scope: ReportScope,
  employeeId: string,
  workDate: string,
): string[] {
  return scope.assignments
    .filter(
      (assignment) =>
        assignment.employee_id === employeeId &&
        assignment.active_from <= workDate &&
        (assignment.active_to === null || assignment.active_to >= workDate),
    )
    .map((assignment) => assignment.supervisor_id)
    .sort();
}
