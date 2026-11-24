import { ReportsWorkspace } from "@/features/reports/components/reports-workspace";
import { requireRole } from "@/lib/auth/guards";
import type { SearchParamsRecord } from "@/features/reports/domain/filters";

export default async function SupervisorReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { profile } = await requireRole(["supervisor"]);
  const params = (await searchParams) as SearchParamsRecord;
  return (
    <ReportsWorkspace
      actor={profile}
      basePath="/supervisor/reports"
      allowedReports={["attendance", "incidents"]}
      searchParams={params}
    />
  );
}
