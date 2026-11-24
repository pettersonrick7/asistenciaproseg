"use server";

import { revalidatePath } from "next/cache";

import {
  configError,
  configSuccess,
  getConfigContext,
  type ConfigActionState,
} from "@/features/admin/config";
import {
  setWorkSiteActiveSchema,
  updateWorkSiteSchema,
  workSiteSchema,
} from "@/features/sites/schemas";
import { writeAuditLog } from "@/lib/audit";

function duplicateNameMessage(): string {
  return "Ya existe una estación con ese nombre.";
}

export async function createWorkSiteAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = workSiteSchema.safeParse({
    name: formData.get("name"),
    lat: formData.get("lat"),
    lng: formData.get("lng"),
    radius_m: formData.get("radius_m"),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: site, error } = await supabase
    .from("work_sites")
    .insert({
      name: parsed.data.name,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      radius_m: parsed.data.radius_m,
    })
    .select("*")
    .single();

  if (error || !site) {
    if (error?.code === "23505") {
      return configError(duplicateNameMessage());
    }

    console.error("No se pudo crear la estación", { code: error?.code });
    return configError("No se pudo crear la estación. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "work_site.created",
    entityTable: "work_sites",
    entityId: site.id,
    after: {
      name: site.name,
      lat: site.lat,
      lng: site.lng,
      radius_m: site.radius_m,
    },
  });

  revalidatePath("/admin/sites");
  revalidatePath("/admin");

  return configSuccess("Estación creada.");
}

export async function updateWorkSiteAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = updateWorkSiteSchema.safeParse({
    site_id: formData.get("site_id"),
    name: formData.get("name"),
    lat: formData.get("lat"),
    lng: formData.get("lng"),
    radius_m: formData.get("radius_m"),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("work_sites")
    .select("*")
    .eq("id", parsed.data.site_id)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró la estación.");
  }

  const { data: site, error } = await supabase
    .from("work_sites")
    .update({
      name: parsed.data.name,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      radius_m: parsed.data.radius_m,
    })
    .eq("id", parsed.data.site_id)
    .select("*")
    .single();

  if (error || !site) {
    if (error?.code === "23505") {
      return configError(duplicateNameMessage());
    }

    console.error("No se pudo actualizar la estación", {
      siteId: parsed.data.site_id,
      code: error?.code,
    });
    return configError("No se pudo actualizar la estación. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "work_site.updated",
    entityTable: "work_sites",
    entityId: site.id,
    before: {
      name: before.name,
      lat: before.lat,
      lng: before.lng,
      radius_m: before.radius_m,
      active: before.active,
    },
    after: {
      name: site.name,
      lat: site.lat,
      lng: site.lng,
      radius_m: site.radius_m,
      active: site.active,
    },
  });

  revalidatePath("/admin/sites");
  revalidatePath(`/admin/sites/${site.id}`);
  revalidatePath("/admin");

  return configSuccess("Estación actualizada.");
}

export async function setWorkSiteActiveAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = setWorkSiteActiveSchema.safeParse({
    site_id: formData.get("site_id"),
    active: formData.get("active"),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("work_sites")
    .select("*")
    .eq("id", parsed.data.site_id)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró la estación.");
  }

  if (before.active === parsed.data.active) {
    return configSuccess("El estado ya estaba actualizado.");
  }

  const { error } = await supabase
    .from("work_sites")
    .update({ active: parsed.data.active })
    .eq("id", before.id);

  if (error) {
    console.error("No se pudo cambiar el estado de la estación", {
      siteId: before.id,
      code: error.code,
    });
    return configError("No se pudo cambiar el estado. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: parsed.data.active
      ? "work_site.activated"
      : "work_site.deactivated",
    entityTable: "work_sites",
    entityId: before.id,
    before: { active: before.active },
    after: { active: parsed.data.active },
  });

  revalidatePath("/admin/sites");
  revalidatePath(`/admin/sites/${before.id}`);
  revalidatePath("/admin");

  return configSuccess(
    parsed.data.active ? "Estación activada." : "Estación desactivada.",
  );
}
