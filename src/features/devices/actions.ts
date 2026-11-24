"use server";

import { revalidatePath } from "next/cache";
import { createHash, randomBytes } from "crypto";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type DeviceActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  enrollmentCode?: string;
  deviceId?: string;
  deviceSecret?: string;
};

const ENROLLMENT_CODE_TTL_MINUTES = 10;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomEnrollmentCode(): string {
  const bytes = randomBytes(5);
  let code = "";

  for (let index = 0; index < 5; index += 1) {
    code += CODE_ALPHABET[bytes[index] % CODE_ALPHABET.length];
  }

  return code.toUpperCase();
}

function generateEnrollmentHash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export async function generateDeviceEnrollmentCodeAction(
  _previousState: DeviceActionState,
  formData: FormData,
): Promise<DeviceActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (!canManageEmployees(state.profile.role)) {
    return {
      status: "error",
      message: "Solo Recursos Humanos o administradores pueden generar códigos.",
    };
  }

  const employeeId = String(formData.get("employee_id") ?? "");

  if (employeeId === state.profile.id) {
    return { status: "error", message: "No puedes generar un código para tu propia cuenta." };
  }

  const supabase = await createClient();

  const { data: employee, error: employeeError } = await supabase
    .from("profiles")
    .select("id, full_name, role, active")
    .eq("id", employeeId)
    .maybeSingle();

  if (employeeError || !employee) {
    return { status: "error", message: "No se encontró el empleado." };
  }

  const { data: profileRoles, error: rolesError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", employeeId);

  if (rolesError) {
    return { status: "error", message: "No se pudo validar el rol." };
  }

  const employeeRole = profileRoles?.[0]?.role;

  if (employee.role !== "employee" || employeeRole !== "employee") {
    return { status: "error", message: "Solo se generan códigos para cuentas de empleado." };
  }

  const code = randomEnrollmentCode();
  const codeHash = generateEnrollmentHash(code);
  const expiresAt = new Date(Date.now() + ENROLLMENT_CODE_TTL_MINUTES * 60 * 1000);

  const admin = createAdminClient();

  const { data: enrollment, error } = await admin
    .from("device_enrollment_codes")
    .insert({
      employee_id: employee.id,
      code_hash: codeHash,
      expires_at: expiresAt.toISOString(),
      created_by: state.profile.id,
    })
    .select("id, employee_id, expires_at")
    .single();

  if (error || !enrollment) {
    console.error("Error generating device enrollment code:", error);
    return {
      status: "error",
      message: error?.message
        ? `No se pudo generar el código: ${error.message}`
        : "No se pudo generar el código.",
    };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "device_enrollment.created",
    entityTable: "device_enrollment_codes",
    entityId: enrollment.id,
    after: { employee_id: enrollment.employee_id, expires_at: enrollment.expires_at },
  });

  revalidatePath("/admin/employees");
  const employeeHrId = String(formData.get("employee_hr_id") ?? "");
  if (employeeHrId) {
    revalidatePath(`/admin/payroll/employees/${employeeHrId}`);
  }

  return {
    status: "success",
    message: "Código de vinculación generado.",
    enrollmentCode: code,
    deviceId: undefined,
  };
}

export async function bindDeviceAction(
  _previousState: DeviceActionState,
  formData: FormData,
): Promise<DeviceActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  const enrollmentCode = String(formData.get("enrollment_code") ?? "").trim().toUpperCase();
  const deviceLabel = String(formData.get("device_label") ?? "").trim();
  const userAgent = String(formData.get("user_agent") ?? "").trim();

  if (enrollmentCode.length < 3 || enrollmentCode.length > 10) {
    return { status: "error", message: "Código de vinculación inválido." };
  }

  const supabase = await createClient();

  const { data: bound, error } = await supabase.rpc("bind_device_safe", {
    p_enrollment_code: enrollmentCode,
    p_label: deviceLabel || null,
    p_user_agent: userAgent || null,
  });

  if (error) {
    return {
      status: "error",
      message: error.message === "invalid_code" ? "Código inválido o vencido." : "No se pudo vincular el dispositivo.",
    };
  }

  const result = bound as unknown as {
    result?: string;
    device_id?: string;
    employee_id?: string;
    device_token?: string;
  };

  if (result?.result !== "ok") {
    const messages: Record<string, string> = {
      invalid_code: "Código inválido o vencido.",
      invalid_token: "Secreto de dispositivo inválido.",
      employee_inactive: "La cuenta del empleado está inactiva.",
      device_active: "El empleado ya tiene un dispositivo activo.",
      token_collision: "No se pudo generar un secreto único. Intenta de nuevo.",
    };

    return { status: "error", message: messages[result?.result ?? "error"] ?? "No se pudo vincular el dispositivo." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "device.bound",
    entityTable: "devices",
    entityId: result.device_id ?? null,
    after: { employee_id: result.employee_id ?? null },
  });

  return {
    status: "success",
    message: "Dispositivo vinculado correctamente.",
    deviceId: result.device_id,
    deviceSecret: result.device_token,
  };
}

export async function revokeDeviceAction(
  _previousState: DeviceActionState,
  formData: FormData,
): Promise<DeviceActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "Solo Recursos Humanos o administradores pueden revocar dispositivos." };
  }

  const deviceId = String(formData.get("device_id") ?? "");

  const supabase = await createClient();

  const { data: revoked, error } = await supabase.rpc("revoke_device", {
    p_device_id: deviceId,
  });

  if (error) {
    return { status: "error", message: "No se pudo revocar el dispositivo." };
  }

  const result = revoked as unknown as { result?: string };

  if (result?.result !== "ok") {
    const messages: Record<string, string> = {
      not_authorized: "No autorizado.",
      device_not_found: "Dispositivo no encontrado.",
    };

    return { status: "error", message: messages[result?.result ?? "error"] ?? "No se pudo revocar el dispositivo." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "device.revoked",
    entityTable: "devices",
    entityId: deviceId,
  });

  revalidatePath("/admin/employees");
  const employeeHrId = String(formData.get("employee_hr_id") ?? "");
  if (employeeHrId) {
    revalidatePath(`/admin/payroll/employees/${employeeHrId}`);
  }

  return { status: "success", message: "Dispositivo revocado." };
}
