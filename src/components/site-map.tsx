"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

import type { Site } from "@/lib/types";

type LeafletModule = typeof import("leaflet");
type MapInstance = InstanceType<LeafletModule["Map"]>;
type MarkerInstance = InstanceType<LeafletModule["Marker"]>;
type CircleInstance = InstanceType<LeafletModule["Circle"]>;

let cachedLeaflet: LeafletModule | null = null;
async function loadLeaflet(): Promise<LeafletModule> {
  if (!cachedLeaflet) {
    const mod = await import("leaflet");
    cachedLeaflet = ((mod as { default?: LeafletModule }).default ?? mod) as LeafletModule;
  }
  return cachedLeaflet;
}

export type SiteStatus = "active" | "done" | "none" | "inactive";

export type SiteMapPoint = {
  site: Site;
  status: SiteStatus;
  activeGuards: string[];
  entriesToday: number;
  exitsToday: number;
};

const STATUS_COLORS: Record<SiteStatus, string> = {
  active: "#16a34a",
  done: "#f59e0b",
  none: "#dc2626",
  inactive: "#9ca3af",
};

const DEFAULT_CENTER: [number, number] = [29.0728, -110.9559]; // Hermosillo

function dotIcon(L: LeafletModule, color: string, size = 22) {
  return L.divIcon({
    className: "guard-div-icon",
    html: `<div class="guard-dot" style="background:${color};width:${size}px;height:${size}px"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function addTiles(L: LeafletModule, map: MapInstance) {
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
}

/** Read-only dashboard map with status-colored points for today. */
export function SitesMap({ points }: { points: SiteMapPoint[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const layerRef = useRef<ReturnType<LeafletModule["layerGroup"]> | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let map: MapInstance | null = null;
    loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      map = L.map(containerRef.current).setView(DEFAULT_CENTER, 12);
      addTiles(L, map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      layerRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!L || !map || !layer) return;
    layer.clearLayers();

    for (const p of points) {
      const { site, status } = p;
      const marker = L.marker([site.lat, site.lng], {
        icon: dotIcon(L, STATUS_COLORS[status]),
      });
      L.circle([site.lat, site.lng], {
        radius: site.radiusM,
        color: STATUS_COLORS[status],
        weight: 1.5,
        fillOpacity: 0.08,
      }).addTo(layer);
      const statusLine =
        status === "active"
          ? `🟢 Personal activo ahora: ${p.activeGuards.map(escapeHtml).join(", ") || "—"}`
          : status === "done"
            ? "🟡 Ya registró hoy, sin personal en turno ahora"
            : status === "none"
              ? "🔴 Sin registro de asistencia hoy"
              : "⚪ Punto desactivado";
      marker.bindPopup(
        `<strong>${escapeHtml(site.name)}</strong><br/>${statusLine}<br/>` +
          `Entradas hoy: ${p.entriesToday} · Salidas hoy: ${p.exitsToday}<br/>` +
          `Radio permitido: ${site.radiusM} m`,
      );
      marker.addTo(layer);
    }

    if (points.length > 1) {
      map.fitBounds(
        L.latLngBounds(points.map((p) => [p.site.lat, p.site.lng] as [number, number])),
        { padding: [40, 40] },
      );
    } else if (points.length === 1) {
      map.setView([points[0].site.lat, points[0].site.lng], 14);
    }
  }, [points, ready]);

  return <div ref={containerRef} className="h-[380px] w-full" aria-label="Mapa de puntos de trabajo" />;
}

/** Interactive map to pick a new point's location (click or drag the marker). */
export function PointPicker({
  lat,
  lng,
  radiusM,
  onPick,
}: {
  lat: number | null;
  lng: number | null;
  radiusM: number;
  onPick: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const markerRef = useRef<MarkerInstance | null>(null);
  const circleRef = useRef<CircleInstance | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const onPickRef = useRef(onPick);
  const propsRef = useRef({ lat, lng, radiusM });
  const lastPickRef = useRef<[number, number] | null>(null);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    onPickRef.current = onPick;
    propsRef.current = { lat, lng, radiusM };
  });

  useEffect(() => {
    let cancelled = false;
    let map: MapInstance | null = null;
    loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      const { lat: pLat, lng: pLng, radiusM: pRadius } = propsRef.current;
      const center: [number, number] =
        pLat !== null && pLng !== null ? [pLat, pLng] : DEFAULT_CENTER;
      map = L.map(containerRef.current).setView(center, pLat !== null ? 16 : 12);
      addTiles(L, map);

      const marker = L.marker(center, {
        icon: dotIcon(L, "#2563eb", 26),
        draggable: true,
      }).addTo(map);
      markerRef.current = marker;
      const circle = L.circle(center, {
        radius: pRadius,
        color: "#2563eb",
        weight: 1.5,
        fillOpacity: 0.1,
      }).addTo(map);
      circleRef.current = circle;

      const emit = (ll: { lat: number; lng: number }) => {
        lastPickRef.current = [ll.lat, ll.lng];
        marker.setLatLng(ll);
        circle.setLatLng(ll);
        onPickRef.current(ll.lat, ll.lng);
      };
      map.on("click", (e: { latlng: { lat: number; lng: number } }) => emit(e.latlng));
      marker.on("dragend", () => emit(marker.getLatLng()));

      mapRef.current = map;
      setReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  // Sync form-driven changes (typed coords, "Usar mi ubicación", edit load, radius).
  useEffect(() => {
    const L = leafletRef.current;
    const marker = markerRef.current;
    const circle = circleRef.current;
    const map = mapRef.current;
    if (!L || !marker || !circle || !map) return;
    if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
      const last = lastPickRef.current;
      const sameAsLastPick =
        last !== null && Math.abs(last[0] - lat) < 1e-9 && Math.abs(last[1] - lng) < 1e-9;
      if (!sameAsLastPick) {
        const ll = L.latLng(lat, lng);
        marker.setLatLng(ll);
        circle.setLatLng(ll);
        map.panTo(ll);
      }
    }
    circle.setRadius(radiusM);
  }, [lat, lng, radiusM, ready]);

  return (
    <div>
      <div
        ref={containerRef}
        className="h-[300px] w-full rounded-xl border border-[var(--border)]"
        aria-label="Mapa para elegir la ubicación del punto"
      />
      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
        Toca el mapa o arrastra el marcador hasta el punto exacto. El círculo muestra el radio permitido.
      </p>
    </div>
  );
}
