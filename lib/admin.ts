import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pedido } from "./pedidos";
import type { Cliente } from "./clientes";

export type PedidoAdmin = Pedido & {
  clientes: Pick<Cliente, "id" | "nombre" | "telefono" | "direccion" | "consultorio" | "localidad" | "lat" | "lng"> | null;
  pedido_items: {
    id: string;
    producto_id: string;
    cantidad: number;
    precio_unitario: number;
    subtotal: number;
    por_encargo?: number;
    productos: { nombre: string; presentacion?: string | null; stock?: number } | null;
  }[];
};

const SELECT_PEDIDO =
  "*, clientes(id, nombre, telefono, direccion, consultorio, localidad, lat, lng), pedido_items(id, producto_id, cantidad, precio_unitario, subtotal, por_encargo, productos(nombre, presentacion, stock))";

export async function cargarPedidos(
  supabase: SupabaseClient,
  filtro: { estados?: string[]; desde?: string; sinCobrar?: boolean; limite?: number } = {}
): Promise<PedidoAdmin[]> {
  let q = supabase.from("pedidos").select(SELECT_PEDIDO).order("created_at", { ascending: false });
  if (filtro.estados?.length) q = q.in("estado", filtro.estados);
  if (filtro.desde) q = q.gte("created_at", filtro.desde);
  if (filtro.sinCobrar) q = q.eq("pagado", false);
  q = q.limit(filtro.limite ?? 200);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data as PedidoAdmin[]) ?? [];
}

export async function cargarPedido(supabase: SupabaseClient, id: string): Promise<PedidoAdmin | null> {
  const { data, error } = await supabase.from("pedidos").select(SELECT_PEDIDO).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as PedidoAdmin | null;
}

export async function actualizarPedido(supabase: SupabaseClient, id: string, cambios: Partial<Pedido>) {
  const { error } = await supabase.from("pedidos").update(cambios).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function cancelarPedido(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.rpc("cancelar_pedido", { p_pedido_id: id });
  if (error) throw new Error(error.message);
}

export type Ajustes = { bodega_direccion: string | null; bodega_lat: number | null; bodega_lng: number | null };

export async function cargarAjustes(supabase: SupabaseClient): Promise<Ajustes> {
  const { data } = await supabase.from("ajustes").select("bodega_direccion, bodega_lat, bodega_lng").eq("id", 1).maybeSingle();
  return (data as Ajustes) ?? { bodega_direccion: null, bodega_lat: null, bodega_lng: null };
}

export async function guardarAjustes(supabase: SupabaseClient, a: Ajustes) {
  const { error } = await supabase.from("ajustes").upsert({ id: 1, ...a, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Dirección y ubicación con las que se entrega un pedido (la del pedido manda sobre la del cliente). */
export function destinoDe(p: PedidoAdmin) {
  const direccion = p.direccion_entrega || p.clientes?.direccion || "";
  const misma = direccion.trim() === p.clientes?.direccion?.trim();
  const ubicacion = p.lat != null && p.lng != null ? p : misma ? p.clientes : null;
  const completa = ubicacion?.lat != null && ubicacion.lng != null;
  return {
    direccion,
    localidad: p.localidad_entrega ?? (misma ? p.clientes?.localidad : null),
    lat: completa ? ubicacion.lat : null,
    lng: completa ? ubicacion.lng : null,
  };
}

/** Texto de error legible cuando falta correr sql/04_operacion.sql. */
export function mensajeError(e: unknown): string {
  const m = e && typeof e === "object" && "message" in e ? String(e.message) : String(e);
  if (/column .* does not exist|Could not find the .* column|relation .* does not exist|PGRST20[02]|schema cache/i.test(m)) {
    return "Falta actualizar la base de datos: corre sql/04_operacion.sql en Supabase (SQL Editor).";
  }
  return m;
}
