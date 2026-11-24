import "server-only";

import { createClient } from "@/lib/supabase/server";
import { formatDateInputValue } from "@/lib/utils";
import type { Profile } from "@/types/database";

const TEAM_LIMIT = 200;

export async function getTeamProfiles(
  actor: Profile,
  date = new Date(),
): Promise<Profile[]> {
  const supabase = await createClient();

  if (actor.role === "supervisor") {
    const workDate = formatDateInputValue(date);
    const { data: assignments, error } = await supabase
      .from("supervisor_assignments")
      .select("employee_id, active_from, active_to")
      .eq("supervisor_id", actor.id);

    if (error) {
      console.error("No se pudieron cargar las asignaciones del supervisor", {
        code: error.code,
      });

      return [];
    }

    const employeeIds = (assignments ?? [])
      .filter(
        (assignment) =>
          assignment.active_from <= workDate &&
          (assignment.active_to === null || assignment.active_to >= workDate),
      )
      .map((assignment) => assignment.employee_id);

    if (employeeIds.length === 0) {
      return [];
    }

    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select("*")
      .in("id", employeeIds)
      .eq("active", true)
      .order("full_name");

    if (profilesError) {
      console.error("No se pudo cargar el equipo del supervisor", {
        code: profilesError.code,
      });

      return [];
    }

    return profiles ?? [];
  }

  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("role", "employee")
    .eq("active", true)
    .order("full_name")
    .limit(TEAM_LIMIT);

  if (error) {
    console.error("No se pudo cargar el personal para supervisión", {
      code: error.code,
    });

    return [];
  }

  return profiles ?? [];
}
