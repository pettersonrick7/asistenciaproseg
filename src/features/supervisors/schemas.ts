import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Selecciona una fecha válida.")
  .refine(
    (value) => !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime()),
    "Selecciona una fecha válida.",
  );

export const createSupervisorAssignmentSchema = z
  .object({
    supervisor_id: z.string().uuid("El supervisor no es válido."),
    employee_id: z.string().uuid("El empleado no es válido."),
    active_from: dateSchema,
  })
  .refine((value) => value.supervisor_id !== value.employee_id, {
    message: "Una persona no puede supervisarse a sí misma.",
    path: ["employee_id"],
  });

export const supervisorAssignmentIdSchema = z
  .string()
  .uuid("La asignación no es válida.");
