"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect } from "react";
import { ShoppingCart, UserRound, LayoutDashboard, Search, Truck, Heart, Tags, ListPlus, LayoutGrid, PackageCheck, X } from "lucide-react";
import { useCart } from "@/components/CartContext";
import { LOGO_URL } from "@/lib/marca";
import { demoLocal } from "@/lib/demo";
import { fmtCOP } from "@/lib/format";

const accesos = [
  { href: "/", nombre: "Catálogo", Icono: LayoutGrid },
  { href: "/?vista=lista", nombre: "Pedido rápido", Icono: ListPlus },
  { href: "/?ver=ofertas", nombre: "Ofertas", Icono: Tags },
  { href: "/?ver=favoritos", nombre: "Favoritos", Icono: Heart },
  { href: "/cuenta", nombre: "Mis pedidos", Icono: PackageCheck },
];

export function Header() {
  const { cartCount: unidades, cartTotal } = useCart();
  // El encabezado puede hidratarse después de que el proveedor restaure el carrito.
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  const cartCount = montado ? unidades : 0;
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const actual = params.get("buscar") ?? "";
  const [texto, setTexto] = useState(actual);
  useEffect(() => setTexto(actual), [actual, pathname]);

  function buscar(valor: string, enviar = false) {
    setTexto(valor);
    const url = new URL("/", window.location.origin);
    if (valor.trim()) url.searchParams.set("buscar", valor);
    if (params.get("vista") === "lista") url.searchParams.set("vista","lista");
    if (pathname === "/") {
      window.history.replaceState(null, "", url);
      window.scrollTo(0,0);
    } else if (enviar) router.push(url.pathname + url.search);
  }

  const activo = pathname === "/" ? params.get("ver") ? "/?ver=" + params.get("ver")
    : params.get("vista") === "lista" ? "/?vista=lista" : "/" : pathname;
  return (
    <>
      <div className="bg-navy text-white">
        <div className="mx-auto flex min-h-9 max-w-page items-center justify-between gap-2 px-4 text-xs sm:px-6">
          <span className="inline-flex items-center gap-2">
            <Truck size={16} aria-hidden />
            <span className={demoLocal ? "hidden sm:inline" : ""}>Entregas en Bogotá</span>
            {demoLocal && <span className="font-semibold text-sky sm:border-l sm:border-white/30 sm:pl-3"><span className="hidden min-[360px]:inline">Demo local · </span>Datos de prueba</span>}
          </span>
          <div className="flex items-center gap-6">
            <Link href="/contacto" className="hidden hover:underline sm:block">Contacto</Link>
            <Link href="/admin" className="inline-flex min-h-9 items-center gap-1.5 font-semibold hover:underline">
              <LayoutDashboard size={15} aria-hidden /> Panel admin
            </Link>
          </div>
        </div>
      </div>
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-1 gap-y-2 min-[360px]:gap-x-3 px-4 py-3 sm:px-6 md:flex-nowrap md:gap-6 md:py-4">
          <Link href="/" className="mr-auto shrink-0" aria-label="DentiBox, ir al catálogo">
            <Image src={LOGO_URL} alt="DentiBox" width={480} height={175} className="h-8 w-auto min-[360px]:h-9 md:h-11" priority />
          </Link>
          <form className="relative order-last w-full md:order-none md:flex-1" role="search" onSubmit={(e) => { e.preventDefault(); buscar(texto, true); }}>
            <input type="search" value={texto} onChange={(e) => buscar(e.target.value)}
              placeholder="Producto, marca o referencia" aria-label="Buscar productos"
              className="campo h-11 bg-paper pl-11 pr-9 placeholder:text-sm md:h-12 [&::-webkit-search-cancel-button]:hidden" />
            <button type="submit" className="absolute inset-y-0 left-0 grid w-11 place-items-center text-deep" aria-label="Buscar">
              <Search size={20} />
            </button>
            {texto && <button type="button" className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted" onClick={() => buscar("")} aria-label="Borrar búsqueda"><X size={18} /></button>}
          </form>
          <Link href="/cuenta" className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold text-navy hover:text-deep" aria-label="Mi cuenta">
            <UserRound size={21} aria-hidden /><span className="hidden sm:inline">Mi cuenta</span>
          </Link>
          <Link href="/pedido" className="btn-primario gap-1.5 px-3 text-sm md:h-12 md:gap-2 md:px-4">
            <ShoppingCart size={18} aria-hidden />
            <span>{cartCount ? <><span className="md:hidden">Pedido</span><span className="num hidden md:inline">{fmtCOP(cartTotal)}</span></> : <><span className="hidden min-[360px]:inline">Mi pedido</span><span className="min-[360px]:hidden">Pedido</span></>}</span>
            <span className="num rounded-full bg-white px-1.5 text-xs font-bold leading-5 text-deep">{cartCount}</span>
          </Link>
        </div>
      </header>
      <nav className="border-b border-border bg-surface" aria-label="Atajos de la tienda">
        <div className="mx-auto grid max-w-page grid-cols-5 items-center sm:flex sm:gap-5 sm:px-6 md:gap-9">
          {accesos.map(({href, nombre, Icono}) => (
            <Link key={href} href={href} aria-label={nombre} aria-current={activo === href ? "page" : undefined}
              className={`flex h-14 flex-col items-center justify-center gap-1 border-b-2 text-[11px] min-[380px]:text-xs sm:h-12 sm:flex-row sm:gap-2 sm:text-sm font-semibold transition-colors ${activo === href ? "border-deep text-deep" : "border-transparent text-muted hover:text-deep"}`}>
              <Icono size={17} aria-hidden />
              <span className="sm:hidden">{nombre === "Pedido rápido" ? "Rápido" : nombre === "Mis pedidos" ? "Pedidos" : nombre}</span>
              <span className="hidden sm:inline">{nombre}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
