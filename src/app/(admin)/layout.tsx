import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireRole(ADMIN_ROLES);

  return <AppShell profile={profile}>{children}</AppShell>;
}
