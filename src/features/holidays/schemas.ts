import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Selecciona una fecha válida.")
  .refine(
    (value) => !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime()),
    "Selecciona una fecha válida.",
  );

export const holidaySchema = z.object({
  date: dateSchema,
  name: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre del feriado.")
    .max(120, "El nombre no puede exceder 120 caracteres."),
});

export const updateHolidaySchema = z.object({
  date: dateSchema,
  name: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre del feriado.")
    .max(120, "El nombre no puede exceder 120 caracteres."),
});

export const holidayDateSchema = dateSchema;
