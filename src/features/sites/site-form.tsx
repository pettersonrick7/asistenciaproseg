"use client";

import dynamic from "next/dynamic";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  createWorkSiteAction,
  updateWorkSiteAction,
} from "@/features/sites/actions";
import type { WorkSite } from "@/types/database";

const SiteMap = dynamic(
  () => import("@/features/sites/site-map").then((module) => module.SiteMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-80 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-sm text-[var(--muted-foreground)]">
        Cargando mapa…
      </div>
    ),
  },
);

const DEFAULT_LAT = 29.0729;
const DEFAULT_LNG = -110.9559;
const initialState: ConfigActionState = { status: "idle" };

function coordinateValue(value: number): string {
  return Number.isFinite(value) ? String(value) : "";
}

export function SiteForm({
  mode,
  site,
}: {
  mode: "create" | "edit";
  site?: WorkSite;
}) {
  const [state, formAction] = useActionState(
    mode === "create" ? createWorkSiteAction : updateWorkSiteAction,
    initialState,
  );
  useActionToast(state);
  const formRef = useRef<HTMLFormElement>(null);
  const [lat, setLat] = useState(site?.lat ?? DEFAULT_LAT);
  const [lng, setLng] = useState(site?.lng ?? DEFAULT_LNG);
  const [radius, setRadius] = useState(site?.radius_m ?? 50);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  useEffect(() => {
    if (state.status !== "success" || mode !== "create") {
      return;
    }

    formRef.current?.reset();
  }, [state.status, mode]);

  function handlePick(nextLat: number, nextLng: number) {
    setLat(nextLat);
    setLng(nextLng);
    setLocationMessage(null);
  }

  function useCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setLocationMessage("Este navegador no permite obtener la ubicación.");
      return;
    }

    setLocating(true);
    setLocationMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude);
        setLng(position.coords.longitude);
        setLocating(false);
      },
      () => {
        setLocationMessage(
          "No se pudo obtener la ubicación. Revisa el permiso del navegador o selecciona el punto en el mapa.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 5000 },
    );
  }

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      {site ? <input type="hidden" name="site_id" value={site.id} /> : null}
      <input type="hidden" name="lat" value={coordinateValue(lat)} />
      <input type="hidden" name="lng" value={coordinateValue(lng)} />

      <Field label="Nombre de la estación" htmlFor="site-name">
        <Input
          id="site-name"
          name="name"
          defaultValue={site?.name}
          minLength={2}
          maxLength={120}
          required
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Latitud"
          htmlFor="site-lat"
          hint="Puedes escribirla o seleccionar el punto en el mapa."
        >
          <Input
            id="site-lat"
            type="number"
            step="0.000001"
            min={-90}
            max={90}
            value={coordinateValue(lat)}
            onChange={(event) =>
              setLat(
                event.target.value === ""
                  ? Number.NaN
                  : Number(event.target.value),
              )
            }
            required
          />
        </Field>

        <Field label="Longitud" htmlFor="site-lng">
          <Input
            id="site-lng"
            type="number"
            step="0.000001"
            min={-180}
            max={180}
            value={coordinateValue(lng)}
            onChange={(event) =>
              setLng(
                event.target.value === ""
                  ? Number.NaN
                  : Number(event.target.value),
              )
            }
            required
          />
        </Field>
      </div>

      <Field
        label="Radio de la geocerca (metros)"
        htmlFor="site-radius"
        hint="Entre 10 y 500 metros. El GPS no descuenta la precisión del radio."
      >
        <Input
          id="site-radius"
          name="radius_m"
          type="number"
          min={10}
          max={500}
          step={1}
          value={Number.isFinite(radius) ? radius : ""}
          onChange={(event) =>
            setRadius(
              event.target.value === ""
                ? Number.NaN
                : Number(event.target.value),
            )
          }
          required
        />
      </Field>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Ubicación en el mapa</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={useCurrentLocation}
            disabled={locating}
          >
            {locating ? "Obteniendo…" : "Usar mi ubicación actual"}
          </Button>
        </div>

        <SiteMap
          lat={lat}
          lng={lng}
          radiusM={radius}
          onPick={handlePick}
        />

        <p className="text-xs text-[var(--muted-foreground)]">
          Haz clic en el mapa para mover el centro de la geocerca. El círculo
          representa el radio permitido.
        </p>

        {locationMessage ? (
          <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 p-3 text-xs text-[var(--warning-strong)]">
            {locationMessage}
          </div>
        ) : null}
      </div>

      <SubmitButton pendingLabel="Guardando…">
        {mode === "create" ? "Crear estación" : "Guardar cambios"}
      </SubmitButton>
    </form>
  );
}
