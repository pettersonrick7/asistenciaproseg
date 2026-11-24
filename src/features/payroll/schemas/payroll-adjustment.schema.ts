import { z } from "zod";

export const adjustmentDirectionValues = ["earning", "deduction"] as const;

export const payrollAdjustmentSchema = z.object({
  id: z.string().uuid().optional(),
  payroll_week_id: z.string().uuid("Semana de nómina no válida."),
  employee_hr_id: z.string().uuid("Empleado no válido."),
  concept_code: z
    .string()
    .trim()
    .min(1, "El código de concepto es obligatorio.")
    .max(50, "El código no puede exceder 50 caracteres."),
  description: z
    .string()
    .trim()
    .min(2, "La descripción es obligatoria.")
    .max(200, "La descripción no puede exceder 200 caracteres."),
  amount: z.coerce
    .number()
    .positive("El monto debe ser mayor a cero.")
    .max(999999999.99, "Monto fuera de rango."),
  direction: z.enum(adjustmentDirectionValues),
  reason: z
    .string()
    .trim()
    .min(5, "El motivo debe tener al menos 5 caracteres.")
    .max(500, "El motivo no puede exceder 500 caracteres."),
});

export type PayrollAdjustmentInput = z.infer<typeof payrollAdjustmentSchema>;