import "server-only";

import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

// NOTA: no importar firebase-admin/auth en el bundle del servidor: su cadena
// jwks-rsa -> jose (ESM) rompe en Vercel con ERR_REQUIRE_ESM. La verificación
// de tokens se hace en ./verify-token con node:crypto + JWKS público.

let app: App | null = null;

function loadServiceAccount() {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  if (b64) {
    const json = Buffer.from(b64, "base64").toString("utf-8");
    return JSON.parse(json) as {
      project_id: string;
      client_email: string;
      private_key: string;
    };
  }
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (projectId && clientEmail && privateKey) {
    return { project_id: projectId, client_email: clientEmail, private_key: privateKey };
  }
  throw new Error(
    "Falta FIREBASE_SERVICE_ACCOUNT_B64 (o FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY) en el entorno del servidor.",
  );
}

export function getAdminApp(): App {
  if (!app) {
    const existing = getApps()[0];
    if (existing) {
      app = existing;
    } else {
      const sa = loadServiceAccount();
      app = initializeApp({
        credential: cert({
          projectId: sa.project_id,
          clientEmail: sa.client_email,
          privateKey: sa.private_key,
        }),
      });
    }
  }
  return app;
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export function getAdminProjectId(): string {
  return loadServiceAccount().project_id;
}
