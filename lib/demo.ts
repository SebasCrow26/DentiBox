/** Solo el lanzador de demostración usa la base en memoria. */
export const demoLocal = process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:3123/demostracion";

export const espacio = demoLocal ? "dentibox_demo" : "dentibox";
