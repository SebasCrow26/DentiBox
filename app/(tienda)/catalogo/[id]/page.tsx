import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProductoById } from "@/lib/productos";
import { ProductoDetalle } from "@/components/tienda/ProductoDetalle";

export const runtime = "edge";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const p = supabase ? await getProductoById(supabase, id) : null;
  if (!p) return { title: "Producto" };
  return {
    title: p.nombre,
    description: p.descripcion?.slice(0, 150) || `${p.nombre} con entrega en tu consultorio en Bogotá.`,
  };
}

export default async function ProductoPage({ params }: { params: Params }) {
  const { id } = await params;
  const supabase = await createClient();
  const producto = supabase ? await getProductoById(supabase, id) : null;
  if (!producto || !producto.activo) notFound();

  return <ProductoDetalle producto={producto} />;
}
