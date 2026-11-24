"use client";

import { useActionState } from "react";

import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import { updateScheduleTemplateAction } from "@/features/schedules/template-actions";
import type { ScheduleTemplate } from "@/features/schedules/template-actions";

const WEEKDAY_SHORT: Record<number, string> = {
  0: "Dom", 1: "Lun", 2: "Mar", 3: "Mié",
  4: "Jue", 5: "Vie", 6: "Sáb",
};

export function TemplateEditForm({ template }: { template: ScheduleTemplate }) {
  const [state, formAction] = useActionState(updateScheduleTemplateAction, {
    status: "idle",
  });

  useActionToast(state);

  return (
    <form action={formAction} className="mt-3 space-y-3">
      <input type="hidden" name="template_id" value={template.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" htmlFor={`tpl-name-${template.id}`}>
          <Input
            id={`tpl-name-${template.id}`}
            name="name"
            defaultValue={template.name}
            required
          />
        </Field>
        <Field label="Descripción" htmlFor={`tpl-desc-${template.id}`}>
          <Input
            id={`tpl-desc-${template.id}`}
            name="description"
            defaultValue={template.description}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Entrada" htmlFor={`tpl-start-${template.id}`}>
          <Input
            id={`tpl-start-${template.id}`}
            name="start_time"
            type="time"
            defaultValue={template.start_time.slice(0, 5)}
            required
          />
        </Field>
        <Field label="Salida" htmlFor={`tpl-end-${template.id}`}>
          <Input
            id={`tpl-end-${template.id}`}
            name="end_time"
            type="time"
            defaultValue={template.end_time.slice(0, 5)}
            required
          />
        </Field>
        <Field label="Tolerancia (min)" htmlFor={`tpl-grace-${template.id}`}>
          <Input
            id={`tpl-grace-${template.id}`}
            name="grace_minutes"
            type="number"
            min={0}
            max={120}
            defaultValue={template.grace_minutes}
            required
          />
        </Field>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-[var(--muted-foreground)]">
          Días laborables
        </label>
        <div className="grid grid-cols-7 gap-1">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => (
            <label key={day} className="flex flex-col items-center gap-0.5">
              <input
                type="checkbox"
                name="weekdays"
                value={day}
                defaultChecked={template.weekdays.includes(day)}
                className="rounded border-[var(--border)]"
              />
              <span className="text-[10px] font-medium">
                {WEEKDAY_SHORT[day]}
              </span>
            </label>
          ))}
        </div>
      </div>
      <SubmitButton pendingLabel="Guardando…">Guardar cambios</SubmitButton>
    </form>
  );
}
