"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { waLink } from "@/lib/whatsapp";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fmtCOP, fmtDateEs } from "@/lib/format";

type ClienteRow = {
  id: string;
  nombre: string;
  consultorio: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  pedidos: { count: number }[];
};

type PedidoHist = { id: string; numero_pedido: number; estado: string; total: number; created_at: string };

export function ClientesAdmin() {
  const [error, setError] = useState("");
  const seleccion = useRef("");
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editando, setEditando] = useState<ClienteRow | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [direccion, setDireccion] = useState("");
  const [expandido, setExpandido] = useState<string | null>(null);
  const [historial, setHistorial] = useState<PedidoHist[]>([]);

  async function load() {
    const supabase = createClient();
    if (!supabase) return;
    const { data } = await supabase.from("clientes").select("*, pedidos(count)").order("nombre");
    setClientes((data as ClienteRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function editar(c: ClienteRow) {
    setError("");
    setEditando(c);
    window.scrollTo({ top: 0 });
    setNombre(c.nombre || "");
    setTelefono(c.telefono || "");
    setDireccion(c.direccion || "");
  }

  async function guardar() {
    if (!editando || !nombre.trim()) return;
    const supabase = createClient();
    if (!supabase) return;
    const { error } = await supabase.from("clientes").update({ nombre: nombre.trim(), telefono: telefono.trim(), direccion: direccion.trim(), ...(direccion.trim() !== editando.direccion ? { lat: null, lng: null, ubicacion_aprox: false } : {}) }).eq("id", editando.id);
    if (error) return setError("No se pudieron guardar los cambios.");
    setEditando(null);
    load();
  }

  async function eliminar(id: string) {
    if (!confirm("¿Eliminar esta ficha sin pedidos?")) return;
    const supabase = createClient();
    if (!supabase) return;
    const { error } = await supabase.from("clientes").delete().eq("id", id);
    if (error) return setError("No se puede eliminar una ficha con registros relacionados.");
    load();
  }

  async function toggleHistorial(c: ClienteRow) {
    if (expandido === c.id) { setExpandido(null); return; }
    seleccion.current = c.id;
    setHistorial([]);
    setExpandido(c.id);
    const supabase = createClient();
    if (!supabase) return;
    const { data } = await supabase.from("pedidos").select("*").eq("cliente_id", c.id).order("created_at", { ascending: false });
    if (seleccion.current === c.id) setHistorial((data as PedidoHist[]) ?? []);
  }

  const filtrados = useMemo(() => {
    if (!search.trim()) return clientes;
    const q = search.trim().toLowerCase();
    return clientes.filter((c) => [c.nombre, c.consultorio, c.telefono, c.direccion].join(" ").toLowerCase().includes(q));
  }, [clientes, search]);

  if (loading) return <p className="text-muted">Cargando...</p>;

  return (
    <div>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {editando && (
        <div className="mb-6 rounded-lg border border-border bg-surface p-6">
          <h3 className="mb-1 text-[1.02rem] font-bold">Editar cliente</h3>
          <p className="mb-4 text-[0.8rem] text-muted-light">Esta ficha se usará en los próximos pedidos.</p>
          <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" className="rounded-[10px] border border-border-strong px-3.5 py-2.5 text-[0.88rem]" />
            <input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Teléfono" className="rounded-[10px] border border-border-strong px-3.5 py-2.5 text-[0.88rem]" />
          </div>
          <input value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Dirección" className="mb-4 w-full rounded-[10px] border border-border-strong px-3.5 py-2.5 text-[0.88rem]" />
          <div className="flex gap-2.5">
            <button onClick={guardar} className="rounded-full bg-ink px-4 py-2.5 text-[0.85rem] font-semibold text-white">Guardar cambios</button>
            <button onClick={() => setEditando(null)} className="rounded-full border border-border-strong px-4 py-2.5 text-[0.85rem] font-semibold">Cancelar</button>
          </div>
        </div>
      )}

      <div className="relative mb-5">
        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Buscar cliente" placeholder="Nombre, consultorio, celular o dirección"
          className="w-full rounded-full border border-border-strong py-3 pl-10 pr-3.5 text-[0.86rem] outline-none focus:border-deep"
        />
      </div>

      <div className="tarjeta divide-y divide-border">
        {!filtrados.length && <p className="p-5 text-sm text-muted">No hay clientes para mostrar.</p>}
        {filtrados.map((c) => (
          <article key={c.id} className="p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 break-words">
                <h2 className="font-semibold">{c.nombre}{c.consultorio && ` · ${c.consultorio}`}</h2>
                <p className="text-muted">{c.direccion}</p>
                {c.telefono && <a className="inline-block py-1 text-deep" href={`tel:${c.telefono}`}>{c.telefono}</a>}
                {c.email && <p className="text-muted">{c.email}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {c.telefono && <a className="btn-suave px-3 text-sm" target="_blank" rel="noopener noreferrer" href={waLink("", c.telefono)}>WhatsApp</a>}
                <button onClick={() => toggleHistorial(c)} aria-expanded={expandido === c.id} className="btn-suave px-3 text-sm">Pedidos ({c.pedidos?.[0]?.count ?? 0})</button>
                <button onClick={() => editar(c)} className="btn-borde px-3 text-sm">Editar</button>
                {c.pedidos?.[0]?.count === 0 && <button onClick={() => eliminar(c.id)} className="btn px-3 text-sm text-danger">Eliminar</button>}
              </div>
            </div>
            {expandido === c.id && (
              <div className="mt-3 rounded-md bg-paper p-3">
                {!historial.length && <p className="text-muted">Sin pedidos para mostrar.</p>}
                {historial.map((p) => (
                  <div key={p.id} className="flex flex-wrap justify-between gap-2 py-1">
                    <span>#{p.numero_pedido} · {fmtDateEs(p.created_at)}</span>
                    <span className="capitalize">{p.estado}</span>
                    <strong>{fmtCOP(p.total)}</strong>
                  </div>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
