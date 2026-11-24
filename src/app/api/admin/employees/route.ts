import { NextResponse, type NextRequest } from "next/server";

import { getSessionState } from "@/lib/auth/guards";
import { isSameOrigin } from "@/lib/http";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createEmployeeSchema,
  type EmployeeRole,
} from "@/features/employees/schemas";
import { generateTemporaryPassword } from "@/features/employees/password";

function jsonError(
  message: string,
  status: number,
  extra: Record<string, unknown> = {},
) {
  return NextResponse.json(
    { error: message, ...extra },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

function canCreateRole(actorRole: string, requestedRole: EmployeeRole): boolean {
  return actorRole === "admin" &&
    (requestedRole === "admin" ||
      requestedRole === "rh" ||
      requestedRole === "supervisor");
}

/**
 * Creates a non-employee system account.
 *
 * Operational employees are provisioned exclusively through
 * `/admin/payroll/employees/new`, which creates the Auth account, HR record,
 * effective terms, optional station/device setup and audit history as one
 * compensating command.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return jsonError("Origen de solicitud no permitido.", 403);
  }

  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return jsonError("Tu sesión no está activa.", 401);
  }
  if (state.profile.must_change_password) {
    return jsonError(
      "Debes cambiar tu contraseña antes de administrar cuentas.",
      403,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("El cuerpo de la solicitud no es válido.", 400);
  }

  const parsed = createEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Revisa los datos de la cuenta.",
      400,
    );
  }

  if (parsed.data.role === "employee") {
    return jsonError(
      "Las cuentas de empleado se dan de alta desde Nómina para mantener sincronizados el expediente HR, la vigencia laboral y la operación.",
      409,
      {
        code: "USE_PAYROLL_EMPLOYEE_ONBOARDING",
        redirectTo: "/admin/payroll/employees/new",
      },
    );
  }
  if (!canCreateRole(state.profile.role, parsed.data.role)) {
    return jsonError(
      "Solo un administrador puede crear cuentas de supervisor, RH o administración.",
      403,
    );
  }

  const admin = createAdminClient();
  const temporaryPassword = generateTemporaryPassword();
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: temporaryPassword,
    email_confirm: true,
  });
  if (createError || !created.user) {
    console.error("No se pudo crear la cuenta de Auth", {
      code: createError?.code,
      status: createError?.status,
    });
    return jsonError(
      createError?.message === "User already registered"
        ? "Ya existe una cuenta con ese correo."
        : "No se pudo crear la cuenta de acceso. Inténtalo de nuevo.",
      createError?.status === 422 ? 409 : 500,
    );
  }

  const userId = created.user.id;
  let profileCreated = false;

  const compensate = async () => {
    if (profileCreated) {
      await admin.from("profiles").delete().eq("id", userId);
    }
    await admin.auth.admin.deleteUser(userId);
  };

  try {
    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      full_name: parsed.data.full_name,
      role: parsed.data.role,
      active: true,
      must_change_password: true,
    });
    if (profileError) throw new Error(`profile:${profileError.message}`);
    profileCreated = true;

    const { error: auditError } = await admin.from("audit_logs").insert({
      actor_id: state.profile.id,
      action: "system_account.created",
      entity_table: "profiles",
      entity_id: userId,
      after_data: {
        full_name: parsed.data.full_name,
        role: parsed.data.role,
        active: true,
      },
    });
    if (auditError) throw new Error(`audit:${auditError.message}`);
  } catch (error) {
    console.error("No se pudo completar el alta de la cuenta", {
      message: error instanceof Error ? error.message : "unknown",
    });
    await compensate();
    return jsonError(
      "No se pudo completar el alta de la cuenta. Se revirtió el alta incompleta.",
      500,
    );
  }

  return NextResponse.json(
    {
      account: {
        id: userId,
        full_name: parsed.data.full_name,
        role: parsed.data.role,
        active: true,
        email: parsed.data.email,
      },
      temporaryPassword,
    },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}
