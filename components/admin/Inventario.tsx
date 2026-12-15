"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Package, PackagePlus, Pencil, Plus, Search, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Producto } from "@/lib/productos";
import { CATEGORIAS } from "@/lib/categorias";
import { mensajeError } from "@/lib/admin";
import { leerNumero } from "@/lib/importar";
import { fmtCOP } from "@/lib/format";
import { usePanel } from "./AdminShell";
import { ImageUploadSlot } from "./ImageUploadSlot";
import { ImportarProductos } from "./ImportarProductos";

const CATS = CATEGORIAS.filter((c) => c.slug !== "todos");

const FILTROS = [
  { id: "todos", label: "Todos", f: (p: Producto) => p.activo },
  { id: "bajo", label: "Por pedir", f: (p: Producto) => p.activo && (p.stock_minimo ?? 0) > 0 && p.stock <= (p.stock_minimo ?? 0) },
  { id: "agotados", label: "Sin existencias", f: (p: Producto) => p.activo && p.stock <= 0 },
  { id: "ocultos", label: "Ocultos", f: (p: Producto) => !p.activo },
] as const;

type Form = {
  nombre: string; marca: string; presentacion: string; categoria: string; precio: string; stock: string;
  stock_minimo: string; registro_invima: string; descripcion: string; imagen_url: string; activo: boolean; permite_encargo: boolean;
};
const VACIO: Form = {
  nombre: "", marca: "", presentacion: "", categoria: "consumibles", precio: "", stock: "0", stock_minimo: "0",
  registro_invima: "", descripcion: "", imagen_url: "", activo: true, permite_encargo: true,
};

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function Inventario() {
  const { version, refrescar } = usePanel();
  const router = useRouter();
  const params = useSearchParams();
  const filtro = FILTROS.find((f) => f.id === params.get("f")) ?? FILTROS[0];
  const [productos, setProductos] = useState<Producto[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<Producto | "nuevo" | null>(null);
  const [form, setForm] = useState<Form>(VACIO);
  const [importar, setImportar] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    supabase.from("productos").select("*").order("nombre").then(({ data, error: e }) => {
      setProductos((data as Producto[]) ?? []);
      if (e) setError(mensajeError(e));
    });
  }, [version]);

  const conteo = useMemo(() => Object.fromEntries(FILTROS.map((f) => [f.id, productos.filter(f.f).length])), [productos]);
  const lista = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return productos.filter(filtro.f).filter((p) => !q || normalizar([p.nombre, p.marca, p.presentacion].filter(Boolean).join(" ")).includes(q));
  }, [productos, filtro, busqueda]);

  function abrir(p: Producto | "nuevo") {
    setError("");
    setEditando(p);
    setForm(
      p === "nuevo"
        ? VACIO
        : {
            nombre: p.nombre, marca: p.marca ?? "", presentacion: p.presentacion ?? "", categoria: p.categoria ?? "consumibles",
            precio: String(p.precio), stock: String(p.stock), stock_minimo: String(p.stock_minimo ?? 0),
            registro_invima: p.registro_invima ?? "", descripcion: p.descripcion ?? "", imagen_url: p.imagen_url ?? "",
            activo: p.activo, permite_encargo: p.permite_encargo !== false,
          }
    );
  }

  async function guardar() {
    const supabase = createClient();
    if (!supabase || !editando) return;
    if (!form.nombre.trim() || !(leerNumero(form.precio) > 0)) return setError("Nombre y precio son obligatorios.");
    if (![form.stock, form.stock_minimo].every((v) => /^\d+$/.test(v.trim()))) {
      return setError("Las existencias y el mínimo deben ser números enteros de cero en adelante.");
    }
    setGuardando(true);
    setError("");
    const datos = {
      nombre: form.nombre.trim(),
      marca: form.marca.trim() || null,
      presentacion: form.presentacion.trim() || null,
      categoria: form.categoria,
      precio: leerNumero(form.precio),
      stock_minimo: Math.max(0, Number(form.stock_minimo) || 0),
      registro_invima: form.registro_invima.trim() || null,
      descripcion: form.descripcion.trim() || null,
      imagen_url: form.imagen_url || null,
      activo: form.activo,
      permite_encargo: form.permite_encargo,
    };
    try {
      if (editando === "nuevo") {
        const { error: e } = await supabase.from("productos").insert({ ...datos, stock: Math.max(0, Number(form.stock) || 0) });
        if (e) throw e;
      } else {
        const { error: e } = await supabase.from("productos").update(datos).eq("id", editando.id);
        if (e) throw e;
        // Cambiar las existencias queda registrado como ajuste de inventario.
        const diferencia = (Number(form.stock) || 0) - editando.stock;
        if (diferencia !== 0) {
          const { error: e2 } = await supabase.rpc("registrar_movimiento", { p_producto_id: editando.id, p_cantidad: diferencia, p_tipo: "ajuste", p_nota: "Ajuste manual" });
          if (e2) throw e2;
        }
      }
      setEditando(null);
      refrescar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(p: Producto) {
    if (!confirm(`¿Ocultar "${p.nombre}" de la tienda? (Se conserva el historial de pedidos.)`)) return;
    const supabase = createClient();
    if (!supabase) return;
    const { error: e } = await supabase.from("productos").update({ activo: false }).eq("id", p.id);
    if (e) return setError(mensajeError(e));
    setEditando(null);
    refrescar();
  }

  async function llegada(p: Producto) {
    const txt = prompt(`¿Cuántas unidades llegaron de "${p.nombre}"?`);
    const n = Number(txt);
    if (!txt || !Number.isFinite(n) || n <= 0) return;
    const supabase = createClient();
    if (!supabase) return;
    const { error: e } = await supabase.rpc("registrar_movimiento", { p_producto_id: p.id, p_cantidad: Math.floor(n), p_tipo: "entrada", p_nota: "Llegada de mercancía" });
    if (e) return setError(mensajeError(e));
    refrescar();
  }

  const setF = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-navy">Inventario</h1>
        <div className="flex gap-2">
          <button type="button" onClick={() => setImportar(true)} className="btn-borde text-sm"><Upload size={18} aria-hidden /> Pegar desde Excel</button>
          <button type="button" onClick={() => abrir("nuevo")} className="btn-primario text-sm"><Plus size={18} aria-hidden /> Producto</button>
        </div>
      </div>

      <div className="sin-scroll -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filtro.id === f.id}
            onClick={() => router.replace(`/admin/inventario?f=${f.id}`, { scroll: false })}
            className={`min-h-[40px] shrink-0 rounded-full border px-4 text-sm font-medium ${filtro.id === f.id ? "border-ink bg-ink text-white" : "border-border-strong bg-surface text-muted"}`}
          >
            {f.label} <span className="num opacity-70">{conteo[f.id] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="relative mt-3">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light" aria-hidden />
        <input type="search" className="campo pl-11" placeholder="Buscar producto" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar producto" />
      </div>

      {error && !editando && <p role="alert" className="mt-4 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

      {lista.length === 0 ? (
        <p className="tarjeta mt-4 p-8 text-center text-muted">
          {productos.length === 0 ? "Aún no hay productos. Agrégalos uno por uno o pega la lista desde Excel." : "No hay productos en este filtro."}
        </p>
      ) : (
        <ul className="tarjeta mt-4 divide-y divide-border">
          {lista.map((p) => {
            const bajo = (p.stock_minimo ?? 0) > 0 && p.stock <= (p.stock_minimo ?? 0);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-bg-soft">
                  {p.imagen_url ? <Image unoptimized={p.imagen_url.startsWith("/demostracion/foto/")} src={p.imagen_url} alt="" fill sizes="48px" className="object-contain p-1" /> : <Package size={20} className="m-auto mt-3.5 text-border-strong" aria-hidden />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-medium">{p.nombre}</p>
                  <p className="num text-sm text-muted">
                    {fmtCOP(p.precio)}{p.presentacion ? ` · ${p.presentacion}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`num font-bold ${p.stock <= 0 ? "text-danger" : bajo ? "text-warn" : "text-ink"}`}>{p.stock}</p>
                  <p className="text-xs text-muted-light">{(p.stock_minimo ?? 0) > 0 ? `mín. ${p.stock_minimo}` : "en bodega"}</p>
                </div>
                <div className="flex w-full gap-2 sm:w-auto">
                  <button type="button" onClick={() => llegada(p)} className="btn-suave flex-1 px-3 text-sm"><PackagePlus size={16} aria-hidden /> Llegó</button>
                  <button type="button" onClick={() => abrir(p)} className="btn-suave flex-1 px-3 text-sm"><Pencil size={16} aria-hidden /> Editar</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editando && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="titulo-prod">
          <button type="button" className="absolute inset-0 bg-navy/40" onClick={() => setEditando(null)} aria-label="Cerrar" />
          <div className="pb-seguro relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-lg bg-surface p-5 sm:rounded-lg">
            <div className="flex items-center justify-between">
              <h2 id="titulo-prod" className="font-heading text-lg font-bold">{editando === "nuevo" ? "Nuevo producto" : "Editar producto"}</h2>
              <button type="button" onClick={() => setEditando(null)} className="flex h-10 w-10 items-center justify-center rounded hover:bg-bg-soft" aria-label="Cerrar"><X size={20} /></button>
            </div>
            <div className="mt-4 space-y-3">
              <div><label className="etiqueta" htmlFor="p-nombre">Nombre</label><input id="p-nombre" className="campo" value={form.nombre} onChange={setF("nombre")} /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="etiqueta" htmlFor="p-marca">Marca</label><input id="p-marca" className="campo" value={form.marca} onChange={setF("marca")} /></div>
                <div><label className="etiqueta" htmlFor="p-pres">Presentación</label><input id="p-pres" className="campo" value={form.presentacion} onChange={setF("presentacion")} placeholder="Caja x 100, jeringa 4 g…" /></div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="etiqueta" htmlFor="p-cat">Categoría</label>
                  <select id="p-cat" className="campo" value={form.categoria} onChange={setF("categoria")}>
                    {CATS.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}
                  </select>
                </div>
                <div><label className="etiqueta" htmlFor="p-precio">Precio</label><input id="p-precio" className="campo num" inputMode="numeric" value={form.precio} onChange={setF("precio")} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="etiqueta" htmlFor="p-stock">Existencias</label><input id="p-stock" className="campo num" inputMode="numeric" value={form.stock} onChange={setF("stock")} /></div>
                <div><label className="etiqueta" htmlFor="p-min">Avisar cuando queden</label><input id="p-min" className="campo num" inputMode="numeric" value={form.stock_minimo} onChange={setF("stock_minimo")} /></div>
              </div>
              <div><label className="etiqueta" htmlFor="p-invima">Registro INVIMA</label><input id="p-invima" className="campo" value={form.registro_invima} onChange={setF("registro_invima")} /></div>
              <div><label className="etiqueta">Foto</label><ImageUploadSlot value={form.imagen_url || null} onChange={(url) => setForm({ ...form, imagen_url: url })} /></div>
              <div><label className="etiqueta" htmlFor="p-desc">Descripción</label><textarea id="p-desc" className="campo" rows={3} value={form.descripcion} onChange={setF("descripcion")} /></div>
              <label className="flex min-h-[44px] items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-deep" checked={form.permite_encargo} onChange={setF("permite_encargo")} /> Se puede pedir aunque no haya existencias (por encargo)</label>
              <label className="flex min-h-[44px] items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-deep" checked={form.activo} onChange={setF("activo")} /> Visible en la tienda</label>
              {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={guardar} disabled={guardando} className="btn-primario flex-1">{guardando ? "Guardando…" : "Guardar"}</button>
                {editando !== "nuevo" && editando.activo && <button type="button" onClick={() => eliminar(editando)} className="btn text-danger hover:bg-danger-soft">Ocultar</button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {importar && <ImportarProductos existentes={productos} onCerrar={() => setImportar(false)} onListo={() => { setImportar(false); refrescar(); }} />}
    </div>
  );
}
