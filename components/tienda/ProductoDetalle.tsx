"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { puedePedirse, disponibilidad, type Producto } from "@/lib/productos";
import { useCart } from "@/components/CartContext";
import { fmtCOP } from "@/lib/format";
import { Stepper } from "./Stepper";
import { Disponibilidad } from "./Disponibilidad";

export function ProductoDetalle({ producto }: { producto: Producto }) {
  const { cantidadDe } = useCart();
  const enPedido = cantidadDe(producto.id) > 0;
  const ficha = [
    ["Marca", producto.marca],
    ["Presentación", producto.presentacion],
    ["Registro INVIMA", producto.registro_invima],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <div className="mx-auto max-w-page px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-muted hover:text-deep">
        <ArrowLeft size={18} aria-hidden /> Volver al catálogo
      </Link>

      <div className={producto.imagen_url ? "mt-2 grid gap-6 md:grid-cols-2 md:gap-10" : "tarjeta mt-2 max-w-2xl p-5 sm:p-8"}>
        {producto.imagen_url && (
          <div className="tarjeta relative flex aspect-square items-center justify-center overflow-hidden">
            <Image unoptimized={producto.imagen_url.startsWith("/demostracion/foto/")} src={producto.imagen_url} alt={producto.nombre} fill sizes="(max-width: 768px) 100vw, 560px" className="object-contain p-6" priority />
          </div>
        )}

        <div>
          <h1 className="text-balance font-heading text-2xl font-bold leading-tight text-navy sm:text-3xl">{producto.nombre}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="num text-3xl font-bold">{fmtCOP(producto.precio)}</span>
            <Disponibilidad producto={producto} />
          </div>
          {disponibilidad(producto) === "encargo" && (
            <p className="mt-2 text-sm text-muted">No lo tenemos en bodega ahora; lo pedimos al proveedor y te confirmamos la fecha de entrega.</p>
          )}

          <div className="mt-6 max-w-sm space-y-3">
            <Stepper producto={producto} deshabilitado={!puedePedirse(producto)} grande />
            {enPedido && (
              <Link href="/pedido" className="btn-oscuro h-12 w-full">
                <ShoppingBag size={18} aria-hidden /> Ir a mi pedido
              </Link>
            )}
          </div>

          {ficha.length > 0 && (
            <dl className="mt-8 divide-y divide-border rounded-md border border-border">
              {ficha.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          )}

          {producto.descripcion && (
            <div className="mt-8">
              <h2 className="text-sm font-semibold">Descripción</h2>
              <p className="mt-2 whitespace-pre-line leading-relaxed text-muted">{producto.descripcion}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
