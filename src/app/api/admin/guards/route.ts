import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";

import { getAdminDb } from "@/lib/firebase/admin";
import { verifyFirebaseIdToken } from "@/lib/firebase/verify-token";
import { hashPin, isValidPinFormat, pinLookupKey } from "@/lib/pin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAdmin(req: Request): Promise<string | null> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const decoded = await verifyFirebaseIdToken(token);
  return decoded?.uid ?? null;
}

const guardBody = z.object({
  name: z.string().trim().min(2).max(80),
  pin: z.string(),
  siteIds: z.array(z.string()).default([]),
});

export async function POST(req: Request) {
  const uid = await requireAdmin(req);
  if (!uid) {
    return NextResponse.json({ ok: false, message: "No autorizado." }, { status: 401 });
  }
  const parsed = guardBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isValidPinFormat(parsed.data.pin)) {
    return NextResponse.json(
      { ok: false, message: "Datos inválidos: nombre requerido y PIN de 4 a 6 dígitos." },
      { status: 400 },
    );
  }
  const { name, pin, siteIds } = parsed.data;
  try {
    const db = getAdminDb();
    const dup = await db.collection("guards").where("pinKey", "==", pinLookupKey(pin)).limit(1).get();
    if (!dup.empty) {
      return NextResponse.json({ ok: false, message: "Ese PIN ya está en uso por otro guardia." }, { status: 409 });
    }
    const ref = await db.collection("guards").add({
      name,
      active: true,
      siteIds: [...new Set(siteIds)],
      pinHash: await hashPin(pin),
      pinKey: pinLookupKey(pin),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ ok: true, id: ref.id });
  } catch (err) {
    console.error("create guard error", err);
    return NextResponse.json({ ok: false, message: "Error al guardar el guardia." }, { status: 500 });
  }
}

const patchBody = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  pin: z.string().optional(),
  active: z.boolean().optional(),
  siteIds: z.array(z.string()).optional(),
});

export async function PATCH(req: Request) {
  const uid = await requireAdmin(req);
  if (!uid) {
    return NextResponse.json({ ok: false, message: "No autorizado." }, { status: 401 });
  }
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Datos inválidos." }, { status: 400 });
  }
  const { id, name, pin, active, siteIds } = parsed.data;
  if (pin !== undefined && !isValidPinFormat(pin)) {
    return NextResponse.json({ ok: false, message: "El PIN debe ser de 4 a 6 dígitos." }, { status: 400 });
  }
  try {
    const db = getAdminDb();
    const ref = db.collection("guards").doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ ok: false, message: "Guardia no encontrado." }, { status: 404 });
    }
    const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    if (name !== undefined) updates.name = name;
    if (active !== undefined) updates.active = active;
    if (siteIds !== undefined) updates.siteIds = [...new Set(siteIds)];
    if (pin !== undefined) {
      const dup = await db.collection("guards").where("pinKey", "==", pinLookupKey(pin)).limit(1).get();
      if (!dup.empty && dup.docs[0].id !== id) {
        return NextResponse.json({ ok: false, message: "Ese PIN ya está en uso por otro guardia." }, { status: 409 });
      }
      updates.pinHash = await hashPin(pin);
      updates.pinKey = pinLookupKey(pin);
    }
    await ref.update(updates);
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("patch guard error", err);
    return NextResponse.json({ ok: false, message: "Error al guardar cambios." }, { status: 500 });
  }
}
