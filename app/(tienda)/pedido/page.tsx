import type { Metadata } from "next";
import { Checkout } from "@/components/tienda/Checkout";

export const metadata: Metadata = { title: "Mi pedido" };

export default function PedidoPage() {
  return <Checkout />;
}
