"use client";

import { useCallback, useRef } from "react";

export type GpsFix = { lat: number; lng: number; accuracyM: number };

const TARGET_ACCURACY_M = 150;
const TIMEOUT_MS = 15_000;

/**
 * Waits for a GPS fix with accuracy <= 150m; if that never happens within
 * 15s, resolves with the best fix seen (the server decides whether the
 * accuracy is acceptable). Rejects with a human-readable Spanish message.
 */
export function useBestLocation() {
  const runningRef = useRef(false);

  const getBestLocation = useCallback((): Promise<GpsFix> => {
    return new Promise((resolve, reject) => {
      if (runningRef.current) {
        reject("Ya estamos obteniendo tu ubicación, espera un momento.");
        return;
      }
      if (!("geolocation" in navigator)) {
        reject("Este teléfono/navegador no tiene GPS disponible.");
        return;
      }
      if (
        window.location.protocol !== "https:" &&
        !window.location.hostname.includes("localhost") &&
        !window.location.hostname.includes("127.0.0.1")
      ) {
        reject("La ubicación requiere HTTPS. Abre la app desde la dirección segura (https).");
        return;
      }

      runningRef.current = true;
      let best: GpsFix | null = null;
      let settled = false;

      const finish = (fn: (v: never) => void, value: never) => {
        if (settled) return;
        settled = true;
        runningRef.current = false;
        navigator.geolocation.clearWatch(watchId);
        window.clearTimeout(timer);
        fn(value);
      };

      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const fix: GpsFix = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyM: Math.round(pos.coords.accuracy),
          };
          if (!best || fix.accuracyM < best.accuracyM) best = fix;
          if (fix.accuracyM <= TARGET_ACCURACY_M) {
            finish(resolve as (v: never) => void, fix as never);
          }
        },
        (err) => {
          const msg =
            err.code === err.PERMISSION_DENIED
              ? "Permiso de ubicación denegado. Actívalo en los ajustes del navegador para esta página."
              : err.code === err.POSITION_UNAVAILABLE
                ? "Ubicación no disponible. Activa el GPS / Ubicación del teléfono e intenta en un lugar abierto."
                : "Tiempo de espera agotado. Intenta en un lugar más abierto, lejos de techos altos.";
          finish(reject as (v: never) => void, msg as never);
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: TIMEOUT_MS },
      );

      const timer = window.setTimeout(() => {
        if (best) {
          finish(resolve as (v: never) => void, best as never);
        } else {
          finish(
            reject as (v: never) => void,
            "No pudimos obtener tu ubicación. Activa el GPS e intenta de nuevo en un lugar abierto." as never,
          );
        }
      }, TIMEOUT_MS);
    });
  }, []);

  return { getBestLocation };
}
