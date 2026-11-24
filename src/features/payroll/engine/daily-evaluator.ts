import type { PayrollDayInput, PayrollRuleConfiguration } from "./types";
import { Decimal, money, roundMoney } from "../domain/money";

export interface DailyEvaluationResult {
  baseSalaryPortion: string;
  absenceDeduction: string;
  restDayPay: string;
  holidayPay: string;
  overtimeDoublePay: string;
  overtimeTriplePay: string;
  bonusPay: string;
  warnings: string[];
  blockers: string[];
}

function requiredNumber(
  configuration: PayrollRuleConfiguration,
  key: keyof PayrollRuleConfiguration,
  blockers: string[],
): number | null {
  const value = configuration[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    blockers.push(`MISSING_RULE_CONFIG:${String(key)}`);
    return null;
  }
  return value;
}

export function evaluatePayrollDay(
  day: PayrollDayInput,
  weeklySalary: string,
  shiftHoursPerDay: string,
  configuration: PayrollRuleConfiguration = { ruleSet: "default-provisional" },
  roundingScale: number = 2,
  roundingMode: string = "ROUND_HALF_UP",
): DailyEvaluationResult {
  const warnings: string[] = [];
  const blockers: string[] = [];

  const weekly = new Decimal(weeklySalary);
  const shiftHours = new Decimal(shiftHoursPerDay);
  if (shiftHours.isZero()) {
    blockers.push("MISSING_RULE_CONFIG:shiftHoursPerDay");
  }

  const dailyDivisor = configuration.dailyDivisor;
  const restPremiumDivisor = configuration.restDayPremiumDivisor;
  const holidayPremiumDivisor = configuration.holidayPremiumDivisor;

  const hasDailyDivisor =
    typeof dailyDivisor === "number" && Number.isFinite(dailyDivisor) && dailyDivisor > 0;
  const dailyRate = hasDailyDivisor ? weekly.div(dailyDivisor as number) : new Decimal(0);
  const hourlyRate = shiftHours.isZero() ? new Decimal(0) : dailyRate.div(shiftHours);

  let restDayPay = new Decimal(0);
  let holidayPay = new Decimal(0);
  let overtimeDoublePay = new Decimal(0);
  let overtimeTriplePay = new Decimal(0);
  const bonusPay = day.bonusAmount || "0.00";

  switch (day.status) {
    case "worked":
      break;
    case "rest_day":
      break;
    case "worked_on_rest_day":
      if (!hasDailyDivisor) blockers.push("MISSING_RULE_CONFIG:dailyDivisor");
      else if (
        typeof restPremiumDivisor !== "number" ||
        !Number.isFinite(restPremiumDivisor) ||
        restPremiumDivisor <= 0
      ) {
        blockers.push("MISSING_RULE_CONFIG:restDayPremiumDivisor");
      } else {
        restDayPay = dailyRate.div(restPremiumDivisor);
      }
      warnings.push("Trabajo en día de descanso - prima aplicada.");
      break;
    case "holiday_not_worked":
      // D2: no extra pay; weekly salary already covers the holiday.
      break;
    case "holiday_worked":
      if (!hasDailyDivisor) blockers.push("MISSING_RULE_CONFIG:dailyDivisor");
      else if (
        typeof holidayPremiumDivisor !== "number" ||
        !Number.isFinite(holidayPremiumDivisor) ||
        holidayPremiumDivisor <= 0
      ) {
        blockers.push("MISSING_RULE_CONFIG:holidayPremiumDivisor");
      } else {
        holidayPay = dailyRate.div(holidayPremiumDivisor);
      }
      warnings.push("Trabajo en día feriado - prima aplicada.");
      break;
    case "justified_absence":
      warnings.push("Ausencia justificada - sin deducción.");
      break;
    case "unjustified_absence":
      warnings.push("Ausencia injustificada - deducción calculada en el resumen semanal.");
      break;
    case "incomplete_attendance":
      blockers.push("Registro de asistencia incompleto.");
      break;
    case "pending_capture":
      blockers.push("Pendiente de revisión del supervisor.");
      break;
    case "manual_review":
      blockers.push("Requiere revisión manual.");
      break;
    default:
      blockers.push(`Estado de día no reconocido: ${day.status}`);
  }

  const otDouble = money(day.overtimeDoubleHours || "0");
  const otTriple = money(day.overtimeTripleHours || "0");
  if (otDouble.greaterThan(0)) {
    const multiplier = requiredNumber(configuration, "overtimeDoubleMultiplier", blockers);
    if (multiplier !== null) {
      overtimeDoublePay = otDouble.times(hourlyRate).times(multiplier);
      warnings.push("Horas extra dobles calculadas.");
    }
  }
  if (otTriple.greaterThan(0)) {
    const multiplier = requiredNumber(configuration, "overtimeTripleMultiplier", blockers);
    if (multiplier !== null) {
      overtimeTriplePay = otTriple.times(hourlyRate).times(multiplier);
      warnings.push("Horas extra triples calculadas.");
    }
  }

  return {
    baseSalaryPortion: "0.00",
    absenceDeduction: "0.00",
    restDayPay: roundMoney(restDayPay, roundingScale, roundingMode),
    holidayPay: roundMoney(holidayPay, roundingScale, roundingMode),
    overtimeDoublePay: roundMoney(overtimeDoublePay, roundingScale, roundingMode),
    overtimeTriplePay: roundMoney(overtimeTriplePay, roundingScale, roundingMode),
    bonusPay,
    warnings,
    blockers,
  };
}
