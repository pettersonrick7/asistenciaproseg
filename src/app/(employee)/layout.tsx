import { AppShell } from "@/components/app-shell";
import { requireAuthenticatedProfile } from "@/lib/auth/guards";

export default async function EmployeeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireAuthenticatedProfile();

  return <AppShell profile={profile}>{children}</AppShell>;
}
