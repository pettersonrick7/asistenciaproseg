// Pure calculation engine types - no external dependencies

export interface PayrollConceptResult {
  conceptCode: string;
  description: string;
  quantity: string;
  rate: string;
  amount: string;
  sourceType: string;
  sourceId: string | null;
  documentedReason?: string | null;
}

export interface PayrollWarning {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
}

export interface PayrollBlocker {
  code: string;
  message: string;
  field?: string;
}

export interface PayrollCalculationInput {
  payrollWeekId: string;
  periodStart: string;
  periodEnd: string;
  engineVersion: string;
  parameterVersion: number;
  parameterVersionId?: string | null;
  parameterChecksum?: string | null;
  sourceInputVersion?: number;
  employee: {
    employeeHrId: string;
    employeeCode: string;
    employmentStatus: "active" | "inactive" | "terminated";
    weeklySalary: string;
    hireDate: string;
    terminationDate: string | null;
    shiftHoursPerDay: string;
    fixedRestDay: number | null;
    effectiveTerm?: {
      status: "resolved" | "missing" | "ambiguous" | "unsupported_basis";
      termId: string | null;
      effectiveFrom: string | null;
      effectiveTo: string | null;
      salaryBasis: "weekly" | "daily" | "hourly";
      applicableTermIds: string[];
    };
  };
  days: PayrollDayInput[];
  approvedAdjustments: PayrollAdjustmentInput[];
  parameters: PayrollParameterSnapshot;
}

export interface PayrollDayInput {
  workDate: string;
  status: string;
  scheduledHours: string;
  workedHours: string;
  overtimeDoubleHours: string;
  overtimeTripleHours: string;
  bonusAmount: string;
  warnings: string[];
}

export interface PayrollAdjustmentInput {
  id: string;
  conceptCode: string;
  description: string;
  amount: string;
  direction: "earning" | "deduction";
  documentedReason?: string | null;
}

export interface PayrollRuleConfiguration {
  ruleSet: string;
  provisional?: boolean;
  salaryBasis?: "weekly" | "daily" | "hourly";
  dailyDivisor?: number;
  absenceDeductionDivisor?: number;
  overtimeDoubleMultiplier?: number;
  overtimeTripleMultiplier?: number;
  restDayPremiumDivisor?: number;
  holidayPremiumDivisor?: number;
  roundingPoint?: "line" | "concept" | "final";
  [key: string]: unknown;
}

export interface PayrollParameterSnapshot {
  version: number;
  versionId?: string | null;
  checksum?: string | null;
  currency: string;
  roundingScale: number;
  roundingMode: string;
  configuration?: PayrollRuleConfiguration;
  [key: string]: unknown;
}

export interface PayrollCalculationResult {
  employeeHrId: string;
  currency: string;
  earnings: PayrollConceptResult[];
  deductions: PayrollConceptResult[];
  grossTotal: string;
  deductionsTotal: string;
  netTotal: string;
  warnings: PayrollWarning[];
  blockers: PayrollBlocker[];
  inputHash: string;
  engineVersion: string;
  parameterVersion: number;
  parameterVersionId?: string | null;
  parameterChecksum?: string | null;
}