import "server-only";

import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { getSessionState } from "@/lib/auth/guards";
import { canAccessPayrollArtifacts } from "@/lib/auth/permissions";
import type { Profile } from "@/types/database";
import type { ArtifactMetadata } from "@/features/reports/artifacts/types";

const PRIVATE_NO_STORE = "private, no-store, max-age=0";

export function artifactError(
  message: string,
  status: number,
  code: string,
): NextResponse {
  return NextResponse.json(
    { error: message, code },
    {
      status,
      headers: {
        "Cache-Control": PRIVATE_NO_STORE,
        Pragma: "no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

export type ArtifactAuthorization =
  | { ok: true; profile: Profile }
  | { ok: false; response: NextResponse };

export async function authorizeArtifactRequest(): Promise<ArtifactAuthorization> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return {
      ok: false,
      response: artifactError(
        "Tu sesión no está activa.",
        401,
        "artifact_unauthenticated",
      ),
    };
  }
  if (state.profile.must_change_password) {
    return {
      ok: false,
      response: artifactError(
        "Debes cambiar tu contraseña antes de descargar documentos de nómina.",
        403,
        "artifact_password_change_required",
      ),
    };
  }
  if (!canAccessPayrollArtifacts(state.profile.role)) {
    return {
      ok: false,
      response: artifactError(
        "No tienes permisos para acceder a documentos de nómina.",
        403,
        "artifact_forbidden",
      ),
    };
  }
  return { ok: true, profile: state.profile };
}

export function artifactChecksum(content: Uint8Array): string {
  return createHash("sha256").update(content).digest("hex");
}

export function safeArtifactFilename(value: string): string {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 120);
  return normalized || "documento-nomina";
}

export function artifactResponse(
  content: Uint8Array,
  metadata: ArtifactMetadata,
  options: {
    filename: string;
    contentType: string;
    employeeCount?: number;
    snapshotSchemaVersion?: number;
  },
): NextResponse {
  const checksum = artifactChecksum(content);
  const headers = new Headers({
    "Cache-Control": PRIVATE_NO_STORE,
    Pragma: "no-cache",
    "Content-Type": options.contentType,
    "Content-Length": String(content.byteLength),
    "Content-Disposition": `attachment; filename="${safeArtifactFilename(options.filename)}"`,
    "X-Content-Type-Options": "nosniff",
    "X-Artifact-Checksum": `sha256:${checksum}`,
    "X-Artifact-Checksum-Algorithm": "SHA-256",
    "X-Artifact-Renderer-Version": metadata.rendererVersion,
    "X-Artifact-Template-Version": metadata.templateVersion,
    "X-Artifact-Snapshot-Id": metadata.snapshotId,
    "X-Artifact-Snapshot-Checksum": metadata.snapshotChecksum,
  });
  if (options.employeeCount !== undefined) {
    headers.set("X-Artifact-Employee-Count", String(options.employeeCount));
  }
  if (options.snapshotSchemaVersion !== undefined) {
    headers.set(
      "X-Artifact-Snapshot-Schema-Version",
      String(options.snapshotSchemaVersion),
    );
  }
  const body = new Uint8Array(content.byteLength);
  body.set(content);
  return new NextResponse(body.buffer, { status: 200, headers });
}
