"use server";

import { createHash, randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateTemporaryPassword } from "@/features/employees/password";

const onboardEmployeeSchema = z.object({
  full_name: z.string().trim().min(2, "El nombre completo es obligatorio."),
  email: z.string().email("Correo electrónico inválido."),
  employee_code: z.string().trim().min(1, "El código de empleado es obligatorio."),
  job_title: z.string().trim().optional(),
  hire_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de contratación inválida."),
  weekly_salary: z.coerce.number().min(0, "El salario no puede ser negativo."),
  shift_type: z.string().trim().max(50).optional(),
  shift_hours_per_day: z.coerce.number().positive().default(8),
  fixed_rest_day: z.coerce.number().int().min(1).max(7).nullable().optional(),
  site_id: z.string().uuid().optional(),
  position_id: z.string().uuid().optional(),
  generate_enrollment_code: z.boolean().optional(),
  rfc: z.string().trim().max(50).optional(),
  nss: z.string().trim().max(50).optional(),
  sdi: z.coerce.number().min(0).optional(),
  infonavit_deduction: z.coerce.number().min(0).optional(),
});

export type OnboardEmployeeInput = z.infer<typeof onboardEmployeeSchema>;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function secureEnrollmentCode(length = 8): string {
  const bytes = randomBytes(length);
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

/**
 * Provision an employee through a compensating saga.
 *
 * Auth and PostgreSQL cannot share one transaction. Every database write is
 * checked, and a failure compensates only the Auth user created by this
 * command. The caller never receives a success response for a partial setup.
 */
export async function onboardPayrollEmployeeAction(
  _previousState: { status: "idle" | "error" | "success"; message?: string; credentials?: { email: string; password: string; enrollmentCode?: string } },
  formData: FormData,
): Promise<{ status: "idle" | "error" | "success"; message?: string; credentials?: { email: string; password: string; enrollmentCode?: string } }> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para dar de alta empleados." };
  }

  const parsed = onboardEmployeeSchema.safeParse({
    full_name: formData.get("full_name"),
    email: formData.get("email"),
    employee_code: formData.get("employee_code"),
    job_title: formData.get("job_title") || undefined,
    hire_date: formData.get("hire_date"),
    weekly_salary: formData.get("weekly_salary"),
    shift_type: formData.get("shift_type") || undefined,
    shift_hours_per_day: formData.get("shift_hours_per_day") || 8,
    fixed_rest_day: formData.get("fixed_rest_day") || null,
    site_id: formData.get("site_id") || undefined,
    position_id: formData.get("position_id") || undefined,
    generate_enrollment_code: formData.get("generate_enrollment_code") === "true",
    rfc: formData.get("rfc") || undefined,
    nss: formData.get("nss") || undefined,
    sdi: formData.get("sdi") || undefined,
    infonavit_deduction: formData.get("infonavit_deduction") || undefined,
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const admin = createAdminClient();
  const temporaryPassword = generateTemporaryPassword(20);
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: temporaryPassword,
    email_confirm: true,
  });
  if (createError || !created.user) {
    return { status: "error", message: "No se pudo crear la cuenta de acceso." };
  }

  const userId = created.user.id;
  let profileCreated = false;
  let hrCreated = false;
  let siteCreated = false;
  let enrollmentCreated = false;
  let enrollmentCode: string | undefined;

  const cleanup = async () => {
    if (enrollmentCreated) {
      await admin.from("device_enrollment_codes").delete().eq("employee_id", userId);
    }
    if (siteCreated) {
      await admin.from("employee_sites").delete().eq("employee_id", userId);
    }
    if (hrCreated) {
      await admin.from("employee_hr").delete().eq("profile_id", userId);
    }
    if (profileCreated) {
      await admin.from("profiles").delete().eq("id", userId);
    }
    await admin.auth.admin.deleteUser(userId);
  };

  try {
    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      full_name: parsed.data.full_name,
      role: "employee",
      active: true,
      must_change_password: true,
    });
    if (profileError) throw new Error(`profile:${profileError.message}`);
    profileCreated = true;

    const { data: hrRecord, error: hrError } = await admin
      .from("employee_hr")
      .insert({
        profile_id: userId,
        employee_code: parsed.data.employee_code,
        full_name: parsed.data.full_name,
        position_id: parsed.data.position_id ?? null,
        job_title: parsed.data.job_title ?? null,
        employment_status: "active",
        hire_date: parsed.data.hire_date,
        termination_date: null,
        weekly_salary: parsed.data.weekly_salary,
        shift_type: parsed.data.shift_type ?? null,
        shift_hours_per_day: parsed.data.shift_hours_per_day,
        fixed_rest_day: parsed.data.fixed_rest_day ?? null,
        infonavit_deduction_type: parsed.data.infonavit_deduction === undefined ? null : "fixed",
        infonavit_deduction_value: parsed.data.infonavit_deduction ?? null,
        sdi_reference: parsed.data.sdi ?? null,
        tax_identifier: parsed.data.rfc ?? null,
        nss: parsed.data.nss ?? null,
        created_by: state.profile.id,
        updated_by: state.profile.id,
      })
      .select("id")
      .single();
    if (hrError || !hrRecord) throw new Error(`employee_hr:${hrError?.message ?? "not_found"}`);
    hrCreated = true;

    const { error: termError } = await admin.from("employee_hr_terms").insert({
      employee_hr_id: hrRecord.id,
      effective_from: parsed.data.hire_date,
      effective_to: null,
      position_id: parsed.data.position_id ?? null,
      job_title: parsed.data.job_title ?? null,
      weekly_salary: parsed.data.weekly_salary,
      salary_basis: "weekly",
      shift_type: parsed.data.shift_type ?? null,
      shift_hours_per_day: parsed.data.shift_hours_per_day,
      fixed_rest_day: parsed.data.fixed_rest_day ?? null,
      created_by: state.profile.id,
      updated_by: state.profile.id,
    });
    if (termError) throw new Error(`employee_hr_terms:${termError.message}`);

    if (parsed.data.site_id) {
      const { error: siteError } = await admin.from("employee_sites").insert({
        employee_id: userId,
        site_id: parsed.data.site_id,
      });
      if (siteError) throw new Error(`employee_sites:${siteError.message}`);
      siteCreated = true;
    }

    if (parsed.data.generate_enrollment_code) {
      enrollmentCode = secureEnrollmentCode();
      const { error: enrollmentError } = await admin.from("device_enrollment_codes").insert({
        employee_id: userId,
        code_hash: createHash("sha256").update(enrollmentCode).digest("hex"),
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        created_by: state.profile.id,
      });
      if (enrollmentError) throw new Error(`device_enrollment_codes:${enrollmentError.message}`);
      enrollmentCreated = true;
    }

    const { error: auditError } = await admin.from("audit_logs").insert({
      actor_id: state.profile.id,
      action: "employee.onboarded",
      entity_table: "employee_hr",
      entity_id: hrRecord.id,
      after_data: {
        full_name: parsed.data.full_name,
        employee_code: parsed.data.employee_code,
        profile_id: userId,
      },
    });
    if (auditError) throw new Error(`audit:${auditError.message}`);
  } catch (error) {
    await cleanup();
    const message = error instanceof Error ? error.message : "unknown";
    console.error("No se pudo completar el alta de empleado", { message });
    return {
      status: "error",
      message: "No se pudo completar el alta. Se revirtió el alta incompleta; inténtalo de nuevo.",
    };
  }

  revalidatePath("/admin/payroll/employees");
  revalidatePath("/admin/employees");
  return {
    status: "success",
    message: "Empleado dado de alta correctamente.",
    credentials: {
      email: parsed.data.email,
      password: temporaryPassword,
      enrollmentCode,
    },
  };
}
