"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart, Package } from "lucide-react";
import { puedePedirse, type Producto } from "@/lib/productos";
import { fmtCOP } from "@/lib/format";
import { Stepper } from "./Stepper";
import { Disponibilidad } from "./Disponibilidad";

type Props = {
  producto: Producto;
  prioridadImagen: boolean;
  lista: boolean;
  favorito: boolean;
  alternar: () => void;
};

export function ProductCard({ producto: p, prioridadImagen, lista, favorito, alternar }: Props) {
  const [sinFoto, setSinFoto] = useState(false);
  const detalle = "/catalogo/" + p.id;
  const descuento = p.precio_anterior ? Math.round(100 * (1 - p.precio / p.precio_anterior)) : 0;
  return (
    <article className={`group relative min-w-0 overflow-hidden rounded-lg border border-border bg-white transition duration-150 hover:border-blue-200 hover:shadow-md ${
      lista ? "grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-3 p-3 sm:grid-cols-[5rem_minmax(0,1fr)_auto_9rem] sm:gap-5 sm:pr-14" : "flex flex-col hover:-translate-y-0.5"
    }`}>
      <Link href={detalle} aria-label={`Ver detalle de ${p.nombre}`} prefetch={false}
        className={`relative flex items-center justify-center bg-white ${lista ? "aspect-square" : "mx-1 mt-1 h-32 sm:h-44 lg:h-48"}`}>
        {p.imagen_url && !sinFoto ? (
          <Image unoptimized={p.imagen_url.startsWith("/demostracion/foto/")} src={p.imagen_url} alt="" fill onError={() => setSinFoto(true)} priority={prioridadImagen}
            sizes={lista ? "80px" : "(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 250px"}
            className={`object-contain transition-transform duration-150 group-hover:scale-[1.03] ${lista ? "" : "px-3 pb-1 pt-6 sm:px-5 sm:pt-7"}`} />
        ) : <Package size={40} className="text-border-strong" aria-hidden />}
      </Link>
      {!lista && descuento > 0 && <span className="absolute left-2 top-2 rounded-md bg-navy px-2 py-1 text-xs font-semibold text-white sm:left-3 sm:top-3">−{descuento}%</span>}
      <button type="button" onClick={alternar} aria-pressed={favorito} aria-label={`${favorito ? "Quitar de" : "Guardar en"} favoritos: ${p.nombre}`}
        className={`absolute right-1 top-1 grid size-10 place-items-center rounded-full text-muted-light hover:bg-accent-soft hover:text-deep ${lista ? "sm:top-1/2 sm:-translate-y-1/2" : "sm:right-2 sm:top-2"}`}>
        <Heart size={19} className={favorito ? "fill-deep text-deep" : ""} />
      </button>
      <div className={lista ? "pr-7 sm:pr-0" : "flex-1 px-3 pt-3 sm:px-4"}>
        {p.marca && <p className="mb-1 truncate text-xs font-semibold text-deep">{p.marca}</p>}
        <Link href={detalle} prefetch={false} className="hover:text-deep">
          <h3 className="line-clamp-3 text-sm font-semibold leading-snug text-navy sm:text-base">{p.nombre}</h3>
        </Link>
        {p.presentacion && <p className="mt-1 text-xs text-muted sm:text-sm">{p.presentacion}</p>}
      </div>
      <div className={lista ? "col-span-1 col-start-1 flex w-32 flex-col sm:col-auto sm:w-auto" : "px-3 pt-3 sm:px-4"}>
        <div className="num flex flex-col items-baseline gap-x-2 sm:flex-row sm:flex-wrap">
          <span className="text-lg font-bold leading-6 text-ink sm:text-xl">{fmtCOP(p.precio)}</span>
          {p.precio_anterior && <del className="text-xs text-muted-light">{fmtCOP(p.precio_anterior)}</del>}
        </div>
        <Disponibilidad producto={p} />
      </div>
      <div className={lista ? "ml-auto w-full max-w-36 max-sm:w-[min(9rem,40vw)]" : "p-3 sm:p-4"}>
        <Stepper producto={p} deshabilitado={!puedePedirse(p)} />
      </div>
    </article>
  );
}
