import { z } from "zod";

export const employmentStatusValues = [
  "active",
  "inactive",
  "terminated",
] as const;

export const employeeHrSchema = z.object({
  id: z.string().uuid().optional(),
  profile_id: z.string().uuid().nullable().optional(),
  position_id: z.string().uuid().nullable().optional(),
  employee_code: z
    .string()
    .trim()
    .min(1, "El código de empleado es obligatorio.")
    .max(50, "El código no puede exceder 50 caracteres."),
  full_name: z
    .string()
    .trim()
    .min(2, "El nombre completo es obligatorio.")
    .max(200, "El nombre no puede exceder 200 caracteres."),
  job_title: z.string().trim().max(100).nullable().optional(),
  employment_status: z.enum(employmentStatusValues).default("active"),
  hire_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de contratación inválida."),
  termination_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de baja inválida.")
    .nullable()
    .optional(),
  weekly_salary: z.coerce
    .number()
    .min(0, "El salario semanal no puede ser negativo.")
    .max(999999999.99, "Salario fuera de rango."),
  shift_type: z.string().trim().max(50).nullable().optional(),
  shift_hours_per_day: z.coerce
    .number()
    .positive("Las horas por día deben ser mayores a cero.")
    .max(24, "Las horas por día no pueden exceder 24."),
  fixed_rest_day: z.coerce
    .number()
    .int()
    .min(1, "Día de descanso inválido.")
    .max(7, "Día de descanso inválido.")
    .nullable()
    .optional(),
  infonavit_deduction_type: z.string().trim().max(50).nullable().optional(),
  infonavit_deduction_value: z.coerce
    .number()
    .min(0, "El valor de INFONAVIT no puede ser negativo.")
    .nullable()
    .optional(),
  sdi_reference: z.coerce
    .number()
    .min(0, "El SDI no puede ser negativo.")
    .nullable()
    .optional(),
  tax_identifier: z.string().trim().max(50).nullable().optional(),
  nss: z.string().trim().max(50).nullable().optional(),
  expected_updated_at: z.string().datetime({ offset: true }).optional(),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  salary_basis: z.enum(["weekly", "daily", "hourly"]).optional(),
});

export type EmployeeHrInput = z.infer<typeof employeeHrSchema>;