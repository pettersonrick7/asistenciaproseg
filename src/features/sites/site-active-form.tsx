"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { setWorkSiteActiveAction } from "@/features/sites/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export function SiteActiveForm({
  siteId,
  active,
}: {
  siteId: string;
  active: boolean;
}) {
  const [state, formAction] = useActionState(
    setWorkSiteActiveAction,
    initialState,
  );

  useActionToast(state);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="site_id" value={siteId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <SubmitButton
        size="sm"
        variant={active ? "danger" : "secondary"}
        pendingLabel="Guardando…"
      >
        {active ? "Desactivar" : "Reactivar"}
      </SubmitButton>
    </form>
  );
}
