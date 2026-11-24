import { describe, expect, it } from "vitest";

import { generateTemporaryPassword } from "@/features/employees/password";

describe("generateTemporaryPassword", () => {
  it("generates a 20 character password with every required class", () => {
    const password = generateTemporaryPassword();

    expect(password).toHaveLength(20);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[0-9]/);
    expect(password).toMatch(/[^A-Za-z0-9]/);
  });

  it("rejects lengths below the auth minimum", () => {
    expect(() => generateTemporaryPassword(11)).toThrow();
  });

  it("produces distinct passwords", () => {
    const passwords = new Set(
      Array.from({ length: 25 }, () => generateTemporaryPassword()),
    );

    expect(passwords.size).toBe(25);
  });
});
