import { add, compare, subtract } from "@/features/payroll/domain/money";

export type PayrollLineForReconciliation = {
  id: string;
  employee_hr_id: string;
  gross_total: number;
  deductions_total: number;
  net_total: number;
};

export type PayrollLineItemForReconciliation = {
  payroll_line_id: string;
  concept_code: string;
  amount: number;
  metadata?: unknown;
};

export type PayrollRevisionForReconciliation = {
  gross_total: number;
  deductions_total: number;
  net_total: number;
};

export type PayrollReconciliationCheck = {
  scope: "line" | "revision";
  employeeHrId: string | null;
  label: string;
  calculatedAmount: string;
  expectedAmount: string;
  variance: string;
  status: "match" | "variance";
};

export type PayrollWorkspaceReconciliation = {
  checks: PayrollReconciliationCheck[];
  matchCount: number;
  varianceCount: number;
  totalVariance: string;
  hasVariances: boolean;
};

function amount(value: number): string {
  return value.toFixed(2);
}

export function reconcilePayrollWorkspace(input: {
  lines: PayrollLineForReconciliation[];
  lineItems: PayrollLineItemForReconciliation[];
  revision: PayrollRevisionForReconciliation;
}): PayrollWorkspaceReconciliation {
  const checks: PayrollReconciliationCheck[] = [];
  let totalVariance = "0.00";

  const addCheck = (
    scope: PayrollReconciliationCheck["scope"],
    employeeHrId: string | null,
    label: string,
    calculated: string,
    expected: string,
  ) => {
    const variance = subtract(calculated, expected);
    checks.push({
      scope,
      employeeHrId,
      label,
      calculatedAmount: calculated,
      expectedAmount: expected,
      variance,
      status: compare(variance, "0.00") === 0 ? "match" : "variance",
    });
    if (compare(variance, "0.00") !== 0) {
      totalVariance = add(totalVariance, Math.abs(Number(variance)).toFixed(2));
    }
  };

  const itemsByLine = new Map<string, PayrollLineItemForReconciliation[]>();
  for (const item of input.lineItems) {
    const items = itemsByLine.get(item.payroll_line_id) ?? [];
    items.push(item);
    itemsByLine.set(item.payroll_line_id, items);
  }

  let revisionGross = "0.00";
  let revisionDeductions = "0.00";
  let revisionNet = "0.00";

  for (const line of input.lines) {
    const items = itemsByLine.get(line.id) ?? [];
    const directionOf = (item: PayrollLineItemForReconciliation): "earning" | "deduction" => {
      const metadata =
        item.metadata && typeof item.metadata === "object"
          ? (item.metadata as Record<string, unknown>)
          : {};
      if (metadata.direction === "earning" || metadata.direction === "deduction") {
        return metadata.direction;
      }
      return item.concept_code.toUpperCase().includes("DEDUCT")
        ? "deduction"
        : "earning";
    };
    const earnings = items
      .filter((item) => directionOf(item) === "earning")
      .reduce((total, item) => add(total, amount(item.amount)), "0.00");
    const deductions = items
      .filter((item) => directionOf(item) === "deduction")
      .reduce((total, item) => add(total, amount(item.amount)), "0.00");
    const net = subtract(earnings, deductions);

    addCheck("line", line.employee_hr_id, "Percepciones", earnings, amount(line.gross_total));
    addCheck("line", line.employee_hr_id, "Deducciones", deductions, amount(line.deductions_total));
    addCheck("line", line.employee_hr_id, "Neto", net, amount(line.net_total));

    revisionGross = add(revisionGross, amount(line.gross_total));
    revisionDeductions = add(revisionDeductions, amount(line.deductions_total));
    revisionNet = add(revisionNet, amount(line.net_total));
  }

  addCheck("revision", null, "Percepciones totales", revisionGross, amount(input.revision.gross_total));
  addCheck("revision", null, "Deducciones totales", revisionDeductions, amount(input.revision.deductions_total));
  addCheck("revision", null, "Neto total", revisionNet, amount(input.revision.net_total));

  const varianceCount = checks.filter((check) => check.status === "variance").length;
  return {
    checks,
    matchCount: checks.length - varianceCount,
    varianceCount,
    totalVariance,
    hasVariances: varianceCount > 0,
  };
}
