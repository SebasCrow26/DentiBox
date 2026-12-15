import type { SupabaseClient } from "@supabase/supabase-js";

export type Producto = {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: number;
  precio_anterior?: number;
  stock: number;
  imagen_url: string | null;
  categoria: string | null;
  activo: boolean;
  created_at: string;
  // Columnas de sql/04_operacion.sql (pueden faltar si aún no se ha corrido).
  marca?: string | null;
  presentacion?: string | null;
  registro_invima?: string | null;
  stock_minimo?: number | null;
  permite_encargo?: boolean | null;
};

export type Disponibilidad = "disponible" | "pocas" | "encargo" | "agotado";

/** Lo que ve el odontólogo: hay, quedan pocas, se trae por encargo o no hay. */
export function disponibilidad(p: Producto): Disponibilidad {
  if (p.stock > 0) return p.stock <= Math.max(p.stock_minimo ?? 0, 3) ? "pocas" : "disponible";
  return p.permite_encargo === false ? "agotado" : "encargo";
}

export function puedePedirse(p: Producto): boolean {
  return p.activo && disponibilidad(p) !== "agotado";
}

type Vigente = Producto & { precio_vigente: number };

function conPrecio(p: Vigente): Producto {
  const precio = Number(p.precio_vigente ?? p.precio);
  return { ...p, precio, precio_anterior: precio < Number(p.precio) ? Number(p.precio) : undefined };
}

export async function preciosPedido(supabase: SupabaseClient, ids: string[]) {
  const { data, error } = await supabase.from("catalogo_vigente").select("*").in("id", ids);
  if (error) throw new Error("No pudimos consultar los precios. Vuelve a intentarlo.");
  return new Map((data as Vigente[]).map((p) => [p.id, conPrecio(p)]));
}

/** Catálogo público — solo productos activos. Se usa en Server Components (home, detalle). */
export async function getProductos(supabase: SupabaseClient): Promise<Producto[]> {
  const { data, error } = await supabase
    .from("catalogo_vigente")
    .select("*")
    .eq("activo", true)
    .order("nombre", { ascending: true });
  if (error || !data) throw new Error("No se pudo consultar el catálogo.");
  return (data as Vigente[]).map(conPrecio).sort((a,b) => Number(!!b.precio_anterior) - Number(!!a.precio_anterior));
}

export async function getProductoById(supabase: SupabaseClient, id: string): Promise<Producto | null> {
  const { data, error } = await supabase.from("catalogo_vigente").select("*").eq("id", id).maybeSingle();
  if (error) return null;
  return data ? conPrecio(data) : null;
}
