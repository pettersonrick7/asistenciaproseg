import type { BadgeTone } from "@/components/ui/badge";
import type { AppRole } from "@/types/database";

const ACTION_LABELS: Record<string, string> = {
  approved: "Aprobación",
  bound: "Vinculación",
  calculated: "Cálculo",
  closed: "Cierre",
  created: "Creación",
  deleted: "Eliminación",
  ended: "Finalización",
  imported: "Importación",
  in: "Entrada",
  manual_override: "Ajuste manual",
  onboarded: "Alta de empleado",
  out: "Salida",
  password_reset: "Restablecimiento de contraseña",
  rejected: "Rechazo",
  requested: "Solicitud",
  resolved: "Resolución",
  reopened: "Reapertura",
  revoked: "Revocación",
  role_changed: "Cambio de rol",
  synced: "Sincronización",
  term_created: "Alta de condición",
  updated: "Actualización",
  voided: "Anulación",
};

const ACTION_TONES: Record<string, BadgeTone> = {
  approved: "success",
  bound: "info",
  calculated: "info",
  closed: "neutral",
  created: "success",
  deleted: "error",
  ended: "neutral",
  imported: "success",
  in: "neutral",
  manual_override: "warning",
  onboarded: "success",
  out: "neutral",
  password_reset: "warning",
  rejected: "error",
  requested: "warning",
  resolved: "success",
  reopened: "warning",
  revoked: "warning",
  role_changed: "warning",
  synced: "info",
  term_created: "success",
  updated: "info",
  voided: "error",
};

const ENTITY_LABELS: Record<string, string> = {
  absence_cases: "Ausencias",
  attendance_adjustments: "Correcciones de asistencia",
  attendance_events: "Eventos de asistencia",
  daily_supervisor_reviews: "Revisiones de supervisores",
  devices: "Dispositivos",
  employee_hr: "Expedientes de personal",
  employee_hr_terms: "Condiciones laborales",
  employee_sites: "Asignaciones de estación",
  holidays: "Días festivos",
  job_positions: "Puestos",
  payroll_adjustments: "Ajustes de nómina",
  payroll_day_entries: "Entradas por día",
  payroll_lines: "Cálculos de nómina",
  payroll_parameter_versions: "Parámetros de nómina",
  payroll_weeks: "Periodos de nómina",
  profiles: "Usuarios del sistema",
  schedule_exceptions: "Excepciones de horario",
  schedules: "Horarios",
  supervisor_assignments: "Asignaciones de supervisión",
  work_sites: "Estaciones de trabajo",
};

const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  rh: "Recursos Humanos",
  supervisor: "Supervisor",
  employee: "Empleado",
};

export function auditActionLabel(action: string): string {
  const operation = action.split(".").at(-1) ?? action;
  return ACTION_LABELS[operation] ?? operation.replaceAll("_", " ");
}

export function auditActionTone(action: string): BadgeTone {
  const operation = action.split(".").at(-1) ?? action;
  return ACTION_TONES[operation] ?? "neutral";
}

export function auditEntityLabel(entity: string): string {
  return ENTITY_LABELS[entity] ?? entity.replaceAll("_", " ");
}

export function auditRoleLabel(role: AppRole): string {
  return ROLE_LABELS[role];
}
