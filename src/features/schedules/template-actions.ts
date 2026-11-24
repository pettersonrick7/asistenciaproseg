"use server";

import { readFile, writeFile } from "fs/promises";
import path from "path";

import { revalidatePath } from "next/cache";

import { getConfigContext } from "@/features/admin/config";
import type { ConfigActionState } from "@/features/admin/config";

export type ScheduleTemplate = {
  id: string;
  name: string;
  description: string;
  weekdays: number[];
  start_time: string;
  end_time: string;
  grace_minutes: number;
};

const TEMPLATES_PATH = path.join(process.cwd(), "src", "data", "schedule-templates.json");

async function readTemplates(): Promise<ScheduleTemplate[]> {
  try {
    const raw = await readFile(TEMPLATES_PATH, "utf-8");
    return JSON.parse(raw) as ScheduleTemplate[];
  } catch {
    return [];
  }
}

async function writeTemplates(templates: ScheduleTemplate[]): Promise<void> {
  await writeFile(TEMPLATES_PATH, JSON.stringify(templates, null, 2), "utf-8");
}

export async function getScheduleTemplates(): Promise<ScheduleTemplate[]> {
  return readTemplates();
}

export async function updateScheduleTemplateAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const context = await getConfigContext();
  if ("error" in context) {
    return { status: "error", message: context.error };
  }

  const id = String(formData.get("template_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const startTime = String(formData.get("start_time") ?? "");
  const endTime = String(formData.get("end_time") ?? "");
  const graceMinutes = Number(formData.get("grace_minutes") ?? 10);
  const weekdays = formData.getAll("weekdays").map(Number);

  if (!id || !name || !startTime || !endTime) {
    return { status: "error", message: "Completa todos los campos requeridos." };
  }

  const templates = await readTemplates();
  const index = templates.findIndex((t) => t.id === id);

  if (index === -1) {
    return { status: "error", message: "Plantilla no encontrada." };
  }

  templates[index] = {
    ...templates[index],
    name,
    description,
    start_time: startTime.length === 5 ? `${startTime}:00` : startTime,
    end_time: endTime.length === 5 ? `${endTime}:00` : endTime,
    grace_minutes: graceMinutes,
    weekdays: weekdays.length > 0 ? weekdays : templates[index].weekdays,
  };

  await writeTemplates(templates);
  revalidatePath("/admin/schedules/templates");
  revalidatePath("/admin/schedules");

  return { status: "success", message: "Plantilla actualizada." };
}
