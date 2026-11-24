"use client";

import { useEffect } from "react";
import { toast } from "sonner";

import type { ConfigActionState } from "@/features/admin/config";

export function useActionToast(state?: ConfigActionState) {
  useEffect(() => {
    if (!state?.message || state.status === "idle") return;
    if (state.status === "success") toast.success(state.message);
    else toast.error(state.message);
  }, [state]);
}
