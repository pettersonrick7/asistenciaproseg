import "server-only";

import { getSessionState } from "@/lib/auth/guards";
import { canAccessAdminArea } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export type ConfigActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

export type ConfigContext = {
  profile: Profile;
  supabase: Awaited<ReturnType<typeof createClient>>;
};

export async function getConfigContext(): Promise<
  ConfigContext | { error: string }
> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { error: "Tu sesión no está activa. Vuelve a iniciar sesión." };
  }

  if (state.profile.must_change_password) {
    return {
      error: "Debes cambiar tu contraseña antes de editar la configuración.",
    };
  }

  if (!canAccessAdminArea(state.profile.role)) {
    return { error: "No tienes permiso para editar la configuración." };
  }

  const supabase = await createClient();
  return { profile: state.profile, supabase };
}

export function configError(message: string): ConfigActionState {
  return { status: "error", message };
}

export function configSuccess(message: string): ConfigActionState {
  return { status: "success", message };
}
