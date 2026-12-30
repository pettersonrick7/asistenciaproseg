import "server-only";

import { createPublicKey, verify as cryptoVerify, constants } from "node:crypto";

import { getAdminProjectId } from "./admin";

type Jwk = {
  kid?: string;
  kty?: string;
  alg?: string;
  n?: string;
  e?: string;
  [key: string]: unknown;
};

type JwksCache = { keys: Jwk[]; expiresAt: number };
let cache: JwksCache | null = null;
const JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const CACHE_TTL_MS = 60 * 60 * 1000;

async function fetchJwks(): Promise<Jwk[]> {
  if (cache && cache.expiresAt > Date.now()) return cache.keys;
  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = body.keys ?? [];
  cache = { keys, expiresAt: Date.now() + CACHE_TTL_MS };
  return keys;
}

function decodeJsonPart(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf-8")) as Record<string, unknown>;
}

/**
 * Verifies a Firebase ID token (RS256) against Google's public JWKS.
 * Returns the uid on success, null on any failure.
 * (Avoids firebase-admin/auth, whose jwks-rsa -> jose ESM chain breaks on Vercel.)
 */
export async function verifyFirebaseIdToken(token: string): Promise<{ uid: string } | null> {
  try {
    const projectId = getAdminProjectId();
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, signaturePart] = parts;

    const header = decodeJsonPart(headerPart);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null;

    const payload = decodeJsonPart(payloadPart);
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (payload.aud !== projectId) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;
    if (typeof payload.sub !== "string" || payload.sub.length === 0) return null;

    let keys = await fetchJwks();
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      cache = null; // key rotation: refetch once
      keys = await fetchJwks();
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk || jwk.kty !== "RSA" || typeof jwk.n !== "string" || typeof jwk.e !== "string") {
      return null;
    }

    const publicKey = createPublicKey({
      key: { kty: "RSA", n: jwk.n, e: jwk.e },
      format: "jwk",
    });
    const signedData = Buffer.from(`${headerPart}.${payloadPart}`, "utf-8");
    const signature = Buffer.from(signaturePart, "base64url");
    const ok = cryptoVerify(
      "RSA-SHA256",
      signedData,
      { key: publicKey, padding: constants.RSA_PKCS1_PADDING },
      signature,
    );
    return ok ? { uid: payload.sub } : null;
  } catch {
    return null;
  }
}
