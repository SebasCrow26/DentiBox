"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed, Search, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cargarAjustes, guardarAjustes, mensajeError } from "@/lib/admin";
import { buscarDireccion, leerCoordenadas, type Coord } from "@/lib/ruta";

const MapaRuta = dynamic(() => import("./MapaRuta"), { ssr: false });

export function Ajustes() {
  const [direccion, setDireccion] = useState("");
  const [coord, setCoord] = useState<Coord | null>(null);
  const [pegado, setPegado] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    cargarAjustes(supabase).then((a) => {
      setDireccion(a.bodega_direccion ?? "");
      if (a.bodega_lat != null && a.bodega_lng != null) setCoord({ lat: a.bodega_lat, lng: a.bodega_lng });
    });
  }, []);

  async function buscar() {
    setMsg("Buscando…");
    const c = await buscarDireccion(direccion);
    if (c) {
      setCoord(c);
      setMsg("Encontrada de forma aproximada. Si el punto no queda exacto, toca el mapa en el lugar correcto.");
    } else setMsg("No se encontró. Usa “Estoy en la bodega” o toca el mapa.");
  }

  function aqui() {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        setCoord({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setMsg("Ubicación tomada del celular.");
      },
      () => setError("No se pudo leer la ubicación. Revisa el permiso del navegador."),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function guardar() {
    setError("");
    const supabase = createClient();
    if (!supabase) return;
    try {
      await guardarAjustes(supabase, { bodega_direccion: direccion.trim() || null, bodega_lat: coord?.lat ?? null, bodega_lng: coord?.lng ?? null });
      setMsg("Guardado. La ruta saldrá desde aquí.");
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-heading text-2xl font-bold text-navy">Ajustes</h1>

      <section className="tarjeta mt-5 space-y-3 p-4" aria-labelledby="bodega">
        <h2 id="bodega" className="font-semibold">Ubicación de la bodega</h2>
        <p className="text-sm text-muted">Desde aquí sale la ruta de entregas.</p>
        <div>
          <label htmlFor="dir-bodega" className="etiqueta">Dirección</label>
          <input id="dir-bodega" className="campo" value={direccion} onChange={(e) => { setDireccion(e.target.value); setCoord(null); setMsg(""); }} placeholder="Calle 00 # 00-00, Bogotá" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={buscar} disabled={!direccion.trim()} className="btn-borde text-sm"><Search size={18} aria-hidden /> Buscar dirección</button>
          <button type="button" onClick={aqui} className="btn-borde text-sm"><LocateFixed size={18} aria-hidden /> Estoy en la bodega</button>
        </div>
        <div className="flex gap-2">
          <input className="campo" value={pegado} onChange={(e) => setPegado(e.target.value)} placeholder="O pega aquí el enlace o coordenadas de Google Maps" aria-label="Pegar ubicación" />
          <button
            type="button"
            className="btn-suave shrink-0 text-sm"
            onClick={() => {
              const c = leerCoordenadas(pegado);
              if (c) { setCoord(c); setMsg("Ubicación leída."); } else setError("No reconocí esa ubicación.");
            }}
          >
            Usar
          </button>
        </div>
        <div className="isolate h-64 overflow-hidden rounded-md border border-border">
          <MapaRuta bodega={coord} puntos={[]} onElegir={(c) => { setCoord(c); setMsg("Punto marcado en el mapa."); }} />
        </div>
        <p className="text-xs text-muted-light">Toca el mapa para mover el punto de la bodega.</p>
        {msg && <p role="status" className="text-sm text-deep">{msg}</p>}
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <button type="button" onClick={guardar} disabled={!coord} className="btn-primario w-full"><Save size={18} aria-hidden /> Guardar</button>
      </section>
    </div>
  );
}
