"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useCart } from "@/components/CartContext";
import type { Producto } from "@/lib/productos";

type Props = {
  producto: Pick<Producto, "id" | "nombre" | "precio" | "imagen_url" | "presentacion">;
  deshabilitado?: boolean;
  grande?: boolean;
};

/** "Agregar" que se convierte en − 2 + : el odontólogo arma el pedido sin salir del catálogo. */
export function Stepper({ producto, deshabilitado, grande }: Props) {
  const { cantidadDe, setCantidad } = useCart();
  const [vacio, setVacio] = useState(false);
  const cantidad = cantidadDe(producto.id);
  const alto = grande ? "h-12" : "h-11";

  if (cantidad === 0) {
    return (
      <button
        type="button"
        disabled={deshabilitado}
        onClick={() => setCantidad(producto, 1)}
        className={`btn-primario w-full ${alto}`}
      >
        {deshabilitado ? "Agotado" : <><Plus size={18} aria-hidden /> Agregar</>}
      </button>
    );
  }

  return (
    <div className={`flex w-full items-center justify-between rounded-md border border-deep bg-accent-soft ${alto}`}>
      <button
        type="button"
        onClick={() => setCantidad(producto, cantidad - 1)}
        className="flex h-full w-12 items-center justify-center rounded-l-md text-deep hover:bg-deep hover:text-white"
        aria-label={`Quitar una unidad de ${producto.nombre}`}
      >
        <Minus size={18} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={999}
        value={vacio ? "" : cantidad}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => setVacio(false)}
        onChange={(e) => {
          setVacio(!e.target.value);
          if (e.target.value) setCantidad(producto, Number(e.target.value));
        }}
        className="num h-full min-w-0 w-14 bg-transparent text-center font-semibold text-deep outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        aria-label={`Cantidad de ${producto.nombre}`}
      />
      <button
        type="button"
        disabled={deshabilitado || cantidad >= 999}
        onClick={() => setCantidad(producto, cantidad + 1)}
        className="flex h-full w-12 items-center justify-center rounded-r-md text-deep hover:bg-deep hover:text-white"
        aria-label={`Agregar una unidad de ${producto.nombre}`}
      >
        <Plus size={18} />
      </button>
    </div>
  );
}
