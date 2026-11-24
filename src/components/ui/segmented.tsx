import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export function Segmented({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] p-1",
        className,
      )}
      {...props}
    />
  );
}

export function SegmentedItem({
  active = false,
  className,
  ...props
}: ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
        className,
      )}
      {...props}
    />
  );
}
