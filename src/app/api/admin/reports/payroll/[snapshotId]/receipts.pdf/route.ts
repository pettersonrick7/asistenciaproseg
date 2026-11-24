import { NextResponse, type NextRequest } from "next/server";

import {
  artifactError,
  artifactResponse,
  authorizeArtifactRequest,
} from "@/features/reports/artifacts/api";
import { payrollArtifactScopeKey } from "@/features/reports/artifacts/manifest";
import { renderReceiptBatch } from "@/features/reports/artifacts/pdf";
import { recordPayrollArtifactManifest } from "@/features/reports/infrastructure/artifact-manifest";
import { createBatchReceiptModels } from "@/features/reports/artifacts/receipt";
import {
  ARTIFACT_RENDERER_VERSION,
  RECEIPT_TEMPLATE_VERSION,
  type ArtifactSnapshot,
} from "@/features/reports/artifacts/types";
import { getClosedSnapshotModel } from "@/features/reports/infrastructure/payroll-report";
import { isSameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BATCH_EMPLOYEES = 1000;

async function loadSnapshot(
  snapshotId: string,
): Promise<
  | { snapshot: ArtifactSnapshot; response?: never }
  | { snapshot?: never; response: NextResponse }
> {
  let snapshot: ArtifactSnapshot | null;
  try {
    snapshot = await getClosedSnapshotModel(snapshotId);
  } catch (error) {
    console.error("El snapshot no pudo validarse para el lote de recibos", {
      snapshotId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return {
      response: artifactError(
        "El snapshot no supera la validación de totales.",
        422,
        "artifact_snapshot_invalid",
      ),
    };
  }
  if (!snapshot) {
    return {
      response: artifactError(
        "El snapshot no existe o no fue cerrado.",
        404,
        "artifact_snapshot_not_closed",
      ),
    };
  }
  return { snapshot };
}

async function renderBatch(
  snapshot: ArtifactSnapshot,
  employeeHrIds: string[] | undefined,
): Promise<NextResponse> {
  try {
    const receipts = createBatchReceiptModels(
      snapshot,
      employeeHrIds,
      RECEIPT_TEMPLATE_VERSION,
    );
    if (receipts.length === 0) {
      return artifactError(
        "La selección de empleados no puede estar vacía.",
        400,
        "artifact_empty_selection",
      );
    }
    if (receipts.length > MAX_BATCH_EMPLOYEES) {
      return artifactError(
        `El lote está limitado a ${MAX_BATCH_EMPLOYEES} empleados.`,
        413,
        "artifact_batch_too_large",
      );
    }
    const content = await renderReceiptBatch(receipts, RECEIPT_TEMPLATE_VERSION);
    try {
      await recordPayrollArtifactManifest({
        snapshotId: snapshot.snapshotId,
        snapshotChecksum: snapshot.snapshotChecksum,
        artifactType: "receipt-batch-pdf",
        scopeKey: payrollArtifactScopeKey(
          "receipt-batch-pdf",
          receipts.map((receipt) => receipt.employee.id),
        ),
        rendererVersion: ARTIFACT_RENDERER_VERSION,
        templateVersion: RECEIPT_TEMPLATE_VERSION,
        employeeCount: receipts.length,
        content,
      });
    } catch (error) {
      console.error("No se pudo registrar el manifiesto del lote de recibos", {
        snapshotId: snapshot.snapshotId,
        message: error instanceof Error ? error.message : "unknown",
      });
      return artifactError(
        "No se pudo registrar la trazabilidad del lote de recibos PDF.",
        500,
        "artifact_manifest_failed",
      );
    }
    return artifactResponse(content, {
      artifactType: "receipt-batch-pdf",
      rendererVersion: ARTIFACT_RENDERER_VERSION,
      templateVersion: RECEIPT_TEMPLATE_VERSION,
      snapshotId: snapshot.snapshotId,
      snapshotChecksum: snapshot.snapshotChecksum,
    }, {
      filename: `recibos-nomina-${snapshot.week.periodStart}-${snapshot.week.periodEnd}-rev-${snapshot.week.calculationRevision}.pdf`,
      contentType: "application/pdf",
      employeeCount: receipts.length,
      snapshotSchemaVersion: snapshot.snapshotSchemaVersion,
    });
  } catch (error) {
    const code =
      error instanceof Error && "code" in error
        ? String(error.code)
        : "artifact_render_failed";
    if (
      code === "artifact_employee_not_in_snapshot" ||
      code === "artifact_duplicate_selection" ||
      code === "artifact_empty_selection"
    ) {
      return artifactError(
        code === "artifact_employee_not_in_snapshot"
          ? "La selección incluye un empleado que no pertenece al snapshot."
          : "La selección de empleados no es válida.",
        400,
        code,
      );
    }
    console.error("No se pudo generar el lote de recibos", {
      snapshotId: snapshot.snapshotId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return artifactError(
      "No se pudo generar el lote de recibos PDF.",
      500,
      "artifact_render_failed",
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ snapshotId: string }> },
) {
  const authorization = await authorizeArtifactRequest();
  if (!authorization.ok) return authorization.response;

  const { snapshotId } = await params;
  const loaded = await loadSnapshot(snapshotId);
  if (loaded.response) return loaded.response;

  const rawSelection = request.nextUrl.searchParams.get("employeeIds");
  let employeeHrIds: string[] | undefined;
  if (rawSelection !== null) {
    if (rawSelection.trim() === "") {
      return artifactError(
        "La selección de empleados no puede estar vacía.",
        400,
        "artifact_empty_selection",
      );
    }
    employeeHrIds = rawSelection.split(",").map((value) => value.trim());
    if (employeeHrIds.some((value) => value === "")) {
      return artifactError(
        "La selección de empleados contiene un identificador vacío.",
        400,
        "artifact_invalid_selection",
      );
    }
    if (employeeHrIds.length > MAX_BATCH_EMPLOYEES) {
      return artifactError(
        `El lote está limitado a ${MAX_BATCH_EMPLOYEES} empleados.`,
        413,
        "artifact_batch_too_large",
      );
    }
  }

  return renderBatch(loaded.snapshot, employeeHrIds);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ snapshotId: string }> },
) {
  if (!isSameOrigin(request)) {
    return artifactError(
      "Origen de solicitud no permitido.",
      403,
      "artifact_invalid_origin",
    );
  }
  const authorization = await authorizeArtifactRequest();
  if (!authorization.ok) return authorization.response;

  const { snapshotId } = await params;
  const loaded = await loadSnapshot(snapshotId);
  if (loaded.response) return loaded.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return artifactError(
      "El cuerpo de la solicitud no es válido.",
      400,
      "artifact_invalid_selection",
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return artifactError(
      "La selección de empleados no es válida.",
      400,
      "artifact_invalid_selection",
    );
  }
  const employeeHrIds = (body as { employeeIds?: unknown }).employeeIds;
  if (
    !Array.isArray(employeeHrIds) ||
    employeeHrIds.length === 0 ||
    employeeHrIds.some((value) => typeof value !== "string" || value.trim() === "")
  ) {
    return artifactError(
      "La selección de empleados no puede estar vacía.",
      400,
      "artifact_empty_selection",
    );
  }
  if (employeeHrIds.length > MAX_BATCH_EMPLOYEES) {
    return artifactError(
      `El lote está limitado a ${MAX_BATCH_EMPLOYEES} empleados.`,
      413,
      "artifact_batch_too_large",
    );
  }
  return renderBatch(
    loaded.snapshot,
    employeeHrIds.map((value) => String(value).trim()),
  );
}
