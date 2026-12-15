"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Printer, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cargarPedido, destinoDe, mensajeError, type PedidoAdmin } from "@/lib/admin";
import { METODO_LABEL, numeroRemision } from "@/lib/pedidos";
import { LOGO_URL } from "@/lib/marca";
import { waLink, WHATSAPP_NUMBER } from "@/lib/whatsapp";
import { fmtCOP } from "@/lib/format";

function fecha(iso: string) {
  return new Date(iso).toLocaleDateString("es-CO", { day: "2-digit", month: "long", year: "numeric" });
}

export function Remision({ id }: { id: string }) {
  const [p, setP] = useState<PedidoAdmin | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    cargarPedido(supabase, id)
      .then((d) => (d ? setP(d) : setError("No se encontró el pedido.")))
      .catch((e) => setError(mensajeError(e)));
  }, [id]);

  if (error) return <p className="p-8 text-danger">{error}</p>;
  if (!p) return <p className="p-8 text-muted">Cargando…</p>;

  const c = p.clientes;
  const d = destinoDe(p);
  const numero = numeroRemision(p.numero_pedido);
  const textoWa = [
    `Hola ${c?.nombre?.split(" ")[0] ?? ""}, esta es la remisión ${numero} de DentiBox:`,
    "",
    ...p.pedido_items.map((it) => `• ${it.cantidad} × ${it.productos?.nombre ?? "Producto"} — ${fmtCOP(it.subtotal)}`),
    "",
    `Total: ${fmtCOP(p.total)}`,
    `Pago: ${p.metodo_pago ? METODO_LABEL[p.metodo_pago] : p.pagado ? "Recibido" : "Por acordar"}${p.pagado ? " (pagado)" : ""}`,
  ].join("\n");

  return (
    <div className="min-h-dvh bg-paper py-4 print:bg-white print:py-0">
      <div className="no-imprimir mx-auto mb-4 flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4">
        <Link href="/admin/pedidos" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-muted hover:text-deep">
          <ArrowLeft size={18} aria-hidden /> Volver
        </Link>
        <div className="flex flex-wrap gap-2">
          {c?.telefono && (
            <a href={waLink(textoWa, c.telefono)} target="_blank" rel="noopener noreferrer" className="btn bg-whatsapp text-sm text-white hover:bg-whatsapp-dark">
              <MessageCircle size={18} aria-hidden /> Enviar resumen por WhatsApp
            </a>
          )}
          <button type="button" onClick={() => window.print()} className="btn-oscuro text-sm">
            <Printer size={18} aria-hidden /> Imprimir o guardar PDF
          </button>
        </div>
      </div>

      <article className="mx-auto max-w-3xl bg-white p-4 shadow-md sm:p-10 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy pb-4">
          <div>
            <Image src={LOGO_URL} alt="DentiBox" width={480} height={299} className="h-12 w-auto" />
            <p className="mt-2 text-xs text-muted">Depósito de insumos odontológicos · Bogotá</p>
            <p className="num text-xs text-muted">WhatsApp +{WHATSAPP_NUMBER}</p>
          </div>
          <div className="text-right">
            <p className="font-heading text-xl font-bold text-navy">REMISIÓN</p>
            <p className="num text-lg font-semibold">{numero}</p>
            <p className="text-sm text-muted">{fecha(p.created_at)}</p>
          </div>
        </header>

        <section className="grid gap-4 py-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-light">Cliente</p>
            <p className="font-semibold">{c?.nombre ?? "—"}</p>
            {c?.consultorio && <p>{c.consultorio}</p>}
            {c?.telefono && <p className="num">Cel. {c.telefono}</p>}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-light">Entregar en</p>
            <p>{d.direccion || "—"}</p>
            {d.localidad && <p>{d.localidad}</p>}
          </div>
        </section>

        <table className="w-full border-collapse text-xs sm:text-sm [&_td]:px-1 [&_th]:px-1 sm:[&_td]:px-3 sm:[&_th]:px-3 [&_td]:break-words">
          <thead>
            <tr className="bg-bg-soft text-left text-xs uppercase tracking-wide text-muted print:bg-gray-100">
              <th className="px-3 py-2">Producto</th>
              <th className="px-3 py-2 text-right">Cant.</th>
              <th className="px-3 py-2 text-right">Precio</th>
              <th className="px-3 py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {p.pedido_items.map((it) => (
              <tr key={it.id} className="border-b border-border">
                <td className="px-3 py-2">
                  {it.productos?.nombre ?? "Producto"}
                  {it.productos?.presentacion ? <span className="text-muted"> · {it.productos.presentacion}</span> : null}
                </td>
                <td className="num px-3 py-2 text-right">{it.cantidad}</td>
                <td className="num px-3 py-2 text-right">{fmtCOP(it.precio_unitario)}</td>
                <td className="num px-3 py-2 text-right">{fmtCOP(it.subtotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="px-3 pt-3 text-right font-semibold">Total</td>
              <td className="num px-3 pt-3 text-right text-lg font-bold">{fmtCOP(p.total)}</td>
            </tr>
          </tfoot>
        </table>

        <section className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-light">Forma de pago</p>
            <p>{p.metodo_pago ? METODO_LABEL[p.metodo_pago] : p.pagado ? "Recibido" : "Por acordar"}</p>
            <p className={p.pagado ? "font-semibold text-ok" : "font-semibold text-warn"}>{p.pagado ? "Pagado" : "Pendiente de pago"}</p>
          </div>
          {p.notas && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-light">Notas</p>
              <p>{p.notas}</p>
            </div>
          )}
        </section>

        <section className="mt-12 grid gap-8 text-sm sm:grid-cols-2">
          <div>
            <div className="h-10 border-b border-ink" />
            <p className="mt-1 text-muted">Recibido por (nombre y firma)</p>
          </div>
          <div>
            <div className="h-10 border-b border-ink" />
            <p className="mt-1 text-muted">Fecha y hora de entrega</p>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-muted-light">
          Este documento es una remisión de entrega y no reemplaza la factura electrónica.
        </p>
      </article>
    </div>
  );
}
