"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Coord } from "@/lib/ruta";

export type PuntoMapa = Coord & { id: string; etiqueta: string; urgente?: boolean; titulo: string };

type Props = {
  bodega: Coord | null;
  puntos: PuntoMapa[];
  /** Línea por calles (lat,lng) si se pudo calcular; si no, se unen los puntos en línea recta. */
  trazo?: [number, number][] | null;
  /** Si viene, un toque en el mapa devuelve la coordenada (para ubicar un cliente). */
  onElegir?: ((c: Coord) => void) | null;
};

const BOGOTA: [number, number] = [4.65, -74.09];

function icono(texto: string, color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"><span style="transform:rotate(45deg);font:700 13px system-ui">${texto}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
}

export default function MapaRuta({ bodega, puntos, trazo, onElegir }: Props) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const capaRef = useRef<L.LayerGroup | null>(null);
  const elegirRef = useRef(onElegir);
  elegirRef.current = onElegir;

  useEffect(() => {
    if (!divRef.current || mapaRef.current) return;
    const mapa = L.map(divRef.current, { zoomControl: true, attributionControl: true }).setView(BOGOTA, 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa);
    mapa.on("click", (e: L.LeafletMouseEvent) => elegirRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    capaRef.current = L.layerGroup().addTo(mapa);
    mapaRef.current = mapa;
    return () => {
      mapa.remove();
      mapaRef.current = null;
    };
  }, []);

  useEffect(() => {
    const mapa = mapaRef.current;
    const capa = capaRef.current;
    if (!mapa || !capa) return;
    capa.clearLayers();
    const limites: [number, number][] = [];
    if (bodega) {
      L.marker([bodega.lat, bodega.lng], { icon: icono("B", "#0F1B3D") }).bindPopup("Punto de salida").addTo(capa);
      limites.push([bodega.lat, bodega.lng]);
    }
    puntos.forEach((p) => {
      const titulo = document.createElement("span");
      titulo.textContent = p.titulo;
      L.marker([p.lat, p.lng], { icon: icono(p.etiqueta, p.urgente ? "#B42318" : "#1E6FD9") }).bindPopup(titulo).addTo(capa);
      limites.push([p.lat, p.lng]);
    });
    const linea = trazo && trazo.length > 1 ? trazo : bodega && puntos.length ? [[bodega.lat, bodega.lng], ...puntos.map((p) => [p.lat, p.lng])] : null;
    if (linea) {
      L.polyline(linea as [number, number][], { color: "#1E6FD9", weight: 4, opacity: 0.75, dashArray: trazo ? undefined : "6 8" }).addTo(capa);
    }
    if (limites.length > 1) mapa.fitBounds(limites, { padding: [36, 36], maxZoom: 15 });
    else if (limites.length === 1) mapa.setView(limites[0], 14);
  }, [bodega, puntos, trazo]);

  useEffect(() => {
    if (divRef.current) divRef.current.style.cursor = onElegir ? "crosshair" : "";
  }, [onElegir]);

  return <div ref={divRef} className="h-full w-full" role="application" aria-label="Mapa de la ruta" />;
}
