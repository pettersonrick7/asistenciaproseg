import "server-only";

import { artifactChecksum } from "@/features/reports/artifacts/api";
import type { PayrollArtifactType } from "@/features/reports/artifacts/manifest";
import { createClient } from "@/lib/supabase/server";

export type PayrollArtifactManifestInput = {
  snapshotId: string;
  snapshotChecksum: string;
  artifactType: PayrollArtifactType;
  scopeKey: string;
  rendererVersion: string;
  templateVersion: string;
  employeeCount: number;
  content: Uint8Array;
};

export async function recordPayrollArtifactManifest(
  input: PayrollArtifactManifestInput,
): Promise<{ artifactChecksum: string }> {
  const checksum = artifactChecksum(input.content);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_payroll_artifact_manifest", {
    p_snapshot_id: input.snapshotId,
    p_artifact_type: input.artifactType,
    p_scope_key: input.scopeKey,
    p_renderer_version: input.rendererVersion,
    p_template_version: input.templateVersion,
    p_artifact_checksum: checksum,
    p_snapshot_checksum: input.snapshotChecksum,
    p_employee_count: input.employeeCount,
  });

  if (error) {
    throw new Error(
      `No se pudo registrar el manifiesto del artefacto: ${error.message}`,
    );
  }
  const result = data as { result?: unknown } | null;
  if (!result || result.result !== "committed") {
    throw new Error(
      "La RPC de manifiesto no confirmó el registro del artefacto.",
    );
  }

  return { artifactChecksum: checksum };
}
