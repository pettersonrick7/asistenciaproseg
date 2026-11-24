import { PageHeader } from "@/components/shell/page-header";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { CreatePayrollWeekForm } from "@/app/(admin)/admin/payroll/weeks/create-form";

export default async function NewPayrollWeekPage() {
  await requireRole(ADMIN_ROLES);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nuevo periodo de nómina"
        description="Crea un nuevo periodo semanal de nómina."
      />
      <CreatePayrollWeekForm />
    </div>
  );
}
