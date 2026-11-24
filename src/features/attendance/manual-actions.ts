"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canApproveAdjustments, canManageEmployees } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import type {
  AbsenceStatus,
  AdjustmentKind,
  AdjustmentStatus,
  AttendanceKind,
  Json,
} from "@/types/database";

export type AttendanceManualActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

async function invalidateOpenPayrollWeeks(
  employeeProfileId: string,
  workDate: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { data: hr, error: hrError } = await supabase
    .from("employee_hr")
    .select("id")
    .eq("profile_id", employeeProfileId)
    .maybeSingle();
  if (hrError) {
    return "No se pudo identificar el expediente HR para invalidar la nómina.";
  }

  const [{ data: weeks, error: weeksError }, { data: entries, error: entriesError }] =
    await Promise.all([
      supabase
        .from("payroll_weeks")
        .select("id")
        .neq("status", "closed")
        .lte("period_start", workDate)
        .gte("period_end", workDate),
      hr
        ? supabase
            .from("payroll_day_entries")
            .select("payroll_week_id")
            .eq("employee_hr_id", hr.id)
            .eq("work_date", workDate)
        : Promise.resolve({ data: [], error: null }),
    ]);
  if (weeksError) {
    return "No se pudieron localizar los periodos de nómina abiertos.";
  }
  if (entriesError) {
    return "No se pudieron localizar las entradas de nómina afectadas.";
  }

  const weekIds = [
    ...new Set([
      ...(weeks ?? []).map((week) => week.id),
      ...(entries ?? []).map((entry) => entry.payroll_week_id),
    ]),
  ];
  for (const weekId of weekIds) {
    const { error } = await supabase.rpc("increment_payroll_source_input_version", {
      p_payroll_week_id: weekId,
      p_reason: "Se actualizó una corrección de asistencia.",
    });
    if (error) {
      return `No se pudo invalidar el periodo de nómina ${weekId}: ${error.message}`;
    }
  }
  return null;
}

export async function createAttendanceAdjustmentAction(
  _previousState: AttendanceManualActionState,
  formData: FormData,
): Promise<AttendanceManualActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para solicitar correcciones de asistencia." };
  }
  const employeeId = String(formData.get("employee_id") ?? "");
  const workDate = String(formData.get("work_date") ?? "");
  const adjustmentKind = String(formData.get("adjustment_kind") ?? "") as AdjustmentKind;
  const targetEventId = String(formData.get("target_event_id") || "") || null;
  const proposedKindValue = String(formData.get("proposed_kind") || "");
  const proposedKind = proposedKindValue === "in" || proposedKindValue === "out"
    ? (proposedKindValue as AttendanceKind)
    : null;
  const proposedServerTime = String(formData.get("proposed_server_time") || "") || null;
  const reason = String(formData.get("reason") ?? "").trim();
  if (!employeeId || !/^\d{4}-\d{2}-\d{2}$/.test(workDate) || reason.length < 10) {
    return { status: "error", message: "Completa empleado, fecha y un motivo de al menos 10 caracteres." };
  }
  if (!["add_event", "replace_event", "void_event", "justify_absence"].includes(adjustmentKind)) {
    return { status: "error", message: "Tipo de corrección inválido." };
  }
  if (proposedServerTime && !Number.isFinite(Date.parse(proposedServerTime))) {
    return { status: "error", message: "La hora propuesta no es válida." };
  }
  if (adjustmentKind === "add_event" && (!proposedKind || !proposedServerTime)) {
    return { status: "error", message: "Indica tipo y hora del evento a agregar." };
  }
  if (adjustmentKind === "replace_event" && (!targetEventId || !proposedKind || !proposedServerTime)) {
    return { status: "error", message: "Indica el evento a reemplazar, su tipo y la hora propuesta." };
  }
  if (adjustmentKind === "void_event" && !targetEventId) {
    return { status: "error", message: "Indica el evento que se anulará." };
  }

  const supabase = await createClient();
  if (targetEventId) {
    const { data: target } = await supabase
      .from("attendance_events")
      .select("id, employee_id, work_date")
      .eq("id", targetEventId)
      .maybeSingle();
    if (!target || target.employee_id !== employeeId || target.work_date !== workDate) {
      return { status: "error", message: "El evento objetivo no pertenece al empleado y fecha indicados." };
    }
  }

  const { data, error } = await supabase
    .from("attendance_adjustments")
    .insert({
      employee_id: employeeId,
      work_date: workDate,
      adjustment_kind: adjustmentKind,
      target_event_id: targetEventId,
      proposed_kind: proposedKind,
      proposed_server_time: proposedServerTime,
      reason,
      status: "pending",
      created_by: state.profile.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    return { status: "error", message: error?.message ?? "No se pudo registrar la solicitud de corrección." };
  }
  await writeAuditLog({
    actorId: state.profile.id,
    action: "attendance_adjustment.requested",
    entityTable: "attendance_adjustments",
    entityId: data.id,
    after: { adjustment_kind: adjustmentKind, reason },
  });
  revalidatePath(`/admin/attendance?employeeId=${employeeId}&workDate=${workDate}`);
  return { status: "success", message: "Solicitud de corrección registrada. Requiere revisión independiente." };
}

export async function reviewAttendanceAdjustmentAction(
  _previousState: AttendanceManualActionState,
  formData: FormData,
): Promise<AttendanceManualActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canApproveAdjustments(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para revisar correcciones." };
  }
  const id = String(formData.get("id") ?? "");
  const decisionValue = String(formData.get("decision") ?? "");
  const decision = decisionValue === "approved" || decisionValue === "rejected"
    ? (decisionValue as AdjustmentStatus)
    : null;
  const reviewNote = String(formData.get("review_note") ?? "").trim();
  if (!id || !decision) {
    return { status: "error", message: "Solicitud de revisión inválida." };
  }
  if (decision === "rejected" && reviewNote.length < 5) {
    return { status: "error", message: "El motivo del rechazo debe tener al menos 5 caracteres." };
  }

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("attendance_adjustments")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!before) return { status: "error", message: "La solicitud no existe." };
  if (before.status !== "pending") return { status: "error", message: "La solicitud ya fue revisada." };
  if (before.created_by === state.profile.id) {
    return { status: "error", message: "No puedes aprobar una solicitud creada por ti." };
  }

  const { error } = await supabase
    .from("attendance_adjustments")
    .update({
      status: decision,
      reviewed_by: state.profile.id,
      reviewed_at: new Date().toISOString(),
      review_note: reviewNote || null,
    })
    .eq("id", id)
    .eq("status", "pending");
  if (error) return { status: "error", message: error.message };
  const invalidationError = await invalidateOpenPayrollWeeks(
    before.employee_id,
    before.work_date,
  );
  if (invalidationError) {
    return { status: "error", message: invalidationError };
  }
  await writeAuditLog({
    actorId: state.profile.id,
    action: `attendance_adjustment.${decision}`,
    entityTable: "attendance_adjustments",
    entityId: id,
    before: before as unknown as Json,
    after: { status: decision, review_note: reviewNote || null },
  });
  revalidatePath(`/admin/attendance?employeeId=${before.employee_id}&workDate=${before.work_date}`);
  return { status: "success", message: decision === "approved" ? "Corrección aprobada." : "Corrección rechazada." };
}

export async function resolveAbsenceAction(
  _previousState: AttendanceManualActionState,
  formData: FormData,
): Promise<AttendanceManualActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para resolver ausencias." };
  }
  const id = String(formData.get("id") ?? "");
  const statusValue = String(formData.get("status") ?? "");
  const status = statusValue === "confirmed_absence" ||
    statusValue === "justified" ||
    statusValue === "cancelled"
    ? (statusValue as AbsenceStatus)
    : null;
  const reviewNote = String(formData.get("review_note") ?? "").trim();
  if (!id || !status) {
    return { status: "error", message: "Resolución de ausencia inválida." };
  }
  const supabase = await createClient();
  const { data: before } = await supabase.from("absence_cases").select("*").eq("id", id).maybeSingle();
  if (!before) return { status: "error", message: "El caso de ausencia no existe." };
  const { error } = await supabase
    .from("absence_cases")
    .update({
      status,
      reviewed_by: state.profile.id,
      reviewed_at: new Date().toISOString(),
      review_note: reviewNote || null,
    })
    .eq("id", id);
  if (error) return { status: "error", message: error.message };
  const invalidationError = await invalidateOpenPayrollWeeks(
    before.employee_id,
    before.work_date,
  );
  if (invalidationError) {
    return { status: "error", message: invalidationError };
  }
  await writeAuditLog({
    actorId: state.profile.id,
    action: "absence.resolved",
    entityTable: "absence_cases",
    entityId: id,
    before: before as unknown as Json,
    after: { status, review_note: reviewNote || null },
  });
  revalidatePath(`/admin/attendance?employeeId=${before.employee_id}&workDate=${before.work_date}`);
  return { status: "success", message: "Ausencia resuelta." };
}
