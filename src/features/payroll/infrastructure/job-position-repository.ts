import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { JobPosition } from "@/types/database";

export async function listJobPositions(activeOnly = false): Promise<JobPosition[]> {
  const supabase = await createClient();
  let query = supabase.from("job_positions").select("*").order("title");
  if (activeOnly) query = query.eq("active", true);
  const { data, error } = await query;
  if (error) {
    console.error("No se pudo cargar los puestos", { code: error.code });
    return [];
  }
  return data ?? [];
}

export async function getJobPosition(id: string): Promise<JobPosition | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_positions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("No se pudo cargar el puesto", { id, code: error.code });
    return null;
  }
  return data;
}

export async function createJobPosition(
  input: Omit<JobPosition, "id" | "created_at" | "updated_at">,
): Promise<{ data: JobPosition | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_positions")
    .insert(input)
    .select("*")
    .single();
  if (error) {
    console.error("No se pudo crear el puesto", { code: error.code });
    return { data: null, error: error.message };
  }
  return { data, error: null };
}

export async function updateJobPosition(
  id: string,
  input: Partial<Omit<JobPosition, "id" | "created_at" | "updated_at">>,
): Promise<{ data: JobPosition | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_positions")
    .update(input)
    .eq("id", id)
    .select("*")
    .single();
  if (error) {
    console.error("No se pudo actualizar el puesto", { id, code: error.code });
    return { data: null, error: error.message };
  }
  return { data, error: null };
}