"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Producto } from "@/lib/productos";

export type CartItem = {
  id: string;
  nombre: string;
  precio: number;
  imagen_url: string | null;
  presentacion?: string | null;
  cantidad: number;
};

import { espacio } from "@/lib/demo";
const STORAGE_KEY = espacio + "_cart";
const ULTIMO_KEY = espacio + "_ultimo_pedido";

type CartContextValue = {
  items: CartItem[];
  listo: boolean;
  cartCount: number;
  cartTotal: number;
  cantidadDe: (id: string) => number;
  setCantidad: (producto: Pick<Producto, "id" | "nombre" | "precio" | "imagen_url" | "presentacion">, cantidad: number) => void;
  quitar: (id: string) => void;
  vaciar: () => void;
  /** Reemplaza o suma una lista (para "repetir pedido"). */
  cargar: (items: CartItem[], modo?: "sumar" | "reemplazar") => void;
  ultimoPedido: CartItem[];
  guardarUltimo: (items: CartItem[]) => void;
};

const CartContext = createContext<CartContextValue | null>(null);

function leer<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function escribir(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sin almacenamiento: el carrito sigue funcionando en memoria
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ultimoPedido, setUltimo] = useState<CartItem[]>([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    setItems(leer<CartItem[]>(STORAGE_KEY, []));
    setUltimo(leer<CartItem[]>(ULTIMO_KEY, []));
    setListo(true);
  }, []);

  useEffect(() => {
    if (listo) escribir(STORAGE_KEY, items);
  }, [items, listo]);

  const setCantidad = useCallback<CartContextValue["setCantidad"]>((producto, cantidad) => {
    setItems((prev) => {
      const n = Math.max(0, Math.min(999, Math.floor(cantidad)));
      if (n === 0) return prev.filter((i) => i.id !== producto.id);
      const existe = prev.some((i) => i.id === producto.id);
      if (existe) return prev.map((i) => (i.id === producto.id ? { ...i, cantidad: n } : i));
      return [
        ...prev,
        {
          id: producto.id,
          nombre: producto.nombre,
          precio: Number(producto.precio),
          imagen_url: producto.imagen_url,
          presentacion: producto.presentacion ?? null,
          cantidad: n,
        },
      ];
    });
  }, []);

  const quitar = useCallback((id: string) => setItems((prev) => prev.filter((i) => i.id !== id)), []);
  const vaciar = useCallback(() => setItems([]), []);

  const cargar = useCallback<CartContextValue["cargar"]>((nuevos, modo = "sumar") => {
    setItems((prev) => {
      if (modo === "reemplazar") return nuevos.map((i) => ({ ...i }));
      const mapa = new Map(prev.map((i) => [i.id, { ...i }]));
      for (const n of nuevos) {
        const actual = mapa.get(n.id);
        mapa.set(n.id, actual ? { ...n, cantidad: Math.min(999, actual.cantidad + n.cantidad) } : { ...n });
      }
      return Array.from(mapa.values());
    });
  }, []);

  const guardarUltimo = useCallback((lista: CartItem[]) => {
    setUltimo(lista);
    escribir(ULTIMO_KEY, lista);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const porId = new Map(items.map((i) => [i.id, i.cantidad]));
    return {
      items,
      listo,
      cartCount: items.reduce((s, i) => s + i.cantidad, 0),
      cartTotal: items.reduce((s, i) => s + i.precio * i.cantidad, 0),
      cantidadDe: (id) => porId.get(id) ?? 0,
      setCantidad,
      quitar,
      vaciar,
      cargar,
      ultimoPedido,
      guardarUltimo,
    };
  }, [items, listo, setCantidad, quitar, vaciar, cargar, ultimoPedido, guardarUltimo]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return ctx;
}
