import "server-only";

import { createHash } from "crypto";

import { createClient } from "@/lib/supabase/server";
import type { Json, PayrollParameterVersion } from "@/types/database";

export type PayrollParameterWrite = Omit<
  PayrollParameterVersion,
  "id" | "created_at" | "updated_at" | "approved_at" | "approved_by" | "retired_at" | "retired_by" | "checksum"
>;

function canonicalize(value: Json | undefined): Json {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (value !== null && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce<Record<string, Json>>((result, key) => {
        result[key] = canonicalize(value[key]);
        return result;
      }, {});
  }
  return value;
}

function canonicalChecksum(value: Json): string {
  return createHash("sha256")
    .update(JSON.stringify(canonicalize(value)))
    .digest("hex");
}

export async function listPayrollParameterVersions(): Promise<PayrollParameterVersion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_parameter_versions")
    .select("*")
    .order("scope")
    .order("version", { ascending: false });

  if (error) {
    console.error("No se pudieron cargar las versiones de parámetros", { code: error.code });
    return [];
  }
  return data ?? [];
}

export async function getPayrollParameterVersion(
  id: string,
): Promise<PayrollParameterVersion | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_parameter_versions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("No se pudo cargar la versión de parámetros", { id, code: error.code });
    return null;
  }
  return data;
}

export async function createPayrollParameterVersion(
  input: PayrollParameterWrite & { checksum?: string },
): Promise<{ data: PayrollParameterVersion | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_parameter_versions")
    .insert({
      ...input,
      configuration: input.configuration as Json,
    })
    .select("*")
    .single();
  if (error) {
    console.error("No se pudo crear la versión de parámetros", { code: error.code });
    return { data: null, error: error.message };
  }
  return { data, error: null };
}

export async function approvePayrollParameterVersion(
  id: string,
  approvedBy: string,
): Promise<{ data: PayrollParameterVersion | null; error: string | null }> {
  const supabase = await createClient();
  const current = await getPayrollParameterVersion(id);
  if (!current) return { data: null, error: "La versión de parámetros no existe." };

  const checksum = canonicalChecksum(current.configuration);
  const { data, error } = await supabase
    .from("payroll_parameter_versions")
    .update({
      status: "approved",
      checksum,
      approved_by: approvedBy,
      approved_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "draft")
    .select("*")
    .single();

  if (error) {
    console.error("No se pudo aprobar la versión de parámetros", { id, code: error.code });
    return { data: null, error: error.message };
  }
  return { data, error: null };
}

export async function retirePayrollParameterVersion(
  id: string,
  retiredBy: string,
): Promise<{ data: PayrollParameterVersion | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_parameter_versions")
    .update({
      status: "retired",
      retired_by: retiredBy,
      retired_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "approved")
    .select("*")
    .single();
  if (error) {
    console.error("No se pudo retirar la versión de parámetros", { id, code: error.code });
    return { data: null, error: error.message };
  }
  return { data, error: null };
}

export async function resolveApprovedPayrollParameter(
  periodStart: string,
  periodEnd: string,
): Promise<PayrollParameterVersion | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resolve_payroll_parameter_version", {
    p_period_start: periodStart,
    p_period_end: periodEnd,
  });
  if (error) {
    console.error("No se pudo resolver la versión de parámetros", { code: error.code });
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  return (row as PayrollParameterVersion | undefined) ?? null;
}
