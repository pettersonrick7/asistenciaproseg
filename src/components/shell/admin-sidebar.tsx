"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, X } from "lucide-react";

import { logoutAction } from "@/features/auth/actions";
import { NavIconItem } from "@/components/shell/nav-icons";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Badge } from "@/components/ui/badge";
import {
  ROLE_LABELS,
  PERSONAL_LINKS,
  homePathForRole,
  navigationForRole,
} from "@/lib/auth/permissions";
import type { Profile } from "@/types/database";

export function AdminSidebarShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = navigationForRole(profile.role);

  const initials = profile.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  const isItemActive = (href: string, match?: string[]) => {
    if (pathname === href) return true;
    if (match && match.some((m) => pathname.startsWith(m))) return true;
    if (href !== "/admin" && href !== "/clock" && pathname.startsWith(href)) return true;
    return false;
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between px-4 border-b border-[var(--sidebar-border)]">
          <Link
            href={homePathForRole(profile.role)}
            className="flex items-center gap-2 font-bold text-[var(--sidebar-foreground)] hover:opacity-90"
            onClick={() => setMobileOpen(false)}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--sidebar-primary)] text-[var(--sidebar-primary-foreground)] text-xs font-bold">
              A
            </div>
            <span className="text-base tracking-tight">Asistencia</span>
          </Link>
          <Badge tone="neutral" className="text-[10px]">
            {ROLE_LABELS[profile.role]}
          </Badge>
        </div>

        {/* Navigation Groups */}
        <nav className="space-y-4 px-3" aria-label="Menú principal">
          {groups.map((group, groupIdx) => (
            <div key={groupIdx} className="space-y-1">
              {group.label && (
                <p className="px-2 text-[11px] font-semibold tracking-wider text-[var(--muted-foreground)] uppercase">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isItemActive(item.href, item.match);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                        active
                          ? "bg-[var(--sidebar-primary)] text-[var(--sidebar-primary-foreground)] shadow-xs font-semibold"
                          : "text-[var(--sidebar-foreground)] hover:bg-[var(--sidebar-accent)] hover:text-[var(--sidebar-accent-foreground)]"
                      }`}
                    >
                      <NavIconItem
                        name={item.icon}
                        className={`h-4 w-4 ${active ? "text-current" : "text-[var(--muted-foreground)]"}`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Personal links section */}
          <div className="space-y-1 pt-2 border-t border-[var(--sidebar-border)]">
            <p className="px-2 text-[11px] font-semibold tracking-wider text-[var(--muted-foreground)] uppercase">
              Mi cuenta
            </p>
            <div className="space-y-0.5">
              {PERSONAL_LINKS.map((item) => {
                const active = isItemActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[var(--sidebar-primary)] text-[var(--sidebar-primary-foreground)] font-semibold"
                        : "text-[var(--muted-foreground)] hover:bg-[var(--sidebar-accent)] hover:text-[var(--sidebar-accent-foreground)]"
                    }`}
                  >
                    <NavIconItem name={item.icon} className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      </div>

      {/* User Footer */}
      <div className="border-t border-[var(--sidebar-border)] p-3">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--sidebar-accent)] p-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                {profile.full_name}
              </p>
              <p className="truncate text-[10px] text-[var(--muted-foreground)]">
                {ROLE_LABELS[profile.role]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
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
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[var(--background)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] sticky top-0 h-dvh">
        {navContent}
      </aside>

      {/* Mobile Drawer Backdrop & Slide-over */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[var(--sidebar)] border-r border-[var(--sidebar-border)] shadow-xl transition-transform duration-200 ease-in-out lg:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="relative h-full">
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="absolute top-3 right-3 rounded-md p-1.5 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
          {navContent}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--card)]/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-[var(--border)] p-2 text-[var(--foreground)] hover:bg-[var(--muted)]"
            aria-label="Abrir menú"
          >
            <Menu className="h-5 w-5" />
          </button>

          <span className="font-semibold text-sm text-[var(--foreground)]">
            Asistencia
          </span>

          <div className="flex items-center gap-2">
            <ThemeToggle />
          </div>
        </header>

        {/* Main page content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
