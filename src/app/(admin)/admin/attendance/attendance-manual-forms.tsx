"use client";

import { useActionState, useState } from "react";

import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  createAttendanceAdjustmentAction,
  resolveAbsenceAction,
  reviewAttendanceAdjustmentAction,
} from "@/features/attendance/manual-actions";

const initialState = { status: "idle" as const };
const OPERATIONAL_TIME_ZONE = "America/Hermosillo";

function operationalLocalToUtc(localValue: string): string {
  if (!localValue) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(localValue);
  if (!match) return "";

  const [, year, month, day, hour, minute] = match;
  const utcGuess = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: OPERATIONAL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(new Date(utcGuess))
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  const representedAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
  );
  const offset = representedAsUtc - utcGuess;
  return new Date(utcGuess - offset).toISOString();
}

export function AttendanceAdjustmentRequestForm({
  employeeId,
  workDate,
  events,
}: {
  employeeId: string;
  workDate: string;
  events: Array<{ id: string; kind: string; server_time: string; result: string }>;
}) {
  const [state, formAction] = useActionState(createAttendanceAdjustmentAction, initialState);
  const [adjustmentKind, setAdjustmentKind] = useState("replace_event");
  const [localTime, setLocalTime] = useState("");
  const [proposedUtc, setProposedUtc] = useState("");
  useActionToast(state);
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="employee_id" value={employeeId} />
      <input type="hidden" name="work_date" value={workDate} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo de resolución" htmlFor="adjustment_kind">
          <Select
            id="adjustment_kind"
            name="adjustment_kind"
            value={adjustmentKind}
            onChange={(event) => setAdjustmentKind(event.target.value)}
          >
            <option value="replace_event">Reemplazar evento</option>
            <option value="add_event">Agregar evento</option>
            <option value="void_event">Anular evento</option>
            <option value="justify_absence">Justificar ausencia</option>
          </Select>
        </Field>
        {adjustmentKind === "replace_event" || adjustmentKind === "void_event" ? (
          <Field label="Evento objetivo" htmlFor="target_event_id" hint="Requerido para reemplazar o anular.">
            <Select id="target_event_id" name="target_event_id" defaultValue="">
              <option value="">Selecciona un evento</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.kind === "in" ? "Entrada" : "Salida"} · {new Date(event.server_time).toLocaleString("es-MX", { timeZone: OPERATIONAL_TIME_ZONE })}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div aria-hidden="true" />
        )}
      </div>
      {adjustmentKind === "add_event" || adjustmentKind === "replace_event" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo de evento propuesto" htmlFor="proposed_kind">
            <Select id="proposed_kind" name="proposed_kind" defaultValue="">
              <option value="">Selecciona</option>
              <option value="in">Entrada</option>
              <option value="out">Salida</option>
            </Select>
          </Field>
          <Field
            label="Hora local propuesta"
            htmlFor="proposed_local_time"
            hint={`Se convierte desde ${OPERATIONAL_TIME_ZONE} y se guarda como hora de servidor UTC.`}
          >
            <Input
              id="proposed_local_time"
              name="proposed_local_time"
              type="datetime-local"
              value={localTime}
              onChange={(event) => {
                setLocalTime(event.target.value);
                setProposedUtc(operationalLocalToUtc(event.target.value));
              }}
              required
            />
          </Field>
          <input type="hidden" name="proposed_server_time" value={proposedUtc} />
        </div>
      ) : null}
      <Field label="Motivo" htmlFor="reason">
        <Textarea id="reason" name="reason" rows={3} minLength={10} required />
      </Field>
      <SubmitButton pendingLabel="Enviando…">Solicitar corrección</SubmitButton>
    </form>
  );
}

export function AttendanceAdjustmentReviewForm({
  adjustmentId,
}: {
  adjustmentId: string;
}) {
  const [state, formAction] = useActionState(reviewAttendanceAdjustmentAction, initialState);
  useActionToast(state);
  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-[var(--border)] p-3">
      <input type="hidden" name="id" value={adjustmentId} />
      <Field label="Nota de revisión" htmlFor={`review_note_${adjustmentId}`}>
        <Textarea id={`review_note_${adjustmentId}`} name="review_note" rows={2} />
      </Field>
      <div className="flex gap-2">
        <SubmitButton pendingLabel="Aprobando…" name="decision" value="approved">Aprobar</SubmitButton>
        <SubmitButton pendingLabel="Rechazando…" name="decision" value="rejected" variant="secondary">Rechazar</SubmitButton>
      </div>
    </form>
  );
}

export function AbsenceResolutionForm({
  absenceId,
}: {
  absenceId: string;
}) {
  const [state, formAction] = useActionState(resolveAbsenceAction, initialState);
  useActionToast(state);
  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-[var(--border)] p-3">
      <input type="hidden" name="id" value={absenceId} />
      <Field label="Resolución" htmlFor={`absence_status_${absenceId}`}>
        <Select id={`absence_status_${absenceId}`} name="status" defaultValue="justified">
          <option value="justified">Justificada</option>
          <option value="confirmed_absence">Falta confirmada</option>
          <option value="cancelled">Cancelada</option>
        </Select>
      </Field>
      <Field label="Nota" htmlFor={`absence_note_${absenceId}`}>
        <Textarea id={`absence_note_${absenceId}`} name="review_note" rows={2} />
      </Field>
      <SubmitButton pendingLabel="Guardando…">Guardar resolución</SubmitButton>
    </form>
  );
}
