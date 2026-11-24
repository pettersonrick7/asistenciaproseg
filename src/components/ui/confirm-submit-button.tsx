"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

export function ConfirmSubmitButton({
  formId,
  title,
  description,
  confirmLabel,
  children,
  variant = "danger",
  size = "sm",
  pendingLabel = "Procesando…",
}: {
  formId: string;
  title: string;
  description: string;
  confirmLabel: string;
  children: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  pendingLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const { pending } = useFormStatus();

  const confirm = () => {
    setOpen(false);
    (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
  };

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        {pending ? pendingLabel : children}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant={variant}
            disabled={pending}
            onClick={confirm}
          >
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
