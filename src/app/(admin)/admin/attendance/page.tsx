import Link from "next/link";
import { Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { getAdminAttendanceForDate } from "@/features/attendance/admin-attendance";
import { getAdminAttendanceDetail } from "@/features/attendance/admin-attendance-detail";
import { createClient } from "@/lib/supabase/server";
import { formatDateInputValue } from "@/lib/utils";
import {
  AbsenceResolutionForm,
  AttendanceAdjustmentRequestForm,
  AttendanceAdjustmentReviewForm,
} from "@/app/(admin)/admin/attendance/attendance-manual-forms";

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function statusBadge(status: string) {
  switch (status) {
    case "on_time": return <Badge tone="success">A tiempo</Badge>;
    case "late": return <Badge tone="warning">Retardo</Badge>;
    case "on_shift": return <Badge tone="info">En turno</Badge>;
    case "incomplete": return <Badge tone="warning">Incompleto</Badge>;
    case "absent": return <Badge tone="error">Falta</Badge>;
    case "day_off": return <Badge tone="neutral">Descanso</Badge>;
    case "holiday": return <Badge tone="neutral">Feriado</Badge>;
    case "no_shift": return <Badge tone="neutral">Sin turno</Badge>;
    default: return <Badge tone="neutral">{status}</Badge>;
  }
}

export default async function AdminAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string | string[];
    search?: string | string[];
    status?: string | string[];
    siteId?: string | string[];
    employeeId?: string | string[];
    workDate?: string | string[];
  }>;
}) {
  await requireRole(ADMIN_ROLES);
  const params = await searchParams;
  const date = firstValue(params.date) ?? formatDateInputValue(new Date());
  const search = firstValue(params.search) ?? "";
  const status = firstValue(params.status) ?? "all";
  const siteId = firstValue(params.siteId) ?? "";
  const employeeId = firstValue(params.employeeId) ?? "";
  const workDate = firstValue(params.workDate) ?? date;
  const [rows, detail, sitesResult] = await Promise.all([
    getAdminAttendanceForDate(date, { search, status, siteId }),
    employeeId ? getAdminAttendanceDetail(employeeId, workDate) : Promise.resolve(null),
    createClient().then(async (supabase) => supabase.from("work_sites").select("id, name").eq("active", true).order("name")),
  ]);
  const sites = sitesResult.data ?? [];

  const present = rows.filter((row) => ["on_time", "late", "on_shift"].includes(row.status)).length;
  const late = rows.filter((row) => row.status === "late").length;
  const absent = rows.filter((row) => row.status === "absent").length;
  const rejected = rows.filter((row) => row.hasRejectedEvents).length;
  const totalLateMinutes = rows.reduce((sum, row) => sum + (row.lateMinutes ?? 0), 0);

  const makeHref = (updates: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    query.set("date", date);
    if (search) query.set("search", search);
    if (status && status !== "all") query.set("status", status);
    if (siteId) query.set("siteId", siteId);
    Object.entries(updates).forEach(([key, value]) => {
      if (value) query.set(key, value);
      else query.delete(key);
    });
    return `/admin/attendance?${query.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asistencia en Vivo"
        description={`Monitor operativo para ${date}. Los eventos aceptados y rechazados permanecen inmutables.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{rows.length} empleados</Badge>
            <Badge tone="success">{present} presentes</Badge>
            <Badge tone="warning">{late} retardos</Badge>
            <Badge tone="error">{absent} faltas</Badge>
          </div>
        }
      />

      <Card>
        <CardContent className="p-4">
          <form action="/admin/attendance" method="GET" className="grid gap-3 md:grid-cols-[180px_minmax(180px,1fr)_180px_180px_auto]">
            <input type="date" name="date" defaultValue={date} className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm" />
            <input type="search" name="search" defaultValue={search} placeholder="Nombre o código" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm" />
            <select name="status" defaultValue={status} className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm">
              <option value="all">Todos los estados</option>
              <option value="on_time">A tiempo</option>
              <option value="late">Retardo</option>
              <option value="on_shift">En turno</option>
              <option value="incomplete">Incompleto</option>
              <option value="absent">Falta</option>
              <option value="day_off">Descanso</option>
              <option value="holiday">Feriado</option>
              <option value="no_shift">Sin turno</option>
            </select>
            <select name="siteId" defaultValue={siteId} className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm">
              <option value="">Todas las estaciones</option>
              {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
            </select>
            <button type="submit" className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">Filtrar</button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Link href={makeHref({ date: formatDateInputValue(new Date()), employeeId: undefined, workDate: undefined })} className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium hover:bg-[var(--muted)]">Hoy</Link>
            {search || status !== "all" || siteId ? <Link href={makeHref({ search: undefined, status: undefined, siteId: undefined, employeeId: undefined, workDate: undefined })} className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium hover:bg-[var(--muted)]">Limpiar filtros</Link> : null}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Presentes</p><p className="mt-1 text-2xl font-semibold tabular-nums">{present} / {rows.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Retardos</p><p className="mt-1 text-2xl font-semibold tabular-nums">{late}</p><p className="text-xs text-[var(--muted-foreground)]">{totalLateMinutes} min acumulados</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Faltas</p><p className="mt-1 text-2xl font-semibold tabular-nums">{absent}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Con rechazos</p><p className="mt-1 text-2xl font-semibold tabular-nums">{rejected}</p><p className="text-xs text-[var(--muted-foreground)]">Intentos conservados</p></CardContent></Card>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Users} title="Sin empleados" description="No hay empleados que coincidan con los filtros seleccionados." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-[var(--border)] bg-[var(--muted)]"><th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Empleado</th><th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Estación</th><th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Turno</th><th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Entrada / salida</th><th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Horas</th><th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Estado</th><th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Detalle</th></tr></thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.employeeId} className="border-b border-[var(--border)] hover:bg-[var(--muted)]/50">
                      <td className="px-4 py-3"><p className="font-medium">{row.employeeName}</p><p className="text-xs text-[var(--muted-foreground)] tabular-nums">{row.employeeCode}</p></td>
                      <td className="px-4 py-3 text-xs">{row.siteName ?? "—"}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">{row.scheduledStart && row.scheduledEnd ? `${row.scheduledStart} – ${row.scheduledEnd}` : "—"}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">{row.clockIn ? new Date(row.clockIn).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Hermosillo" }) : "—"}{row.clockOut ? ` / ${new Date(row.clockOut).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Hermosillo" })}` : ""}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">{row.workedHours !== null ? `${row.workedHours}h` : "—"}</td>
                      <td className="px-4 py-3">{statusBadge(row.status)}</td>
                      <td className="px-4 py-3"><Link href={makeHref({ employeeId: row.employeeId, workDate: date })} className="text-xs font-medium text-[var(--primary)] hover:underline">Abrir detalle</Link>{row.hasRejectedEvents ? <Badge tone="warning" className="ml-2">Rechazo</Badge> : null}{row.hasApprovedCorrections ? <Badge tone="info" className="ml-2">Corrección</Badge> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {employeeId && detail ? (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/30" role="dialog" aria-modal="true" aria-label="Detalle de asistencia">
          <div className="h-full w-full max-w-2xl overflow-y-auto border-l border-[var(--border)] bg-[var(--card)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Detalle de asistencia</p><h2 className="mt-1 text-xl font-semibold">{detail.profile?.full_name ?? "Empleado"}</h2><p className="text-sm text-[var(--muted-foreground)] tabular-nums">{detail.workDate}</p></div>
              <Link href={makeHref({ employeeId: undefined, workDate: undefined })} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--muted)]">Cerrar</Link>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[var(--border)] p-3"><p className="text-xs text-[var(--muted-foreground)]">Estado efectivo</p><div className="mt-2">{statusBadge(detail.effective.state === "worked" ? "on_time" : detail.effective.state === "incomplete" ? "incomplete" : detail.effective.state === "day_off" ? "day_off" : detail.effective.state === "holiday" ? "holiday" : "no_shift")}</div></div>
              <div className="rounded-lg border border-[var(--border)] p-3"><p className="text-xs text-[var(--muted-foreground)]">Tiempo trabajado</p><p className="mt-2 text-lg font-semibold tabular-nums">{detail.effective.workedMinutes} min</p></div>
              <div className="rounded-lg border border-[var(--border)] p-3"><p className="text-xs text-[var(--muted-foreground)]">Turno aplicable</p><p className="mt-2 text-sm tabular-nums">{detail.schedule || detail.exception ? `${detail.schedule?.start_time?.slice(0, 5) ?? "—"} – ${detail.schedule?.end_time?.slice(0, 5) ?? "—"}` : "Sin turno"}</p><p className="mt-1 text-xs text-[var(--muted-foreground)]">{detail.site?.name ?? "Sin estación de referencia"}</p></div>
              <div className="rounded-lg border border-[var(--border)] p-3"><p className="text-xs text-[var(--muted-foreground)]">Entrada / salida efectiva</p><p className="mt-2 text-sm tabular-nums">{detail.effective.effectiveClockIn ? new Date(detail.effective.effectiveClockIn).toLocaleString("es-MX", { timeZone: "America/Hermosillo" }) : "—"} / {detail.effective.effectiveClockOut ? new Date(detail.effective.effectiveClockOut).toLocaleString("es-MX", { timeZone: "America/Hermosillo" }) : "—"}</p></div>
            </div>

            <section className="mt-6"><h3 className="text-sm font-semibold">Línea de tiempo y evidencia</h3><div className="mt-2 space-y-2">{detail.rawEvents.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">Sin eventos.</p> : detail.rawEvents.map((event) => <div key={event.id} className="rounded-lg border border-[var(--border)] p-3 text-sm"><div className="flex justify-between gap-3"><span className="font-medium">{event.kind === "in" ? "Entrada" : "Salida"}</span><Badge tone={event.result === "accepted" ? "success" : "warning"}>{event.result === "accepted" ? "Aceptado" : "Rechazado"}</Badge></div><p className="mt-1 text-xs tabular-nums text-[var(--muted-foreground)]">{new Date(event.server_time).toLocaleString("es-MX", { timeZone: "America/Hermosillo" })}</p>{event.result === "rejected" ? <p className="mt-1 text-xs text-[var(--destructive-strong)]">{event.reason ?? "Intento rechazado"}</p> : null}{event.distance_m !== null ? <p className="mt-1 text-xs text-[var(--muted-foreground)]">Distancia reportada: {Math.round(event.distance_m)} m · precisión GPS: {event.accuracy_m ?? "—"} m</p> : null}</div>)}</div></section>

            <section className="mt-6"><h3 className="text-sm font-semibold">Ausencia y revisión</h3>{detail.absence ? <div className="mt-2"><Badge tone={detail.absence.status === "justified" ? "success" : "warning"}>{detail.absence.status}</Badge>{detail.absence.review_note ? <p className="mt-2 text-sm">{detail.absence.review_note}</p> : null}<div className="mt-3"><AbsenceResolutionForm absenceId={detail.absence.id} /></div></div> : <p className="mt-2 text-sm text-[var(--muted-foreground)]">Sin caso de ausencia.</p>}{detail.review ? <p className="mt-3 text-xs text-[var(--muted-foreground)]">Revisión de supervisor: {detail.review.status}</p> : null}</section>

            <section className="mt-6"><h3 className="text-sm font-semibold">Correcciones</h3>{detail.adjustments.length === 0 ? <p className="mt-2 text-sm text-[var(--muted-foreground)]">No hay solicitudes registradas.</p> : <div className="mt-2 space-y-3">{detail.adjustments.map((adjustment) => <div key={adjustment.id} className="rounded-lg border border-[var(--border)] p-3"><div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">{adjustment.adjustment_kind}</span><Badge tone={adjustment.status === "approved" ? "success" : adjustment.status === "rejected" ? "error" : "warning"}>{adjustment.status}</Badge></div><p className="mt-1 text-xs text-[var(--muted-foreground)]">{adjustment.reason}</p>{adjustment.status === "pending" ? <div className="mt-3"><AttendanceAdjustmentReviewForm adjustmentId={adjustment.id} /></div> : null}</div>)}</div>}</section>

            <section className="mt-6"><h3 className="text-sm font-semibold">Solicitar resolución</h3><p className="mt-1 text-xs text-[var(--muted-foreground)]">La corrección no modifica el evento original; queda en una revisión independiente.</p><div className="mt-3"><AttendanceAdjustmentRequestForm employeeId={employeeId} workDate={detail.workDate} events={detail.rawEvents.map((event) => ({ id: event.id, kind: event.kind, server_time: event.server_time, result: event.result }))} /></div></section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
