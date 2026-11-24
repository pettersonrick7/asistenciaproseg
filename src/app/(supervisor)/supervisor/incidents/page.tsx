import Link from "next/link";
import { AlertCircle, ShieldAlert, CheckCircle2 } from "lucide-react";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { getTeamProfiles } from "@/features/supervision/team";
import { requireRole } from "@/lib/auth/guards";
import { SUPERVISION_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/utils";
import type {
  AbsenceStatus,
  AdjustmentStatus,
  Database,
} from "@/types/database";

const ABSENCE_LABELS: Record<AbsenceStatus, string> = {
  pending_review: "Pendiente de revisión",
  confirmed_absence: "Falta confirmada",
  justified: "Justificada",
  cancelled: "Cancelada",
};

const ABSENCE_TONES: Record<AbsenceStatus, BadgeTone> = {
  pending_review: "warning",
  confirmed_absence: "error",
  justified: "success",
  cancelled: "neutral",
};

const ADJUSTMENT_LABELS: Record<AdjustmentStatus, string> = {
  pending: "Pendiente",
  approved: "Aprobado",
  rejected: "Rechazado",
};

const ADJUSTMENT_TONES: Record<AdjustmentStatus, BadgeTone> = {
  pending: "warning",
  approved: "success",
  rejected: "error",
};

const ADJUSTMENT_KIND_LABELS = {
  add_event: "Agregar evento",
  replace_event: "Reemplazar evento",
  void_event: "Anular evento",
  justify_absence: "Justificar falta",
} as const;

export default async function SupervisorIncidentsPage() {
  const { profile } = await requireRole(SUPERVISION_ROLES);
  const team = await getTeamProfiles(profile);
  const teamIds = team.map((employee) => employee.id);
  const employeeNames = new Map(
    team.map((employee) => [employee.id, employee.full_name]),
  );

  const supabase = await createClient();
  let absences: Database["public"]["Tables"]["absence_cases"]["Row"][] = [];
  let adjustments: Database["public"]["Tables"]["attendance_adjustments"]["Row"][] =
    [];
  let incidentsError = false;

  if (teamIds.length > 0) {
    const [absencesResult, adjustmentsResult] = await Promise.all([
      supabase
        .from("absence_cases")
        .select("*")
        .in("employee_id", teamIds)
        .order("work_date", { ascending: false })
        .limit(100),
      supabase
        .from("attendance_adjustments")
        .select("*")
        .in("employee_id", teamIds)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    absences = absencesResult.data ?? [];
    adjustments = adjustmentsResult.data ?? [];
    incidentsError = Boolean(absencesResult.error || adjustmentsResult.error);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidencias del equipo"
        description="Faltas detectadas y solicitudes de corrección de las personas que tienes asignadas."
      />

      {incidentsError ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>No se pudieron cargar todas las incidencias. Por favor, recarga la página.</span>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Faltas</CardTitle>
          <CardDescription>
            Una falta pendiente no es definitiva hasta que Recursos Humanos la revisa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {absences.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Sin faltas registradas"
              description="No hay faltas registradas para tu equipo."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    <th className="px-3 py-2 font-medium">Empleado</th>
                    <th className="px-3 py-2 font-medium">Fecha</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                    <th className="px-3 py-2 font-medium">Nota de revisión</th>
                    <th className="px-3 py-2 font-medium">Revisada</th>
                    <th className="px-3 py-2 font-medium">Jornada</th>
                  </tr>
                </thead>
                <tbody>
                  {absences.map((absence) => (
                    <tr
                      key={absence.id}
                      className="border-b border-[var(--border)] align-top last:border-0 hover:bg-[var(--accent)]/30 transition"
                    >
                      <td className="px-3 py-3 font-medium">
                        {employeeNames.get(absence.employee_id) ??
                          "Empleado del equipo"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">
                        {formatDate(absence.work_date)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={ABSENCE_TONES[absence.status]}>
                          {ABSENCE_LABELS[absence.status]}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-xs text-[var(--muted-foreground)]">
                        {absence.review_note ?? "Sin notas"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-[var(--muted-foreground)]">
                        {absence.reviewed_at
                          ? formatDateTime(absence.reviewed_at)
                          : "Pendiente"}
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          href={`/supervisor/review?date=${absence.work_date}&employee=${absence.employee_id}`}
                          className="text-sm font-medium text-[var(--primary)] hover:underline"
                        >
                          Ver día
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

      <Card>
        <CardHeader>
          <CardTitle>Ajustes solicitados</CardTitle>
          <CardDescription>
            Solicitudes de corrección de eventos registradas por supervisión o Recursos Humanos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {adjustments.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="Sin ajustes solicitados"
              description="No hay solicitudes de corrección para tu equipo."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    <th className="px-3 py-2 font-medium">Empleado</th>
                    <th className="px-3 py-2 font-medium">Tipo</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                    <th className="px-3 py-2 font-medium">Motivo</th>
                    <th className="px-3 py-2 font-medium">Solicitada</th>
                  </tr>
                </thead>
                <tbody>
                  {adjustments.map((adjustment) => (
                    <tr
                      key={adjustment.id}
                      className="border-b border-[var(--border)] align-top last:border-0 hover:bg-[var(--accent)]/30 transition"
                    >
                      <td className="px-3 py-3 font-medium">
                        {employeeNames.get(adjustment.employee_id) ??
                          "Empleado del equipo"}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {ADJUSTMENT_KIND_LABELS[adjustment.adjustment_kind]}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={ADJUSTMENT_TONES[adjustment.status]}>
                          {ADJUSTMENT_LABELS[adjustment.status]}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-xs text-[var(--muted-foreground)]">
                        {adjustment.reason}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-[var(--muted-foreground)]">
                        {formatDateTime(adjustment.created_at)}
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
