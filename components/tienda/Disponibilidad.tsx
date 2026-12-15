import { disponibilidad, type Producto } from "@/lib/productos";

const ESTILO = {
  disponible: { texto: "Disponible", clase: "text-ok" },
  pocas: { texto: "Últimas unidades", clase: "text-warn" },
  encargo: { texto: "Por encargo", clase: "text-muted" },
  agotado: { texto: "Agotado", clase: "text-danger" },
} as const;

export function Disponibilidad({ producto }: { producto: Producto }) {
  const d = ESTILO[disponibilidad(producto)];
  return <span className={`mt-1 inline-flex items-center gap-1.5 text-xs font-medium ${d.clase}`}><span className="size-1.5 rounded-full bg-current" />{d.texto}</span>;
}
