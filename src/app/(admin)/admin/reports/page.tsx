import { ReportsWorkspace } from "@/features/reports/components/reports-workspace";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import type { SearchParamsRecord } from "@/features/reports/domain/filters";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { profile } = await requireRole(ADMIN_ROLES);
  const params = (await searchParams) as SearchParamsRecord;
  return (
    <ReportsWorkspace
      actor={profile}
      basePath="/admin/reports"
      allowedReports={["attendance", "incidents", "payroll", "variations"]}
      searchParams={params}
    />
  );
}
