import { describe, it, expect } from "vitest";

import { reconcilePayroll } from "@/features/payroll/domain/reconciliation";

describe("reconcilePayroll", () => {
  it("matches identical amounts", () => {
    const result = reconcilePayroll(
      [{ employeeHrId: "e1", conceptCode: "BASE", amount: "1000.00" }],
      [{ employeeHrId: "e1", conceptCode: "BASE", amount: "1000.00" }],
    );

    expect(result.hasVariances).toBe(false);
    expect(result.matchCount).toBe(1);
    expect(result.varianceCount).toBe(0);
    expect(result.totalVariance).toBe("0.00");
  });

  it("detects variance", () => {
    const result = reconcilePayroll(
      [{ employeeHrId: "e1", conceptCode: "BASE", amount: "1000.00" }],
      [{ employeeHrId: "e1", conceptCode: "BASE", amount: "950.00" }],
    );

    expect(result.hasVariances).toBe(true);
    expect(result.varianceCount).toBe(1);
    expect(result.items[0].status).toBe("variance");
    expect(result.items[0].variance).toBe("50.00");
  });

  it("detects missing expected", () => {
    const result = reconcilePayroll(
      [{ employeeHrId: "e1", conceptCode: "BASE", amount: "1000.00" }],
      [],
    );

    expect(result.hasVariances).toBe(true);
    expect(result.items[0].status).toBe("missing_expected");
  });

  it("detects missing calculated", () => {
    const result = reconcilePayroll(
      [],
      [{ employeeHrId: "e1", conceptCode: "BASE", amount: "1000.00" }],
    );

    expect(result.hasVariances).toBe(true);
    expect(result.items[0].status).toBe("missing_calculated");
  });

  it("handles multiple items", () => {
    const result = reconcilePayroll(
      [
        { employeeHrId: "e1", conceptCode: "BASE", amount: "1000.00" },
        { employeeHrId: "e1", conceptCode: "BONUS", amount: "200.00" },
      ],
      [
        { employeeHrId: "e1", conceptCode: "BASE", amount: "1000.00" },
        { employeeHrId: "e1", conceptCode: "BONUS", amount: "150.00" },
      ],
    );

    expect(result.matchCount).toBe(1);
    expect(result.varianceCount).toBe(1);
    expect(result.totalVariance).toBe("50.00");
  });
});