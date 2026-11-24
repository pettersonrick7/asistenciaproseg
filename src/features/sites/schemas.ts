import { z } from "zod";

function numberField(minimum: number, maximum: number, message: string) {
  return z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.coerce
      .number({ message })
      .min(minimum, message)
      .max(maximum, message),
  );
}

export const workSiteSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre de la estación.")
    .max(120, "El nombre no puede exceder 120 caracteres."),
  lat: numberField(-90, 90, "La latitud debe estar entre -90 y 90."),
  lng: numberField(-180, 180, "La longitud debe estar entre -180 y 180."),
  radius_m: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.coerce
      .number({ message: "Ingresa el radio en metros." })
      .int("El radio debe ser un número entero.")
      .min(10, "El radio mínimo es de 10 metros.")
      .max(500, "El radio máximo es de 500 metros."),
  ),
});

export const workSiteIdSchema = z
  .string()
  .uuid("La estación no es válida.");

export const updateWorkSiteSchema = workSiteSchema.extend({
  site_id: workSiteIdSchema,
});

export const setWorkSiteActiveSchema = z.object({
  site_id: workSiteIdSchema,
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export type WorkSiteInput = z.infer<typeof workSiteSchema>;
