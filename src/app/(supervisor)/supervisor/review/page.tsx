import Link from "next/link";
import { Users, PartyPopper, Info, Calendar } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { Field, Input } from "@/components/ui/input";
import {
  DAY_STATE_LABELS,
  DAY_STATE_TONES,
  formatTime,
} from "@/features/attendance/labels";
import { attendanceMessage } from "@/features/attendance/messages";
import { getTeamStatus } from "@/features/attendance/team-status";
import { getTeamProfiles } from "@/features/supervision/team";
import { requireRole } from "@/lib/auth/guards";
import { SUPERVISION_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  formatDate,
  formatDateInputValue,
  formatDateTime,
} from "@/lib/utils";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const REVIEW_LABELS = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  needs_correction: "Requiere corrección",
} as const;

const REVIEW_TONES = {
  pending: "warning",
  confirmed: "success",
  needs_correction: "error",
} as const;

function parseWorkDate(value: string | undefined): string {
  if (value && DATE_PATTERN.test(value)) {
    const parsed = new Date(`${value}T12:00:00Z`);

    if (!Number.isNaN(parsed.getTime())) {
      return value;
    }
  }

  return formatDateInputValue(new Date());
}

export default async function SupervisorReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; employee?: string }>;
}) {
  const { profile } = await requireRole(SUPERVISION_ROLES);
  const params = await searchParams;
  const workDate = parseWorkDate(params.date);
  const dateValue = new Date(`${workDate}T12:00:00Z`);
  const team = await getTeamProfiles(profile, dateValue);
  const selectedEmployeeId =
    params.employee && UUID_PATTERN.test(params.employee)
      ? params.employee
      : null;
  const selectedEmployee =
    team.find((employee) => employee.id === selectedEmployeeId) ?? null;

  if (selectedEmployee) {
    const supabase = await createClient();
    const [{ statuses }, { data: events }, { data: review }] =
      await Promise.all([
        getTeamStatus([selectedEmployee.id], dateValue),
        supabase
          .from("attendance_events")
          .select("*")
          .eq("employee_id", selectedEmployee.id)
          .eq("work_date", workDate)
          .order("server_time", { ascending: true }),
        supabase
          .from("daily_supervisor_reviews")
          .select("*")
          .eq("employee_id", selectedEmployee.id)
          .eq("work_date", workDate)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    const status = statuses[0] ?? null;
    const attempts = events ?? [];

    return (
      <div className="space-y-6">
        <PageHeader
          title={selectedEmployee.full_name}
          description={`Revisión del día: ${formatDate(workDate)}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/supervisor/review?date=${workDate}`}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
              >
                Volver a la lista
              </Link>
              <form method="get" className="flex items-center gap-2">
                <input type="hidden" name="employee" value={selectedEmployee.id} />
                <Input
                  id="date"
                  name="date"
                  type="date"
                  defaultValue={workDate}
                  className="h-9 py-1"
                />
                <button type="submit" className={buttonStyles({ size: "sm" })}>
                  Consultar
                </button>
              </form>
            </div>
          }
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Jornada</CardTitle>
              <CardDescription>
                Configuración aplicable a la fecha consultada.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <dl className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--muted)]/60 p-4">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    Turno
                  </dt>
                  <dd className="mt-1 font-mono font-medium">
                    {status?.shift
                      ? `${formatTime(status.shift.startTime)} – ${formatTime(status.shift.endTime)}`
                      : "Sin turno"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    Tolerancia
                  </dt>
                  <dd className="mt-1 font-mono font-medium">
                    {status?.shift
                      ? `${status.shift.graceMinutes} min`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    Estación
                  </dt>
                  <dd className="mt-1 font-medium">
                    {status?.site?.name ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    Estado
                  </dt>
                  <dd className="mt-1">
                    <Badge tone={DAY_STATE_TONES[status?.state ?? "no_shift"]}>
                      {DAY_STATE_LABELS[status?.state ?? "no_shift"]}
                    </Badge>
                  </dd>
                </div>
              </dl>

              <div className="rounded-xl border border-[var(--border)] p-4">
                <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)] font-medium">
                  Revisión registrada
                </p>
                {review ? (
                  <div className="mt-2 space-y-1">
                    <Badge tone={REVIEW_TONES[review.status]}>
                      {REVIEW_LABELS[review.status]}
                    </Badge>
                    <p className="font-mono text-xs text-[var(--muted-foreground)]">
                      {review.reviewed_at
                        ? formatDateTime(review.reviewed_at)
                        : "Sin fecha de revisión"}
                    </p>
                    {review.notes ? (
                      <p className="mt-2 text-sm leading-6">{review.notes}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                    Todavía no hay una revisión para este día.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Intentos de checada</CardTitle>
              <CardDescription>
                Eventos aceptados y rechazados. Los registros originales no se modifican.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {attempts.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="Sin intentos registrados"
                  description="No hay intentos de checada para esta fecha."
                />
              ) : (
                <ul className="space-y-2">
                  {attempts.map((event) => (
                    <li
                      key={event.id}
                      className="rounded-lg border border-[var(--border)] p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">
                          {event.kind === "in" ? "Entrada" : "Salida"}
                        </span>
                        <Badge
                          tone={
                            event.result === "accepted" ? "success" : "error"
                          }
                        >
                          {event.result === "accepted"
                            ? "Aceptado"
                            : "Rechazado"}
                        </Badge>
                      </div>
                      <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                        {formatDateTime(event.server_time)}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">
                        {event.result === "accepted"
                          ? [
                              event.late_minutes
                                ? `Retardo de ${event.late_minutes} min`
                                : null,
                              event.distance_m !== null
                                ? `Distancia ${Math.round(event.distance_m)} m`
                                : null,
                              event.accuracy_m !== null
                                ? `Precisión ${Math.round(event.accuracy_m)} m`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Sin observaciones."
                          : attendanceMessage(event.reason)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-3.5 text-xs text-[var(--muted-foreground)]">
          <Info className="h-4 w-4 shrink-0" />
          <span>
            La confirmación y solicitud de corrección desde esta vista se habilitan con el flujo de revisión diaria. Mientras tanto, documenta cualquier ajuste con Recursos Humanos.
          </span>
        </div>
      </div>
    );
  }

  const { statuses, holidayName } = await getTeamStatus(
    team.map((employee) => employee.id),
    dateValue,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Revisión de jornada"
        description={`${formatDate(workDate)} · Elige a una persona de tu equipo para inspeccionar sus registros.`}
        actions={
          <form method="get" className="flex items-center gap-2">
            <Field label="Fecha" htmlFor="date">
              <Input
                id="date"
                name="date"
                type="date"
                defaultValue={workDate}
                className="h-9 py-1"
              />
            </Field>
            <button type="submit" className={buttonStyles({ size: "sm" })}>
              Consultar
            </button>
          </form>
        }
      />

      {holidayName ? (
        <div className="flex items-center gap-3 rounded-xl border border-sky-500/20 bg-sky-500/10 p-4 text-sm text-sky-900 dark:text-sky-200">
          <PartyPopper className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
          <div>
            <span className="font-semibold">Feriado ({holidayName}).</span> No se requiere checada ordinaria.
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Equipo</CardTitle>
          <CardDescription>
            Selecciona a una persona para ver sus eventos y la revisión del día.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {statuses.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No hay personal asignado"
              description="No hay personal asignado para la fecha consultada."
            />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {statuses.map((status) => (
                <li
                  key={status.employee.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 hover:bg-[var(--accent)]/30 transition px-2 rounded-lg"
                >
                  <div>
                    <p className="font-medium">{status.employee.full_name}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {status.shift
                        ? `${formatTime(status.shift.startTime)} – ${formatTime(status.shift.endTime)}`
                        : "Sin turno"}
                      {status.site ? ` · ${status.site.name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={DAY_STATE_TONES[status.state]}>
                      {DAY_STATE_LABELS[status.state]}
                    </Badge>
                    <Link
                      href={`/supervisor/review?date=${workDate}&employee=${status.employee.id}`}
                      className="text-sm font-medium text-[var(--primary)] hover:underline"
                    >
                      Abrir
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
