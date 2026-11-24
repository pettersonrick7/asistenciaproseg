import Link from "next/link";

import { cn } from "@/lib/utils";

export type RowProps = {
  title: string;
  subtitle?: string;
  meta?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  href?: string;
  active?: boolean;
  dot?: React.ReactNode;
  className?: string;
};

export function Row({
  title,
  subtitle,
  meta,
  leading,
  trailing,
  href,
  active = false,
  dot,
  className,
}: RowProps) {
  const content = (
    <div
      className={cn(
        "flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-[var(--surface-3)]",
        active && "bg-[var(--surface-3)]",
        className,
      )}
    >
      {leading}
      {dot}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-[var(--foreground)]">
          {title}
        </div>
        {subtitle ? (
          <div className="truncate text-[13px] text-[var(--muted-foreground)]">
            {subtitle}
          </div>
        ) : null}
      </div>
      {meta ? (
        <div className="shrink-0 text-xs text-[var(--muted-foreground)]">{meta}</div>
      ) : null}
      {trailing}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block">
        {content}
      </Link>
    );
  }

  return content;
}
