"use server";

import type { AuthError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionState } from "@/lib/auth/guards";
import { homePathForRole } from "@/lib/auth/permissions";
import { getRequestOrigin } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
} from "@/features/auth/schemas";

export type LoginState = {
  error?: string;
};

export type ChangePasswordState = {
  error?: string;
};

export type ForgotPasswordState = {
  error?: string;
  success?: string;
};

function authErrorMessage(error: AuthError): string {
  if (error.status === 429) {
    return "Demasiados intentos. Espera unos minutos antes de volver a intentar.";
  }

  if (error.code === "invalid_credentials") {
    return "Correo o contraseña incorrectos.";
  }

  if (error.code === "email_not_confirmed") {
    return "Tu correo todavía no está confirmado. Pide apoyo a Recursos Humanos.";
  }

  return "No se pudo completar la operación. Inténtalo de nuevo.";
}

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    return { error: authErrorMessage(error) };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "No se pudo validar la sesión. Inténtalo de nuevo." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    await supabase.auth.signOut();
    return {
      error:
        "Tu cuenta no tiene un perfil configurado. Contacta a Recursos Humanos.",
    };
  }

  if (!profile.active) {
    await supabase.auth.signOut();
    return {
      error: "Tu cuenta está desactivada. Contacta a Recursos Humanos.",
    };
  }

  if (profile.must_change_password) {
    redirect("/change-password");
  }

  redirect(homePathForRole(profile.role));
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changePasswordAction(
  _previousState: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const parsed = changePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    if (error.code === "same_password") {
      return {
        error: "La nueva contraseña debe ser diferente a la anterior.",
      };
    }

    return { error: authErrorMessage(error) };
  }

  const { error: profileError } = await supabase.rpc(
    "complete_password_change",
  );

  if (profileError) {
    console.error("No se pudo completar el cambio obligatorio de contraseña", {
      code: profileError.code,
    });

    return {
      error:
        "La contraseña se actualizó, pero no se pudo cerrar el cambio obligatorio. Vuelve a intentarlo.",
    };
  }

  revalidatePath("/", "layout");
  redirect(homePathForRole(state.profile.role));
}

export async function requestPasswordResetAction(
  _previousState: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revisa el correo." };
  }

  const supabase = await createClient();
  const origin = await getRequestOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${origin}/auth/callback?next=/change-password`,
    },
  );

  if (error?.status === 429) {
    return {
      error: "Demasiadas solicitudes. Espera unos minutos antes de reintentar.",
    };
  }

  if (error) {
    console.error("No se pudo solicitar la recuperación de contraseña", {
      code: error.code,
    });
  }

  return {
    success:
      "Si el correo está registrado, recibirás un enlace para restablecer la contraseña. Revisa también la carpeta de spam.",
  };
}
