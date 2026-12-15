import type { SupabaseClient } from "@supabase/supabase-js";

export type MetodoPago = "efectivo" | "transferencia";
export type Prioridad = "normal" | "urgente";
export type EstadoPedido = "pendiente" | "alistado" | "entregado" | "cancelado";

export type Pedido = {
  id: string;
  numero_pedido: number;
  cliente_id: string;
  estado: EstadoPedido;
  origen: string;
  total: number;
  created_at: string;
  entregado_at: string | null;
  metodo_pago?: MetodoPago | null;
  pagado?: boolean;
  pagado_at?: string | null;
  prioridad?: Prioridad;
  notas?: string | null;
  ruta_orden?: number | null;
  localidad_entrega?: string | null;
  direccion_entrega?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export type PedidoItemInput = { producto_id: string; cantidad: number; precio?: number };

export const ESTADO_LABEL: Record<EstadoPedido, string> = {
  pendiente: "Nuevo",
  alistado: "Listo para entregar",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const METODO_LABEL: Record<MetodoPago, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
};

/** Número de remisión a partir del número de pedido: REM-000123. */
export function numeroRemision(numeroPedido: number): string {
  return "REM-" + String(numeroPedido).padStart(6, "0");
}

type Extra = { notas?: string | null };

/** Cliente con sesión y perfil completo — usa su ficha existente en `clientes`. */
export async function crearPedido(
  supabase: SupabaseClient,
  clienteId: string,
  items: PedidoItemInput[],
  extra: Extra & { direccion?: string | null; lat?: number | null; lng?: number | null }
): Promise<{ pedido: Pedido | null; error: string | null }> {
  const { data, error } = await supabase.rpc("crear_pedido", {
    p_cliente_id: clienteId,
    p_items: items,
    p_metodo_pago: null,
    p_notas: extra.notas ?? null,
    p_direccion: extra.direccion ?? null,
    p_lat: extra.lat ?? null,
    p_lng: extra.lng ?? null,
  });
  if (error) return { pedido: null, error: traducirError(error.message) };
  return { pedido: data as Pedido, error: null };
}

/** Sin cuenta — crea (o reutiliza por celular) la ficha de cliente y el pedido en un paso. */
export async function crearPedidoInvitado(
  supabase: SupabaseClient,
  datos: {
    nombre: string;
    telefono: string;
    direccion: string;
    consultorio?: string | null;
    localidad?: string | null;
    lat?: number | null;
    lng?: number | null;
  },
  items: PedidoItemInput[],
  extra: Extra
): Promise<{ pedido: Pedido | null; error: string | null }> {
  const { data, error } = await supabase.rpc("crear_pedido_invitado", {
    p_nombre: datos.nombre,
    p_telefono: datos.telefono,
    p_direccion: datos.direccion,
    p_items: items,
    p_consultorio: datos.consultorio ?? null,
    p_localidad: datos.localidad ?? null,
    p_metodo_pago: null,
    p_notas: extra.notas ?? null,
    p_lat: datos.lat ?? null,
    p_lng: datos.lng ?? null,
  });
  if (error) return { pedido: null, error: traducirError(error.message) };
  return { pedido: data as Pedido, error: null };
}

export type PedidoConItems = Pedido & {
  pedido_items: { producto_id: string; cantidad: number; precio_unitario: number; productos: { nombre: string } | null }[];
};

export async function getMisPedidos(supabase: SupabaseClient, clienteId: string): Promise<PedidoConItems[]> {
  const { data, error } = await supabase
    .from("pedidos")
    .select("*, pedido_items(producto_id, cantidad, precio_unitario, productos(nombre))")
    .eq("cliente_id", clienteId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error || !data) return [];
  return data as PedidoConItems[];
}

/** Los mensajes de Postgres llegan en crudo; esto los deja legibles para el odontólogo. */
export function traducirError(msg: string): string {
  if (/Could not find the function|PGRST202/i.test(msg)) {
    return "La tienda se está actualizando. Tu pedido sigue en el carrito. Intenta enviarlo de nuevo en unos minutos.";
  }
  if (/Failed to fetch|NetworkError/i.test(msg)) return "Sin conexión. Revisa tu internet e intenta de nuevo.";
  return msg;
}
