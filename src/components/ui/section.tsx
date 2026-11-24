import { cn } from "@/lib/utils";

export function Section({
  title,
  count,
  defaultOpen = true,
  className,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details open={defaultOpen} className={cn("group", className)}>
      <summary className="flex cursor-pointer list-none items-center justify-between py-2 text-sm font-medium text-[var(--foreground)]">
        <span>
          {title}
          {count !== undefined ? (
            <span className="ml-2 text-[var(--muted-foreground)]">{count}</span>
          ) : null}
        </span>
        <span className="text-[var(--muted-foreground)] transition-transform group-open:rotate-180">
          ⌄
        </span>
      </summary>
      <div className="space-y-1 pb-4">{children}</div>
    </details>
  );
}
