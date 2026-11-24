import { z } from "zod";

const payrollParameterConfigurationSchema = z
  .object({
    ruleSet: z.string().trim().min(1, "El identificador del conjunto de reglas es obligatorio."),
    provisional: z.boolean().default(true),
    dailyDivisor: z.number().positive().max(31),
    absenceDeductionDivisor: z.number().positive().max(31),
    overtimeDoubleMultiplier: z.number().min(0).max(10),
    overtimeTripleMultiplier: z.number().min(0).max(10),
    restDayPremiumDivisor: z.number().positive().max(31),
    holidayPremiumDivisor: z.number().positive().max(31),
  })
  .passthrough();

export const payrollParameterVersionSchema = z.object({
  id: z.string().uuid().optional(),
  scope: z.string().trim().min(1).max(50).default("global"),
  version: z.coerce.number().int().positive(),
  schema_version: z.coerce.number().int().positive().default(1),
  effective_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inicial inválida."),
  effective_end: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha final inválida.")
    .nullable()
    .optional(),
  currency: z.string().trim().length(3).default("MXN"),
  rounding_mode: z
    .enum(["ROUND_HALF_UP", "ROUND_HALF_EVEN", "ROUND_DOWN", "UP"])
    .default("ROUND_HALF_UP"),
  rounding_scale: z.coerce.number().int().min(0).max(6).default(2),
  configuration: payrollParameterConfigurationSchema,
  status: z.enum(["draft", "approved", "retired"]).default("draft"),
  created_note: z.string().trim().max(1000).nullable().optional(),
});

export type PayrollParameterVersionInput = z.infer<
  typeof payrollParameterVersionSchema
>;
