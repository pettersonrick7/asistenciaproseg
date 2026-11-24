import { z } from "zod";

import { emailSchema } from "@/features/auth/schemas";

export const employeeRoles = [
  "admin",
  "rh",
  "supervisor",
  "employee",
] as const;

export const employeeRoleSchema = z.enum(employeeRoles);

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Ingresa el nombre completo.")
  .max(120, "El nombre no puede exceder 120 caracteres.");

export const createEmployeeSchema = z.object({
  full_name: fullNameSchema,
  email: emailSchema,
  role: employeeRoleSchema.default("employee"),
});

export const employeeIdSchema = z
  .string()
  .uuid("El identificador del empleado no es válido.");

export const setEmployeeActiveSchema = z.object({
  employee_id: employeeIdSchema,
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true"),
});

export const resetEmployeePasswordSchema = z.object({
  employee_id: employeeIdSchema,
});

export const updateEmployeeRoleSchema = z.object({
  employee_id: employeeIdSchema,
  role: employeeRoleSchema,
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type EmployeeRole = z.infer<typeof employeeRoleSchema>;
