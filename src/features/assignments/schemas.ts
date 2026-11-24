import { z } from "zod";

export const employeeSitesSchema = z.object({
  employee_id: z.string().uuid("El empleado no es válido."),
  site_ids: z
    .array(z.string().uuid("La estación no es válida."))
    .max(50, "Demasiadas estaciones para un empleado."),
});

export type EmployeeSitesInput = z.infer<typeof employeeSitesSchema>;
