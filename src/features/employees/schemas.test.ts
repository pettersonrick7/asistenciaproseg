import { describe, expect, it } from "vitest";

import {
  createEmployeeSchema,
  setEmployeeActiveSchema,
} from "@/features/employees/schemas";

describe("createEmployeeSchema", () => {
  it("normalizes the email and defaults the role", () => {
    const parsed = createEmployeeSchema.parse({
      full_name: "  Ana López  ",
      email: "  ANA.LOPEZ@Example.COM ",
    });

    expect(parsed.full_name).toBe("Ana López");
    expect(parsed.email).toBe("ana.lopez@example.com");
    expect(parsed.role).toBe("employee");
  });

  it("accepts administrative roles", () => {
    const parsed = createEmployeeSchema.parse({
      full_name: "Rosa Admin",
      email: "rosa@example.com",
      role: "admin",
    });

    expect(parsed.role).toBe("admin");
  });

  it("rejects unknown roles", () => {
    const result = createEmployeeSchema.safeParse({
      full_name: "Rosa Admin",
      email: "rosa@example.com",
      role: "owner",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a blank name and an invalid email", () => {
    const blankName = createEmployeeSchema.safeParse({
      full_name: "  ",
      email: "ana@example.com",
    });
    const invalidEmail = createEmployeeSchema.safeParse({
      full_name: "Ana López",
      email: "ana.example.com",
    });

    expect(blankName.success).toBe(false);
    expect(invalidEmail.success).toBe(false);
  });
});

describe("setEmployeeActiveSchema", () => {
  it("transforms the string flag into a boolean", () => {
    expect(
      setEmployeeActiveSchema.parse({
        employee_id: "11111111-1111-4111-8111-111111111111",
        active: "true",
      }).active,
    ).toBe(true);

    expect(
      setEmployeeActiveSchema.parse({
        employee_id: "11111111-1111-4111-8111-111111111111",
        active: "false",
      }).active,
    ).toBe(false);
  });

  it("rejects a non-uuid employee id", () => {
    const result = setEmployeeActiveSchema.safeParse({
      employee_id: "not-a-uuid",
      active: "true",
    });

    expect(result.success).toBe(false);
  });
});
