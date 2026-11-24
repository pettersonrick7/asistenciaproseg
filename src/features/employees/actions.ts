"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  resetEmployeePasswordSchema,
  setEmployeeActiveSchema,
  updateEmployeeRoleSchema,
} from "@/features/employees/schemas";
import { generateTemporaryPassword } from "@/features/employees/password";
import type { Profile } from "@/types/database";

export type EmployeeActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  temporaryPassword?: string;
};

type ManagerContext = {
  actor: Profile;
  supabase: Awaited<ReturnType<typeof createClient>>;
};

async function getManagerContext(): Promise<
  ManagerContext | { error: string }
> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return {
      error: "Tu sesión no está activa. Vuelve a iniciar sesión.",
    };
  }

  if (state.profile.must_change_password) {
    return {
      error: "Debes cambiar tu contraseña antes de administrar empleados.",
    };
  }

  if (!canManageEmployees(state.profile.role)) {
    return { error: "No tienes permiso para administrar empleados." };
  }

  const supabase = await createClient();
  return { actor: state.profile, supabase };
}

async function loadTarget(
  supabase: ManagerContext["supabase"],
  employeeId: string,
): Promise<Profile | null> {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", employeeId)
    .maybeSingle();

  return data ?? null;
}

function targetAccessError(actor: Profile, target: Profile): string | null {
  if (target.id === actor.id) {
    return "No puedes modificar tu propia cuenta desde este panel.";
  }

  if (actor.role === "rh" && target.role !== "employee") {
    return "Recursos Humanos solo puede administrar cuentas de empleado.";
  }

  if (target.role === "admin" && actor.role !== "admin") {
    return "Solo un administrador puede modificar a otro administrador.";
  }

  return null;
}

async function countActiveAdmins(
  supabase: ManagerContext["supabase"],
): Promise<number | null> {
  const { count, error } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("active", true);

  return error ? null : (count ?? 0);
}

async function syncAuthBan(
  employeeId: string,
  active: boolean,
): Promise<string | null> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(employeeId, {
      ban_duration: active ? "none" : "876000h",
    });

    if (error) {
      console.error("No se pudo sincronizar el estado de Auth", {
        employeeId,
        code: error.code,
      });
      return "La base de datos se actualizó, pero Auth no pudo sincronizar el acceso. Revisa la cuenta antes de operar.";
    }
    return null;
  } catch (error) {
    console.error("No se pudo sincronizar el estado de Auth", {
      employeeId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return "La base de datos se actualizó, pero Auth no pudo sincronizar el acceso. Revisa la cuenta antes de operar.";
  }
}

export async function setEmployeeActiveAction(
  _previousState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const parsed = setEmployeeActiveSchema.safeParse({
    employee_id: formData.get("employee_id"),
    active: formData.get("active"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Revisa los datos.",
    };
  }

  const context = await getManagerContext();

  if ("error" in context) {
    return { status: "error", message: context.error };
  }

  const { actor, supabase } = context;
  const target = await loadTarget(supabase, parsed.data.employee_id);

  if (!target) {
    return { status: "error", message: "No se encontró el empleado." };
  }

  const accessError = targetAccessError(actor, target);

  if (accessError) {
    return { status: "error", message: accessError };
  }

  if (target.active === parsed.data.active) {
    return { status: "success", message: "El estado ya estaba actualizado." };
  }

  if (!parsed.data.active && target.role === "admin") {
    const adminCount = await countActiveAdmins(supabase);

    if (adminCount !== null && adminCount <= 1) {
      return {
        status: "error",
        message:
          "No puedes desactivar al último administrador activo del sistema.",
      };
    }
  }

  const { error } = await supabase.rpc("set_employee_account_active", {
    p_profile_id: target.id,
    p_active: parsed.data.active,
    p_expected_active: target.active,
  });

  if (error) {
    console.error("No se pudo actualizar el estado del empleado", {
      employeeId: target.id,
      code: error.code,
    });

    return {
      status: "error",
      message:
        error.code === "employee_account_state_conflict"
          ? "La cuenta cambió mientras la actualizabas. Recarga e inténtalo de nuevo."
          : "No se pudo actualizar el estado. Inténtalo de nuevo.",
    };
  }

  const authSyncWarning = await syncAuthBan(target.id, parsed.data.active);

  revalidatePath("/admin/employees");
  const employeeHrId = String(formData.get("employee_hr_id") ?? "");
  if (employeeHrId) {
    revalidatePath(`/admin/payroll/employees/${employeeHrId}`);
  }

  return {
    status: authSyncWarning ? "error" : "success",
    message:
      authSyncWarning ??
      (parsed.data.active
        ? "La cuenta quedó activa."
        : "La cuenta quedó desactivada."),
  };
}

export async function resetEmployeePasswordAction(
  _previousState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const parsed = resetEmployeePasswordSchema.safeParse({
    employee_id: formData.get("employee_id"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Revisa los datos.",
    };
  }

  const context = await getManagerContext();

  if ("error" in context) {
    return { status: "error", message: context.error };
  }

  const { actor, supabase } = context;
  const target = await loadTarget(supabase, parsed.data.employee_id);

  if (!target) {
    return { status: "error", message: "No se encontró el empleado." };
  }

  const accessError = targetAccessError(actor, target);

  if (accessError) {
    return { status: "error", message: accessError };
  }

  const temporaryPassword = generateTemporaryPassword();

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", target.id);

  if (profileError) {
    console.error("No se pudo marcar el cambio obligatorio de contraseña", {
      employeeId: target.id,
      code: profileError.code,
    });

    return {
      status: "error",
      message:
        "No se pudo preparar el cambio obligatorio de contraseña. No se generó una nueva contraseña.",
    };
  }

  try {
    const admin = createAdminClient();
    const { error: authError } = await admin.auth.admin.updateUserById(
      target.id,
      { password: temporaryPassword },
    );

    if (authError) {
      console.error("No se pudo restablecer la contraseña en Auth", {
        employeeId: target.id,
        code: authError.code,
      });
      const { error: rollbackError } = await supabase
        .from("profiles")
        .update({ must_change_password: target.must_change_password })
        .eq("id", target.id);
      return {
        status: "error",
        message: rollbackError
          ? "No se pudo restablecer la contraseña ni restaurar el estado del cambio obligatorio. Revisa la cuenta."
          : "No se pudo restablecer la contraseña. Se restauró el estado anterior.",
      };
    }
  } catch (error) {
    console.error("No se pudo restablecer la contraseña en Auth", {
      employeeId: target.id,
      message: error instanceof Error ? error.message : "unknown",
    });
    const { error: rollbackError } = await supabase
      .from("profiles")
      .update({ must_change_password: target.must_change_password })
      .eq("id", target.id);
    return {
      status: "error",
      message: rollbackError
        ? "No se pudo restablecer la contraseña ni restaurar el estado del cambio obligatorio. Revisa la cuenta."
        : "No se pudo restablecer la contraseña. Se restauró el estado anterior.",
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    action: "employee.password_reset",
    entityTable: "profiles",
    entityId: target.id,
    after: { must_change_password: true },
  });

  revalidatePath("/admin/employees");
  const employeeHrId = String(formData.get("employee_hr_id") ?? "");
  if (employeeHrId) {
    revalidatePath(`/admin/payroll/employees/${employeeHrId}`);
  }

  return {
    status: "success",
    message:
      "Contraseña temporal generada. Compártela por un canal seguro; no se volverá a mostrar.",
    temporaryPassword,
  };
}

export async function updateEmployeeRoleAction(
  _previousState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const parsed = updateEmployeeRoleSchema.safeParse({
    employee_id: formData.get("employee_id"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Revisa los datos.",
    };
  }

  const context = await getManagerContext();

  if ("error" in context) {
    return { status: "error", message: context.error };
  }

  const { actor, supabase } = context;

  if (actor.role !== "admin") {
    return {
      status: "error",
      message: "Solo un administrador puede cambiar roles.",
    };
  }

  const target = await loadTarget(supabase, parsed.data.employee_id);

  if (!target) {
    return { status: "error", message: "No se encontró el empleado." };
  }

  const accessError = targetAccessError(actor, target);

  if (accessError) {
    return { status: "error", message: accessError };
  }

  if (target.role === parsed.data.role) {
    return { status: "success", message: "El rol ya estaba actualizado." };
  }

  if (target.role === "admin" && target.active) {
    const adminCount = await countActiveAdmins(supabase);

    if (adminCount !== null && adminCount <= 1) {
      return {
        status: "error",
        message:
          "No puedes quitar el rol al último administrador activo del sistema.",
      };
    }
  }

  const { error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", target.id);

  if (error) {
    console.error("No se pudo actualizar el rol", {
      employeeId: target.id,
      code: error.code,
    });

    return {
      status: "error",
      message: "No se pudo actualizar el rol. Inténtalo de nuevo.",
    };
  }

  await writeAuditLog({
    actorId: actor.id,
    action: "employee.role_changed",
    entityTable: "profiles",
    entityId: target.id,
    before: { role: target.role },
    after: { role: parsed.data.role },
  });

  revalidatePath("/admin/employees");

  return { status: "success", message: "El rol quedó actualizado." };
}
