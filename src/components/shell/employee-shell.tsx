"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";

import { logoutAction } from "@/features/auth/actions";
import { NavIconItem } from "@/components/shell/nav-icons";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS, navigationForRole } from "@/lib/auth/permissions";
import type { Profile } from "@/types/database";

export function EmployeeShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const groups = navigationForRole(profile.role);
  const navItems = groups.flatMap((g) => g.items);

  return (
    <div className="flex min-h-dvh flex-col pb-20">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="text-base font-bold tracking-tight text-[var(--primary)]">
              Asistencia
            </span>
            <Badge tone="neutral">{ROLE_LABELS[profile.role]}</Badge>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-[var(--muted-foreground)] sm:inline">
              {profile.full_name}
            </span>
            <ThemeToggle />
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--destructive)] transition-colors"
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        {children}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.match && item.match.some((m) => pathname.startsWith(m))) ||
              (item.href !== "/clock" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-1 px-3 text-xs font-medium transition-colors ${
                  isActive
                    ? "text-[var(--primary)] font-semibold"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }`}
              >
                <div
                  className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                    isActive ? "bg-[var(--primary-soft)]" : ""
                  }`}
                >
                  <NavIconItem name={item.icon} className="h-5 w-5" />
                </div>
                <span className="mt-0.5">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
