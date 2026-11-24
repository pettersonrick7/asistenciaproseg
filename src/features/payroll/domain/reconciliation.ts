import { money, subtract, compare } from "./money";

export interface ReconciliationItem {
  employeeHrId: string;
  conceptCode: string;
  calculatedAmount: string;
  expectedAmount: string;
  variance: string;
  status: "match" | "variance" | "missing_calculated" | "missing_expected";
}

export interface ReconciliationResult {
  items: ReconciliationItem[];
  totalVariance: string;
  hasVariances: boolean;
  matchCount: number;
  varianceCount: number;
}

export function reconcilePayroll(
  calculated: { employeeHrId: string; conceptCode: string; amount: string }[],
  expected: { employeeHrId: string; conceptCode: string; amount: string }[],
): ReconciliationResult {
  const items: ReconciliationItem[] = [];
  const calculatedMap = new Map<string, string>();
  const expectedMap = new Map<string, string>();

  for (const c of calculated) {
    calculatedMap.set(`${c.employeeHrId}:${c.conceptCode}`, c.amount);
  }

  for (const e of expected) {
    expectedMap.set(`${e.employeeHrId}:${e.conceptCode}`, e.amount);
  }

  // All unique keys
  const allKeys = new Set([...calculatedMap.keys(), ...expectedMap.keys()]);

  let totalVariance = "0.00";
  let matchCount = 0;
  let varianceCount = 0;

  for (const key of allKeys) {
    const [employeeHrId, conceptCode] = key.split(":");
    const calcAmount = calculatedMap.get(key);
    const expAmount = expectedMap.get(key);

    if (calcAmount !== undefined && expAmount !== undefined) {
      const variance = subtract(calcAmount, expAmount);
      const isMatch = compare(variance, "0.00") === 0;

      items.push({
        employeeHrId,
        conceptCode,
        calculatedAmount: calcAmount,
        expectedAmount: expAmount,
        variance,
        status: isMatch ? "match" : "variance",
      });

      if (isMatch) {
        matchCount++;
      } else {
        varianceCount++;
        totalVariance = money(totalVariance).plus(money(variance).abs()).toFixed(2);
      }
    } else if (calcAmount !== undefined) {
      items.push({
        employeeHrId,
        conceptCode,
        calculatedAmount: calcAmount,
        expectedAmount: "0.00",
        variance: calcAmount,
        status: "missing_expected",
      });
      varianceCount++;
      totalVariance = money(totalVariance).plus(money(calcAmount).abs()).toFixed(2);
    } else {
      items.push({
        employeeHrId,
        conceptCode,
        calculatedAmount: "0.00",
        expectedAmount: expAmount!,
        variance: `-${expAmount!}`,
        status: "missing_calculated",
      });
      varianceCount++;
      totalVariance = money(totalVariance).plus(money(expAmount!).abs()).toFixed(2);
    }
  }

  return {
    items,
    totalVariance,
    hasVariances: varianceCount > 0,
    matchCount,
    varianceCount,
  };
}