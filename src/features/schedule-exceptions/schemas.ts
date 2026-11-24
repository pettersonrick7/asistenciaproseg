import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Selecciona una fecha válida.")
  .refine(
    (value) => !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime()),
    "Selecciona una fecha válida.",
  );

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Ingresa una hora válida.")
  .transform((value) => (value.length === 5 ? `${value}:00` : value));

const reasonSchema = z
  .string()
  .trim()
  .max(500, "El motivo no puede exceder 500 caracteres.")
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null));

const dayOffBase = z.object({
  employee_id: z.string().uuid("El empleado no es válido."),
  work_date: dateSchema,
  kind: z.literal("day_off"),
  reason: reasonSchema,
});

const overrideBase = z.object({
  employee_id: z.string().uuid("El empleado no es válido."),
  work_date: dateSchema,
  kind: z.literal("override"),
  site_id: z.string().uuid("Selecciona una estación."),
  start_time: timeSchema,
  end_time: timeSchema,
  grace_minutes: z.coerce
    .number({ message: "Ingresa la tolerancia." })
    .int("La tolerancia debe ser un número entero.")
    .min(0, "La tolerancia no puede ser negativa.")
    .max(120, "La tolerancia máxima es de 120 minutos."),
  reason: reasonSchema,
});

const shiftRefinement = {
  message: "La hora de salida debe ser posterior a la de entrada.",
  path: ["end_time"],
};

const overrideValidated = overrideBase.refine(
  (value) => value.end_time > value.start_time,
  shiftRefinement,
);

export const createScheduleExceptionSchema = z.discriminatedUnion("kind", [
  dayOffBase,
  overrideValidated,
]);

export const updateScheduleExceptionSchema = z.discriminatedUnion("kind", [
  dayOffBase.extend({ exception_id: z.string().uuid() }),
  overrideBase.extend({ exception_id: z.string().uuid() }).refine(
    (value) => value.end_time > value.start_time,
    shiftRefinement,
  ),
]);

export const scheduleExceptionIdSchema = z
  .string()
  .uuid("La excepción no es válida.");

export type ScheduleExceptionInput = z.infer<
  typeof createScheduleExceptionSchema
>;
