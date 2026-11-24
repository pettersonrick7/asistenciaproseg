import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireAuthenticatedProfile } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { attendanceMessage } from "@/features/attendance/messages";
import { formatDate, formatDateTime } from "@/lib/utils";

export default async function HistoryPage() {
  const { profile } = await requireAuthenticatedProfile();
  const supabase = await createClient();

  const [{ data: events }, { data: sites }] = await Promise.all([
    supabase
      .from("attendance_events")
      .select("*")
      .eq("employee_id", profile.id)
      .order("server_time", { ascending: false })
      .limit(50),
    supabase.from("work_sites").select("id, name"),
  ]);

  const siteNames = new Map((sites ?? []).map((site) => [site.id, site.name]));
  const rows = events ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Mi historial
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Últimos 50 intentos de checada, incluidos los rechazados.
          </p>
        </div>
        <Link href="/clock" className={buttonStyles({ variant: "secondary" })}>
          Ir a checar
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Registros recientes</CardTitle>
          <CardDescription>
            Los eventos originales son inmutables. Las correcciones se guardan
            por separado y pasan por revisión.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
              Todavía no hay registros de asistencia.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    <th className="px-3 py-2 font-medium">Fecha</th>
                    <th className="px-3 py-2 font-medium">Evento</th>
                    <th className="px-3 py-2 font-medium">Resultado</th>
                    <th className="px-3 py-2 font-medium">Hora oficial</th>
                    <th className="px-3 py-2 font-medium">Estación</th>
                    <th className="px-3 py-2 font-medium">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((event) => (
                    <tr
                      key={event.id}
                      className="border-b border-[var(--border)] align-top last:border-0"
                    >
                      <td className="whitespace-nowrap px-3 py-3">
                        {formatDate(event.work_date)}
                      </td>
                      <td className="px-3 py-3">
                        {event.kind === "in" ? "Entrada" : "Salida"}
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          tone={
                            event.result === "accepted" ? "success" : "error"
                          }
                        >
                          {event.result === "accepted"
                            ? "Aceptado"
                            : "Rechazado"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {formatDateTime(event.server_time)}
                      </td>
                      <td className="px-3 py-3">
                        {event.site_id
                          ? (siteNames.get(event.site_id) ?? "Estación")
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-xs leading-5 text-[var(--muted-foreground)]">
                        {event.result === "accepted" ? (
                          <span>
                            {event.late_minutes
                              ? `Retardo de ${event.late_minutes} min. `
                              : ""}
                            {event.distance_m !== null
                              ? `Distancia ${Math.round(event.distance_m)} m. `
                              : ""}
                            {event.accuracy_m !== null
                              ? `Precisión ${Math.round(event.accuracy_m)} m.`
                              : ""}
                          </span>
                        ) : (
                          attendanceMessage(event.reason)
                        )}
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
