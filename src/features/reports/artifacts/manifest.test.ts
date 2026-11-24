import { describe, expect, it } from "vitest";

import { payrollArtifactScopeKey } from "@/features/reports/artifacts/manifest";

describe("payroll artifact manifest scope", () => {
  it("uses a stable scope for whole-payroll artifacts", () => {
    expect(payrollArtifactScopeKey("payroll-xlsx")).toBe("all");
    expect(payrollArtifactScopeKey("payroll-summary-pdf")).toBe("all");
  });

  it("uses the employee identity for an individual receipt", () => {
    expect(payrollArtifactScopeKey("receipt-pdf", ["employee-1"])).toBe(
      "employee:employee-1",
    );
  });

  it("canonicalizes a batch selection before hashing it", () => {
    const first = payrollArtifactScopeKey("receipt-batch-pdf", [
      "employee-2",
      "employee-1",
    ]);
    const second = payrollArtifactScopeKey("receipt-batch-pdf", [
      "employee-1",
      "employee-2",
    ]);

    expect(first).toBe(second);
    expect(first).toMatch(/^selection:[0-9a-f]{64}$/);
  });
});
