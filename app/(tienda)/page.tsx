import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getProductos } from "@/lib/productos";
import { Tienda } from "@/components/tienda/Tienda";

export const runtime = "edge";

// Precios y existencias siempre al día: se consulta Supabase en cada visita.
export const dynamic = "force-dynamic";

export default async function InicioPage() {
  const supabase = await createClient();
  const productos = supabase ? await getProductos(supabase).catch(() => null) : null;

  return (
    <Suspense fallback={null}>
      <Tienda productos={productos ?? []} error={!productos} />
    </Suspense>
  );
}
