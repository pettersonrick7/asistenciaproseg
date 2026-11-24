"use client";

import { useCallback, useRef, useState } from "react";

export type GeoReading = {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  timestamp: number | null;
  error: string | null;
  loading: boolean;
};

const MAX_ACCURACY_M = Number(process.env.NEXT_PUBLIC_MAX_ACCURACY_M ?? 150);
const WINDOW_MS = 30_000;

export function useGeolocation() {
  const [reading, setReading] = useState<GeoReading>({
    lat: null,
    lng: null,
    accuracy: null,
    timestamp: null,
    error: null,
    loading: false,
  });

  const watchIdRef = useRef<number | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resolveRef = useRef<((value: { lat: number; lng: number; accuracy: number }) => void) | null>(null);
  const rejectRef = useRef<((reason: string) => void) | null>(null);

  function cleanup() {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }

  const waitForLocation = useCallback(
    (): Promise<{ lat: number; lng: number; accuracy: number }> => {
      return new Promise((resolve, reject) => {
        resolveRef.current = resolve;
        rejectRef.current = reject;

        // Check if geolocation is supported
        if (!("geolocation" in navigator)) {
          reject("Tu navegador no soporta geolocalización.");
          return;
        }

        // Check if we're on HTTPS or localhost
        if (
          window.location.protocol !== "https:" &&
          !window.location.hostname.includes("localhost") &&
          !window.location.hostname.includes("127.0.0.1")
        ) {
          reject("La ubicación requiere HTTPS. Usa https:// o localhost.");
          return;
        }

        const onPosition = (position: GeolocationPosition) => {
          const { latitude, longitude, accuracy } = position.coords;
          // Keep reading until we get an accurate enough fix
          if (accuracy <= MAX_ACCURACY_M) {
            cleanup();
            resolveRef.current?.({ lat: latitude, lng: longitude, accuracy });
            resolveRef.current = null;
            rejectRef.current = null;
          }
        };

        const onError = (err: GeolocationPositionError) => {
          cleanup();
          const msg =
            err.code === err.PERMISSION_DENIED
              ? "Permiso de ubicación denegado. Actívalo en la configuración del navegador."
              : err.code === err.POSITION_UNAVAILABLE
                ? "Ubicación no disponible. Verifica que el GPS esté activo."
                : err.code === err.TIMEOUT
                  ? "Tiempo de espera agotado. Intenta en un lugar más abierto."
                  : "No se pudo obtener la ubicación.";
          rejectRef.current?.(msg);
          resolveRef.current = null;
          rejectRef.current = null;
        };

        watchIdRef.current = navigator.geolocation.watchPosition(
          onPosition,
          onError,
          { enableHighAccuracy: true, maximumAge: 5000, timeout: WINDOW_MS },
        );

        timeoutRef.current = setTimeout(() => {
          cleanup();
          const msg = "Tiempo de espera agotado. Intenta en un lugar más abierto.";
          rejectRef.current?.(msg);
          resolveRef.current = null;
          rejectRef.current = null;
        }, WINDOW_MS);
      });
    },
    [],
  );

  const captureLocation = useCallback(async (): Promise<GeoReading> => {
    setReading((prev) => ({ ...prev, loading: true, error: null }));

    try {
      const { lat, lng, accuracy } = await waitForLocation();
      setReading({
        lat,
        lng,
        accuracy,
        timestamp: Date.now(),
        error: null,
        loading: false,
      });
      return { lat, lng, accuracy, timestamp: Date.now(), error: null, loading: false };
    } catch (err) {
      const message =
        typeof err === "string"
          ? err
          : err instanceof Error
            ? err.message
            : "Error obteniendo la ubicación.";
      setReading({
        lat: null,
        lng: null,
        accuracy: null,
        timestamp: null,
        error: message,
        loading: false,
      });
      throw new Error(message);
    }
  }, [waitForLocation]);

  return { reading, captureLocation, loading: reading.loading, error: reading.error };
}