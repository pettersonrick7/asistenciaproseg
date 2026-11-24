import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  History,
  RotateCcw,
} from "lucide-react";

import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/input";
import {
  AUDIT_PAGE_SIZE,
  getAuditSnapshot,
  parseAuditFilters,
  type AuditFilters,
} from "@/features/audit/audit-data";
import {
  auditActionLabel,
  auditActionTone,
  auditEntityLabel,
  auditRoleLabel,
} from "@/features/audit/audit-labels";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

function buildAuditHref(filters: AuditFilters, page: number): string {
  const query = new URLSearchParams();

  if (filters.date) query.set("date", filters.date);
  if (filters.actor) query.set("actor", filters.actor);
  if (filters.action) query.set("action", filters.action);
  if (filters.entity) query.set("entity", filters.entity);
  if (page > 1) query.set("page", String(page));

  const queryString = query.toString();
  return queryString ? `/admin/audit?${queryString}` : "/admin/audit";
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string | string[];
    actor?: string | string[];
    action?: string | string[];
    entity?: string | string[];
    page?: string | string[];
  }>;
}) {
  await requireRole(ADMIN_ROLES);

  const params = await searchParams;
  const filters = parseAuditFilters(params);
  const snapshot = await getAuditSnapshot(filters);
  const actorMap = new Map(snapshot.actors.map((actor) => [actor.id, actor]));
  const activeFilterCount = [
    filters.date,
    filters.actor,
    filters.action,
    filters.entity,
  ].filter(Boolean).length;
  const firstResult = snapshot.total === 0 ? 0 : (snapshot.page - 1) * AUDIT_PAGE_SIZE + 1;
  const lastResult = Math.min(snapshot.page * AUDIT_PAGE_SIZE, snapshot.total);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bitácora de auditoría"
        description="Trazabilidad de cambios administrativos y operativos. Los datos respetan el alcance de la sesión y las políticas RLS."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{snapshot.total} eventos</Badge>
            {snapshot.pageCount > 0 ? (
              <Badge tone="info">
                Página {snapshot.page} de {snapshot.pageCount}
              </Badge>
            ) : null}
          </div>
        }
      />

      <Card>
        <CardContent className="p-4">
          <form
            action="/admin/audit"
            method="GET"
            className="grid gap-3 md:grid-cols-2 xl:grid-cols-[180px_minmax(220px,1fr)_minmax(220px,1fr)_minmax(180px,1fr)_auto]"
          >
            <Field label="Fecha operativa" htmlFor="audit-date">
              <Input id="audit-date" name="date" type="date" defaultValue={filters.date} />
            </Field>
            <Field label="Actor" htmlFor="audit-actor">
              <Select id="audit-actor" name="actor" defaultValue={filters.actor}>
                <option value="">Todos los actores</option>
                <option value="system">Sistema / sin actor</option>
                {snapshot.actors.map((actor) => (
                  <option key={actor.id} value={actor.id}>
                    {actor.full_name} · {auditRoleLabel(actor.role)}
                    {actor.active ? "" : " (inactivo)"}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Acción exacta" htmlFor="audit-action">
              <Input
                id="audit-action"
                name="action"
                defaultValue={filters.action}
                placeholder="Ej. payroll_week.approved"
                maxLength={120}
              />
            </Field>
            <Field label="Entidad exacta" htmlFor="audit-entity">
              <Input
                id="audit-entity"
                name="entity"
                defaultValue={filters.entity}
                placeholder="Ej. payroll_weeks"
                maxLength={120}
              />
            </Field>
            <div className="flex items-end gap-2">
              <button type="submit" className={buttonStyles({ className: "h-10" })}>
                <Filter className="h-4 w-4" aria-hidden="true" />
                Filtrar
              </button>
              {activeFilterCount > 0 ? (
                <Link
                  href="/admin/audit"
                  className={buttonStyles({
                    variant: "secondary",
                    className: "h-10",
                  })}
                  title="Limpiar filtros"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">Limpiar</span>
                </Link>
              ) : null}
            </div>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <span className="inline-flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              {activeFilterCount === 0
                ? "Sin filtros activos"
                : `${activeFilterCount} ${activeFilterCount === 1 ? "filtro activo" : "filtros activos"}`}
            </span>
            <span>·</span>
            <span>La fecha usa el huso operativo America/Hermosillo.</span>
          </div>
        </CardContent>
      </Card>

      {snapshot.error ? (
        <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-3 text-sm text-[var(--warning-strong)]">
          {snapshot.error}
        </div>
      ) : null}

      {!snapshot.error && snapshot.entries.length === 0 ? (
        <EmptyState
          icon={History}
          title="Sin eventos de auditoría"
          description="No hay registros que coincidan con los filtros seleccionados."
          action={
            activeFilterCount > 0
              ? { label: "Limpiar filtros", href: "/admin/audit" }
              : undefined
          }
        />
      ) : null}

      {!snapshot.error && snapshot.entries.length > 0 ? (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--muted)]/70">
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                      Fecha y hora
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                      Actor
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                      Acción
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                      Entidad
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                      Identificador
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.entries.map((entry) => {
                    const actor = entry.actor_id
                      ? actorMap.get(entry.actor_id)
                      : null;

                    return (
                      <tr
                        key={entry.id}
                        className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--muted)]/40"
                      >
                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <time
                            dateTime={entry.created_at}
                            className="block font-mono text-xs tabular-nums text-[var(--foreground)]"
                          >
                            {formatDateTime(entry.created_at)}
                          </time>
                        </td>
                        <td className="px-4 py-3 align-top">
                          {actor ? (
                            <div>
                              <p className="font-medium">{actor.full_name}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <Badge tone="neutral">
                                  {auditRoleLabel(actor.role)}
                                </Badge>
                                {!actor.active ? (
                                  <Badge tone="warning">Inactivo</Badge>
                                ) : null}
                              </div>
                            </div>
                          ) : entry.actor_id ? (
                            <div>
                              <p className="font-medium">Actor no disponible</p>
                              <p className="mt-1 max-w-40 truncate font-mono text-[11px] text-[var(--muted-foreground)]">
                                {entry.actor_id}
                              </p>
                            </div>
                          ) : (
                            <div>
                              <p className="font-medium">Sistema</p>
                              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                                Sin actor asociado
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <Badge tone={auditActionTone(entry.action)}>
                            {auditActionLabel(entry.action)}
                          </Badge>
                          <p className="mt-1.5 max-w-64 break-all font-mono text-[11px] text-[var(--muted-foreground)]">
                            {entry.action}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <Badge tone="info">{auditEntityLabel(entry.entity_table)}</Badge>
                          <p className="mt-1.5 break-all font-mono text-[11px] text-[var(--muted-foreground)]">
                            {entry.entity_table}
                          </p>
                        </td>
                        <td className="max-w-64 px-4 py-3 align-top font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
                          <span className="break-all">{entry.entity_id ?? "—"}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {!snapshot.error && snapshot.total > 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
            Mostrando {firstResult}–{lastResult} de {snapshot.total} eventos
          </p>
          <div className="flex items-center gap-2">
            {snapshot.page > 1 ? (
              <Link
                href={buildAuditHref(filters, snapshot.page - 1)}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Anterior
              </Link>
            ) : (
              <span
                className={buttonStyles({
                  variant: "secondary",
                  size: "sm",
                  className: "pointer-events-none opacity-45",
                })}
                aria-disabled="true"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Anterior
              </span>
            )}
            {snapshot.page < snapshot.pageCount ? (
              <Link
                href={buildAuditHref(filters, snapshot.page + 1)}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                Siguiente
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <span
                className={buttonStyles({
                  variant: "secondary",
                  size: "sm",
                  className: "pointer-events-none opacity-45",
                })}
                aria-disabled="true"
              >
                Siguiente
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
