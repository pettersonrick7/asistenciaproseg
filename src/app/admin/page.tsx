"use client";

import { useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from "firebase/firestore";

import { PointPicker, SitesMap, type SiteMapPoint } from "@/components/site-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { getLocalDateKey, formatTimeInAppTz } from "@/lib/geo";
import { getClientAuth, getClientDb } from "@/lib/firebase/client";
import type { AttendanceEvent, Guard, Site } from "@/lib/types";

type Tab = "hoy" | "guardias" | "puntos" | "reporte";

function todayKey(): string {
  return getLocalDateKey(new Date());
}

function mapAttendance(
  id: string,
  d: Record<string, unknown>,
): AttendanceEvent {
  const ts = d.createdAt as Timestamp | undefined;
  return {
    id,
    guardId: String(d.guardId ?? ""),
    guardName: String(d.guardName ?? ""),
    siteId: String(d.siteId ?? ""),
    siteName: String(d.siteName ?? ""),
    type: d.type === "out" ? "out" : "in",
    lat: Number(d.lat ?? 0),
    lng: Number(d.lng ?? 0),
    accuracyM: Number(d.accuracyM ?? 0),
    distanceM: Number(d.distanceM ?? 0),
    localDate: String(d.localDate ?? ""),
    createdAtIso: ts && typeof ts.toDate === "function" ? ts.toDate().toISOString() : null,
  };
}

function randomPin6(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(arr[0] % 1_000_000).padStart(6, "0");
}

const ADMIN_TABS: [Tab, string][] = [
  ["hoy", "Hoy"],
  ["guardias", "Guardias"],
  ["puntos", "Puntos"],
  ["reporte", "Reporte"],
];

function NavIcon({ kind }: { kind: Tab }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (kind) {
    case "hoy":
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9v11h14V9" />
          <path d="M9.5 20v-6h5v6" />
        </svg>
      );
    case "guardias":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5" />
          <circle cx="17" cy="9" r="2.6" />
          <path d="M17.2 14.7c2.2.3 3.8 2 3.8 4.8" />
        </svg>
      );
    case "puntos":
      return (
        <svg {...common}>
          <path d="M12 21.5s-7-5.7-7-11.5a7 7 0 1 1 14 0c0 5.8-7 11.5-7 11.5z" />
          <circle cx="12" cy="10" r="2.6" />
        </svg>
      );
    case "reporte":
      return (
        <svg {...common}>
          <path d="M4 20h16" />
          <path d="M7 20v-6" />
          <path d="M12 20V4" />
          <path d="M17 20v-9" />
        </svg>
      );
  }
}

export default function AdminPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("hoy");
  const [guards, setGuards] = useState<Guard[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [todayEvents, setTodayEvents] = useState<AttendanceEvent[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dark, setDark] = useState<boolean>(
    () => typeof document !== "undefined" && document.documentElement.classList.contains("dark"),
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("asistencia-theme", dark ? "dark" : "light");
    } catch {
      // localStorage no disponible: el tema solo dura la sesión.
    }
  }, [dark]);

  // Login form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(getClientAuth(), (u) => setUser(u));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const db = getClientDb();
    const unGuards = onSnapshot(
      query(collection(db, "guards"), orderBy("name")),
      (snap) =>
        setGuards(
          snap.docs.map((d) => {
            const g = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              name: String(g.name ?? ""),
              active: g.active === true,
              siteIds: Array.isArray(g.siteIds) ? (g.siteIds as string[]) : [],
            };
          }),
        ),
      () => setError("No se pudieron cargar los guardias."),
    );
    const unSites = onSnapshot(
      query(collection(db, "sites"), orderBy("name")),
      (snap) =>
        setSites(
          snap.docs.map((d) => {
            const s = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              name: String(s.name ?? ""),
              lat: Number(s.lat ?? 0),
              lng: Number(s.lng ?? 0),
              radiusM: Number(s.radiusM ?? 200),
              active: s.active === true,
              address: typeof s.address === "string" ? s.address : undefined,
            };
          }),
        ),
      () => setError("No se pudieron cargar los puntos."),
    );
    const unToday = onSnapshot(
      // ASC + reverse en cliente: el índice compuesto es ASC (DESC exige otro índice).
      query(
        collection(db, "attendance"),
        where("localDate", "==", todayKey()),
        orderBy("createdAt", "asc"),
        limit(500),
      ),
      (snap) =>
        setTodayEvents(snap.docs.map((d) => mapAttendance(d.id, d.data())).reverse()),
      () => setError("No se pudo cargar el registro de hoy (revisa los índices de Firestore)."),
    );
    return () => {
      unGuards();
      unSites();
      unToday();
    };
  }, [user]);

  async function guardApi(
    method: "POST" | "PATCH",
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; message?: string }> {
    if (!user) return { ok: false, message: "Sin sesión." };
    const token = await user.getIdToken();
    const res = await fetch("/api/admin/guards", {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    return (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; message?: string };
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(getClientAuth(), email.trim(), password);
    } catch {
      setError("Correo o contraseña incorrectos.");
    } finally {
      setLoggingIn(false);
    }
  }

  if (user === undefined) {
    return <main className="mx-auto max-w-md px-4 py-16 text-center text-sm">Cargando…</main>;
  }

  if (!user) {
    return (
      <main
        className="mx-auto max-w-md px-4 pb-10"
        style={{ paddingTop: "max(2.5rem, calc(env(safe-area-inset-top, 0px) + 1.5rem))" }}
      >
        <h1 className="text-2xl font-bold">Panel del supervisor</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Solo cuentas autorizadas. Los guardias no usan esta pantalla.
        </p>
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Ingresar</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <Label htmlFor="email">Correo</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="supervisor@empresa.com"
                />
              </div>
              <div>
                <Label htmlFor="password">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {error && <p className="text-sm font-medium text-red-600">{error}</p>}
              <Button type="submit" className="w-full" disabled={loggingIn}>
                {loggingIn ? "Ingresando…" : "Ingresar al panel"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main
      className="mx-auto max-w-5xl px-4 pb-28 md:pb-16"
      style={{ paddingTop: "max(1.25rem, calc(env(safe-area-inset-top, 0px) + 0.75rem))" }}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Panel de asistencia</h1>
          <p className="text-sm text-[var(--muted-foreground)]">{user.email}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setDark((d) => !d)}>
            {dark ? "☀️ Claro" : "🌙 Oscuro"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => signOut(getClientAuth())}>
            Salir
          </Button>
        </div>
      </header>

      {msg && (
        <p className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-900">
          {msg}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </p>
      )}

      <nav className="mt-5 hidden gap-2 pb-1 md:flex" aria-label="Secciones del panel">
        {ADMIN_TABS.map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </nav>

      {tab === "hoy" && <TodayTab events={todayEvents} sites={sites} dark={dark} />}
      {tab === "guardias" && (
        <GuardsTab
          guards={guards}
          sites={sites}
          guardApi={guardApi}
          setMsg={setMsg}
          setError={setError}
        />
      )}
      {tab === "puntos" && <SitesTab sites={sites} dark={dark} setMsg={setMsg} setError={setError} />}
      {tab === "reporte" && <ReportTab guards={guards} sites={sites} />}

      {/* Navbar inferior móvil */}
      <nav
        aria-label="Secciones del panel"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="grid grid-cols-4">
          {ADMIN_TABS.map(([key, label]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${
                  active ? "text-[var(--foreground)]" : "text-[var(--muted-foreground)]"
                }`}
              >
                <NavIcon kind={key} />
                {label}
                <span
                  className={`h-1 w-1 rounded-full ${active ? "bg-[var(--foreground)]" : "bg-transparent"}`}
                />
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}

/* ---------------------------------- Hoy ---------------------------------- */

function TodayTab({
  events,
  sites,
  dark,
}: {
  events: AttendanceEvent[];
  sites: Site[];
  dark: boolean;
}) {
  const mapPoints: SiteMapPoint[] = useMemo(() => {
    // Guardias con entrada sin salida (en turno ahora), por su punto de entrada.
    const activeBySite = new Map<string, string[]>();
    const byGuard = new Map<string, AttendanceEvent[]>();
    for (const e of events) {
      const arr = byGuard.get(e.guardId) ?? [];
      arr.push(e);
      byGuard.set(e.guardId, arr);
    }
    for (const arr of byGuard.values()) {
      const entry = arr.find((e) => e.type === "in");
      const hasOut = arr.some((e) => e.type === "out");
      if (entry && !hasOut) {
        const list = activeBySite.get(entry.siteId) ?? [];
        list.push(entry.guardName);
        activeBySite.set(entry.siteId, list);
      }
    }
    return sites.map((site) => {
      const siteEvents = events.filter((e) => e.siteId === site.id);
      const entriesToday = siteEvents.filter((e) => e.type === "in").length;
      const exitsToday = siteEvents.filter((e) => e.type === "out").length;
      const activeGuards = activeBySite.get(site.id) ?? [];
      return {
        site,
        activeGuards,
        entriesToday,
        exitsToday,
        status: !site.active
          ? ("inactive" as const)
          : activeGuards.length > 0
            ? ("active" as const)
            : siteEvents.length > 0
              ? ("done" as const)
              : ("none" as const),
      };
    });
  }, [events, sites]);
  const { entries, exits, onDuty } = useMemo(() => {
    const byGuard = new Map<string, AttendanceEvent[]>();
    for (const e of events) {
      const arr = byGuard.get(e.guardId) ?? [];
      arr.push(e);
      byGuard.set(e.guardId, arr);
    }
    let on = 0;
    for (const arr of byGuard.values()) {
      const hasIn = arr.some((e) => e.type === "in");
      const hasOut = arr.some((e) => e.type === "out");
      if (hasIn && !hasOut) on += 1;
    }
    return {
      entries: events.filter((e) => e.type === "in").length,
      exits: events.filter((e) => e.type === "out").length,
      onDuty: on,
    };
  }, [events]);

  return (
    <section className="mt-5 space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Entradas hoy" value={entries} />
        <StatCard label="Salidas hoy" value={exits} />
        <StatCard label="Ahora en turno" value={onDuty} />
      </div>
      <Card className="relative z-0 overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle>Mapa de puntos — hoy</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <SitesMap points={mapPoints} dark={dark} />
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--muted-foreground)]">
            <span>🟢 Con personal activo ahora ({mapPoints.filter((p) => p.status === "active").length})</span>
            <span>🟡 Registró hoy, sin personal en turno ({mapPoints.filter((p) => p.status === "done").length})</span>
            <span>🔴 Sin registro hoy ({mapPoints.filter((p) => p.status === "none").length})</span>
            <span>⚪ Desactivado ({mapPoints.filter((p) => p.status === "inactive").length})</span>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Registro de hoy</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {events.length === 0 ? (
            <p className="p-5 text-sm text-[var(--muted-foreground)]">Aún no hay registros hoy.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y bg-[var(--muted)]/60 text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                  <th className="px-4 py-2">Hora</th>
                  <th className="px-4 py-2">Guardia</th>
                  <th className="px-4 py-2">Tipo</th>
                  <th className="px-4 py-2">Punto</th>
                  <th className="px-4 py-2">Distancia</th>
                  <th className="px-4 py-2">Precisión GPS</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="border-b last:border-0">
                    <td className="px-4 py-2 tabular-nums">{e.createdAtIso ? formatTimeInAppTz(e.createdAtIso) : "—"}</td>
                    <td className="px-4 py-2 font-medium">{e.guardName}</td>
                    <td className="px-4 py-2">
                      <Badge tone={e.type === "in" ? "success" : "info"}>{e.type === "in" ? "Entrada" : "Salida"}</Badge>
                    </td>
                    <td className="px-4 py-2">{e.siteName}</td>
                    <td className="px-4 py-2 tabular-nums">{e.distanceM} m</td>
                    <td className="px-4 py-2 tabular-nums">±{e.accuracyM} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-2xl font-bold tabular-nums">{value}</p>
        <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">{label}</p>
      </CardContent>
    </Card>
  );
}

/* -------------------------------- Guardias ------------------------------- */

function GuardsTab({
  guards,
  sites,
  guardApi,
  setMsg,
  setError,
}: {
  guards: Guard[];
  sites: Site[];
  guardApi: (m: "POST" | "PATCH", b: Record<string, unknown>) => Promise<{ ok: boolean; message?: string }>;
  setMsg: (v: string | null) => void;
  setError: (v: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [siteIds, setSiteIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [newPin, setNewPin] = useState("");

  function toggleSite(id: string) {
    setSiteIds((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

  async function createGuard(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setError(null);
    const pinUsed = pin;
    const res = await guardApi("POST", { name: name.trim(), pin, siteIds });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "No se pudo crear el guardia.");
      return;
    }
    setMsg(`Guardia "${name.trim()}" creado. Su PIN es ${pinUsed} — entrégaselo en persona y no lo compartas por foto.`);
    setName("");
    setPin("");
    setSiteIds([]);
  }

  async function patch(id: string, body: Record<string, unknown>, successMsg: string) {
    setBusy(true);
    setMsg(null);
    setError(null);
    const res = await guardApi("PATCH", { id, ...body });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "No se pudo guardar.");
      return;
    }
    setMsg(successMsg);
    setEditingPinId(null);
    setNewPin("");
  }

  const siteNameById = new Map(sites.map((s) => [s.id, s.name]));

  return (
    <section className="mt-5 grid gap-4 lg:grid-cols-[380px_1fr]">
      <Card className="self-start">
        <CardHeader>
          <CardTitle>Nuevo guardia</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createGuard} className="space-y-4">
            <div>
              <Label htmlFor="g-name">Nombre completo</Label>
              <Input id="g-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Juan Pérez" />
            </div>
            <div>
              <Label htmlFor="g-pin">PIN (4 a 6 dígitos, recomendado 6)</Label>
              <div className="flex gap-2">
                <Input
                  id="g-pin"
                  required
                  inputMode="numeric"
                  autoComplete="off"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                />
                <Button type="button" variant="secondary" onClick={() => setPin(randomPin6())}>
                  Generar
                </Button>
              </div>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                El PIN se guarda hasheado. Anótalo/entregalo al guardia; no podrás verlo después.
              </p>
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Puntos permitidos</legend>
              <p className="text-xs text-[var(--muted-foreground)]">Sin marcar = puede checar en cualquier punto activo.</p>
              <div className="mt-2 space-y-1">
                {sites.filter((s) => s.active).map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={siteIds.includes(s.id)} onChange={() => toggleSite(s.id)} className="h-4 w-4" />
                    {s.name}
                  </label>
                ))}
                {sites.filter((s) => s.active).length === 0 && (
                  <p className="text-sm text-[var(--muted-foreground)]">No hay puntos activos todavía.</p>
                )}
              </div>
            </fieldset>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Guardando…" : "Crear guardia"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Guardias ({guards.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          {guards.length === 0 && <p className="text-sm text-[var(--muted-foreground)]">No hay guardias todavía.</p>}
          {guards.map((g) => (
            <div key={g.id} className="rounded-xl border border-[var(--border)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{g.name}</p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    PIN •••••• ·{" "}
                    {g.siteIds.length === 0
                      ? "Todos los puntos"
                      : g.siteIds.map((id) => siteNameById.get(id) ?? "(punto eliminado)").join(", ")}
                  </p>
                </div>
                <Badge tone={g.active ? "success" : "error"}>{g.active ? "Activo" : "Desactivado"}</Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => patch(g.id, { active: !g.active }, g.active ? "Guardia desactivado." : "Guardia activado.")}
                >
                  {g.active ? "Desactivar" : "Activar"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setEditingPinId(editingPinId === g.id ? null : g.id); setNewPin(""); }}>
                  Cambiar PIN
                </Button>
              </div>
              {editingPinId === g.id && (
                <form
                  className="mt-3 flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void patch(g.id, { pin: newPin }, `PIN actualizado para ${g.name}. El nuevo PIN es ${newPin}.`);
                  }}
                >
                  <div className="min-w-36 flex-1">
                    <Label htmlFor={`pin-${g.id}`}>Nuevo PIN</Label>
                    <Input
                      id={`pin-${g.id}`}
                      required
                      inputMode="numeric"
                      autoComplete="off"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="4 a 6 dígitos"
                    />
                  </div>
                  <Button type="button" variant="secondary" onClick={() => setNewPin(randomPin6())}>Generar</Button>
                  <Button type="submit" disabled={busy || newPin.length < 4}>Guardar PIN</Button>
                </form>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}

/* --------------------------------- Puntos -------------------------------- */

function SitesTab({
  sites,
  dark,
  setMsg,
  setError,
}: {
  sites: Site[];
  dark: boolean;
  setMsg: (v: string | null) => void;
  setError: (v: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radiusM, setRadiusM] = useState("200");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);

  function useMyLocation() {
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(String(pos.coords.latitude));
        setLng(String(pos.coords.longitude));
        setLocating(false);
        setMsg("Ubicación capturada. Verifica el nombre y el radio antes de guardar.");
      },
      () => {
        setLocating(false);
        setError("No se pudo obtener tu ubicación. Activa el GPS e intenta de nuevo (requiere HTTPS).");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  function startEdit(s: Site) {
    setEditingId(s.id);
    setName(s.name);
    setLat(String(s.lat));
    setLng(String(s.lng));
    setRadiusM(String(s.radiusM));
  }

  function cancelEdit() {
    setEditingId(null);
    setName("");
    setLat("");
    setLng("");
    setRadiusM("200");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const latN = Number(lat);
    const lngN = Number(lng);
    if (!Number.isFinite(latN) || !Number.isFinite(lngN) || latN < -90 || latN > 90 || lngN < -180 || lngN > 180) {
      setError("Coordenadas inválidas. Usa el botón “Usar mi ubicación” estando en el punto.");
      return;
    }
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      const db = getClientDb();
      if (editingId) {
        await updateDoc(doc(db, "sites", editingId), {
          name: name.trim(),
          lat: latN,
          lng: lngN,
          radiusM: Number(radiusM),
          updatedAt: serverTimestamp(),
        });
        setMsg("Punto actualizado.");
      } else {
        await addDoc(collection(db, "sites"), {
          name: name.trim(),
          lat: latN,
          lng: lngN,
          radiusM: Number(radiusM),
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setMsg("Punto creado.");
      }
      cancelEdit();
    } catch {
      setError("No se pudo guardar el punto.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(s: Site) {
    setError(null);
    try {
      await updateDoc(doc(getClientDb(), "sites", s.id), { active: !s.active, updatedAt: serverTimestamp() });
      setMsg(s.active ? "Punto desactivado." : "Punto activado.");
    } catch {
      setError("No se pudo cambiar el estado del punto.");
    }
  }

  return (
    <section className="mt-5 grid gap-4 lg:grid-cols-[380px_1fr]">
      <Card className="self-start">
        <CardHeader>
          <CardTitle>{editingId ? "Editar punto" : "Nuevo punto de trabajo"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div>
              <Label htmlFor="s-name">Nombre del punto</Label>
              <Input id="s-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Bodega Norte" />
            </div>
            <Button type="button" variant="secondary" className="w-full" onClick={useMyLocation} disabled={locating}>
              {locating ? "Obteniendo GPS…" : "📍 Usar mi ubicación actual"}
            </Button>
            <PointPicker
              lat={lat.trim() === "" || !Number.isFinite(Number(lat)) ? null : Number(lat)}
              lng={lng.trim() === "" || !Number.isFinite(Number(lng)) ? null : Number(lng)}
              radiusM={Number(radiusM) || 200}
              dark={dark}
              onPick={(newLat, newLng) => {
                setLat(newLat.toFixed(6));
                setLng(newLng.toFixed(6));
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="s-lat">Latitud</Label>
                <Input id="s-lat" required inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="27.9239" />
              </div>
              <div>
                <Label htmlFor="s-lng">Longitud</Label>
                <Input id="s-lng" required inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="-110.9087" />
              </div>
            </div>
            <div>
              <Label htmlFor="s-radius">Radio permitido (metros)</Label>
              <select
                id="s-radius"
                value={radiusM}
                onChange={(e) => setRadiusM(e.target.value)}
                className="block w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm shadow-sm"
              >
                {[100, 150, 200, 300, 500].map((r) => (
                  <option key={r} value={r}>{r} m</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                Consejo: crea el punto estando físicamente ahí. Radio chico = más estricto; muy chico puede fallar por precisión del GPS.
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Guardando…" : editingId ? "Guardar cambios" : "Crear punto"}
            </Button>
            {editingId && (
              <Button type="button" variant="ghost" className="w-full" onClick={cancelEdit}>
                Cancelar edición
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Puntos ({sites.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          {sites.length === 0 && <p className="text-sm text-[var(--muted-foreground)]">No hay puntos todavía.</p>}
          {sites.map((s) => (
            <div key={s.id} className="rounded-xl border border-[var(--border)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs tabular-nums text-[var(--muted-foreground)]">
                    {s.lat.toFixed(5)}, {s.lng.toFixed(5)} · radio {s.radiusM} m
                  </p>
                </div>
                <Badge tone={s.active ? "success" : "error"}>{s.active ? "Activo" : "Desactivado"}</Badge>
              </div>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => startEdit(s)}>Editar</Button>
                <Button size="sm" variant="ghost" onClick={() => void toggleActive(s)}>
                  {s.active ? "Desactivar" : "Activar"}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}

/* --------------------------------- Reporte ------------------------------- */

function ReportTab({ guards, sites }: { guards: Guard[]; sites: Site[] }) {
  const today = todayKey();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [guardId, setGuardId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [rows, setRows] = useState<AttendanceEvent[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!guardId || r.guardId === guardId) && (!siteId || r.siteId === siteId),
      ),
    [rows, guardId, siteId],
  );

  async function search() {
    setBusy(true);
    setError(null);
    try {
      const db = getClientDb();
      const snap = await getDocs(
        query(
          collection(db, "attendance"),
          where("localDate", ">=", from),
          where("localDate", "<=", to),
          orderBy("createdAt", "asc"),
          limit(2000),
        ),
      );
      setRows(snap.docs.map((d) => mapAttendance(d.id, d.data() as Record<string, unknown>)));
      setSearched(true);
    } catch {
      setError("Error al buscar. Revisa que el rango sea válido e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  function downloadCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const header = ["Fecha", "Hora", "Guardia", "Tipo", "Punto", "Distancia (m)", "Precisión GPS (m)", "Latitud", "Longitud"];
    const lines = filtered.map((r) =>
      [
        r.localDate,
        r.createdAtIso ? formatTimeInAppTz(r.createdAtIso) : "",
        r.guardName,
        r.type === "in" ? "Entrada" : "Salida",
        r.siteName,
        r.distanceM,
        r.accuracyM,
        r.lat,
        r.lng,
      ]
        .map(esc)
        .join(","),
    );
    const blob = new Blob([[header.map(esc).join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `asistencia-${from}-a-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mt-5 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Reporte simple</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="r-from">Desde</Label>
              <Input id="r-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="r-to">Hasta</Label>
              <Input id="r-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="r-guard">Guardia</Label>
              <select id="r-guard" value={guardId} onChange={(e) => setGuardId(e.target.value)} className="block w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm shadow-sm">
                <option value="">Todos</option>
                {guards.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="r-site">Punto</Label>
              <select id="r-site" value={siteId} onChange={(e) => setSiteId(e.target.value)} className="block w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm shadow-sm">
                <option value="">Todos</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void search()} disabled={busy || !from || !to}>
              {busy ? "Buscando…" : "Buscar"}
            </Button>
            <Button variant="secondary" onClick={downloadCsv} disabled={filtered.length === 0}>
              Descargar CSV ({filtered.length})
            </Button>
          </div>
          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          <p className="text-xs text-[var(--muted-foreground)]">
            El reporte busca máximo 2,000 registros por rango. Para nómina mensual por guardia, filtra por guardia y rango de fechas.
          </p>
        </CardContent>
      </Card>

      {searched && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            {filtered.length === 0 ? (
              <p className="p-5 text-sm text-[var(--muted-foreground)]">Sin registros en este rango/filtro.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-[var(--muted)]/60 text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                    <th className="px-4 py-2">Fecha</th>
                    <th className="px-4 py-2">Hora</th>
                    <th className="px-4 py-2">Guardia</th>
                    <th className="px-4 py-2">Tipo</th>
                    <th className="px-4 py-2">Punto</th>
                    <th className="px-4 py-2">Distancia</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="px-4 py-2 tabular-nums">{r.localDate}</td>
                      <td className="px-4 py-2 tabular-nums">{r.createdAtIso ? formatTimeInAppTz(r.createdAtIso) : "—"}</td>
                      <td className="px-4 py-2 font-medium">{r.guardName}</td>
                      <td className="px-4 py-2">{r.type === "in" ? "Entrada" : "Salida"}</td>
                      <td className="px-4 py-2">{r.siteName}</td>
                      <td className="px-4 py-2 tabular-nums">{r.distanceM} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
