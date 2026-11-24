import type { NextRequest } from "next/server";

import {
  artifactError,
  artifactResponse,
  authorizeArtifactRequest,
} from "@/features/reports/artifacts/api";
import { payrollArtifactScopeKey } from "@/features/reports/artifacts/manifest";
import { renderReceipt } from "@/features/reports/artifacts/pdf";
import { recordPayrollArtifactManifest } from "@/features/reports/infrastructure/artifact-manifest";
import { createReceiptModel } from "@/features/reports/artifacts/receipt";
import {
  ARTIFACT_RENDERER_VERSION,
  RECEIPT_TEMPLATE_VERSION,
} from "@/features/reports/artifacts/types";
import { getClosedSnapshotModel } from "@/features/reports/infrastructure/payroll-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  {
    params,
  }: { params: Promise<{ snapshotId: string; employeeHrId: string }> },
) {
  const authorization = await authorizeArtifactRequest();
  if (!authorization.ok) return authorization.response;

  const { snapshotId, employeeHrId } = await params;
  let snapshot;
  try {
    snapshot = await getClosedSnapshotModel(snapshotId);
  } catch (error) {
    console.error("El snapshot no pudo validarse para el recibo", {
      snapshotId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return artifactError(
      "El snapshot no supera la validación de totales.",
      422,
      "artifact_snapshot_invalid",
    );
  }
  if (!snapshot) {
    return artifactError(
      "El snapshot no existe o no fue cerrado.",
      404,
      "artifact_snapshot_not_closed",
    );
  }

  try {
    const receipt = createReceiptModel(
      snapshot,
      employeeHrId,
      RECEIPT_TEMPLATE_VERSION,
    );
    const content = await renderReceipt(receipt, RECEIPT_TEMPLATE_VERSION);
    try {
      await recordPayrollArtifactManifest({
        snapshotId: snapshot.snapshotId,
        snapshotChecksum: snapshot.snapshotChecksum,
        artifactType: "receipt-pdf",
        scopeKey: payrollArtifactScopeKey("receipt-pdf", [employeeHrId]),
        rendererVersion: ARTIFACT_RENDERER_VERSION,
        templateVersion: RECEIPT_TEMPLATE_VERSION,
        employeeCount: 1,
        content,
      });
    } catch (error) {
      console.error("No se pudo registrar el manifiesto del recibo individual", {
        snapshotId,
        employeeHrId,
        message: error instanceof Error ? error.message : "unknown",
      });
      return artifactError(
        "No se pudo registrar la trazabilidad del recibo PDF.",
        500,
        "artifact_manifest_failed",
      );
    }
    return artifactResponse(content, {
      artifactType: "receipt-pdf",
      rendererVersion: ARTIFACT_RENDERER_VERSION,
      templateVersion: RECEIPT_TEMPLATE_VERSION,
      snapshotId: snapshot.snapshotId,
      snapshotChecksum: snapshot.snapshotChecksum,
    }, {
      filename: `recibo-${receipt.employee.employeeCode}-${snapshot.week.periodStart}-${snapshot.week.periodEnd}.pdf`,
      contentType: "application/pdf",
      employeeCount: 1,
      snapshotSchemaVersion: snapshot.snapshotSchemaVersion,
    });
  } catch (error) {
    const code =
      error instanceof Error && "code" in error
        ? String(error.code)
        : "artifact_render_failed";
    if (code === "artifact_employee_not_in_snapshot") {
      return artifactError(
        "El empleado no pertenece al snapshot seleccionado.",
        404,
        code,
      );
    }
    console.error("No se pudo generar el recibo individual", {
      snapshotId,
      employeeHrId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return artifactError(
      "No se pudo generar el recibo PDF.",
      500,
      "artifact_render_failed",
    );
  }
}
