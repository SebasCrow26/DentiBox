"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Producto } from "@/lib/productos";
import { leerTabla } from "@/lib/importar";
import { mensajeError } from "@/lib/admin";
import { fmtCOP } from "@/lib/format";

function clave(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function ImportarProductos({ existentes, onCerrar, onListo }: { existentes: Producto[]; onCerrar: () => void; onListo: () => void }) {
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const { filas, errores } = useMemo(() => (texto.trim() ? leerTabla(texto) : { filas: [], errores: [] }), [texto]);
  const porNombre = useMemo(() => new Map(existentes.map((p) => [clave(p.nombre), p])), [existentes]);
  const nuevos = filas.filter((f) => !porNombre.has(clave(f.nombre)));
  const actualizar = filas.filter((f) => porNombre.has(clave(f.nombre)));

  async function guardar() {
    const supabase = createClient();
    if (!supabase) return;
    setGuardando(true);
    setError("");
    try {
      for (let i = 0; i < nuevos.length; i += 200) {
        const { error: e } = await supabase.from("productos").insert(nuevos.slice(i, i + 200).map((f) => ({ ...f, categoria: f.categoria ?? "consumibles" })));
        if (e) throw e;
      }
      // Los que ya existen: se actualizan precio y datos, NO las existencias (esas se mueven con "Llegó").
      for (const f of actualizar) {
        const p = porNombre.get(clave(f.nombre))!;
        const { error: e } = await supabase
          .from("productos")
          .update({
            precio: f.precio,
            ...(f.marca ? { marca: f.marca } : {}),
            ...(f.presentacion ? { presentacion: f.presentacion } : {}),
            ...(f.categoria ? { categoria: f.categoria } : {}),
            ...(f.registro_invima ? { registro_invima: f.registro_invima } : {}),
            ...(f.stock_minimo ? { stock_minimo: f.stock_minimo } : {}),
            ...(f.descripcion ? { descripcion: f.descripcion } : {}),
          })
          .eq("id", p.id);
        if (e) throw e;
      }
      onListo();
    } catch (e) {
      setError(mensajeError(e));
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="t-imp">
      <button type="button" className="absolute inset-0 bg-navy/40" onClick={onCerrar} aria-label="Cerrar" />
      <div className="pb-seguro relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-lg bg-surface p-5 sm:rounded-lg">
        <div className="flex items-center justify-between">
          <h2 id="t-imp" className="font-heading text-lg font-bold">Pegar productos desde Excel</h2>
          <button type="button" onClick={onCerrar} className="flex h-10 w-10 items-center justify-center rounded hover:bg-bg-soft" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <p className="mt-2 text-sm text-muted">
          En Excel selecciona la tabla <strong>con la fila de títulos</strong>, cópiala y pégala aquí. Títulos que entiendo: nombre, marca,
          presentación, categoría, precio, existencias, mínimo, registro INVIMA, descripción. Solo nombre y precio son obligatorios.
        </p>
        <textarea
          className="campo mt-3 font-mono text-sm"
          rows={8}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={"nombre\tmarca\tpresentación\tprecio\texistencias\nResina Z350 A2\t3M\tJeringa 4 g\t$98.000\t12"}
          aria-label="Tabla pegada desde Excel"
        />
        {errores.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
            {errores.slice(0, 8).map((e) => <li key={e}>{e}</li>)}
            {errores.length > 8 && <li>…y {errores.length - 8} más.</li>}
          </ul>
        )}
        {filas.length > 0 && (
          <>
            <p className="mt-3 text-sm">
              <strong>{nuevos.length}</strong> nuevos · <strong>{actualizar.length}</strong> ya existen (se actualiza el precio y los datos, no las existencias).
            </p>
            <div className="mt-2 max-h-56 overflow-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-bg-soft text-left text-xs text-muted">
                  <tr><th className="px-3 py-2">Nombre</th><th className="px-3 py-2 text-right">Precio</th><th className="px-3 py-2 text-right">Existencias</th></tr>
                </thead>
                <tbody>
                  {filas.slice(0, 100).map((f, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="px-3 py-1.5">{f.nombre}{porNombre.has(clave(f.nombre)) && <span className="ml-1 text-xs text-muted">(actualizar)</span>}</td>
                      <td className="num px-3 py-1.5 text-right">{fmtCOP(f.precio)}</td>
                      <td className="num px-3 py-1.5 text-right">{f.stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {error && <p role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <button type="button" onClick={guardar} disabled={!filas.length || !!errores.length || guardando} className="btn-primario mt-4 w-full">
          {guardando ? "Guardando…" : `Guardar ${filas.length} producto${filas.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </div>
  );
}
