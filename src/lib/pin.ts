import "server-only";

import { createHmac } from "node:crypto";

import bcrypt from "bcryptjs";

export const PIN_REGEX = /^\d{4,6}$/;

export function isValidPinFormat(pin: unknown): pin is string {
  return typeof pin === "string" && PIN_REGEX.test(pin);
}

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, 10);
}

export async function verifyPin(pin: string, pinHash: string): Promise<boolean> {
  return bcrypt.compare(pin, pinHash);
}

/**
 * Deterministic lookup key so the server can find a guard by PIN with a
 * single equality query (per-guard salted hashes cannot be queried).
 * HMAC with a server-only secret: knowing the key does not reveal the PIN.
 */
export function pinLookupKey(pin: string): string {
  const secret = process.env.PIN_LOOKUP_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("PIN_LOOKUP_SECRET no está configurado (mínimo 16 caracteres).");
  }
  return createHmac("sha256", secret).update(pin).digest("hex");
}

export function generatePin6(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(arr[0] % 1_000_000).padStart(6, "0");
}
