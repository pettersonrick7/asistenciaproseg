import type { NextRequest } from "next/server";

import {
  artifactError,
  artifactResponse,
  authorizeArtifactRequest,
} from "@/features/reports/artifacts/api";
import { payrollArtifactScopeKey } from "@/features/reports/artifacts/manifest";
import { renderPayrollWorkbook } from "@/features/reports/artifacts/xlsx";
import { recordPayrollArtifactManifest } from "@/features/reports/infrastructure/artifact-manifest";
import { getClosedSnapshotModel } from "@/features/reports/infrastructure/payroll-report";
import {
  ARTIFACT_RENDERER_VERSION,
  PAYROLL_REGISTER_TEMPLATE_VERSION,
} from "@/features/reports/artifacts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ snapshotId: string }> },
) {
  const authorization = await authorizeArtifactRequest();
  if (!authorization.ok) return authorization.response;

  const { snapshotId } = await params;
  let snapshot;
  try {
    snapshot = await getClosedSnapshotModel(snapshotId);
  } catch (error) {
    console.error("El snapshot no pudo validarse para XLSX", {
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
    const content = await renderPayrollWorkbook(snapshot);
    try {
      await recordPayrollArtifactManifest({
        snapshotId: snapshot.snapshotId,
        snapshotChecksum: snapshot.snapshotChecksum,
        artifactType: "payroll-xlsx",
        scopeKey: payrollArtifactScopeKey("payroll-xlsx"),
        rendererVersion: ARTIFACT_RENDERER_VERSION,
        templateVersion: PAYROLL_REGISTER_TEMPLATE_VERSION,
        employeeCount: snapshot.revision.employeeCount,
        content,
      });
    } catch (error) {
      console.error("No se pudo registrar el manifiesto del XLSX", {
        snapshotId,
        message: error instanceof Error ? error.message : "unknown",
      });
      return artifactError(
        "No se pudo registrar la trazabilidad del registro XLSX.",
        500,
        "artifact_manifest_failed",
      );
    }
    return artifactResponse(content, {
      artifactType: "payroll-xlsx",
      rendererVersion: ARTIFACT_RENDERER_VERSION,
      templateVersion: PAYROLL_REGISTER_TEMPLATE_VERSION,
      snapshotId: snapshot.snapshotId,
      snapshotChecksum: snapshot.snapshotChecksum,
    }, {
      filename: `registro-nomina-${snapshot.week.periodStart}-${snapshot.week.periodEnd}-rev-${snapshot.week.calculationRevision}.xlsx`,
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      employeeCount: snapshot.revision.employeeCount,
      snapshotSchemaVersion: snapshot.snapshotSchemaVersion,
    });
  } catch (error) {
    console.error("No se pudo generar el XLSX de nómina", {
      snapshotId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return artifactError(
      "No se pudo generar el registro XLSX.",
      500,
      "artifact_render_failed",
    );
  }
}
