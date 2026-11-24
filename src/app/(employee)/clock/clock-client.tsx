"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { MapPin, Smartphone } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { DailyStatus } from "@/features/attendance/daily-status";
import type { Profile } from "@/types/database";
import { useGeolocation } from "@/features/attendance/useGeolocation";
import { getDeviceToken } from "@/features/devices/device-token";
import { registerAttendanceAction } from "@/features/attendance/actions";

const stateLabels = {
  no_shift: "Sin turno",
  day_off: "Descanso",
  holiday: "Feriado",
  pending: "Pendiente de entrada",
  clocked_in: "Entrada registrada",
  closed: "Jornada cerrada",
} as const;

export function ClockClient({
  profile,
  initialStatus,
}: {
  profile: Profile;
  initialStatus: DailyStatus;
}) {
  const [status] = useState(initialStatus);
  const [isPending, startTransition] = useTransition();
  const { captureLocation, loading: geoLoading } = useGeolocation();
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  // Reloj en vivo
  const [currentTime, setCurrentTime] = useState<string>("");

  useEffect(() => {
    function updateClock() {
      const now = new Date();
      setCurrentTime(
        new Intl.DateTimeFormat("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: "America/Hermosillo",
        }).format(now),
      );
    }
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleClockAction = async () => {
    startTransition(async () => {
      try {
        toast.loading("Obteniendo ubicación GPS precisa...", { id: "clock-toast" });

        // 1. Obtener ubicación
        const location = await captureLocation();

        toast.loading("Validando dispositivo...", { id: "clock-toast" });

        // 2. Obtener token del dispositivo
        const device = await getDeviceToken();
        if (!device) {
          toast.error("Este dispositivo no está vinculado. Por favor, vincúlalo primero.", {
            id: "clock-toast",
          });
          return;
        }

        // 3. Registrar asistencia
        toast.loading("Registrando asistencia...", { id: "clock-toast" });
        const kind = status.state === "clocked_in" ? "out" : "in";
        const formData = new FormData();
        formData.append("kind", kind);
        formData.append("lat", String(location.lat));
        formData.append("lng", String(location.lng));
        formData.append("accuracy_m", String(location.accuracy));
        formData.append("device_token", device.secret);
        formData.append("idempotency_key", idempotencyKey);

        const result = await registerAttendanceAction({ status: "idle" }, formData);

        if (result.status === "success") {
          toast.success(result.message ?? "Asistencia registrada correctamente.", {
            id: "clock-toast",
          });
          window.location.reload();
        } else {
          toast.error(result.message ?? "No se pudo registrar la checada.", {
            id: "clock-toast",
          });
        }
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : "Error al registrar asistencia.";
        toast.error(errorMsg, { id: "clock-toast" });
      }
    });
  };

  const showActionButton =
    status.state === "pending" || status.state === "clocked_in";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Encabezado con hora en vivo */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {profile.full_name}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--foreground)]">
            Mi checada
          </h1>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {formatDate(status.workDate)} · America/Hermosillo
          </p>
        </div>

        {currentTime && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-right shadow-xs">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Hora oficial
            </span>
            <span className="text-2xl font-mono font-bold tracking-tight tabular-nums text-[var(--foreground)]">
              {currentTime}
            </span>
          </div>
        )}
      </div>

      <Card>
        <CardHeader className="flex items-start justify-between gap-3 flex-row border-b border-[var(--border)] pb-4">
          <div className="space-y-1">
            <CardTitle className="text-lg">Estado de la jornada</CardTitle>
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {status.site
                ? `Estación: ${status.site.name} (${status.site.radius_m}m radio)`
                : "Sin estación asignada para hoy."}
            </CardDescription>
          </div>
          <Badge
            tone={
              status.state === "closed"
                ? "success"
                : status.state === "pending"
                  ? "warning"
                  : status.state === "clocked_in"
                    ? "info"
                    : "neutral"
            }
            className="text-xs px-2.5 py-1 font-semibold"
          >
            {stateLabels[status.state]}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {status.state === "no_shift" && (
            <p className="text-sm text-[var(--muted-foreground)]">
              No tienes un turno programado para hoy. Si consideras que es un error,
              contacta a Recursos Humanos o a tu supervisor.
            </p>
          )}

          {status.state === "day_off" && (
            <div className="rounded-lg bg-[var(--muted)] p-4 text-center">
              <p className="text-sm font-medium text-[var(--foreground)]">
                🌿 Hoy es tu día de descanso oficial
              </p>
              <p className="text-xs text-[var(--muted-foreground)] mt-1">
                No se requiere registro de entrada ni salida el día de hoy.
              </p>
            </div>
          )}

          {status.state === "holiday" && (
            <div className="rounded-lg bg-[var(--muted)] p-4 text-center">
              <p className="text-sm font-medium text-[var(--foreground)]">
                🎉 Hoy es día festivo: {status.holidayName}
              </p>
              <p className="text-xs text-[var(--muted-foreground)] mt-1">
                Día no laborable oficial.
              </p>
            </div>
          )}

          {status.shift && (
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--muted)]/50 p-4 text-sm">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Turno
                </dt>
                <dd className="mt-1 font-semibold text-[var(--foreground)]">
                  {status.shift.startTime.slice(0, 5)} –{" "}
                  {status.shift.endTime.slice(0, 5)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Tolerancia
                </dt>
                <dd className="mt-1 font-semibold text-[var(--foreground)]">
                  {status.shift.graceMinutes} min
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Entrada
                </dt>
                <dd className="mt-1 font-semibold text-[var(--success-strong)]">
                  {status.clockIn
                    ? formatDateTime(status.clockIn.server_time)
                    : "Pendiente"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Salida
                </dt>
                <dd className="mt-1 font-semibold text-[var(--info-strong)]">
                  {status.clockOut
                    ? formatDateTime(status.clockOut.server_time)
                    : "Pendiente"}
                </dd>
              </div>
            </dl>
          )}

          {/* Botón principal de Checada */}
          {showActionButton && (
            <div className="pt-2">
              <Button
                className="w-full h-16 text-lg font-bold shadow-md tracking-wider rounded-xl transition-transform active:scale-[0.98]"
                variant={status.state === "clocked_in" ? "secondary" : "primary"}
                onClick={handleClockAction}
                disabled={isPending || geoLoading}
              >
                {isPending || geoLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    {geoLoading ? "Obteniendo GPS..." : "Procesando..."}
                  </span>
                ) : status.state === "clocked_in" ? (
                  "REGISTRAR SALIDA"
                ) : (
                  "REGISTRAR ENTRADA"
                )}
              </Button>
            </div>
          )}

          {/* Enlaces de pie de tarjeta */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Link
                href="/history"
                className={buttonStyles({ variant: "ghost", size: "sm" })}
              >
                Ver historial
              </Link>
              <Link
                href="/incidents"
                className={buttonStyles({ variant: "ghost", size: "sm" })}
              >
                Reportar incidencia
              </Link>
            </div>

            <Link
              href="/bind"
              className={buttonStyles({ variant: "ghost", size: "sm" })}
            >
              <Smartphone className="h-3.5 w-3.5 mr-1" />
              Dispositivo
            </Link>
          </div>
        </CardContent>
      </Card>

      <p className="text-center text-xs text-[var(--muted-foreground)]">
        La geolocalización se activa únicamente al presionar el botón para validar tu cercanía a la estación.
      </p>
    </div>
  );
}
