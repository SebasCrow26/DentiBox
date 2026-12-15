"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag, ChevronRight } from "lucide-react";
import { useCart } from "@/components/CartContext";
import { fmtCOP } from "@/lib/format";

/** Barra fija abajo en el celular: siempre a un toque del pedido. */
export function BarraPedido() {
  const { cartCount, cartTotal, listo } = useCart();
  const pathname = usePathname();
  if (!listo || cartCount === 0 || pathname === "/pedido") return null;

  return (
    <div className="pb-seguro fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 px-4 pt-3 backdrop-blur md:hidden">
      <Link href="/pedido" className="btn-oscuro mb-3 w-full justify-between px-4">
        <span className="flex items-center gap-2">
          <ShoppingBag size={18} aria-hidden />
          Ver pedido
          <span className="num rounded bg-white/15 px-1.5 py-0.5 text-xs">{cartCount}</span>
        </span>
        <span className="num flex items-center gap-1">
          {fmtCOP(cartTotal)} <ChevronRight size={18} aria-hidden />
        </span>
      </Link>
    </div>
  );
}
