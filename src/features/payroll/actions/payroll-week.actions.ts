"use server";

import { createHash } from "crypto";
import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { calculateWeeklyPayroll, ENGINE_VERSION } from "@/features/payroll/engine/weekly-calculator";
import { validatePayrollWeek } from "@/features/payroll/engine/validator";
import type { PayrollCalculationInput } from "@/features/payroll/engine/types";
import { resolveEffectiveEmployeeTerms } from "@/features/payroll/domain/effective-terms";
import {
  buildCalculationPublication,
  type CalculationResultForPublication,
} from "@/features/payroll/domain/calculation-publication";
import type { Json, PayrollDayStatus } from "@/types/database";
import {
  createPayrollWeek,
  getPayrollDayEntries,
  getPayrollWeek,
} from "@/features/payroll/infrastructure/payroll-repository";
import {
  getPayrollAdjustments,
} from "@/features/payroll/infrastructure/payroll-adjustment-repository";
import { listEmployeeHr } from "@/features/payroll/infrastructure/employee-hr-repository";
import { listEmployeeTerms } from "@/features/payroll/infrastructure/employee-term-repository";
import {
  resolveApprovedPayrollParameter,
} from "@/features/payroll/infrastructure/payroll-parameter-repository";

export type PayrollWeekActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

const unresolvedStatuses = new Set([
  "incomplete_attendance",
  "pending_capture",
  "manual_review",
]);

function hashInputs(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function employeeEligible(
  employee: Awaited<ReturnType<typeof listEmployeeHr>>[number],
  start: string,
  end: string,
): boolean {
  if (employee.hire_date > end) return false;
  if (employee.termination_date && employee.termination_date < start) return false;
  return true;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return fallback;
}

export async function createPayrollWeekAction(
  _previousState: PayrollWeekActionState,
  formData: FormData,
): Promise<PayrollWeekActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para crear semanas de nómina." };
  }

  const periodStart = String(formData.get("period_start") ?? "");
  const periodEnd = String(formData.get("period_end") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
    return { status: "error", message: "Las fechas del periodo son obligatorias." };
  }
  if (periodStart > periodEnd) {
    return { status: "error", message: "La fecha de inicio debe ser anterior a la fecha de fin." };
  }

  const { data, error } = await createPayrollWeek(periodStart, periodEnd, state.profile.id);
  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo crear la semana de nómina." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_week.created",
    entityTable: "payroll_weeks",
    entityId: data.id,
    after: { period_start: periodStart, period_end: periodEnd },
  });
  revalidatePath("/admin/payroll/weeks");
  return { status: "success", message: "Semana de nómina creada." };
}

export async function calculatePayrollWeekAction(
  payrollWeekId: string,
): Promise<PayrollWeekActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para calcular nómina." };
  }

  const week = await getPayrollWeek(payrollWeekId);
  if (!week) return { status: "error", message: "Semana de nómina no encontrada." };
  if (week.status === "closed") {
    return { status: "error", message: "La semana de nómina está cerrada." };
  }

  const parameter = await resolveApprovedPayrollParameter(
    week.period_start,
    week.period_end,
  );
  if (!parameter) {
    return {
      status: "error",
      message: "No existe una versión aprobada de parámetros que cubra todo el periodo. Créala y apruébala antes de calcular.",
    };
  }

  const supabase = await createClient();
  const [dayEntries, employees, allAdjustments] = await Promise.all([
    getPayrollDayEntries(payrollWeekId),
    listEmployeeHr(),
    getPayrollAdjustments(payrollWeekId),
  ]);

  const eligibleEmployees = employees.filter((employee) =>
    employeeEligible(employee, week.period_start, week.period_end),
  );
  const termsByEmployee = await listEmployeeTerms(
    eligibleEmployees.map((employee) => employee.id),
  );
  const entriesByEmployee = new Map<string, typeof dayEntries>();
  for (const entry of dayEntries) {
    const list = entriesByEmployee.get(entry.employee_hr_id) ?? [];
    list.push(entry);
    entriesByEmployee.set(entry.employee_hr_id, list);
  }

  const results: CalculationResultForPublication[] = [];
  const inputFingerprints: string[] = [];

  for (const employee of eligibleEmployees) {
    const employeeDays = entriesByEmployee.get(employee.id) ?? [];
    const approvedAdjustments = allAdjustments.filter(
      (adjustment) =>
        adjustment.employee_hr_id === employee.id && adjustment.status === "approved",
    );
    const effectiveTerms = resolveEffectiveEmployeeTerms({
      employee,
      terms: termsByEmployee.get(employee.id) ?? [],
      periodStart: week.period_start,
      periodEnd: week.period_end,
    });
    const input: PayrollCalculationInput = {
      payrollWeekId,
      periodStart: week.period_start,
      periodEnd: week.period_end,
      engineVersion: ENGINE_VERSION,
      parameterVersion: parameter.version,
      parameterVersionId: parameter.id,
      parameterChecksum: parameter.checksum,
      sourceInputVersion: week.source_input_version,
      employee: {
        employeeHrId: employee.id,
        employeeCode: employee.employee_code,
        employmentStatus: employee.employment_status,
        weeklySalary: effectiveTerms.weeklySalary,
        hireDate: employee.hire_date,
        terminationDate: employee.termination_date,
        shiftHoursPerDay: effectiveTerms.shiftHoursPerDay,
        fixedRestDay: effectiveTerms.fixedRestDay,
        effectiveTerm: {
          status: effectiveTerms.status,
          termId: effectiveTerms.termId,
          effectiveFrom: effectiveTerms.effectiveFrom,
          effectiveTo: effectiveTerms.effectiveTo,
          salaryBasis: effectiveTerms.salaryBasis,
          applicableTermIds: effectiveTerms.applicableTermIds,
        },
      },
      days: employeeDays.map((day) => ({
        workDate: day.work_date,
        status: day.day_status,
        scheduledHours: day.scheduled_hours.toFixed(2),
        workedHours: day.worked_hours.toFixed(2),
        overtimeDoubleHours: day.ot_double_hours.toFixed(2),
        overtimeTripleHours: day.ot_triple_hours.toFixed(2),
        bonusAmount: day.bonus_amount.toFixed(2),
        warnings: day.notes ? [day.notes] : [],
      })),
      approvedAdjustments: approvedAdjustments.map((adjustment) => ({
        id: adjustment.id,
        conceptCode: adjustment.concept_code,
        description: adjustment.description,
        amount: adjustment.amount.toFixed(2),
        direction: adjustment.direction,
        documentedReason: adjustment.reason,
      })),
      parameters: {
        version: parameter.version,
        versionId: parameter.id,
        checksum: parameter.checksum,
        currency: parameter.currency,
        roundingScale: parameter.rounding_scale,
        roundingMode: parameter.rounding_mode,
        configuration: parameter.configuration as PayrollCalculationInput["parameters"]["configuration"],
      },
    };

    const validation = validatePayrollWeek(input);
    validation.blockers.push(...effectiveTerms.blockers);
    validation.warnings.push(...effectiveTerms.warnings);
    const result = calculateWeeklyPayroll(input);
    results.push({ input, result, validation });
    inputFingerprints.push(result.inputHash);
  }

  if (results.length === 0) {
    return {
      status: "error",
      message: "No hay empleados elegibles para el periodo. Sincroniza asistencia o corrige el roster.",
    };
  }

  const blockerCount = results.reduce(
    (count, item) => count + item.result.blockers.length + item.validation.blockers.length,
    0,
  );
  const aggregateInputHash = hashInputs({
    week_id: payrollWeekId,
    source_input_version: week.source_input_version,
    parameter_id: parameter.id,
    parameter_checksum: parameter.checksum,
    employee_hashes: inputFingerprints.sort(),
  });

  const { data: currentRevision } = await supabase
    .from("payroll_week_revisions")
    .select("status, blocker_count, input_hash, source_input_version, parameter_version_id")
    .eq("payroll_week_id", payrollWeekId)
    .eq("calculation_revision", week.calculation_revision)
    .maybeSingle();
  if (
    currentRevision &&
    (currentRevision.status === "draft" || currentRevision.status === "approved") &&
    currentRevision.input_hash === aggregateInputHash &&
    currentRevision.source_input_version === week.source_input_version &&
    currentRevision.parameter_version_id === parameter.id
  ) {
    revalidatePath(`/admin/payroll/weeks/${payrollWeekId}`);
    revalidatePath("/admin/payroll/weeks");
    return {
      status: currentRevision.blocker_count > 0 ? "error" : "success",
      message:
        currentRevision.blocker_count > 0
          ? `La revisión actual ya contiene ${currentRevision.blocker_count} bloqueador(es). Resuélvelos antes de aprobar.`
          : "La revisión actual ya corresponde a estos datos. No se creó una revisión duplicada.",
    };
  }

  const revision = week.calculation_revision + 1;
  const publication = buildCalculationPublication({
    payrollWeekId,
    calculationRevision: revision,
    expectedInputVersion: week.source_input_version,
    parameterVersionId: parameter.id,
    parameterChecksum: parameter.checksum,
    calculationEngineVersion: ENGINE_VERSION,
    inputHash: aggregateInputHash,
    results,
  });

  // Publication is one database transaction. The RPC validates the source
  // version, line arithmetic and parameter identity before making the draft
  // revision visible to the rest of the application.
  const admin = createAdminClient();
  const { data: publicationResult, error: publicationError } = await admin.rpc(
    "publish_payroll_calculation",
    {
      p_actor_id: state.profile.id,
      p_week_id: payrollWeekId,
      p_expected_revision: revision,
      p_expected_input_version: week.source_input_version,
      p_parameter_version_id: parameter.id,
      p_parameter_checksum: parameter.checksum,
      p_engine_version: ENGINE_VERSION,
      p_input_hash: aggregateInputHash,
      p_gross_total: publication.gross_total,
      p_deductions_total: publication.deductions_total,
      p_net_total: publication.net_total,
      p_employee_count: publication.employee_count,
      p_blocker_count: publication.blocker_count,
      p_blockers: publication.blockers,
      p_warnings: publication.warnings,
      p_reconciliation: publication.reconciliation,
      p_input_summary: publication.input_summary,
      p_lines: publication.lines,
      p_request_key: `calculate:${payrollWeekId}:${revision}:${week.source_input_version}:${aggregateInputHash}`,
    },
  );
  if (publicationError || !publicationResult) {
    return {
      status: "error",
      message: errorMessage(
        publicationError,
        "No se pudo publicar atómicamente la revisión de nómina. No se guardaron líneas parciales.",
      ),
    };
  }

  revalidatePath(`/admin/payroll/weeks/${payrollWeekId}`);
  revalidatePath("/admin/payroll/weeks");

  return {
    status: blockerCount > 0 ? "error" : "success",
    message: blockerCount > 0
      ? `Cálculo guardado con ${blockerCount} bloqueador(es). Revisa los días no resueltos antes de aprobar.`
      : "Nómina calculada correctamente. Revisa el desglose antes de aprobar.",
  };
}

export async function approvePayrollWeekAction(
  payrollWeekId: string,
): Promise<PayrollWeekActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para aprobar nómina." };
  }

  const week = await getPayrollWeek(payrollWeekId);
  if (!week) return { status: "error", message: "Semana de nómina no encontrada." };
  if (week.status === "closed") return { status: "error", message: "La semana de nómina está cerrada." };
  if (week.status !== "reconciling" && week.status !== "ready_for_approval") {
    return { status: "error", message: "La semana debe estar en reconciliación para aprobar." };
  }
  if (week.stale_at) {
    return { status: "error", message: "La revisión está obsoleta. Vuelve a calcular después de revisar los cambios." };
  }

  const supabase = await createClient();
  const { data: unresolvedDays } = await supabase
    .from("payroll_day_entries")
    .select("id, work_date, employee_hr_id, day_status")
    .eq("payroll_week_id", payrollWeekId)
    .in("day_status", Array.from(unresolvedStatuses) as PayrollDayStatus[]);
  if (unresolvedDays && unresolvedDays.length > 0) {
    return {
      status: "error",
      message: `Hay ${unresolvedDays.length} día(s) sin resolver. La aprobación está bloqueada hasta resolverlos.`,
    };
  }

  const { data: pendingAdjustments } = await supabase
    .from("payroll_adjustments")
    .select("id")
    .eq("payroll_week_id", payrollWeekId)
    .eq("status", "pending");
  if (pendingAdjustments && pendingAdjustments.length > 0) {
    return { status: "error", message: `Hay ${pendingAdjustments.length} ajuste(s) pendiente(s) de aprobación.` };
  }

  const { data: revision } = await supabase
    .from("payroll_week_revisions")
    .select("*")
    .eq("payroll_week_id", payrollWeekId)
    .eq("calculation_revision", week.calculation_revision)
    .maybeSingle();
  if (!revision) {
    return { status: "error", message: "No existe una revisión completa para aprobar." };
  }
  if (revision.blocker_count > 0 || revision.status === "draft" && revision.blocker_count > 0) {
    return { status: "error", message: "La revisión contiene bloqueadores y no puede aprobarse." };
  }
  if (revision.source_input_version !== week.source_input_version) {
    return { status: "error", message: "La revisión no corresponde a la versión actual de entradas. Recalcula la semana." };
  }
  if (revision.parameter_version_id === null) {
    return { status: "error", message: "La revisión no tiene parámetros aprobados." };
  }

  const { data: lines } = await supabase
    .from("payroll_lines")
    .select("id, validation_status")
    .eq("payroll_week_id", payrollWeekId)
    .eq("calculation_revision", week.calculation_revision);
  if (!lines || lines.length === 0) {
    return { status: "error", message: "La revisión no contiene líneas de nómina." };
  }
  if (lines.length !== revision.employee_count || lines.some((line) => line.validation_status !== "valid")) {
    return { status: "error", message: "La revisión no pasó la validación de líneas. Recalcula la semana." };
  }

  const { data: approvalResult, error: approvalError } = await supabase.rpc(
    "approve_payroll_calculation",
    {
      p_week_id: payrollWeekId,
      p_expected_revision: revision.calculation_revision,
      p_expected_input_version: week.source_input_version,
      p_request_key: `approve:${payrollWeekId}:${revision.calculation_revision}:${week.source_input_version}`,
    },
  );
  if (approvalError || !approvalResult) {
    return {
      status: "error",
      message: errorMessage(
        approvalError,
        "No se pudo aprobar la revisión. La asistencia o los ajustes pudieron cambiar.",
      ),
    };
  }

  revalidatePath(`/admin/payroll/weeks/${payrollWeekId}`);
  revalidatePath("/admin/payroll/weeks");
  return { status: "success", message: "Nómina aprobada." };
}

export async function closePayrollWeekAction(
  payrollWeekId: string,
): Promise<PayrollWeekActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (state.profile.role !== "admin") {
    return { status: "error", message: "Solo administradores pueden cerrar la nómina." };
  }
  const week = await getPayrollWeek(payrollWeekId);
  if (!week) return { status: "error", message: "Semana de nómina no encontrada." };
  if (week.status === "closed") {
    return { status: "success", message: "La nómina ya está cerrada." };
  }
  if (week.status !== "ready_for_approval") {
    return { status: "error", message: "La semana debe estar aprobada para cerrar." };
  }
  if (week.stale_at) {
    return { status: "error", message: "La revisión está obsoleta y no puede cerrarse." };
  }

  const supabase = await createClient();
  if (!week.parameter_version_id) {
    return {
      status: "error",
      message: "La semana no tiene un conjunto de reglas aprobado y no puede cerrarse.",
    };
  }
  const { data: parameter, error: parameterError } = await supabase
    .from("payroll_parameter_versions")
    .select("configuration")
    .eq("id", week.parameter_version_id)
    .maybeSingle();
  if (parameterError) {
    return { status: "error", message: "No se pudo verificar el conjunto de reglas aprobado." };
  }
  const configuration = parameter?.configuration;
  if (
    configuration &&
    typeof configuration === "object" &&
    !Array.isArray(configuration) &&
    "provisional" in configuration &&
    configuration.provisional
  ) {
    return {
      status: "error",
      message:
        "El conjunto de reglas es provisional. Valida y actualiza los parámetros antes de cerrar la nómina.",
    };
  }

  const requestKey = `close:${payrollWeekId}:${week.calculation_revision}:${week.source_input_version}`;
  const { data: closeResult, error } = await supabase.rpc("close_payroll_week", {
    p_week_id: payrollWeekId,
    p_expected_revision: week.calculation_revision,
    p_expected_input_version: week.source_input_version,
    p_request_key: requestKey,
  });
  if (error) {
    return { status: "error", message: errorMessage(error, "No se pudo cerrar la nómina.") };
  }
  const result = (closeResult ?? {}) as Record<string, unknown>;
  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_week.closed",
    entityTable: "payroll_weeks",
    entityId: payrollWeekId,
    after: { result: result.result, snapshot_id: result.snapshot_id } as Json,
  });
  revalidatePath(`/admin/payroll/weeks/${payrollWeekId}`);
  revalidatePath("/admin/payroll/weeks");
  return { status: "success", message: "Nómina cerrada correctamente." };
}

export async function reopenPayrollWeekAction(
  payrollWeekId: string,
  reason: string,
): Promise<PayrollWeekActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (state.profile.role !== "admin") {
    return { status: "error", message: "Solo administradores pueden reabrir la nómina." };
  }
  if (reason.trim().length < 10) {
    return { status: "error", message: "El motivo debe tener al menos 10 caracteres." };
  }
  const week = await getPayrollWeek(payrollWeekId);
  if (!week) return { status: "error", message: "Semana de nómina no encontrada." };
  if (week.status !== "closed") {
    if (week.reopened_at && week.reopen_reason === reason.trim()) {
      return { status: "success", message: "La nómina ya fue reabierta con ese motivo." };
    }
    return { status: "error", message: "Solo se puede reabrir una nómina cerrada." };
  }

  const supabase = await createClient();
  const reasonHash = createHash("sha256").update(reason.trim()).digest("hex");
  const { error } = await supabase.rpc("reopen_payroll_week", {
    p_week_id: payrollWeekId,
    p_expected_revision: week.calculation_revision,
    p_reason: reason.trim(),
    p_request_key: `reopen:${payrollWeekId}:${week.calculation_revision}:${reasonHash}`,
  });
  if (error) {
    return { status: "error", message: errorMessage(error, "No se pudo reabrir la nómina.") };
  }
  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_week.reopened",
    entityTable: "payroll_weeks",
    entityId: payrollWeekId,
    after: { reason: reason.trim() },
  });
  revalidatePath(`/admin/payroll/weeks/${payrollWeekId}`);
  revalidatePath("/admin/payroll/weeks");
  return { status: "success", message: "Nómina reabierta. Se requiere una nueva revisión antes de volver a cerrar." };
}
