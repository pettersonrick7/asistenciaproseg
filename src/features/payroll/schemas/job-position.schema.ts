import { z } from "zod";

export const jobPositionSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(1, "El código es obligatorio.").max(20, "El código no puede exceder 20 caracteres."),
  title: z.string().trim().min(2, "El título es obligatorio.").max(100, "El título no puede exceder 100 caracteres."),
  department: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  active: z.boolean().default(true),
});

export type JobPositionInput = z.infer<typeof jobPositionSchema>;