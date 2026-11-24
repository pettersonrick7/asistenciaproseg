import { z } from "zod";

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Ingresa una hora válida.")
  .transform((value) => (value.length === 5 ? `${value}:00` : value));

const scheduleBaseSchema = z.object({
  employee_id: z.string().uuid("El empleado no es válido."),
  weekday: z.coerce
    .number({ message: "Selecciona un día." })
    .int("El día no es válido.")
    .min(0, "El día no es válido.")
    .max(6, "El día no es válido."),
  site_id: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => (val === "" || val === null || val === undefined ? null : val))
    .pipe(z.string().uuid("Selecciona una estación.").nullable())
    .optional()
    .nullable(),
  start_time: timeSchema,
  end_time: timeSchema,
  grace_minutes: z.coerce
    .number({ message: "Ingresa la tolerancia." })
    .int("La tolerancia debe ser un número entero.")
    .min(0, "La tolerancia no puede ser negativa.")
    .max(120, "La tolerancia máxima es de 120 minutos."),
});

// Overnight shifts (end_time < start_time) are allowed for night shifts

export const createScheduleSchema = scheduleBaseSchema;

export const weeklyScheduleSchema = z
  .object({
    employee_id: z.string().uuid("El empleado no es válido."),
    site_id: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => (val === "" || val === null || val === undefined ? null : val))
    .pipe(z.string().uuid("Selecciona una estación.").nullable())
    .optional()
    .nullable(),
    start_time: timeSchema,
    end_time: timeSchema,
    grace_minutes: z.coerce
      .number({ message: "Ingresa la tolerancia." })
      .int("La tolerancia debe ser un número entero.")
      .min(0, "La tolerancia no puede ser negativa.")
      .max(120, "La tolerancia máxima es de 120 minutos."),
    weekdays: z
      .array(
        z.coerce
          .number()
          .int()
          .min(0, "Día no válido")
          .max(6, "Día no válido"),
      )
      .min(1, "Selecciona al menos un día laborable."),
    clear_unselected: z
      .union([z.boolean(), z.string()])
      .transform((val) => val === true || val === "true" || val === "on"),
  });

export const updateScheduleSchema = scheduleBaseSchema.extend({
  schedule_id: z.string().uuid("El horario no es válido."),
});

export const scheduleIdSchema = z
  .string()
  .uuid("El horario no es válido.");

export type ScheduleInput = z.infer<typeof scheduleBaseSchema>;
export type WeeklyScheduleInput = z.infer<typeof weeklyScheduleSchema>;
