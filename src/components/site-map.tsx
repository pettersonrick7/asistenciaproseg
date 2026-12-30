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

const DEFAULT_CENTER: [number, number] = [27.9239, -110.9087]; // Guaymas, Sonora

const LIGHT_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DARK_TILES = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const LIGHT_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const DARK_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

function tileUrl(dark: boolean): { url: string; options: L.TileLayerOptions } {
  return dark
    ? { url: DARK_TILES, options: { attribution: DARK_ATTR, subdomains: "abcd", maxZoom: 20 } }
    : { url: LIGHT_TILES, options: { attribution: LIGHT_ATTR, maxZoom: 19 } };
}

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

function addTiles(L: LeafletModule, map: MapInstance, dark: boolean) {
  const { url, options } = tileUrl(dark);
  return L.tileLayer(url, options).addTo(map);
}

/** Read-only dashboard map with status-colored points for today. */
export function SitesMap({ points, dark = false }: { points: SiteMapPoint[]; dark?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const layerRef = useRef<ReturnType<LeafletModule["layerGroup"]> | null>(null);
  const tileRef = useRef<ReturnType<LeafletModule["tileLayer"]> | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const darkRef = useRef(dark);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    darkRef.current = dark;
    tileRef.current?.setUrl(tileUrl(dark).url);
  }, [dark]);

  useEffect(() => {
    let cancelled = false;
    let map: MapInstance | null = null;
    loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      map = L.map(containerRef.current).setView(DEFAULT_CENTER, 12);
      tileRef.current = addTiles(L, map, darkRef.current);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      layerRef.current = null;
      tileRef.current = null;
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
  dark = false,
  onPick,
}: {
  lat: number | null;
  lng: number | null;
  radiusM: number;
  dark?: boolean;
  onPick: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const markerRef = useRef<MarkerInstance | null>(null);
  const circleRef = useRef<CircleInstance | null>(null);
  const tileRef = useRef<ReturnType<LeafletModule["tileLayer"]> | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const onPickRef = useRef(onPick);
  const propsRef = useRef({ lat, lng, radiusM, dark });
  const lastPickRef = useRef<[number, number] | null>(null);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    onPickRef.current = onPick;
    propsRef.current = { lat, lng, radiusM, dark };
    tileRef.current?.setUrl(tileUrl(dark).url);
  });

  useEffect(() => {
    let cancelled = false;
    let map: MapInstance | null = null;
    loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      const { lat: pLat, lng: pLng, radiusM: pRadius, dark: pDark } = propsRef.current;
      const center: [number, number] =
        pLat !== null && pLng !== null ? [pLat, pLng] : DEFAULT_CENTER;
      map = L.map(containerRef.current).setView(center, pLat !== null ? 16 : 12);
      tileRef.current = addTiles(L, map, pDark);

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
      tileRef.current = null;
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
