import type { PayrollConceptResult, PayrollCalculationInput } from "./types";
import { money, add, subtract, Decimal, roundMoney } from "../domain/money";
import { evaluatePayrollDay } from "./daily-evaluator";

export interface EarningsResult {
  concepts: PayrollConceptResult[];
  total: string;
  warnings: string[];
  blockers: string[];
}

export function calculateWeeklyEarnings(input: PayrollCalculationInput): EarningsResult {
  const concepts: PayrollConceptResult[] = [];
  const allWarnings: string[] = [];
  const allBlockers: string[] = [];

  let restDayPayTotal = "0.00";
  let holidayPayTotal = "0.00";
  let overtimeDoubleTotal = "0.00";
  let overtimeTripleTotal = "0.00";
  let bonusTotal = "0.00";

  const roundingScale = input.parameters.roundingScale;
  const roundingMode = input.parameters.roundingMode;

  // Evaluate each day
  for (const day of input.days) {
    const evalResult = evaluatePayrollDay(
      day,
      input.employee.weeklySalary,
      input.employee.shiftHoursPerDay,
      input.parameters.configuration ?? { ruleSet: "default-provisional" },
      roundingScale,
      roundingMode,
    );

    restDayPayTotal = add(restDayPayTotal, evalResult.restDayPay);
    holidayPayTotal = add(holidayPayTotal, evalResult.holidayPay);
    overtimeDoubleTotal = add(overtimeDoubleTotal, evalResult.overtimeDoublePay);
    overtimeTripleTotal = add(overtimeTripleTotal, evalResult.overtimeTriplePay);
    bonusTotal = add(bonusTotal, evalResult.bonusPay);

    allWarnings.push(...evalResult.warnings.map((w) => `${day.workDate}: ${w}`));
    allBlockers.push(...evalResult.blockers.map((b) => `${day.workDate}: ${b}`));
  }

  const baseSalaryTotal = input.employee.weeklySalary;

  // Absence deduction is one concept, calculated once and capped at the weekly salary.
  const absentDays = input.days.filter((day) => day.status === "unjustified_absence").length;
  let absenceDeductionTotal = "0.00";
  if (absentDays > 0) {
    const divisor = input.parameters.configuration?.absenceDeductionDivisor;
    if (typeof divisor !== "number" || !Number.isFinite(divisor) || divisor <= 0) {
      allBlockers.push("MISSING_RULE_CONFIG:absenceDeductionDivisor");
    } else {
      const weekly = new Decimal(input.employee.weeklySalary);
      const deduction = weekly.times(absentDays).div(divisor);
      const capped = deduction.greaterThan(weekly) ? weekly : deduction;
      absenceDeductionTotal = roundMoney(capped, roundingScale, roundingMode);
    }
  }

  // Add approved adjustments (earnings only)
  for (const adj of input.approvedAdjustments) {
    if (adj.direction === "earning") {
      concepts.push({
        conceptCode: adj.conceptCode,
        description: adj.description,
        quantity: "1",
        rate: adj.amount,
        amount: adj.amount,
        sourceType: "adjustment",
        sourceId: adj.id,
        documentedReason: adj.documentedReason ?? null,
      });
    }
  }

  // Build concept list
  if (money(baseSalaryTotal).greaterThan(0) || input.days.length > 0) {
    concepts.push({
      conceptCode: "BASE_SALARY",
      description: "Salario base semanal",
      quantity: "1",
      rate: baseSalaryTotal,
      amount: baseSalaryTotal,
      sourceType: "schedule",
      sourceId: null,
    });
  }

  if (money(restDayPayTotal).greaterThan(0)) {
    concepts.push({
      conceptCode: "REST_DAY_PAY",
      description: "Prima por trabajo en día de descanso",
      quantity: input.days.filter((d) => d.status === "worked_on_rest_day").length.toString(),
      rate: "0.00",
      amount: restDayPayTotal,
      sourceType: "schedule",
      sourceId: null,
    });
  }

  if (money(holidayPayTotal).greaterThan(0)) {
    concepts.push({
      conceptCode: "HOLIDAY_PAY",
      description: "Pago por día feriado trabajado",
      quantity: input.days.filter((d) => d.status === "holiday_worked").length.toString(),
      rate: "0.00",
      amount: holidayPayTotal,
      sourceType: "schedule",
      sourceId: null,
    });
  }

  if (money(overtimeDoubleTotal).greaterThan(0)) {
    concepts.push({
      conceptCode: "OT_DOUBLE",
      description: "Horas extra dobles",
      quantity: input.days.reduce((sum, d) => add(sum, d.overtimeDoubleHours), "0.00"),
      rate: "0.00",
      amount: overtimeDoubleTotal,
      sourceType: "attendance",
      sourceId: null,
    });
  }

  if (money(overtimeTripleTotal).greaterThan(0)) {
    concepts.push({
      conceptCode: "OT_TRIPLE",
      description: "Horas extra triples",
      quantity: input.days.reduce((sum, d) => add(sum, d.overtimeTripleHours), "0.00"),
      rate: "0.00",
      amount: overtimeTripleTotal,
      sourceType: "attendance",
      sourceId: null,
    });
  }

  if (money(bonusTotal).greaterThan(0)) {
    concepts.push({
      conceptCode: "BONUS",
      description: "Bonos y ajustes a favor",
      quantity: "1",
      rate: bonusTotal,
      amount: bonusTotal,
      sourceType: "adjustment",
      sourceId: null,
    });
  }

  // Calculate total earnings
  let earningsTotal = "0.00";
  for (const concept of concepts) {
    earningsTotal = add(earningsTotal, concept.amount);
  }

  const grossTotal = subtract(earningsTotal, absenceDeductionTotal);

  if (money(absenceDeductionTotal).greaterThan(0)) {
    concepts.push({
      conceptCode: "ABSENCE_DEDUCTION",
      description: "Deducción por ausencia injustificada",
      quantity: absentDays.toString(),
      rate: "0.00",
      amount: `-${absenceDeductionTotal}`,
      sourceType: "attendance",
      sourceId: null,
    });
  }

  return {
    concepts,
    total: grossTotal,
    warnings: allWarnings,
    blockers: allBlockers,
  };
}
