import { Suspense } from "react";
import { Inventario } from "@/components/admin/Inventario";

export default function InventarioPage() {
  return (
    <Suspense fallback={null}>
      <Inventario />
    </Suspense>
  );
}
