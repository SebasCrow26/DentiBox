import type { SupabaseClient } from "@supabase/supabase-js";

export type Cliente = {
  id: string;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  email: string | null;
  auth_user_id: string | null;
  created_at: string;
  consultorio?: string | null;
  localidad?: string | null;
  notas?: string | null;
  lat?: number | null;
  lng?: number | null;
  ubicacion_aprox?: boolean | null;
};

export async function getMyCliente(supabase: SupabaseClient, authUserId: string): Promise<Cliente | null> {
  const { data, error } = await supabase.from("clientes").select("*").eq("auth_user_id", authUserId).maybeSingle();
  if (error) return null;
  return data;
}

export function isClienteListo(cliente: Cliente | null): boolean {
  return !!(cliente && cliente.nombre && cliente.telefono && cliente.direccion);
}

export type DatosCliente = {
  nombre: string;
  telefono: string;
  direccion: string;
  consultorio?: string | null;
  localidad?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export async function upsertMyCliente(
  supabase: SupabaseClient,
  authUserId: string,
  email: string | null,
  datos: DatosCliente
): Promise<{ cliente: Cliente | null; error: string | null }> {
  const { data, error } = await supabase
    .from("clientes")
    .upsert({ auth_user_id: authUserId, email, ...datos }, { onConflict: "auth_user_id" })
    .select()
    .single();
  if (error) return { cliente: null, error: error.message };
  return { cliente: data, error: null };
}

/** Datos que el odontólogo escribió al pedir sin cuenta; se guardan en su dispositivo para no volver a escribirlos. */
import { espacio } from "./demo";
const DATOS_KEY = espacio + "_datos_entrega";

export function leerDatosGuardados(): DatosCliente | null {
  try {
    const raw = localStorage.getItem(DATOS_KEY);
    return raw ? (JSON.parse(raw) as DatosCliente) : null;
  } catch {
    return null;
  }
}

export function guardarDatos(datos: DatosCliente) {
  try {
    localStorage.setItem(DATOS_KEY, JSON.stringify(datos));
  } catch {
    // sin almacenamiento: el formulario simplemente no se precarga la próxima vez
  }
}

export function olvidarDatos() {
  try {
    localStorage.removeItem(DATOS_KEY);
  } catch {
    // nada
  }
}
