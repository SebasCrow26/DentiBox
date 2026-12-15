"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, ClipboardList, Route, CircleDollarSign, TriangleAlert, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cargarPedidos, mensajeError, type PedidoAdmin } from "@/lib/admin";
import type { Producto } from "@/lib/productos";
import { fmtCOP } from "@/lib/format";
import { demoLocal } from "@/lib/demo";
import { usePanel } from "./AdminShell";
import { PedidoCard } from "./PedidoCard";

export function Hoy() {
  const { version, refrescar } = usePanel();
  const [pedidos, setPedidos] = useState<PedidoAdmin[]>([]);
  const [porCobrar, setPorCobrar] = useState<PedidoAdmin[]>([]);
  const [stockBajo, setStockBajo] = useState<Producto[]>([]);
  const [ventasHoy, setVentasHoy] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [permiso, setPermiso] = useState<string>("default");

  useEffect(() => {
    if (typeof Notification !== "undefined") setPermiso(Notification.permission);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const inicioDia = new Date();
    inicioDia.setHours(0, 0, 0, 0);
    (async () => {
      try {
        const [abiertos, entregados, hoy, prods] = await Promise.all([
          cargarPedidos(supabase, { estados: ["pendiente", "alistado"] }),
          cargarPedidos(supabase, { estados: ["entregado"], sinCobrar: true, limite: 1000 }),
          cargarPedidos(supabase, { desde: inicioDia.toISOString() }),
          supabase.from("productos").select("*").eq("activo", true).order("stock"),
        ]);
        setPedidos(abiertos);
        setPorCobrar(entregados.filter((p) => !p.pagado));
        setVentasHoy(hoy.filter((p) => p.estado !== "cancelado").reduce((s, p) => s + Number(p.total), 0));
        // Solo avisa de lo que el dueño mantiene en bodega (los que tienen stock mínimo).
        setStockBajo(((prods.data as Producto[]) ?? []).filter((p) => (p.stock_minimo ?? 0) > 0 && p.stock <= (p.stock_minimo ?? 0)).slice(0, 8));
        setError("");
      } catch (e) {
        setError(mensajeError(e));
      } finally {
        setCargando(false);
      }
    })();
  }, [version]);

  const nuevos = pedidos.filter((p) => p.estado === "pendiente");
  const listos = pedidos.filter((p) => p.estado === "alistado");
  const totalPorCobrar = porCobrar.reduce((s, p) => s + Number(p.total), 0);

  async function activarAvisos() {
    if (typeof Notification === "undefined") return;
    setPermiso(await Notification.requestPermission());
  }

  const tarjetas = [
    { label: "Pedidos nuevos", valor: String(nuevos.length), href: "/admin/pedidos?f=nuevos", icono: ClipboardList, tono: nuevos.length ? "text-warn" : "text-ink" },
    { label: "Listos para entregar", valor: String(listos.length), href: "/admin/ruta", icono: Route, tono: "text-deep" },
    { label: "Por cobrar", valor: fmtCOP(totalPorCobrar), href: "/admin/pedidos?f=cobrar", icono: CircleDollarSign, tono: totalPorCobrar ? "text-warn" : "text-ink" },
    { label: "Pedidos de hoy", valor: fmtCOP(ventasHoy), href: "/admin/analitica", icono: CircleDollarSign, tono: "text-ok" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-navy">Hoy</h1>
        <Link href="/admin/pedidos/nuevo" className="btn-primario text-sm">
          <Plus size={18} aria-hidden /> Crear pedido
        </Link>
      </div>

      {error && <p role="alert" className="mt-4 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

      {!demoLocal && permiso !== "granted" && permiso !== "denied" && (
        <button type="button" onClick={activarAvisos} className="tarjeta mt-4 flex w-full items-center gap-3 p-4 text-left hover:border-deep">
          <Bell size={22} className="shrink-0 text-deep" aria-hidden />
          <span>
            <span className="block font-semibold">Activar avisos de pedidos nuevos en este dispositivo</span>
            <span className="block text-sm text-muted">Suena y aparece una notificación mientras el panel esté abierto.</span>
          </span>
        </button>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tarjetas.map(({ label, valor, href, icono: Icono, tono }) => (
          <Link key={label} href={href} className="tarjeta p-4 hover:border-deep">
            <Icono size={20} className="text-muted-light" aria-hidden />
            <p className={`num mt-2 text-xl font-bold sm:text-2xl ${tono}`}>{cargando ? "…" : valor}</p>
            <p className="text-sm text-muted">{label}</p>
          </Link>
        ))}
      </div>

      {stockBajo.length > 0 && (
        <section className="tarjeta mt-4 p-4" aria-labelledby="stock-bajo">
          <h2 id="stock-bajo" className="flex items-center gap-2 font-semibold">
            <TriangleAlert size={18} className="text-warn" aria-hidden /> Se está acabando
          </h2>
          <ul className="mt-2 divide-y divide-border text-sm">
            {stockBajo.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{p.nombre}</span>
                <span className={`num shrink-0 font-semibold ${p.stock <= 0 ? "text-danger" : "text-warn"}`}>
                  {p.stock <= 0 ? "Agotado" : `Quedan ${p.stock}`}
                </span>
              </li>
            ))}
          </ul>
          <Link href="/admin/inventario?f=bajo" className="mt-2 inline-block text-sm font-medium text-deep hover:underline">Registrar llegada de mercancía</Link>
        </section>
      )}

      <section className="mt-6" aria-labelledby="por-atender">
        <h2 id="por-atender" className="font-semibold">Por atender</h2>
        {!cargando && nuevos.length === 0 && listos.length === 0 && (
          <p className="tarjeta mt-2 p-6 text-center text-muted">No hay pedidos pendientes. Cuando entre uno, aparece aquí.</p>
        )}
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          {[...nuevos, ...listos].map((p) => (
            <PedidoCard key={p.id} pedido={p} onCambio={refrescar} />
          ))}
        </div>
      </section>
    </div>
  );
}
