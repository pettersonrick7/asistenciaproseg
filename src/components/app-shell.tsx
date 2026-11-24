import { AdminSidebarShell } from "@/components/shell/admin-sidebar";
import { EmployeeShell } from "@/components/shell/employee-shell";
import type { Profile } from "@/types/database";

export function AppShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  if (profile.role === "employee") {
    return <EmployeeShell profile={profile}>{children}</EmployeeShell>;
  }

  return <AdminSidebarShell profile={profile}>{children}</AdminSidebarShell>;
}
