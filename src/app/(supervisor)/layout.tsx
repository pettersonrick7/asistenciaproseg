import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth/guards";
import { SUPERVISION_ROLES } from "@/lib/auth/permissions";

export default async function SupervisorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireRole(SUPERVISION_ROLES);

  return <AppShell profile={profile}>{children}</AppShell>;
}
