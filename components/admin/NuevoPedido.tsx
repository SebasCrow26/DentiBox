"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Minus, Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Cliente } from "@/lib/clientes";
import { getProductos, type Producto } from "@/lib/productos";
import type { MetodoPago, Prioridad } from "@/lib/pedidos";
import { mensajeError } from "@/lib/admin";
import { LOCALIDADES } from "@/lib/marca";
import { fmtCOP } from "@/lib/format";

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

type Linea = { producto: Producto; cantidad: number };

export function NuevoPedido() {
  const router = useRouter();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [nuevo, setNuevo] = useState<null | { nombre: string; telefono: string; consultorio: string; direccion: string; localidad: string }>(null);
  const [buscaCliente, setBuscaCliente] = useState("");
  const [buscaProducto, setBuscaProducto] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [metodo, setMetodo] = useState<MetodoPago | null>(null);
  const [prioridad, setPrioridad] = useState<Prioridad>("normal");
  const [notas, setNotas] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    Promise.all([
      supabase.from("clientes").select("*").order("nombre"),
      getProductos(supabase),
    ]).then(([c, p]) => {
      setClientes((c.data as Cliente[]) ?? []);
      setProductos(p);
      if (c.error) setError(mensajeError(c.error));
    }).catch((e) => setError(mensajeError(e)));
  }, []);

  const clientesFiltrados = useMemo(() => {
    const q = normalizar(buscaCliente.trim());
    if (!q) return clientes.slice(0, 6);
    return clientes.filter((c) => normalizar([c.nombre, c.consultorio, c.telefono].filter(Boolean).join(" ")).includes(q)).slice(0, 8);
  }, [clientes, buscaCliente]);

  const productosFiltrados = useMemo(() => {
    const q = normalizar(buscaProducto.trim());
    if (!q) return [];
    const palabras = q.split(/\s+/);
    return productos
      .filter((p) => {
        const t = normalizar([p.nombre, p.marca, p.presentacion].filter(Boolean).join(" "));
        return palabras.every((w) => t.includes(w));
      })
      .slice(0, 8);
  }, [productos, buscaProducto]);

  function agregar(p: Producto) {
    setLineas((ls) => (ls.some((l) => l.producto.id === p.id) ? ls.map((l) => (l.producto.id === p.id ? { ...l, cantidad: l.cantidad + 1 } : l)) : [...ls, { producto: p, cantidad: 1 }]));
    setBuscaProducto("");
  }
  function cantidad(id: string, n: number) {
    setLineas((ls) => (n <= 0 ? ls.filter((l) => l.producto.id !== id) : ls.map((l) => (l.producto.id === id ? { ...l, cantidad: n } : l))));
  }

  const total = lineas.reduce((s, l) => s + Number(l.producto.precio) * l.cantidad, 0);

  async function guardar() {
    setError("");
    const supabase = createClient();
    if (!supabase) return;
    if (!cliente && !nuevo) return setError("Elige el cliente o crea uno nuevo.");
    if (nuevo && (!nuevo.nombre.trim() || !nuevo.direccion.trim())) return setError("El cliente nuevo necesita nombre y dirección.");
    if (!lineas.length) return setError("Agrega al menos un producto.");

    setGuardando(true);
    try {
      let clienteId = cliente?.id;
      if (nuevo) {
        const { data, error: e } = await supabase
          .from("clientes")
          .insert({
            nombre: nuevo.nombre.trim(),
            telefono: nuevo.telefono.replace(/\D/g, "") || null,
            consultorio: nuevo.consultorio.trim() || null,
            direccion: nuevo.direccion.trim(),
            localidad: nuevo.localidad || null,
          })
          .select()
          .single();
        if (e) throw e;
        clienteId = (data as Cliente).id;
        setCliente(data as Cliente);
        setNuevo(null);
      }
      const { error: e2 } = await supabase.rpc("crear_pedido_admin", {
        p_cliente_id: clienteId,
        p_items: lineas.map((l) => ({ producto_id: l.producto.id, cantidad: l.cantidad, precio: l.producto.precio })),
        p_metodo_pago: metodo,
        p_prioridad: prioridad,
        p_notas: notas || null,
      });
      if (e2) throw e2;
      router.push("/admin/pedidos?f=nuevos");
    } catch (e) {
      setError(mensajeError(e));
      setGuardando(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/admin/pedidos" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-muted hover:text-deep">
        <ArrowLeft size={18} aria-hidden /> Pedidos
      </Link>
      <h1 className="font-heading text-2xl font-bold text-navy">Crear pedido</h1>
      <p className="mt-1 text-sm text-muted">Para que todas las ventas queden en un solo lugar, también las que llegan por chat o en persona.</p>

      {/* 1. Cliente */}
      <section className="tarjeta mt-5 p-4" aria-labelledby="t-cliente">
        <h2 id="t-cliente" className="font-semibold">1. Cliente</h2>
        {cliente ? (
          <div className="mt-3 flex items-start justify-between gap-3 rounded-md bg-bg-soft p-3 text-sm">
            <div>
              <p className="font-semibold">{cliente.nombre}{cliente.consultorio ? ` · ${cliente.consultorio}` : ""}</p>
              <p className="text-muted">{cliente.direccion}</p>
              <p className="num text-muted">{cliente.telefono}</p>
            </div>
            <button type="button" onClick={() => setCliente(null)} className="flex h-10 w-10 items-center justify-center rounded text-muted hover:bg-surface" aria-label="Cambiar cliente">
              <X size={18} />
            </button>
          </div>
        ) : nuevo ? (
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="campo" placeholder="Nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} aria-label="Nombre" />
              <input className="campo num" placeholder="Celular" type="tel" inputMode="tel" value={nuevo.telefono} onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })} aria-label="Celular" />
            </div>
            <input className="campo" placeholder="Consultorio (opcional)" value={nuevo.consultorio} onChange={(e) => setNuevo({ ...nuevo, consultorio: e.target.value })} aria-label="Consultorio" />
            <input className="campo" placeholder="Dirección" value={nuevo.direccion} onChange={(e) => setNuevo({ ...nuevo, direccion: e.target.value })} aria-label="Dirección" />
            <select className="campo" value={nuevo.localidad} onChange={(e) => setNuevo({ ...nuevo, localidad: e.target.value })} aria-label="Localidad">
              <option value="">Localidad…</option>
              {LOCALIDADES.map((l) => <option key={l}>{l}</option>)}
              <option>Fuera de Bogotá</option>
            </select>
            <button type="button" onClick={() => setNuevo(null)} className="text-sm font-medium text-deep hover:underline">Buscar un cliente existente</button>
          </div>
        ) : (
          <div className="mt-3">
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light" aria-hidden />
              <input className="campo pl-11" placeholder="Nombre, consultorio o celular" value={buscaCliente} onChange={(e) => setBuscaCliente(e.target.value)} aria-label="Buscar cliente" />
            </div>
            <ul className="mt-2 divide-y divide-border">
              {clientesFiltrados.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setCliente(c)} className="flex min-h-[48px] w-full flex-col justify-center rounded px-2 py-1.5 text-left hover:bg-bg-soft">
                    <span className="text-sm font-semibold">{c.nombre}{c.consultorio ? ` · ${c.consultorio}` : ""}</span>
                    <span className="truncate text-xs text-muted">{[c.telefono, c.direccion].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setNuevo({ nombre: buscaCliente, telefono: "", consultorio: "", direccion: "", localidad: "" })}
              className="btn-suave mt-2 w-full text-sm"
            >
              <UserPlus size={18} aria-hidden /> Cliente nuevo
            </button>
          </div>
        )}
      </section>

      {/* 2. Productos */}
      <section className="tarjeta mt-4 p-4" aria-labelledby="t-prod">
        <h2 id="t-prod" className="font-semibold">2. Productos</h2>
        <div className="relative mt-3">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light" aria-hidden />
          <input className="campo pl-11" placeholder="Buscar producto para agregar" value={buscaProducto} onChange={(e) => setBuscaProducto(e.target.value)} aria-label="Buscar producto" />
          {productosFiltrados.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-md border border-border bg-surface shadow-lift">
              {productosFiltrados.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => agregar(p)} className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-bg-soft">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.nombre}</span>
                      <span className="block text-xs text-muted">{p.stock > 0 ? `Hay ${p.stock}` : p.permite_encargo === false ? "Agotado" : "Por encargo"}</span>
                    </span>
                    <span className="num shrink-0 font-semibold">{fmtCOP(p.precio)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {lineas.length > 0 && (
          <ul className="mt-3 divide-y divide-border">
            {lineas.map((l) => (
              <li key={l.producto.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-0 flex-1 text-sm">{l.producto.nombre}</span>
                <span className="flex items-center rounded-md border border-border-strong">
                  <button type="button" onClick={() => cantidad(l.producto.id, l.cantidad - 1)} className="flex h-10 w-10 items-center justify-center" aria-label="Menos"><Minus size={16} /></button>
                  <input
                    className="num h-10 w-12 bg-transparent text-center font-semibold outline-none"
                    value={l.cantidad}
                    inputMode="numeric"
                    onChange={(e) => cantidad(l.producto.id, Number(e.target.value.replace(/\D/g, "")) || 0)}
                    aria-label={`Cantidad de ${l.producto.nombre}`}
                  />
                  <button type="button" onClick={() => cantidad(l.producto.id, l.cantidad + 1)} className="flex h-10 w-10 items-center justify-center" aria-label="Más"><Plus size={16} /></button>
                </span>
                <span className="num w-24 text-right text-sm font-semibold">{fmtCOP(Number(l.producto.precio) * l.cantidad)}</span>
                <button type="button" onClick={() => cantidad(l.producto.id, 0)} className="flex h-10 w-10 items-center justify-center rounded text-muted-light hover:text-danger" aria-label="Quitar">
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Detalles */}
      <section className="tarjeta mt-4 space-y-3 p-4" aria-labelledby="t-det">
        <h2 id="t-det" className="font-semibold">3. Prioridad y forma de pago opcional</h2>
        <div className="grid grid-cols-2 gap-2">
          {(["efectivo", "transferencia"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMetodo(metodo === m ? null : m)} aria-pressed={metodo === m} className={`btn text-sm ${metodo === m ? "bg-accent-soft text-deep ring-2 ring-deep" : "border border-border-strong"}`}>
              {m === "efectivo" ? "Efectivo" : "Transferencia"}
            </button>
          ))}
          {(["normal", "urgente"] as const).map((p) => (
            <button key={p} type="button" onClick={() => setPrioridad(p)} aria-pressed={prioridad === p} className={`btn text-sm ${prioridad === p ? (p === "urgente" ? "bg-danger-soft text-danger ring-2 ring-danger" : "bg-accent-soft text-deep ring-2 ring-deep") : "border border-border-strong"}`}>
              {p === "normal" ? "Prioridad normal" : "Urgente"}
            </button>
          ))}
        </div>
        <textarea className="campo" rows={2} placeholder="Notas (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} aria-label="Notas" />
      </section>

      <div className="pb-seguro sticky bottom-16 z-30 mt-4 rounded-lg border border-border bg-surface p-4 shadow-lift md:bottom-4">
        {error && <p role="alert" className="mb-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <span className="num text-xl font-bold">{fmtCOP(total)}</span>
          <button type="button" onClick={guardar} disabled={guardando} className="btn-primario">
            {guardando ? "Guardando…" : "Guardar pedido"}
          </button>
        </div>
      </div>
    </div>
  );
}
