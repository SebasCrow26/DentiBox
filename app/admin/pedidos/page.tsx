import { Suspense } from "react";
import { PedidosLista } from "@/components/admin/PedidosLista";

export default function PedidosPage() {
  return (
    <Suspense fallback={null}>
      <PedidosLista />
    </Suspense>
  );
}
