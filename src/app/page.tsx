import { redirect } from "next/navigation";

import { getSessionState } from "@/lib/auth/guards";
import { homePathForRole } from "@/lib/auth/permissions";

export default async function HomePage() {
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

  if (state.profile.must_change_password) {
    redirect("/change-password");
  }

  redirect(homePathForRole(state.profile.role));
}
