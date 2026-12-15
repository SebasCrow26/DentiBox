"use client";

import { useState } from "react";
import Link from "next/link";
import { Phone, MessageCircle, FileText, Ban, Siren, CircleDollarSign, Check, MapPin, Undo2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { actualizarPedido, cancelarPedido, destinoDe, mensajeError, type PedidoAdmin } from "@/lib/admin";
import { ESTADO_LABEL, METODO_LABEL } from "@/lib/pedidos";
import { waLink } from "@/lib/whatsapp";
import { fmtCOP, fmtDateEs } from "@/lib/format";

export const ESTADO_CLASE: Record<string, string> = {
  pendiente: "bg-warn-soft text-warn",
  alistado: "bg-sky-soft text-deep",
  entregado: "bg-ok-soft text-ok",
  cancelado: "bg-danger-soft text-danger",
};

export function PedidoCard({ pedido, onCambio }: { pedido: PedidoAdmin; onCambio: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const p = pedido;
  const c = p.clientes;
  const destino = destinoDe(p);
  const urgente = p.prioridad === "urgente";
  const abierto = p.estado === "pendiente" || p.estado === "alistado";

  async function hacer(accion: () => Promise<void>) {
    const supabase = createClient();
    if (!supabase) return;
    setOcupado(true);
    setError("");
    try {
      await accion();
      onCambio();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  }

  const s = () => createClient()!;
  const cambiar = (cambios: Parameters<typeof actualizarPedido>[2]) => hacer(() => actualizarPedido(s(), p.id, cambios));
  const entregar = (cobrado: boolean) =>
    cambiar({
      estado: "entregado",
      entregado_at: new Date().toISOString(),
      ruta_orden: null,
      ...(cobrado && !p.pagado ? { pagado: true, pagado_at: new Date().toISOString() } : {}),
    });

  return (
    <article className={`tarjeta overflow-hidden ${urgente && abierto ? "border-danger/40 ring-1 ring-danger/20" : ""}`}>
      <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="num font-bold text-navy">#{p.numero_pedido}</span>
            <span className="font-semibold">{c?.nombre ?? "Cliente eliminado"}</span>
          </p>
          {c?.consultorio && <p className="text-sm text-muted">{c.consultorio}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {urgente && abierto && <span className="chip bg-danger-soft text-danger"><Siren size={12} aria-hidden /> Urgente</span>}
          <span className={`chip ${ESTADO_CLASE[p.estado]}`}>{ESTADO_LABEL[p.estado]}</span>
        </div>
      </header>

      <div className="space-y-2 px-4 py-3 text-sm">
        <p className="flex items-start gap-1.5 text-muted">
          <MapPin size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            {destino.direccion || "Sin dirección"}
            {destino.localidad ? ` · ${destino.localidad}` : ""}
            {destino.lat == null && abierto && <span className="ml-1 text-warn">(sin ubicar en el mapa)</span>}
          </span>
        </p>
        <ul className="divide-y divide-dashed divide-border rounded-md bg-bg-soft px-3">
          {p.pedido_items.map((it) => (
            <li key={it.id} className="flex justify-between gap-3 py-1.5">
              <span className="min-w-0">
                <span className="num font-semibold">{it.cantidad}</span> × {it.productos?.nombre ?? "Producto eliminado"}
                {!!it.por_encargo && abierto && (
                  <span className="ml-1 text-xs text-warn">({it.por_encargo} por encargo)</span>
                )}
              </span>
              <span className="num shrink-0 text-muted">{fmtCOP(it.subtotal)}</span>
            </li>
          ))}
        </ul>
        {p.notas && <p className="rounded-md border border-warn/30 bg-warn-soft px-3 py-2 text-warn">Nota: {p.notas}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="num text-base font-bold">{fmtCOP(p.total)}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            {p.metodo_pago && <span className="chip bg-bg-soft text-muted">{METODO_LABEL[p.metodo_pago]}</span>}
            {p.estado !== "cancelado" && (
              <span className={`chip ${p.pagado ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>{p.pagado ? "Cobrado" : "Por cobrar"}</span>
            )}
            <span className="chip bg-bg-soft text-muted">{p.origen === "online" ? "Web" : "WhatsApp / directo"}</span>
            <span className="text-muted-light">{fmtDateEs(p.created_at)}</span>
          </span>
        </div>
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger">{error}</p>}
      </div>

      <footer className="flex flex-wrap gap-2 border-t border-border bg-paper px-4 py-3">
        {p.estado === "pendiente" && (
          <button type="button" disabled={ocupado} onClick={() => cambiar({ estado: "alistado" })} className="btn-primario flex-1 text-sm">
            <Check size={16} aria-hidden /> Ya está alistado
          </button>
        )}
        {p.estado === "alistado" && (
          <>
            <button type="button" disabled={ocupado} onClick={() => entregar(true)} className="btn-primario flex-1 text-sm">
              <Check size={16} aria-hidden /> Entregado y cobrado
            </button>
            {!p.pagado && (
              <button type="button" disabled={ocupado} onClick={() => entregar(false)} className="btn-borde flex-1 text-sm">
                Entregado, cobro pendiente
              </button>
            )}
          </>
        )}
        {p.estado === "entregado" && !p.pagado && (
          <button type="button" disabled={ocupado} onClick={() => cambiar({ pagado: true, pagado_at: new Date().toISOString() })} className="btn-primario flex-1 text-sm">
            <CircleDollarSign size={16} aria-hidden /> Ya me pagó
          </button>
        )}

        <div className="flex w-full flex-wrap gap-2">
          {c?.telefono && (
            <>
              <a href={`tel:${c.telefono}`} className="btn-suave flex-1 px-3 text-sm" aria-label={`Llamar a ${c.nombre}`}>
                <Phone size={16} aria-hidden /> Llamar
              </a>
              <a
                href={waLink(`Hola ${c.nombre.split(" ")[0]}, te escribimos de DentiBox por tu pedido #${p.numero_pedido}.`, c.telefono)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-suave flex-1 px-3 text-sm"
              >
                <MessageCircle size={16} aria-hidden /> WhatsApp
              </a>
            </>
          )}
          <Link href={`/admin/remision/${p.id}`} className="btn-suave flex-1 px-3 text-sm">
            <FileText size={16} aria-hidden /> Remisión
          </Link>
          {abierto && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => cambiar({ prioridad: urgente ? "normal" : "urgente" })}
              className={`btn flex-1 px-3 text-sm ${urgente ? "bg-danger-soft text-danger" : "bg-bg-soft text-ink hover:bg-danger-soft hover:text-danger"}`}
              aria-pressed={urgente}
            >
              <Siren size={16} aria-hidden /> {urgente ? "Quitar urgente" : "Urgente"}
            </button>
          )}
          {p.estado === "entregado" && p.pagado && (
            <button type="button" disabled={ocupado} onClick={() => cambiar({ pagado: false, pagado_at: null })} className="btn-suave flex-1 px-3 text-sm">
              <Undo2 size={16} aria-hidden /> Marcar sin cobrar
            </button>
          )}
          {abierto && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => {
                if (confirm(`¿Cancelar el pedido #${p.numero_pedido}? Lo que salió de bodega vuelve al inventario.`)) {
                  hacer(() => cancelarPedido(s(), p.id));
                }
              }}
              className="btn flex-1 px-3 text-sm text-muted hover:bg-danger-soft hover:text-danger"
            >
              <Ban size={16} aria-hidden /> Cancelar
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}
