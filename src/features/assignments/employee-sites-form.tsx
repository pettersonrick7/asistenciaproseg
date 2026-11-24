"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { setEmployeeSitesAction } from "@/features/assignments/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export function EmployeeSitesForm({
  employeeId,
  sites,
  assignedSiteIds,
}: {
  employeeId: string;
  sites: Array<{ id: string; name: string }>;
  assignedSiteIds: string[];
}) {
  const [state, formAction] = useActionState(
    setEmployeeSitesAction,
    initialState,
  );

  useActionToast(state);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="employee_id" value={employeeId} />

      <div className="grid gap-2 sm:grid-cols-2">
        {sites.map((site) => (
          <label
            key={site.id}
            className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:bg-[var(--accent)]/50 transition cursor-pointer"
          >
            <input
              type="checkbox"
              name="site_ids"
              value={site.id}
              defaultChecked={assignedSiteIds.includes(site.id)}
              className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)] text-[var(--primary)]"
            />
            <span className="font-medium text-[var(--foreground)]">{site.name}</span>
          </label>
        ))}
      </div>

      <SubmitButton size="sm" pendingLabel="Guardando…">
        Guardar estaciones
      </SubmitButton>
    </form>
  );
}
