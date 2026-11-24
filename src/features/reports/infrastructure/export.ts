import "server-only";

import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { getSessionState } from "@/lib/auth/guards";
import type { AppRole, Profile } from "@/types/database";

const PRIVATE_NO_STORE = "private, no-store, max-age=0";

export function reportExportError(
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

export async function requireReportExportRole(
  roles: AppRole[],
): Promise<{ profile: Profile } | { response: NextResponse }> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return {
      response: reportExportError(
        "Tu sesión no está activa.",
        401,
        "report_export_unauthenticated",
      ),
    };
  }
  if (state.profile.must_change_password) {
    return {
      response: reportExportError(
        "Debes cambiar tu contraseña antes de exportar reportes.",
        403,
        "report_export_password_change_required",
      ),
    };
  }
  if (!roles.includes(state.profile.role)) {
    return {
      response: reportExportError(
        "No tienes permisos para exportar este reporte.",
        403,
        "report_export_forbidden",
      ),
    };
  }
  return { profile: state.profile };
}

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  let normalized = String(value).replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@]/.test(normalized)) normalized = `'${normalized}`;
  return `"${normalized.replace(/"/g, '""')}"`;
}

export function csvResponse(
  headings: string[],
  rows: Array<Array<string | number | null>>,
  filename: string,
): NextResponse {
  const content = [
    headings.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ].join("\r\n");
  const body = new TextEncoder().encode(`\uFEFF${content}`);
  const checksum = createHash("sha256").update(body).digest("hex");
  const safeFilename = filename
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 120);
  return new NextResponse(body.buffer, {
    status: 200,
    headers: {
      "Cache-Control": PRIVATE_NO_STORE,
      Pragma: "no-cache",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeFilename || "reporte.csv"}"`,
      "X-Content-Type-Options": "nosniff",
      "X-Report-Checksum": `sha256:${checksum}`,
      "X-Report-Checksum-Algorithm": "SHA-256",
    },
  });
}
