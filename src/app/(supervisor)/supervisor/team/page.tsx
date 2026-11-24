import Link from "next/link";
import { Users, PartyPopper } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import {
  DAY_STATE_LABELS,
  DAY_STATE_TONES,
  formatTime,
} from "@/features/attendance/labels";
import { getTeamStatus } from "@/features/attendance/team-status";
import { getTeamProfiles } from "@/features/supervision/team";
import { requireRole } from "@/lib/auth/guards";
import { SUPERVISION_ROLES } from "@/lib/auth/permissions";
import {
  formatDate,
  formatDateInputValue,
  formatDateTime,
} from "@/lib/utils";

export default async function SupervisorTeamPage() {
  const { profile } = await requireRole(SUPERVISION_ROLES);
  const team = await getTeamProfiles(profile);
  const { statuses, holidayName } = await getTeamStatus(
    team.map((employee) => employee.id),
  );

  const counts = statuses.reduce(
    (accumulator, status) => {
      accumulator[status.state] += 1;
      return accumulator;
    },
    {
      no_shift: 0,
      day_off: 0,
      holiday: 0,
      pending: 0,
      clocked_in: 0,
      closed: 0,
    },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi equipo"
        description={`${formatDate(formatDateInputValue(new Date()))} · Estado de la jornada en America/Hermosillo`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{statuses.length} personas</Badge>
            <Badge tone="info">{counts.clocked_in} con entrada</Badge>
            <Badge tone="success">{counts.closed} con salida</Badge>
            <Badge tone="warning">{counts.pending} pendientes</Badge>
          </div>
        }
      />

      {holidayName ? (
        <div className="flex items-center gap-3 rounded-xl border border-sky-500/20 bg-sky-500/10 p-4 text-sm text-sky-900 dark:text-sky-200">
          <PartyPopper className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
          <div>
            <span className="font-semibold">Hoy es feriado ({holidayName}).</span> No se requiere checada ordinaria.
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Personal asignado</CardTitle>
          <CardDescription>
            Solo se muestra el personal que tienes asignado. Los eventos
            originales no se pueden editar desde aquí.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {statuses.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No hay personal asignado"
              description={
                profile.role === "supervisor"
                  ? "Todavía no tienes personal asignado. Recursos Humanos debe crear la asignación."
                  : "No hay empleados activos registrados."
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    <th className="px-3 py-2 font-medium">Empleado</th>
                    <th className="px-3 py-2 font-medium">Turno</th>
                    <th className="px-3 py-2 font-medium">Estación</th>
                    <th className="px-3 py-2 font-medium">Entrada</th>
                    <th className="px-3 py-2 font-medium">Salida</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                    <th className="px-3 py-2 font-medium">Revisión</th>
                  </tr>
                </thead>
                <tbody>
                  {statuses.map((status) => (
                    <tr
                      key={status.employee.id}
                      className="border-b border-[var(--border)] align-top last:border-0 hover:bg-[var(--accent)]/30 transition"
                    >
                      <td className="px-3 py-3 font-medium">
                        {status.employee.full_name}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">
                        {status.shift
                          ? `${formatTime(status.shift.startTime)} – ${formatTime(status.shift.endTime)}`
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {status.site?.name ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-[var(--muted-foreground)]">
                        {status.clockIn
                          ? formatDateTime(status.clockIn.server_time)
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-[var(--muted-foreground)]">
                        {status.clockOut
                          ? formatDateTime(status.clockOut.server_time)
                          : "—"}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={DAY_STATE_TONES[status.state]}>
                          {DAY_STATE_LABELS[status.state]}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          href={`/supervisor/review?employee=${status.employee.id}`}
                          className="text-sm font-medium text-[var(--primary)] hover:underline"
                        >
                          Revisar
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
