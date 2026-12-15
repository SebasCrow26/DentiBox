"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cargarPedidos, mensajeError, type PedidoAdmin } from "@/lib/admin";
import { fmtCOP } from "@/lib/format";
import { usePanel } from "./AdminShell";
import { PedidoCard } from "./PedidoCard";

const FILTROS = [
  { id: "nuevos", label: "Nuevos", f: (p: PedidoAdmin) => p.estado === "pendiente" },
  { id: "listos", label: "Listos", f: (p: PedidoAdmin) => p.estado === "alistado" },
  { id: "cobrar", label: "Por cobrar", f: (p: PedidoAdmin) => p.estado === "entregado" && !p.pagado },
  { id: "entregados", label: "Entregados", f: (p: PedidoAdmin) => p.estado === "entregado" },
  { id: "cancelados", label: "Cancelados", f: (p: PedidoAdmin) => p.estado === "cancelado" },
  { id: "todos", label: "Todos", f: () => true },
] as const;

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function PedidosLista() {
  const { version, refrescar } = usePanel();
  const router = useRouter();
  const params = useSearchParams();
  const filtro = FILTROS.find((f) => f.id === params.get("f")) ?? FILTROS[0];
  const [pedidos, setPedidos] = useState<PedidoAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    Promise.all([
      cargarPedidos(supabase, { limite: 400 }),
      cargarPedidos(supabase, { estados: ["entregado"], sinCobrar: true, limite: 1000 }),
    ]).then(([recientes, pendientes]) => {
        const d = [...new Map([...recientes, ...pendientes].map((p) => [p.id, p])).values()];
        setPedidos(d);
        setError("");
      })
      .catch((e) => setError(mensajeError(e)))
      .finally(() => setCargando(false));
  }, [version]);

  const conteo = useMemo(() => Object.fromEntries(FILTROS.map((f) => [f.id, pedidos.filter(f.f).length])), [pedidos]);

  const lista = useMemo(() => {
    let l = pedidos.filter(filtro.f);
    const q = normalizar(busqueda.trim());
    if (q) {
      l = l.filter((p) =>
        normalizar(
          [String(p.numero_pedido), p.clientes?.nombre, p.clientes?.consultorio, p.clientes?.telefono, p.direccion_entrega].filter(Boolean).join(" ")
        ).includes(q)
      );
    }
    // Abiertos: urgentes primero y luego los más antiguos (se atienden en orden de llegada).
    if (filtro.id === "nuevos" || filtro.id === "listos") {
      l = [...l].sort((a, b) => (a.prioridad === "urgente" ? 0 : 1) - (b.prioridad === "urgente" ? 0 : 1) || a.created_at.localeCompare(b.created_at));
    }
    return l;
  }, [pedidos, filtro, busqueda]);

  const totalLista = lista.reduce((s, p) => s + Number(p.total), 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-navy">Pedidos</h1>
        <Link href="/admin/pedidos/nuevo" className="btn-primario text-sm">
          <Plus size={18} aria-hidden /> Crear pedido
        </Link>
      </div>

      <div className="sin-scroll -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filtro.id === f.id}
            onClick={() => router.replace(`/admin/pedidos?f=${f.id}`, { scroll: false })}
            className={`min-h-[40px] shrink-0 rounded-full border px-4 text-sm font-medium ${
              filtro.id === f.id ? "border-ink bg-ink text-white" : "border-border-strong bg-surface text-muted"
            }`}
          >
            {f.label} <span className="num opacity-70">{conteo[f.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-3">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-light" aria-hidden />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por número, cliente, consultorio o celular"
          className="campo pl-11"
          aria-label="Buscar pedidos"
        />
      </div>

      {error && <p role="alert" className="mt-4 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

      {filtro.id === "cobrar" && lista.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Te deben <span className="num font-semibold text-warn">{fmtCOP(totalLista)}</span> en {lista.length} pedido{lista.length === 1 ? "" : "s"}.
        </p>
      )}

      {cargando ? (
        <p className="mt-6 text-muted">Cargando…</p>
      ) : lista.length === 0 ? (
        <p className="tarjeta mt-4 p-8 text-center text-muted">No hay pedidos aquí.</p>
      ) : (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {lista.map((p) => (
            <PedidoCard key={p.id} pedido={p} onCambio={refrescar} />
          ))}
        </div>
      )}
    </div>
  );
}
