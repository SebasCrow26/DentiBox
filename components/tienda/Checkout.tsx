"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, CheckCircle2, LocateFixed, Package, Trash2 } from "lucide-react";
import { useCart, type CartItem } from "@/components/CartContext";
import { useCliente } from "@/lib/useCliente";
import { createClient } from "@/lib/supabase/client";
import { crearPedido, crearPedidoInvitado } from "@/lib/pedidos";
import { guardarDatos, leerDatosGuardados, upsertMyCliente } from "@/lib/clientes";
import { demoLocal } from "@/lib/demo";
import { LOCALIDADES } from "@/lib/marca";
import { fmtCOP } from "@/lib/format";
import { preciosPedido } from "@/lib/productos";
import { Stepper } from "./Stepper";

type Datos = {
  nombre: string;
  telefono: string;
  consultorio: string;
  direccion: string;
  localidad: string;
  lat: number | null;
  lng: number | null;
};

const VACIO: Datos = { nombre: "", telefono: "", consultorio: "", direccion: "", localidad: "", lat: null, lng: null };

type Confirmado = { numero: number; items: CartItem[]; total: number };

export function Checkout() {
  const { items, cartTotal, listo, quitar, vaciar, guardarUltimo, cargar } = useCart();
  const { user, cliente, clienteListo, loading } = useCliente();
  const [datos, setDatos] = useState<Datos>(VACIO);
  const [encargos, setEncargos] = useState<Map<string, number>>(new Map());
  const [revision, setRevision] = useState("");
  const [revisando, setRevisando] = useState(true);
  const [intento, setIntento] = useState(0);
  const ids = items.map((i) => i.id).join(",");

  useEffect(() => {
    if (!ids) return;
    const supabase = createClient();
    if (!supabase) return setRevisando(false);
    let activo = true;
    setRevisando(true);
    setRevision("");
    preciosPedido(supabase, ids.split(",")).then((productos) => {
      if (!activo) return;
      setEncargos(new Map([...productos].filter(([, p]) => p.permite_encargo !== false).map(([id, p]) => [id, p.stock])));
      const actualizados = items.map((item) => {
        const p = productos.get(item.id);
        return p ? { ...item, precio: p.precio, nombre: p.nombre, imagen_url: p.imagen_url, presentacion: p.presentacion } : item;
      });
      if (actualizados.some((item, i) => item.precio !== items[i].precio)) {
        setError("Actualizamos los precios. Revisa el total antes de enviar.");
      }
      cargar(actualizados, "reemplazar");
      const falta = items.find((i) => !productos.has(i.id));
      if (falta) setRevision(`Quita “${falta.nombre}” del pedido. Ya no está disponible.`);
    }).catch((e) => {
      if (activo) setRevision(e.message);
    }).finally(() => {
      if (activo) setRevisando(false);
    });
    return () => { activo = false; };
    // Mientras se consulta, el formulario de productos está bloqueado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, intento, cargar]);

  const [editarDatos, setEditarDatos] = useState(false);
  const [notas, setNotas] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [ubicando, setUbicando] = useState(false);
  const [confirmado, setConfirmado] = useState<Confirmado | null>(null);

  // Precarga: ficha del cliente con cuenta, o lo que escribió la última vez en este dispositivo.
  useEffect(() => {
    if (loading) return;
    if (cliente) {
      setDatos({
        nombre: cliente.nombre || "",
        telefono: cliente.telefono || "",
        consultorio: cliente.consultorio || "",
        direccion: cliente.direccion || "",
        localidad: cliente.localidad || "",
        lat: cliente.lat ?? null,
        lng: cliente.lng ?? null,
      });
    } else {
      const g = leerDatosGuardados();
      if (g) setDatos({ ...VACIO, ...g, consultorio: g.consultorio || "", localidad: g.localidad || "", lat: g.lat ?? null, lng: g.lng ?? null });
    }
  }, [loading, cliente]);

  const set = (k: keyof Datos) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setDatos((d) => ({ ...d, [k]: e.target.value, ...(k === "direccion" || k === "localidad" ? { lat: null, lng: null } : {}) }));

  function usarUbicacion() {
    if (!("geolocation" in navigator)) {
      setError("Tu navegador no permite compartir la ubicación. No pasa nada: con la dirección basta.");
      return;
    }
    setUbicando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDatos((d) => ({ ...d, lat: pos.coords.latitude, lng: pos.coords.longitude }));
        setUbicando(false);
      },
      () => {
        setUbicando(false);
        setError("No pudimos leer tu ubicación. No pasa nada: con la dirección basta.");
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!items.length || enviando || loading || ubicando || revisando || revision) return;
    const tel = datos.telefono.replace(/\D/g, "");
    if (!datos.nombre.trim()) return setError("Escribe tu nombre.");
    if (tel.length < 7) return setError("Escribe un celular válido para coordinar la entrega.");
    if (!datos.direccion.trim()) return setError("Escribe la dirección de entrega.");

    const supabase = createClient();
    if (!supabase) return setError("No hay conexión con la tienda. Guardamos tu carrito para que puedas volver a intentarlo.");

    setEnviando(true);
    const lista = items.map((i) => ({ producto_id: i.id, cantidad: i.cantidad, precio: i.precio }));
    const base = {
      nombre: datos.nombre.trim(),
      telefono: tel,
      direccion: datos.direccion.trim(),
      consultorio: datos.consultorio.trim() || null,
      localidad: datos.localidad || null,
      lat: datos.lat,
      lng: datos.lng,
    };

    let resultado;
    if (user) {
      let clienteId = cliente?.id;
      if (!clienteListo || editarDatos || !clienteId) {
        const { cliente: c, error: err } = await upsertMyCliente(supabase, user.id, user.email ?? null, base);
        if (err || !c) {
          setEnviando(false);
          return setError(err || "No pudimos guardar tus datos.");
        }
        clienteId = c.id;
      }
      resultado = await crearPedido(supabase, clienteId, lista, {
        notas,
        direccion: base.direccion,
        lat: base.lat,
        lng: base.lng,
      });
    } else {
      resultado = await crearPedidoInvitado(supabase, base, lista, { notas });
    }
    setEnviando(false);

    if (resultado.error || !resultado.pedido) {
      if (resultado.error?.includes("Cambió el precio")) setIntento((v) => v + 1);
      return setError(resultado.error || "No se pudo enviar el pedido. Intenta de nuevo.");
    }
    if (!user) guardarDatos(base);
    if (demoLocal && typeof BroadcastChannel !== "undefined") {
      const canal = new BroadcastChannel("dentibox_demo");
      canal.postMessage({ id: resultado.pedido.id, numero_pedido: resultado.pedido.numero_pedido });
      canal.close();
    }
    guardarUltimo(items);
    setConfirmado({ numero: resultado.pedido.numero_pedido, items: [...items], total: Number(resultado.pedido.total) });
    vaciar();
    window.scrollTo({ top: 0 });
  }

  if (confirmado) return <PedidoConfirmado c={confirmado} />;

  if (listo && items.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Package size={44} className="mx-auto text-border-strong" aria-hidden />
        <h1 className="mt-4 font-heading text-2xl font-bold text-navy">Tu pedido está vacío</h1>
        <p className="mt-2 text-muted">Agrega productos desde el catálogo y vuelve aquí para enviarlo.</p>
        <Link href="/" className="btn-primario mt-6">Ver catálogo</Link>
      </div>
    );
  }

  const mostrarResumenDatos = !!user && clienteListo && !editarDatos;

  return (
    <div className="mx-auto max-w-page px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-muted hover:text-deep">
        <ArrowLeft size={18} aria-hidden /> Seguir agregando productos
      </Link>
      <h1 className="mt-1 font-heading text-2xl font-bold text-navy sm:text-3xl">Mi pedido</h1>

      <form onSubmit={enviar} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        {/* Productos */}
        <fieldset disabled={revisando || enviando} className="tarjeta min-w-0" aria-labelledby="productos-titulo">
          <h2 id="productos-titulo" className="border-b border-border px-4 py-3 font-semibold sm:px-5">
            Productos <span className="num font-normal text-muted">({items.length})</span>
          </h2>
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-5">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-bg-soft">
                  {item.imagen_url ? (
                    <Image unoptimized={item.imagen_url.startsWith("/demostracion/foto/")} src={item.imagen_url} alt="" fill sizes="56px" className="object-contain p-1" />
                  ) : (
                    <Package size={22} className="m-auto mt-4 text-border-strong" aria-hidden />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold">{item.nombre}</p>
                  <p className="num text-sm text-muted">
                    {fmtCOP(item.precio)} c/u{item.presentacion ? ` · ${item.presentacion}` : ""}
                  </p>
                  {item.cantidad > (encargos.get(item.id) ?? Infinity) && (
                    <p className="text-xs font-medium text-warn">{item.cantidad - encargos.get(item.id)!} por encargo</p>
                  )}
                </div>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <div className="min-w-0 flex-1 sm:w-36 sm:flex-none">
                    <Stepper producto={item} />
                  </div>
                  <span className="num ml-auto sm:w-24 text-right font-semibold sm:ml-0">{fmtCOP(item.precio * item.cantidad)}</span>
                  <button
                    type="button"
                    onClick={() => quitar(item.id)}
                    className="flex h-11 w-11 items-center justify-center rounded-md text-muted-light hover:bg-danger-soft hover:text-danger"
                    aria-label={`Quitar ${item.nombre} del pedido`}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </fieldset>

        {/* Datos de entrega */}
        <div className="space-y-4 lg:sticky lg:top-20">
          <section className="tarjeta p-4 sm:p-5" aria-labelledby="entrega-titulo">
            <h2 id="entrega-titulo" className="font-semibold">¿A dónde lo llevamos?</h2>

            {mostrarResumenDatos ? (
              <div className="mt-3 rounded-md bg-bg-soft p-3 text-sm">
                <p className="font-semibold">{datos.nombre}{datos.consultorio ? ` · ${datos.consultorio}` : ""}</p>
                <p className="text-muted">{datos.direccion}{datos.localidad ? `, ${datos.localidad}` : ""}</p>
                <p className="num text-muted">{datos.telefono}</p>
                <button type="button" onClick={() => setEditarDatos(true)} className="mt-2 font-medium text-deep hover:underline">
                  Cambiar datos de entrega
                </button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div>
                  <label htmlFor="nombre" className="etiqueta">Nombre</label>
                  <input id="nombre" className="campo" value={datos.nombre} onChange={set("nombre")} autoComplete="name" placeholder="Dra. Laura Gómez" required />
                </div>
                <div>
                  <label htmlFor="telefono" className="etiqueta">Celular</label>
                  <input id="telefono" className="campo num" value={datos.telefono} onChange={set("telefono")} type="tel" inputMode="tel" autoComplete="tel" placeholder="300 123 4567" required />
                </div>
                <div>
                  <label htmlFor="consultorio" className="etiqueta">
                    Consultorio <span className="font-normal text-muted-light">(opcional)</span>
                  </label>
                  <input id="consultorio" className="campo" value={datos.consultorio} onChange={set("consultorio")} autoComplete="organization" placeholder="Nombre del consultorio" />
                </div>
                <div>
                  <label htmlFor="direccion" className="etiqueta">Dirección</label>
                  <input id="direccion" className="campo" value={datos.direccion} onChange={set("direccion")} autoComplete="street-address" placeholder="Calle 100 # 15-20, consultorio 301" required />
                </div>
                <div>
                  <label htmlFor="localidad" className="etiqueta">Localidad <span className="font-normal text-muted-light">(opcional)</span></label>
                  <select id="localidad" className="campo" value={datos.localidad} onChange={set("localidad")}>
                    <option value="">Selecciona…</option>
                    {LOCALIDADES.map((l) => <option key={l} value={l}>{l}</option>)}
                    <option value="Fuera de Bogotá">Fuera de Bogotá</option>
                  </select>
                </div>
                <button type="button" onClick={usarUbicacion} disabled={ubicando} className="btn-suave w-full text-sm">
                  <LocateFixed size={18} aria-hidden />
                  {datos.lat != null ? "Ubicación guardada ✓ (tocar para actualizar)" : ubicando ? "Buscando tu ubicación…" : "Estoy en el consultorio: usar mi ubicación"}
                </button>
                <p className="text-xs text-muted-light">Opcional. Nos ayuda a planear la ruta y llegar más rápido.</p>
              </div>
            )}
          </section>

          <div className="tarjeta p-4 sm:p-5">
            <label htmlFor="notas" className="etiqueta">
              Notas <span className="font-normal text-muted-light">(opcional)</span>
            </label>
            <textarea id="notas" className="campo" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Horario para recibir, referencia que buscas…" />
          </div>

          <div className="tarjeta p-4 sm:p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-muted">Total</span>
              <span className="num text-2xl font-bold">{fmtCOP(cartTotal)}</span>
            </div>
            <p className="mt-1 text-xs text-muted-light">Envía el pedido sin pagar en línea. El depósito te confirmará el domicilio y la forma de pago.</p>
            {revision && <p role="alert" className="mt-3 text-sm text-danger">
              {revision} <button type="button" onClick={() => setIntento((v) => v + 1)} className="underline">Volver a consultar</button>
            </p>}
            {error && (
              <p role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}
            <button type="submit" disabled={loading || revisando || !!revision || enviando || ubicando || !items.length} className="btn-primario mt-4 h-12 w-full text-base">
              {enviando ? "Enviando pedido…" : "Enviar pedido"}
            </button>
            {!user && (
              <p className="mt-3 text-center text-xs text-muted-light">
                No necesitas cuenta. Guardamos tus datos en este dispositivo para la próxima vez.
              </p>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function PedidoConfirmado({ c }: { c: Confirmado }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-12 text-center">
      <CheckCircle2 size={56} className="mx-auto text-ok" aria-hidden />
      <h1 className="mt-4 font-heading text-2xl font-bold text-navy">Pedido #{c.numero} recibido</h1>
      <p className="mt-2 text-muted">
        {demoLocal ? "Tu pedido de prueba quedó registrado en el panel local." : "Registramos tu pedido. El depósito se comunicará contigo en horario hábil para coordinar la entrega."}
      </p>
      <div className="tarjeta mt-6 divide-y divide-border text-left">
        {c.items.map((i) => (
          <div key={i.id} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
            <span className="min-w-0 truncate">{i.cantidad} × {i.nombre}</span>
            <span className="num shrink-0">{fmtCOP(i.precio * i.cantidad)}</span>
          </div>
        ))}
        <div className="flex justify-between px-4 py-3 font-semibold">
          <span>Total</span>
          <span className="num">{fmtCOP(c.total)}</span>
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        {demoLocal && <Link href="/admin/pedidos" className="btn-primario">Ver en el panel admin</Link>}
        <Link href="/" className={demoLocal ? "btn-borde" : "btn-primario"}>Volver al catálogo</Link>
      </div>
    </div>
  );
}
