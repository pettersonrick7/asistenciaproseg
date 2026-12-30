import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";

import { getAdminDb } from "@/lib/firebase/admin";
import { APP_TIMEZONE, getLocalDateKey, haversineM } from "@/lib/geo";
import { isValidPinFormat, pinLookupKey, verifyPin } from "@/lib/pin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ACCURACY_M = Number(process.env.MAX_ACCURACY_M ?? 200);

// --- Simple in-memory rate limit per IP (best effort on serverless) ---
type AttemptWindow = { stamps: number[] };
const attempts = new Map<string, AttemptWindow>();
const WINDOW_MS = 10 * 60_000;
const MAX_ATTEMPTS = 20;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const win = attempts.get(ip) ?? { stamps: [] };
  win.stamps = win.stamps.filter((t) => now - t < WINDOW_MS);
  win.stamps.push(now);
  attempts.set(ip, win);
  if (attempts.size > 5000) {
    // opportunistic cleanup to bound memory
    for (const [k, v] of attempts) {
      if (v.stamps.every((t) => now - t >= WINDOW_MS)) attempts.delete(k);
    }
  }
  return win.stamps.length > MAX_ATTEMPTS;
}

const bodySchema = z.object({
  pin: z.string(),
  action: z.enum(["in", "out"]),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(10_000),
  clientRequestId: z.string().min(8).max(100).optional(),
});

function serializeEvent(id: string, data: Record<string, unknown>) {
  const ts = data.createdAt as { toDate?: () => Date } | null | undefined;
  return {
    id,
    guardId: data.guardId,
    guardName: data.guardName,
    siteId: data.siteId,
    siteName: data.siteName,
    type: data.type,
    lat: data.lat,
    lng: data.lng,
    accuracyM: data.accuracyM,
    distanceM: data.distanceM,
    localDate: data.localDate,
    createdAtIso: ts && typeof ts.toDate === "function" ? ts.toDate().toISOString() : null,
  };
}

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json(
      { ok: false, code: "rate_limited", message: "Demasiados intentos. Espera unos minutos e intenta de nuevo." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Datos inválidos." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success || !isValidPinFormat(parsed.data.pin)) {
    return NextResponse.json(
      { ok: false, code: "bad_pin_format", message: "Ingresa un PIN de 4 a 6 dígitos." },
      { status: 400 },
    );
  }
  const { pin, action, lat, lng, accuracyM, clientRequestId } = parsed.data;

  if (accuracyM > MAX_ACCURACY_M) {
    return NextResponse.json(
      {
        ok: false,
        code: "poor_accuracy",
        message: `Tu GPS no es preciso (±${accuracyM} m). Sal a un lugar abierto, espera unos segundos e intenta de nuevo.`,
      },
      { status: 400 },
    );
  }

  try {
    const db = getAdminDb();

    // 1) Find guard by deterministic lookup key, then verify bcrypt hash.
    const guardSnap = await db
      .collection("guards")
      .where("pinKey", "==", pinLookupKey(pin))
      .limit(1)
      .get();
    if (guardSnap.empty) {
      return NextResponse.json({ ok: false, code: "bad_pin", message: "PIN incorrecto." }, { status: 401 });
    }
    const guardDoc = guardSnap.docs[0];
    const guard = guardDoc.data() as {
      name: string;
      active: boolean;
      pinHash: string;
      siteIds?: string[];
    };
    const pinOk = await verifyPin(pin, guard.pinHash);
    if (!pinOk) {
      return NextResponse.json({ ok: false, code: "bad_pin", message: "PIN incorrecto." }, { status: 401 });
    }
    if (!guard.active) {
      return NextResponse.json(
        { ok: false, code: "inactive", message: "Este guardia está desactivado. Contacta a tu supervisor." },
        { status: 403 },
      );
    }
    const allowedSiteIds = Array.isArray(guard.siteIds) ? guard.siteIds : [];

    // 2) Validate GPS against active sites (server-side, haversine).
    const sitesSnap = await db.collection("sites").where("active", "==", true).get();
    const candidates = sitesSnap.docs
      .map((d) => {
        const s = d.data() as { name: string; lat: number; lng: number; radiusM: number };
        return {
          id: d.id,
          name: s.name,
          radiusM: s.radiusM,
          distanceM: Math.round(haversineM({ lat, lng }, { lat: s.lat, lng: s.lng })),
        };
      })
      .filter((s) => allowedSiteIds.length === 0 || allowedSiteIds.includes(s.id))
      .sort((a, b) => a.distanceM - b.distanceM);

    const inside = candidates.find((s) => s.distanceM <= s.radiusM);
    if (!inside) {
      const nearest = candidates[0];
      return NextResponse.json(
        {
          ok: false,
          code: "out_of_range",
          message: nearest
            ? `Estás fuera del punto. El punto más cercano es "${nearest.name}" a ${nearest.distanceM} m (radio permitido: ${nearest.radiusM} m). Acércate al punto e intenta de nuevo.`
            : "No hay ningún punto activo cercano. Contacta a tu supervisor.",
          nearest: nearest ?? null,
        },
        { status: 403 },
      );
    }

    const localDate = getLocalDateKey(new Date(), APP_TIMEZONE);

    // 3) Idempotency: double-taps / retries with the same request id.
    if (clientRequestId) {
      const dup = await db
        .collection("attendance")
        .where("clientRequestId", "==", clientRequestId)
        .limit(1)
        .get();
      if (!dup.empty) {
        const d = dup.docs[0];
        return NextResponse.json({
          ok: true,
          status: "already_recorded",
          event: serializeEvent(d.id, d.data()),
        });
      }
    }

    // 4) Today's events for this guard.
    const todaySnap = await db
      .collection("attendance")
      .where("guardId", "==", guardDoc.id)
      .where("localDate", "==", localDate)
      .orderBy("createdAt", "asc")
      .get();
    const todayEvents = todaySnap.docs.map((d) => serializeEvent(d.id, d.data()));
    const entry = todayEvents.find((e) => e.type === "in") ?? null;
    const exit = todayEvents.find((e) => e.type === "out") ?? null;

    if (action === "in") {
      if (exit) {
        return NextResponse.json({ ok: true, status: "day_closed", entry, exit });
      }
      if (entry) {
        return NextResponse.json({ ok: true, status: "already_in", entry, exit: null });
      }
    } else {
      // action === "out"
      if (!entry) {
        return NextResponse.json(
          { ok: false, code: "no_entry", message: "No tienes una entrada registrada hoy. Registra primero tu entrada con tu PIN." },
          { status: 409 },
        );
      }
      if (exit) {
        return NextResponse.json({ ok: true, status: "day_closed", entry, exit });
      }
    }

    // 5) Create the event (server timestamp is authoritative).
    const ref = await db.collection("attendance").add({
      guardId: guardDoc.id,
      guardName: guard.name,
      siteId: inside.id,
      siteName: inside.name,
      type: action,
      lat,
      lng,
      accuracyM: Math.round(accuracyM),
      distanceM: inside.distanceM,
      localDate,
      clientRequestId: clientRequestId ?? null,
      createdAt: FieldValue.serverTimestamp(),
    });
    const created = await ref.get();
    const event = serializeEvent(created.id, created.data() ?? {});
    return NextResponse.json({
      ok: true,
      status: action === "in" ? "registered_in" : "registered_out",
      event,
      entry: action === "in" ? event : entry,
      exit: action === "out" ? event : exit,
    });
  } catch (err) {
    console.error("clock error", err);
    return NextResponse.json(
      { ok: false, code: "server_error", message: "Error del servidor. Intenta de nuevo en un momento." },
      { status: 500 },
    );
  }
}
