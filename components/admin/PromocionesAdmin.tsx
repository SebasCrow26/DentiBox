"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Producto } from "@/lib/productos";
import type { Promocion } from "@/lib/promociones";
import { fmtCOP } from "@/lib/format";

const EMPTY = { producto_id: "", tipo: "dia" as Promocion["tipo"], precio_promocional: "", fecha_inicio: "", fecha_fin: "", activo: true };

export function PromocionesAdmin() {
  const [error, setError] = useState("");
  const [promos, setPromos] = useState<(Promocion & { productos: { nombre: string } | null })[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);

  async function load() {
    const supabase = createClient();
    if (!supabase) return;
    const [{ data: promoData }, { data: prodData }] = await Promise.all([
      supabase.from("promociones").select("*, productos(nombre)").order("fecha_inicio", { ascending: false }),
      supabase.from("productos").select("*").order("nombre"),
    ]);
    setPromos((promoData as (Promocion & { productos: { nombre: string } | null })[]) ?? []);
    setProductos((prodData as Producto[]) ?? []);
    if (!form.producto_id && prodData?.length) setForm((f) => ({ ...f, producto_id: prodData[0].id }));
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetForm() {
    setEditandoId(null);
    setForm({ ...EMPTY, producto_id: productos[0]?.id || "" });
  }

  function editar(p: Promocion) {
    window.scrollTo({ top: 0 });
    setEditandoId(p.id);
    setForm({
      producto_id: p.producto_id,
      tipo: p.tipo,
      precio_promocional: String(p.precio_promocional),
      fecha_inicio: p.fecha_inicio,
      fecha_fin: p.fecha_fin,
      activo: p.activo,
    });
  }

  async function guardar() {
    setError("");
    if (!form.producto_id || !(Number(form.precio_promocional) > 0) || !form.fecha_inicio || !form.fecha_fin) {
      return setError("Elige un producto e indica un precio y ambas fechas.");
    }
    if (form.fecha_inicio > form.fecha_fin) return setError("La fecha final debe ser igual o posterior a la inicial.");
    const producto = productos.find((p) => p.id === form.producto_id);
    if (producto && Number(form.precio_promocional) >= producto.precio) return setError("El precio promocional debe ser menor al habitual.");
    const supabase = createClient();
    if (!supabase) return;
    const data = {
      producto_id: form.producto_id,
      tipo: form.tipo,
      precio_promocional: Number(form.precio_promocional),
      fecha_inicio: form.fecha_inicio,
      fecha_fin: form.fecha_fin,
      activo: form.activo,
    };
    const { error } = editandoId
      ? await supabase.from("promociones").update(data).eq("id", editandoId)
      : await supabase.from("promociones").insert(data);
    if (error) return setError("No se pudo guardar la promoción.");
    resetForm();
    load();
  }

  async function eliminar(id: string) {
    if (!confirm("¿Eliminar esta promoción?")) return;
    const supabase = createClient();
    if (!supabase) return;
    await supabase.from("promociones").delete().eq("id", id);
    load();
  }

  if (loading) return <p className="text-muted">Cargando...</p>;

  return (
    <div>
      <div className="mb-6 rounded-lg border border-border bg-surface p-6">
        <h3 className="mb-4 text-[1.02rem] font-bold">{editandoId ? "Editar promoción" : "Nueva promoción"}</h3>
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <select aria-label="Producto" value={form.producto_id} onChange={(e) => setForm({ ...form, producto_id: e.target.value })} className="campo min-w-0">
            {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
          <select aria-label="Tipo de promoción" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as Promocion["tipo"] })} className="campo min-w-0">
            <option value="dia">Del día</option>
            <option value="semana">Semanal</option>
            <option value="mes">Mensual</option>
          </select>
        </div>
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <input type="number" value={form.precio_promocional} onChange={(e) => setForm({ ...form, precio_promocional: e.target.value })} placeholder="Precio promocional" className="campo min-w-0" />
          <label className="flex items-center gap-1.5 text-[0.83rem]">
            <input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} /> Activa
          </label>
        </div>
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-sm">Desde<input type="date" value={form.fecha_inicio} onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })} className="campo min-w-0" /></label>
          <label className="text-sm">Hasta<input type="date" value={form.fecha_fin} onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })} className="campo min-w-0" /></label>
        </div>
        {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
        <div className="flex gap-2.5">
          <button onClick={guardar} className="btn-primario">{editandoId ? "Guardar cambios" : "Guardar promoción"}</button>
          {editandoId && <button onClick={resetForm} className="btn-borde">Cancelar</button>}
        </div>
      </div>

      <div className="tarjeta divide-y divide-border">
        {!promos.length && <p className="p-5 text-sm text-muted">Todavía no hay promociones.</p>}
        {promos.map((p) => (
          <article key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div>
              <h3 className="font-semibold">{p.productos?.nombre} · {fmtCOP(p.precio_promocional)}</h3>
              <p className="text-muted">{p.fecha_inicio} al {p.fecha_fin} · {p.activo ? "Habilitada" : "Inactiva"}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => editar(p)} className="btn-suave text-sm">Editar</button>
              <button onClick={() => eliminar(p.id)} className="btn-borde text-sm text-danger">Eliminar</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
