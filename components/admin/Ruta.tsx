"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Route as RouteIcon, Navigation, Phone, Siren, Check, MapPin, Search, ClipboardPaste, Crosshair, LocateFixed, Warehouse, ExternalLink, RotateCcw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { actualizarPedido, cargarAjustes, cargarPedidos, destinoDe, mensajeError, type PedidoAdmin } from "@/lib/admin";
import {
  buscarDireccion, costoEnOrden, enlacesGoogleMaps, enlaceWaze, fmtDuracion, fmtKm, leerCoordenadas, obtenerMatriz,
  ordenarParadas, trazoPorCalles, type Coord, type Criterio,
} from "@/lib/ruta";
import { fmtCOP } from "@/lib/format";
import { usePanel } from "./AdminShell";
import type { PuntoMapa } from "./MapaRuta";

const MapaRuta = dynamic(() => import("./MapaRuta"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-bg-soft text-sm text-muted">Cargando mapa…</div>,
});

type Resultado = {
  orden: string[];
  tramos: number[]; // segundos de cada tramo (llegada a cada parada)
  segundos: number;
  metros: number;
  ahorroSeg: number;
  ahorroMetros?: number;
  criterio?: Criterio;
  fuente: "calles" | "aproximada";
};

export function Ruta() {
  const { version, refrescar } = usePanel();
  const [pedidos, setPedidos] = useState<PedidoAdmin[]>([]);
  const [bodega, setBodega] = useState<Coord | null>(null);
  const [bodegaTxt, setBodegaTxt] = useState("");
  const [salida, setSalida] = useState<"bodega" | "aqui">("bodega");
  const [aqui, setAqui] = useState<Coord | null>(null);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [incluirNuevos, setIncluirNuevos] = useState(false);
  const iniciado = useRef(false);
  const [criterio, setCriterio] = useState<Criterio>("tiempos");
  const [volver, setVolver] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [trazo, setTrazo] = useState<[number, number][] | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [ubicandoId, setUbicandoId] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let activo = true;
    (async () => {
      try {
        const [lista, ajustes] = await Promise.all([cargarPedidos(supabase, { estados: ["pendiente", "alistado"] }), cargarAjustes(supabase)]);
        if (!activo) return;
        setPedidos(lista);
        if (ajustes.bodega_lat != null && ajustes.bodega_lng != null) setBodega({ lat: ajustes.bodega_lat, lng: ajustes.bodega_lng });
        setBodegaTxt(ajustes.bodega_direccion ?? "");
        if (!iniciado.current) {
          iniciado.current = true;
          const previos = lista.filter((p) => p.ruta_orden != null).sort((a, b) => a.ruta_orden! - b.ruta_orden!);
          const guardado = previos.some((p, i) => destinoDe(p).lat == null ||
            (i > 0 && p.prioridad === "urgente" && previos[i - 1].prioridad !== "urgente")) ? [] : previos;
          const inicial = guardado.length ? guardado : lista.filter((p) => p.estado === "alistado");
          setSeleccion(new Set(inicial.map((p) => p.id)));
          if (guardado.length) {
            setResultado({ orden: guardado.map((p) => p.id), tramos: [], segundos: 0, metros: 0, ahorroSeg: 0, fuente: "calles" });
          }
        } else {
          setSeleccion((prev) => new Set([...prev].filter((id) => lista.some((p) => p.id === id))));
        }
        setError("");
      } catch (e) {
        setError(mensajeError(e));
      } finally {
        setCargando(false);
      }
    })();
    return () => { activo = false; };
  }, [version]);

  const origen = salida === "aqui" ? aqui : bodega;
  const visibles = useMemo(
    () => pedidos.filter((p) => p.estado === "alistado" || incluirNuevos || seleccion.has(p.id)),
    [pedidos, incluirNuevos, seleccion]
  );
  const porId = useMemo(() => new Map(pedidos.map((p) => [p.id, p])), [pedidos]);

  // Orden mostrado: el calculado primero; el resto, urgentes y luego por llegada.
  const ordenados = useMemo(() => {
    const enRuta = (resultado?.orden ?? []).map((id) => porId.get(id)).filter((p): p is PedidoAdmin => !!p && seleccion.has(p.id));
    const resto = visibles
      .filter((p) => !enRuta.includes(p))
      .sort((a, b) => (a.prioridad === "urgente" ? 0 : 1) - (b.prioridad === "urgente" ? 0 : 1) || a.created_at.localeCompare(b.created_at));
    return { enRuta, resto };
  }, [resultado, porId, visibles, seleccion]);

  const seleccionados = pedidos.filter((p) => seleccion.has(p.id));
  const sinUbicar = seleccionados.filter((p) => destinoDe(p).lat == null);

  const puntosMapa: PuntoMapa[] = useMemo(() => {
    const lista = ordenados.enRuta.length ? ordenados.enRuta : seleccionados;
    return lista
      .map((p, i): PuntoMapa | null => {
        const d = destinoDe(p);
        if (d.lat == null || d.lng == null) return null;
        return {
          id: p.id,
          lat: d.lat,
          lng: d.lng,
          etiqueta: ordenados.enRuta.length ? String(i + 1) : "•",
          urgente: p.prioridad === "urgente",
          titulo: `${p.clientes?.nombre ?? ""} · ${d.direccion}`,
        };
      })
      .filter((x): x is PuntoMapa => !!x);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordenados, pedidos, seleccion]);

  function alternar(id: string) {
    setSeleccion((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    setResultado(null);
    setTrazo(null);
  }

  function usarAqui() {
    setAqui(null);
    setSalida("aqui");
    if (!("geolocation" in navigator)) return setError("Este navegador no permite leer la ubicación.");
    navigator.geolocation.getCurrentPosition(
      (pos) => setAqui({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setError("No se pudo leer tu ubicación. Revisa el permiso de ubicación del navegador."),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function guardarOrden(ids: string[]) {
    const { error } = await createClient()!.rpc("guardar_ruta", { p_ids: ids });
    if (error) throw new Error(error.message);
  }

  function reiniciar() {
    setResultado(null);
    setTrazo(null);
    setAviso("");
  }

  async function calcular() {
    setError("");
    setAviso("");
    if (!origen) return setError(salida === "bodega" ? "Primero guarda la ubicación de la bodega en Ajustes, o sal desde tu ubicación actual." : "Esperando tu ubicación…");
    if (sinUbicar.length) return setError("Ubica o desmarca los pedidos sin ubicación antes de calcular la ruta.");
    const paradas = seleccionados
      .map((p) => ({ p, d: destinoDe(p) }))
      .filter(({ d }) => d.lat != null && d.lng != null)
      .sort((a, b) => a.p.created_at.localeCompare(b.p.created_at)); // orden de llegada = base para comparar
    if (!paradas.length) return setError("Elige al menos un pedido con ubicación.");

    reiniciar();
    setCalculando(true);
    try {
      const coords: Coord[] = [origen, ...paradas.map(({ d }) => ({ lat: d.lat!, lng: d.lng! }))];
      const matriz = await obtenerMatriz(coords);
      const r = ordenarParadas(
        paradas.map(({ p, d }) => ({ id: p.id, lat: d.lat!, lng: d.lng!, urgente: p.prioridad === "urgente" })),
        matriz,
        volver, criterio
      );
      const base = costoEnOrden(paradas.length, matriz, volver);
      const indice = new Map(paradas.map(({ p }, i) => [p.id, i + 1]));
      const tramos: number[] = [];
      let prev = 0;
      for (const id of r.orden) {
        const i = indice.get(id)!;
        tramos.push(matriz.tiempos[prev][i]);
        prev = i;
      }
      await guardarOrden(r.orden);
      setResultado({
        orden: r.orden, tramos, segundos: r.segundos, metros: r.metros, criterio,
        ahorroSeg: base.segundos - r.segundos, ahorroMetros: base.metros - r.metros, fuente: r.fuente,
      });
      const recorrido = [origen, ...r.orden.map((id) => { const d = destinoDe(porId.get(id)!); return { lat: d.lat!, lng: d.lng! }; })];
      if (volver) recorrido.push(origen);
      setTrazo(await trazoPorCalles(recorrido));
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCalculando(false);
    }
  }

  async function guardarUbicacion(p: PedidoAdmin, c: Coord, aprox: boolean) {
    const supabase = createClient();
    if (!supabase) return;
    try {
      await actualizarPedido(supabase, p.id, { lat: c.lat, lng: c.lng });
      // Si el cliente aún no tenía ubicación, se le guarda para los próximos pedidos.
      if (p.clientes && destinoDe(p).direccion === p.clientes.direccion && (p.clientes.lat == null || !aprox)) {
        await supabase.from("clientes").update({ lat: c.lat, lng: c.lng, ubicacion_aprox: aprox }).eq("id", p.clientes.id);
      }
      setPedidos((ps) => ps.map((x) => (x.id === p.id ? { ...x, lat: c.lat, lng: c.lng } : x)));
      setUbicandoId(null);
      setResultado(null);
      setTrazo(null);
      setAviso(aprox ? "Ubicación aproximada guardada. Revisa en el mapa que el punto esté bien." : "Ubicación guardada.");
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function buscar(p: PedidoAdmin) {
    const d = destinoDe(p);
    setAviso("Buscando la dirección…");
    const c = await buscarDireccion([d.direccion, d.localidad].filter(Boolean).join(", "));
    if (c) guardarUbicacion(p, c, true);
    else setAviso("No se encontró esa dirección. Pega la ubicación desde Google Maps o márcala tocando el mapa.");
  }

  function pegar(p: PedidoAdmin) {
    const texto = prompt("Pega el enlace de Google Maps o las coordenadas (ej. 4.6765, -74.0482):");
    if (!texto) return;
    const c = leerCoordenadas(texto);
    if (c) guardarUbicacion(p, c, false);
    else setError("No reconocí esa ubicación. En Google Maps: mantén presionado el punto y copia las coordenadas que aparecen.");
  }

  async function entregar(p: PedidoAdmin, cobrado: boolean) {
    const supabase = createClient();
    if (!supabase) return;
    try {
      await actualizarPedido(supabase, p.id, {
        estado: "entregado",
        entregado_at: new Date().toISOString(),
        ruta_orden: null,
        ...(cobrado && !p.pagado ? { pagado: true, pagado_at: new Date().toISOString() } : {}),
      });
      setTrazo(null);
      setResultado((r) => {
        const orden = r?.orden.filter((id) => id !== p.id);
        return r && orden?.length ? { ...r, orden, tramos: [], segundos: 0, metros: 0 } : null;
      });
      refrescar();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function urgente(p: PedidoAdmin) {
    const supabase = createClient();
    if (!supabase) return;
    const nueva = p.prioridad === "urgente" ? "normal" : "urgente";
    try {
      await actualizarPedido(supabase, p.id, { prioridad: nueva });
    } catch (e) {
      return setError(mensajeError(e));
    }
    setPedidos((ps) => ps.map((x) => (x.id === p.id ? { ...x, prioridad: nueva } : x)));
    setResultado(null);
    setTrazo(null);
  }

  const enlaces = useMemo(() => {
    if (!origen || !ordenados.enRuta.length) return [];
    const paradas = ordenados.enRuta.map((p) => destinoDe(p)).filter((d) => d.lat != null).map((d) => ({ lat: d.lat!, lng: d.lng! }));
    return enlacesGoogleMaps(origen, volver ? [...paradas, origen] : paradas);
  }, [origen, ordenados, volver]);

  const pedidoUbicando = ubicandoId ? porId.get(ubicandoId) : null;
  let acumulado = 0;

  return (
    <fieldset disabled={calculando} className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-navy">Ruta de entregas</h1>
        <p className="text-sm text-muted">Los pedidos urgentes van primero.</p>
      </div>

      {error && <p role="alert" className="mt-4 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {aviso && <p role="status" className="mt-4 rounded-md bg-accent-soft px-4 py-3 text-sm text-deep">{aviso}</p>}

      {/* Salida */}
      <section className="tarjeta mt-4 p-4" aria-label="Punto de salida">
        <p className="text-sm font-semibold">Salgo desde</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setSalida("bodega"); reiniciar(); }} aria-pressed={salida === "bodega"} className={`btn text-sm ${salida === "bodega" ? "bg-accent-soft text-deep ring-2 ring-deep" : "border border-border-strong"}`}>
            <Warehouse size={18} aria-hidden /> Bodega
          </button>
          <button type="button" onClick={() => { usarAqui(); reiniciar(); }} aria-pressed={salida === "aqui"} className={`btn text-sm ${salida === "aqui" ? "bg-accent-soft text-deep ring-2 ring-deep" : "border border-border-strong"}`}>
            <LocateFixed size={18} aria-hidden /> Donde estoy
          </button>
        </div>
        {salida === "bodega" && !bodega && !cargando && (
          <p className="mt-2 text-sm text-warn">
            Falta la ubicación de la bodega. <Link href="/admin/ajustes" className="font-semibold underline">Guárdala en Ajustes</Link>.
          </p>
        )}
        {salida === "bodega" && bodega && bodegaTxt && <p className="mt-2 truncate text-sm text-muted">{bodegaTxt}</p>}
        <p className="mt-4 text-sm font-semibold">Optimizar por</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["tiempos", "distancias"] as const).map((valor) => (
            <button type="button" key={valor} aria-pressed={criterio === valor}
              onClick={() => { setCriterio(valor); reiniciar(); }}
              className={`btn px-2 text-sm ${criterio === valor ? "bg-accent-soft text-deep ring-2 ring-deep" : "border border-border-strong"}`}>
              {valor === "tiempos" ? "Menos tiempo" : "Menos kilómetros"}
            </button>
          ))}
        </div>
        <label className="mt-3 flex min-h-[44px] items-center gap-3 text-sm">
          <input type="checkbox" checked={volver} onChange={(e) => { setVolver(e.target.checked); reiniciar(); }} className="h-5 w-5 accent-deep" />
          Volver al punto de salida al terminar
        </label>
      </section>

      {/* Mapa */}
      <div className="tarjeta relative isolate mt-4 h-72 overflow-hidden sm:h-96">
        <MapaRuta
          bodega={origen}
          puntos={puntosMapa}
          trazo={trazo}
          onElegir={pedidoUbicando && !calculando ? (c) => guardarUbicacion(pedidoUbicando, c, false) : null}
        />
        {pedidoUbicando && (
          <div className="absolute inset-x-2 top-2 z-[500] flex items-center justify-between gap-2 rounded-md bg-ink px-3 py-2 text-sm text-white">
            <span>Toca en el mapa dónde queda: <strong>{pedidoUbicando.clientes?.nombre}</strong></span>
            <button type="button" onClick={() => setUbicandoId(null)} className="rounded bg-white/15 px-2 py-1">Cancelar</button>
          </div>
        )}
      </div>

      {sinUbicar.length > 0 && (
        <p className="mt-3 text-sm text-warn">Falta ubicar {sinUbicar.length} de {seleccionados.length}. Marca cada dirección en el mapa o desmarca ese pedido.</p>
      )}
      {/* Calcular */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="button" onClick={calcular} disabled={calculando || !seleccion.size || !!sinUbicar.length} className="btn-primario h-12 flex-1 text-base">
          <RouteIcon size={20} aria-hidden /> {calculando ? "Calculando la mejor ruta…" : `Calcular ruta (${seleccion.size} pedido${seleccion.size === 1 ? "" : "s"})`}
        </button>
        {resultado && resultado.segundos > 0 && (
          <div className="tarjeta flex-1 px-4 py-2 text-sm">
            <p className="num font-semibold">
              {fmtKm(resultado.metros)} · {fmtDuracion(resultado.segundos)} de manejo
            </p>
            <p className="text-muted">
              {resultado.criterio === "distancias"
                ? (resultado.ahorroMetros ?? 0) > 100 && `Unos ${fmtKm(resultado.ahorroMetros!)} menos que por orden de llegada. `
                : resultado.ahorroSeg > 60 && `Unos ${fmtDuracion(resultado.ahorroSeg)} menos que por orden de llegada. `}
              {resultado.fuente === "calles" ? "Tiempos por calles, sin tráfico en vivo." : "Estimación en línea recta. No se pudo verificar la ruta por calles."}
            </p>
          </div>
        )}
      </div>

      {enlaces.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {resultado && !resultado.tramos.length && <p className="w-full text-sm text-muted">Orden guardado. Recalcula desde tu ubicación actual para actualizar el trayecto y los tiempos.</p>}
          {enlaces.map((url, i) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="btn-oscuro flex-1 text-sm">
              <Navigation size={18} aria-hidden /> {enlaces.length > 1 ? `Google Maps · tramo ${i + 1}` : "Abrir toda la ruta en Google Maps"} <ExternalLink size={14} aria-hidden />
            </a>
          ))}
        </div>
      )}

      {/* Paradas */}
      <section className="mt-6" aria-labelledby="paradas">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="paradas" className="font-semibold">Paradas</h2>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={incluirNuevos} onChange={(e) => setIncluirNuevos(e.target.checked)} className="h-5 w-5 accent-deep" />
            Mostrar también pedidos sin alistar
          </label>
        </div>

        {cargando ? (
          <p className="mt-3 text-muted">Cargando…</p>
        ) : !visibles.length ? (
          <p className="tarjeta mt-3 p-6 text-center text-muted">
            No hay pedidos listos para entregar. Márcalos como “alistado” en Pedidos y aparecen aquí.
          </p>
        ) : (
          <ol className="mt-3 space-y-2">
            {[...ordenados.enRuta, ...ordenados.resto].map((p) => {
              const d = destinoDe(p);
              const pos = ordenados.enRuta.indexOf(p);
              const enRuta = pos >= 0;
              if (enRuta && resultado?.tramos[pos] != null) acumulado += resultado.tramos[pos];
              const sel = seleccion.has(p.id);
              return (
                <li key={p.id} className={`tarjeta p-3 ${p.prioridad === "urgente" ? "border-danger/40" : ""} ${sel ? "" : "opacity-60"}`}>
                  <div className="flex items-start gap-3">
                    <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                      <input type="checkbox" checked={sel} onChange={() => alternar(p.id)} className="h-5 w-5 accent-deep" aria-label={`Incluir pedido ${p.numero_pedido} en la ruta`} />
                    </label>
                    {enRuta && (
                      <span className={`num mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${p.prioridad === "urgente" ? "bg-danger" : "bg-deep"}`}>
                        {pos + 1}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {p.clientes?.nombre}
                        {p.clientes?.consultorio ? <span className="font-normal text-muted"> · {p.clientes.consultorio}</span> : null}
                      </p>
                      <p className="text-sm text-muted">{d.direccion}{d.localidad ? ` · ${d.localidad}` : ""}</p>
                      <p className="num mt-0.5 text-xs text-muted-light">
                        #{p.numero_pedido} · {fmtCOP(p.total)} · {p.pagado ? "cobrado" : p.metodo_pago ?? "por cobrar"}
                        {enRuta && resultado?.tramos[pos] != null ? ` · llegas en ~${fmtDuracion(acumulado)}` : ""}
                        {p.estado === "pendiente" ? " · sin alistar" : ""}
                      </p>

                      {d.lat == null ? (
                        <div className="mt-2 rounded-md bg-warn-soft p-2">
                          <p className="flex items-center gap-1.5 text-sm font-medium text-warn"><MapPin size={16} aria-hidden /> Falta ubicarlo en el mapa</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button type="button" onClick={() => buscar(p)} className="btn-borde flex-1 px-3 text-sm"><Search size={16} aria-hidden /> Buscar dirección</button>
                            <button type="button" onClick={() => pegar(p)} className="btn-borde flex-1 px-3 text-sm"><ClipboardPaste size={16} aria-hidden /> Pegar de Maps</button>
                            <button type="button" onClick={() => { setUbicandoId(p.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn-borde flex-1 px-3 text-sm"><Crosshair size={16} aria-hidden /> Marcar en mapa</button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <a href={enlaceWaze({ lat: d.lat, lng: d.lng! })} target="_blank" rel="noopener noreferrer" className="btn-suave flex-1 px-3 text-sm"><Navigation size={16} aria-hidden /> Waze</a>
                          {p.clientes?.telefono && <a href={`tel:${p.clientes.telefono}`} className="btn-suave flex-1 px-3 text-sm"><Phone size={16} aria-hidden /> Llamar</a>}
                          <button type="button" onClick={() => urgente(p)} aria-pressed={p.prioridad === "urgente"} className={`btn flex-1 px-3 text-sm ${p.prioridad === "urgente" ? "bg-danger-soft text-danger" : "bg-bg-soft"}`}>
                            <Siren size={16} aria-hidden /> {p.prioridad === "urgente" ? "Urgente" : "Normal"}
                          </button>
                          <button type="button" onClick={() => { setUbicandoId(p.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn-suave px-3 text-sm" aria-label="Corregir ubicación"><Crosshair size={16} aria-hidden /></button>
                        </div>
                      )}

                      {p.estado === "alistado" && sel && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button type="button" onClick={() => entregar(p, true)} className="btn-primario flex-1 px-3 text-sm"><Check size={16} aria-hidden /> Entregado y cobrado</button>
                          {!p.pagado && <button type="button" onClick={() => entregar(p, false)} className="btn-borde flex-1 px-3 text-sm">Entregado, cobro pendiente</button>}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {resultado && (
          <button
            type="button"
            onClick={async () => {
              setCalculando(true);
              try {
                await guardarOrden([]);
                reiniciar();
              } catch (e) {
                setError(mensajeError(e));
              } finally {
                setCalculando(false);
              }
            }}
            className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm text-muted hover:text-deep">
            <RotateCcw size={16} aria-hidden /> Borrar el orden calculado
          </button>
        )}
      </section>
    </fieldset>
  );
}
