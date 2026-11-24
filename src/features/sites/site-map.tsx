"use client";

import "leaflet/dist/leaflet.css";

import { useEffect } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

const DEFAULT_CENTER: [number, number] = [29.0729, -110.9559];

function MapClickHandler({
  onPick,
}: {
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

function MapRecenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();

  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], map.getZoom(), { animate: true });
    }
  }, [lat, lng, map]);

  return null;
}

export function SiteMap({
  lat,
  lng,
  radiusM,
  onPick,
}: {
  lat: number;
  lng: number;
  radiusM: number;
  onPick: (lat: number, lng: number) => void;
}) {
  const valid =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;
  const center: [number, number] = valid ? [lat, lng] : DEFAULT_CENTER;
  const safeRadius =
    Number.isFinite(radiusM) && radiusM > 0 ? radiusM : 50;

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border)]">
      <MapContainer
        center={center}
        zoom={16}
        scrollWheelZoom
        style={{ height: "320px", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapClickHandler onPick={onPick} />
        <MapRecenter lat={center[0]} lng={center[1]} />
        {valid ? (
          <>
            <Circle
              center={center}
              radius={safeRadius}
              pathOptions={{
                color: "#146c4f",
                fillColor: "#146c4f",
                fillOpacity: 0.12,
                weight: 2,
              }}
            />
            <CircleMarker
              center={center}
              radius={8}
              pathOptions={{
                color: "#ffffff",
                fillColor: "#146c4f",
                fillOpacity: 1,
                weight: 2,
              }}
            />
          </>
        ) : null}
      </MapContainer>
    </div>
  );
}
