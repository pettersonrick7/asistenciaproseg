import type { PayrollCalculationInput, PayrollCalculationResult } from "./types";

export interface ValidationResult {
  isValid: boolean;
  blockers: { code: string; message: string }[];
  warnings: { code: string; message: string }[];
}

export function validatePayrollWeek(input: PayrollCalculationInput): ValidationResult {
  const blockers: { code: string; message: string }[] = [];
  const warnings: { code: string; message: string }[] = [];

  // Check employee data
  if (!input.employee.employeeHrId) {
    blockers.push({ code: "MISSING_EMPLOYEE", message: "Empleado no especificado." });
  }

  if (!input.employee.weeklySalary || input.employee.weeklySalary === "0.00") {
    blockers.push({ code: "ZERO_SALARY", message: "Salario semanal es cero." });
  }

  if (!input.employee.hireDate) {
    blockers.push({ code: "MISSING_HIRE_DATE", message: "Fecha de contratación no especificada." });
  }

  if (input.employee.employmentStatus !== "active") {
    blockers.push({
      code: "EMPLOYEE_NOT_ACTIVE",
      message:
        "El estado laboral no es activo durante el periodo. Se requiere una regla de prorrateo o una corrección laboral aprobada.",
    });
  }

  if (
    input.employee.hireDate > input.periodStart &&
    input.employee.hireDate <= input.periodEnd
  ) {
    blockers.push({
      code: "MID_PERIOD_HIRE",
      message:
        "La fecha de ingreso cae dentro del periodo. Se requiere una regla de prorrateo aprobada.",
    });
  }

  if (
    input.employee.terminationDate &&
    input.employee.terminationDate >= input.periodStart &&
    input.employee.terminationDate < input.periodEnd
  ) {
    blockers.push({
      code: "MID_PERIOD_TERMINATION",
      message:
        "La fecha de baja cae dentro del periodo. Se requiere una regla de prorrateo aprobada.",
    });
  }

  // Check period
  if (!input.periodStart || !input.periodEnd) {
    blockers.push({ code: "MISSING_PERIOD", message: "Periodo no especificado." });
  }

  if (input.periodStart > input.periodEnd) {
    blockers.push({ code: "INVALID_PERIOD", message: "La fecha de inicio es posterior a la fecha de fin." });
  }

  // Check days
  if (input.days.length === 0) {
    blockers.push({ code: "NO_DAYS", message: "No hay días de nómina para evaluar." });
  }

  // Check for unresolved days
  const unresolvedStatuses = ["incomplete_attendance", "pending_capture", "manual_review"];
  for (const day of input.days) {
    if (unresolvedStatuses.includes(day.status)) {
      blockers.push({
        code: "UNRESOLVED_DAY",
        message: `${day.workDate}: Día no resuelto (${day.status}).`,
      });
    }
  }

  const term = input.employee.effectiveTerm;
  if (term) {
    if (term.status !== "resolved") {
      blockers.push({
        code: "INVALID_EFFECTIVE_TERM",
        message:
          term.status === "missing"
            ? "No existe una condición laboral vigente para el periodo."
            : term.status === "ambiguous"
              ? "El periodo cruza más de una condición laboral; falta una regla de prorrateo aprobada."
              : "La base salarial vigente no está soportada por una regla aprobada.",
      });
    }
    if (!term.termId) {
      blockers.push({
        code: "MISSING_EFFECTIVE_TERM",
        message: "La revisión no tiene una condición laboral vigente identificable.",
      });
    }
  }

  // Check parameter version
  if (!input.parameterVersion) {
    blockers.push({ code: "MISSING_PARAMETERS", message: "Versión de parámetros no especificada." });
  }
  if (input.parameterVersionId === null) {
    blockers.push({
      code: "MISSING_APPROVED_PARAMETERS",
      message: "La revisión no tiene una versión de parámetros aprobada.",
    });
  }
  if (input.parameters.configuration?.provisional) {
    warnings.push({
      code: "PROVISIONAL_PARAMETERS",
      message: "El conjunto de reglas es provisional y requiere validación del responsable de nómina.",
    });
  }

  return {
    isValid: blockers.length === 0,
    blockers,
    warnings,
  };
}

export function validateCalculationResult(result: PayrollCalculationResult): ValidationResult {
  const blockers: { code: string; message: string }[] = [];
  const warnings: { code: string; message: string }[] = [];

  if (result.blockers.length > 0) {
    for (const b of result.blockers) {
      blockers.push({ code: b.code, message: b.message });
    }
  }

  // Check for negative net pay
  if (parseFloat(result.netTotal) < 0) {
    warnings.push({ code: "NEGATIVE_NET", message: "El pago neto es negativo." });
  }

  // Check for empty earnings
  if (result.earnings.length === 0) {
    warnings.push({ code: "NO_EARNINGS", message: "Sin conceptos de ingresos." });
  }

  return {
    isValid: blockers.length === 0,
    blockers,
    warnings,
  };
}