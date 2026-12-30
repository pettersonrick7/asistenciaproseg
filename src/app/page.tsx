"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";

import { formatTimeInAppTz } from "@/lib/geo";
import { useBestLocation } from "@/lib/use-location";
import type { AttendanceEvent } from "@/lib/types";

type ResultKind =
  | "registered_in"
  | "registered_out"
  | "already_in"
  | "day_closed"
  | "already_recorded";

type ClockResult = {
  status: ResultKind;
  event?: AttendanceEvent;
  entry?: AttendanceEvent | null;
  exit?: AttendanceEvent | null;
};

type Phase = "pin" | "working" | "result";

const DAY_OPTIONS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"];

export default function GuardPage() {
  const [pin, setPin] = useState("");
  const [phase, setPhase] = useState<Phase>("pin");
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClockResult | null>(null);
  const [verifiedPin, setVerifiedPin] = useState<string | null>(null);
  const [clock, setClock] = useState("");
  const [dateLine, setDateLine] = useState("");
  const isStandalone = useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(display-mode: standalone)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true,
    () => false,
  );
  const { getBestLocation } = useBestLocation();
  const requestIdRef = useRef<string>(crypto.randomUUID());

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(
        new Intl.DateTimeFormat("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: "America/Hermosillo",
        }).format(now),
      );
      setDateLine(
        new Intl.DateTimeFormat("es-MX", {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "America/Hermosillo",
        }).format(now),
      );
    };
    tick();
    const iv = window.setInterval(tick, 1000);
    return () => window.clearInterval(iv);
  }, []);

  function appendDigit(d: string) {
    if (phase !== "pin") return;
    setError(null);
    setPin((p) => (d === "back" ? p.slice(0, -1) : p.length < 6 ? p + d : p));
  }

  function reset() {
    setPin("");
    setVerifiedPin(null);
    setResult(null);
    setError(null);
    setPhase("pin");
    requestIdRef.current = crypto.randomUUID();
  }

  async function callClock(action: "in" | "out", pinToUse: string) {
    setPhase("working");
    setError(null);
    try {
      if (!navigator.onLine) throw new Error("Sin internet. Conéctate a Wi-Fi o datos e intenta de nuevo.");
      setBusyLabel("Obteniendo ubicación GPS…");
      const fix = await getBestLocation();
      setBusyLabel(action === "in" ? "Registrando entrada…" : "Registrando salida…");
      const res = await fetch("/api/clock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: pinToUse,
          action,
          lat: fix.lat,
          lng: fix.lng,
          accuracyM: fix.accuracyM,
          clientRequestId: requestIdRef.current,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (ClockResult & { ok: boolean; code?: string; message?: string })
        | null;

      if (!data?.ok) {
        setPhase("pin");
        setError(data?.message ?? "No se pudo registrar. Intenta de nuevo.");
        if (data?.code === "bad_pin" || data?.code === "inactive" || data?.code === "rate_limited") {
          setPin("");
          setVerifiedPin(null);
        }
        requestIdRef.current = crypto.randomUUID();
        return;
      }

      if (data.status === "already_in") {
        setVerifiedPin(pinToUse);
      } else {
        setVerifiedPin(null);
        setPin("");
      }
      setResult(data);
      setPhase("result");
      requestIdRef.current = crypto.randomUUID();
    } catch (err) {
      setPhase("pin");
      setError(err instanceof Error ? err.message : "Error al registrar. Intenta de nuevo.");
      requestIdRef.current = crypto.randomUUID();
    }
  }

  const working = phase === "working";

  return (
    <main className="min-h-dvh bg-gray-900 text-white flex flex-col">
      <div
        className="mx-auto w-full max-w-md flex-1 flex flex-col px-5"
        style={{
          paddingTop: "max(2rem, calc(env(safe-area-inset-top, 0px) + 1rem))",
          paddingBottom: "max(1.5rem, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <header className="text-center">
          <p className="text-5xl font-bold tabular-nums tracking-tight">{clock || "--:--:--"}</p>
          <p className="mt-1 text-sm text-gray-300 capitalize">{dateLine}</p>
        </header>

        {phase === "result" && result ? (
          <ResultView result={result} onDone={reset} onClockOut={() => verifiedPin && callClock("out", verifiedPin)} working={working} />
        ) : (
          <>
            <h1 className="mt-8 text-center text-xl font-semibold">Ingresa tu PIN</h1>
            <p className="mt-1 text-center text-sm text-gray-400">
              Al registrar, verificamos que estés en tu punto de trabajo.
            </p>

            <div className="mt-6 flex justify-center gap-3" aria-label={`PIN de ${pin.length} dígitos`}>
              {Array.from({ length: 6 }).map((_, i) => (
                <span
                  key={i}
                  className={`h-4 w-4 rounded-full border-2 ${i < pin.length ? "bg-white border-white" : "border-gray-500"}`}
                />
              ))}
            </div>

            {error && (
              <div role="alert" className="mt-5 rounded-2xl bg-red-500/15 border border-red-400/40 px-4 py-3 text-center text-base font-medium text-red-200">
                {error}
              </div>
            )}

            <div className="mt-6 grid grid-cols-3 gap-3">
              {DAY_OPTIONS.map((d, i) =>
                d === "" ? (
                  <span key={i} />
                ) : (
                  <button
                    key={i}
                    type="button"
                    disabled={working}
                    onClick={() => appendDigit(d)}
                    className="h-16 rounded-2xl bg-white/10 text-3xl font-semibold active:bg-white/25 disabled:opacity-40"
                  >
                    {d === "back" ? "⌫" : d}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              disabled={working || pin.length < 4}
              onClick={() => callClock("in", pin)}
              className="mt-5 h-16 w-full rounded-2xl bg-blue-600 text-xl font-bold tracking-wide active:bg-blue-700 disabled:opacity-40"
            >
              {working ? busyLabel : "REGISTRAR ENTRADA"}
            </button>
            {pin.length > 0 && pin.length < 4 && (
              <p className="mt-2 text-center text-sm text-gray-400">Tu PIN es de 4 a 6 dígitos.</p>
            )}
            {working && (
              <p className="mt-2 text-center text-sm text-gray-300">No cierres la app mientras se registra…</p>
            )}
          </>
        )}

        <footer className="mt-auto pt-8 text-center text-xs text-gray-500">
          {!isStandalone && (
            <p className="mb-2">Para instalarla: menú ⋮ del navegador → “Agregar a pantalla principal”.</p>
          )}
          <Link href="/admin" className="underline underline-offset-4">
            Panel del supervisor
          </Link>
        </footer>
      </div>
    </main>
  );
}

function ResultView({
  result,
  onDone,
  onClockOut,
  working,
}: {
  result: ClockResult;
  onDone: () => void;
  onClockOut: () => void;
  working: boolean;
}) {
  const event = result.event;
  const entry = result.entry ?? (event?.type === "in" ? event : null);
  const exit = result.exit ?? (event?.type === "out" ? event : null);

  let title = "";
  let subtitle = "";
  let tone = "text-emerald-300";
  if (result.status === "registered_in" && event) {
    title = "✓ Entrada registrada";
    subtitle = `${event.guardName} · ${event.siteName} · ${event.createdAtIso ? formatTimeInAppTz(event.createdAtIso) : ""}`;
  } else if (result.status === "registered_out" && event) {
    title = "✓ Salida registrada";
    subtitle = `${event.guardName} · ${event.siteName} · ${event.createdAtIso ? formatTimeInAppTz(event.createdAtIso) : ""}`;
  } else if (result.status === "already_in" && entry) {
    title = "Ya tienes entrada";
    tone = "text-amber-300";
    subtitle = `${entry.guardName} entró a las ${entry.createdAtIso ? formatTimeInAppTz(entry.createdAtIso) : ""} en ${entry.siteName}.`;
  } else if (result.status === "day_closed") {
    title = "Jornada de hoy cerrada";
    tone = "text-sky-300";
    subtitle = entry
      ? `${entry.guardName}: entrada ${entry.createdAtIso ? formatTimeInAppTz(entry.createdAtIso) : ""}${exit?.createdAtIso ? ` · salida ${formatTimeInAppTz(exit.createdAtIso)}` : ""}.`
      : "Ya registraste tu salida de hoy.";
  } else {
    title = "Registrado";
    subtitle = event ? `${event.guardName} · ${event.siteName}` : "";
  }

  return (
    <div className="mt-10 flex flex-col items-center text-center">
      <p className={`text-3xl font-bold ${tone}`}>{title}</p>
      <p className="mt-3 max-w-sm text-lg text-gray-200">{subtitle}</p>

      {result.status === "already_in" && (
        <button
          type="button"
          disabled={working}
          onClick={onClockOut}
          className="mt-8 h-16 w-full rounded-2xl bg-amber-500 text-xl font-bold text-gray-900 active:bg-amber-400 disabled:opacity-40"
        >
          {working ? "Obteniendo GPS…" : "REGISTRAR SALIDA"}
        </button>
      )}

      <button
        type="button"
        onClick={onDone}
        className="mt-4 h-14 w-full rounded-2xl bg-white/10 text-lg font-semibold active:bg-white/20"
      >
        Listo
      </button>
    </div>
  );
}
