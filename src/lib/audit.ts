import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

type AuditEntry = {
  actorId: string | null;
  action: string;
  entityTable: string;
  entityId?: string | null;
  before?: Json;
  after?: Json;
};

export type AuditLogResult = { ok: boolean };

export async function writeAuditLog(entry: AuditEntry): Promise<AuditLogResult> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("audit_logs").insert({
      actor_id: entry.actorId,
      action: entry.action,
      entity_table: entry.entityTable,
      entity_id: entry.entityId ?? null,
      before_data: entry.before ?? null,
      after_data: entry.after ?? null,
    });

    if (error) {
      console.error("No se pudo registrar la auditoría", {
        action: entry.action,
        entityTable: entry.entityTable,
        entityId: entry.entityId,
        code: error.code,
      });
      return { ok: false };
    }
    return { ok: true };
  } catch (error) {
    console.error("No se pudo registrar la auditoría", {
      action: entry.action,
      entityTable: entry.entityTable,
      entityId: entry.entityId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false };
  }
}
