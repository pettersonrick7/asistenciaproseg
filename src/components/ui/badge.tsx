import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "success" | "warning" | "error" | "info";

const toneStyles: Record<BadgeTone, string> = {
  neutral: "bg-[var(--muted)] text-[var(--muted-foreground)]",
  success: "bg-[var(--success-soft)] text-[var(--success-strong)]",
  warning: "bg-[var(--warning-soft)] text-[var(--warning-strong)]",
  error: "bg-[var(--destructive-soft)] text-[var(--destructive-strong)]",
  info: "bg-[var(--info-soft)] text-[var(--info-strong)]",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        toneStyles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusDot({
  tone = "neutral",
  className,
}: {
  tone?: BadgeTone;
  className?: string;
}) {
  const dotTone: Record<BadgeTone, string> = {
    neutral: "bg-[var(--muted-foreground)]",
    success: "bg-[var(--ok)]",
    warning: "bg-[var(--warn)]",
    error: "bg-[var(--bad)]",
    info: "bg-[var(--accent-blue)]",
  };

  return (
    <span
      className={cn("inline-block h-2 w-2 rounded-full", dotTone[tone], className)}
      aria-hidden="true"
    />
  );
}
