import { Suspense } from "react";
import { CartProvider } from "@/components/CartContext";
import { Header } from "@/components/tienda/Header";
import { Footer } from "@/components/tienda/Footer";
import { BarraPedido } from "@/components/tienda/BarraPedido";

export default function TiendaLayout({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      <Suspense fallback={<div className="h-40 bg-white" />}><Header /></Suspense>
      <main className="min-h-[70vh]">{children}</main>
      <Footer />
      <BarraPedido />
    </CartProvider>
  );
}
