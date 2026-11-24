import "server-only";

import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { homePathForRole } from "@/lib/auth/permissions";
import type { AppRole, Profile } from "@/types/database";

export type SessionState = {
  user: User;
  profile: Profile | null;
};

export const getSessionState = cache(async (): Promise<SessionState | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, active, must_change_password, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  return { user, profile: profile as Profile | null };
});

type AuthenticatedProfileOptions = {
  allowPasswordChange?: boolean;
};

export async function requireAuthenticatedProfile(
  options: AuthenticatedProfileOptions = {},
): Promise<{ user: User; profile: Profile }> {
  const state = await getSessionState();

  if (!state) {
    redirect("/login");
  }

  if (!state.profile) {
    redirect("/login?error=profile");
  }

  if (!state.profile.active) {
    redirect("/login?error=inactive");
  }

  if (state.profile.must_change_password && !options.allowPasswordChange) {
    redirect("/change-password");
  }

  return { user: state.user, profile: state.profile };
}

export async function requireRole(
  roles: AppRole[],
  options: AuthenticatedProfileOptions = {},
): Promise<{ user: User; profile: Profile }> {
  const session = await requireAuthenticatedProfile(options);

  if (!roles.includes(session.profile.role)) {
    redirect(homePathForRole(session.profile.role));
  }

  return session;
}
