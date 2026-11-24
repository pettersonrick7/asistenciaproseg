import type { EmployeeHrTerm } from "@/types/database";

export type PayrollTermBlocker = {
  code: string;
  message: string;
};

export type EffectiveEmployeeTerms = {
  status: "resolved" | "missing" | "ambiguous" | "unsupported_basis";
  termId: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  weeklySalary: string;
  salaryBasis: "weekly" | "daily" | "hourly";
  shiftHoursPerDay: string;
  fixedRestDay: number | null;
  positionId: string | null;
  jobTitle: string | null;
  blockers: PayrollTermBlocker[];
  warnings: PayrollTermBlocker[];
  applicableTermIds: string[];
};

type CurrentEmployeeTerms = {
  weekly_salary: number;
  shift_hours_per_day: number;
  fixed_rest_day: number | null;
  position_id: string | null;
  job_title: string | null;
};

function comparableTerm(term: EmployeeHrTerm): string {
  return [
    term.weekly_salary.toFixed(2),
    term.salary_basis,
    term.shift_hours_per_day.toFixed(2),
    term.fixed_rest_day ?? "",
    term.position_id ?? "",
    term.job_title ?? "",
  ].join("|");
}

export function resolveEffectiveEmployeeTerms(input: {
  employee: CurrentEmployeeTerms;
  terms: EmployeeHrTerm[];
  periodStart: string;
  periodEnd: string;
}): EffectiveEmployeeTerms {
  const applicable = input.terms
    .filter(
      (term) =>
        term.effective_from <= input.periodEnd &&
        (term.effective_to === null || term.effective_to >= input.periodStart),
    )
    .sort((a, b) => a.effective_from.localeCompare(b.effective_from));

  const blockers: PayrollTermBlocker[] = [];
  const warnings: PayrollTermBlocker[] = [];

  if (applicable.length === 0) {
    blockers.push({
      code: "MISSING_EFFECTIVE_TERM",
      message:
        "No existe una condición laboral con vigencia que cubra todo el periodo. Registra una vigencia antes de calcular.",
    });
    warnings.push({
      code: "LEGACY_EMPLOYEE_TERMS",
      message:
        "Se muestran los valores actuales del expediente solo como referencia; no son una vigencia laboral aprobable.",
    });
    return {
      status: "missing",
      termId: null,
      effectiveFrom: null,
      effectiveTo: null,
      weeklySalary: input.employee.weekly_salary.toFixed(2),
      salaryBasis: "weekly",
      shiftHoursPerDay: input.employee.shift_hours_per_day.toFixed(2),
      fixedRestDay: input.employee.fixed_rest_day,
      positionId: input.employee.position_id,
      jobTitle: input.employee.job_title,
      blockers,
      warnings,
      applicableTermIds: [],
    };
  }

  const distinctTerms = new Set(applicable.map(comparableTerm));
  const coverageStart = applicable[0]?.effective_from ?? input.periodStart;
  const coverageEnd =
    applicable[applicable.length - 1]?.effective_to ?? input.periodEnd;
  if (coverageStart > input.periodStart || (coverageEnd !== null && coverageEnd < input.periodEnd)) {
    blockers.push({
      code: "TERM_DOES_NOT_COVER_PERIOD",
      message:
        "La condición laboral vigente no cubre todo el periodo de nómina. Se requiere una regla de prorrateo aprobada antes de calcular.",
    });
  }
  if (distinctTerms.size > 1) {
    blockers.push({
      code: "MID_PERIOD_TERM_CHANGE",
      message:
        "Hay más de una condición laboral aplicable dentro del periodo. Se requiere una regla de prorrateo aprobada antes de calcular.",
    });
  }

  const selected = applicable[0];
  const salaryBasis =
    selected.salary_basis === "weekly" ||
    selected.salary_basis === "daily" ||
    selected.salary_basis === "hourly"
      ? selected.salary_basis
      : "weekly";
  if (salaryBasis !== "weekly") {
    blockers.push({
      code: "UNSUPPORTED_SALARY_BASIS",
      message: `La base salarial '${selected.salary_basis}' todavía no tiene una regla de cálculo aprobada.`,
    });
  }
  if (selected.weekly_salary <= 0) {
    blockers.push({
      code: "ZERO_SALARY",
      message: "La condición laboral vigente tiene un salario semanal de cero.",
    });
  }

  return {
    status:
      distinctTerms.size > 1
        ? "ambiguous"
        : salaryBasis === "weekly"
          ? "resolved"
          : "unsupported_basis",
    termId: selected.id,
    effectiveFrom: selected.effective_from,
    effectiveTo: selected.effective_to,
    weeklySalary: selected.weekly_salary.toFixed(2),
    salaryBasis,
    shiftHoursPerDay: selected.shift_hours_per_day.toFixed(2),
    fixedRestDay: selected.fixed_rest_day,
    positionId: selected.position_id,
    jobTitle: selected.job_title,
    blockers,
    warnings,
    applicableTermIds: applicable.map((term) => term.id),
  };
}
