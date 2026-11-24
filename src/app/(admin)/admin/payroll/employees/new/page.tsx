import { PageHeader } from "@/components/shell/page-header";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { OnboardEmployeeForm } from "@/app/(admin)/admin/payroll/employees/onboard-form";

export default async function NewPayrollEmployeePage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const [{ data: sites }, { data: positions }] = await Promise.all([
    supabase.from("work_sites").select("id, name").eq("active", true).order("name"),
    supabase.from("job_positions").select("id, title").eq("active", true).order("title"),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alta de empleado"
        description="Crea una cuenta de acceso, perfil HR, asignación de estación y código de vinculación."
      />
      <OnboardEmployeeForm sites={sites ?? []} positions={positions ?? []} />
    </div>
  );
}
