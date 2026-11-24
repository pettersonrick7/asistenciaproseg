"use client";

import { useFormStatus } from "react-dom";

import {
  Button,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";

export function SubmitButton({
  children,
  pendingLabel = "Guardando…",
  variant = "primary",
  size = "md",
  className,
  disabled,
  name,
  value,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  disabled?: boolean;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      className={className}
      disabled={disabled || pending}
      name={name}
      value={value}
      aria-disabled={disabled || pending}
    >
      {pending ? pendingLabel : children}
    </Button>
  );
}
