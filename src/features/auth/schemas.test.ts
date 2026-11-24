import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  loginSchema,
  passwordSchema,
} from "@/features/auth/schemas";

describe("passwordSchema", () => {
  it("accepts a password that meets every rule", () => {
    expect(passwordSchema.safeParse("Asistencia2026!").success).toBe(true);
  });

  it.each([
    ["too short", "Ab1!"],
    ["no lowercase", "ASISTENCIA2026!"],
    ["no uppercase", "asistencia2026!"],
    ["no digit", "AsistenciaSegura!"],
    ["no symbol", "Asistencia2026"],
  ])("rejects a password with %s", (_label, password) => {
    expect(passwordSchema.safeParse(password).success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("requires matching passwords", () => {
    const result = changePasswordSchema.safeParse({
      password: "Asistencia2026!",
      confirmPassword: "Asistencia2027!",
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }
  });

  it("accepts matching passwords", () => {
    expect(
      changePasswordSchema.safeParse({
        password: "Asistencia2026!",
        confirmPassword: "Asistencia2026!",
      }).success,
    ).toBe(true);
  });
});

describe("loginSchema", () => {
  it("normalizes the email", () => {
    const parsed = loginSchema.parse({
      email: "  PERSONA@Example.COM ",
      password: "cualquier-valor",
    });

    expect(parsed.email).toBe("persona@example.com");
  });
});
