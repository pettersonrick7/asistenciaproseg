"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  approvePayrollParameterVersionAction,
  retirePayrollParameterVersionAction,
} from "@/features/payroll/actions/payroll-parameter.actions";

export function ParameterLifecycleActions({
  id,
  status,
}: {
  id: string;
  status: "draft" | "approved" | "retired";
}) {
  const [isPending, startTransition] = useTransition();

  if (status === "retired") return null;

  const action = status === "draft"
    ? approvePayrollParameterVersionAction
    : retirePayrollParameterVersionAction;

  return (
    <Button
      type="button"
      size="sm"
      variant={status === "draft" ? "primary" : "secondary"}
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          const formData = new FormData();
          formData.set("id", id);
          const result = await action({ status: "idle" }, formData);
          if (result.status === "error") {
            toast.error(result.message ?? "No se pudo actualizar la versión.");
          } else {
            toast.success(result.message ?? "Versión actualizada.");
            window.location.reload();
          }
        });
      }}
    >
      {isPending
        ? "Actualizando…"
        : status === "draft"
          ? "Aprobar versión"
          : "Retirar versión"}
    </Button>
  );
}
