"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  House, ClipboardList, Route, Boxes, Users, Tag, ChartColumn, Settings, Store, LogOut, Ellipsis, X, Bell,
} from "lucide-react";
import { demoLocal } from "@/lib/demo";
import { useCliente } from "@/lib/useCliente";
import { createClient } from "@/lib/supabase/client";
import { LOGO_URL } from "@/lib/marca";

const PRINCIPAL = [
  { href: "/admin", label: "Hoy", icono: House },
  { href: "/admin/pedidos", label: "Pedidos", icono: ClipboardList },
  { href: "/admin/ruta", label: "Ruta", icono: Route },
  { href: "/admin/inventario", label: "Inventario", icono: Boxes },
];
const SECUNDARIO = [
  { href: "/admin/clientes", label: "Clientes", icono: Users },
  { href: "/admin/promociones", label: "Promociones", icono: Tag },
  { href: "/admin/analitica", label: "Ventas", icono: ChartColumn },
  { href: "/admin/ajustes", label: "Ajustes", icono: Settings },
];

type Aviso = { numero: number; id: string } | null;
const PanelCtx = createContext<{ version: number; refrescar: () => void }>({ version: 0, refrescar: () => {} });

/** Las pantallas del panel lo usan para recargar cuando entra un pedido nuevo. */
export function usePanel() {
  return useContext(PanelCtx);
}

function activo(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, esAdmin, loading } = useCliente();
  const pathname = usePathname();
  const [version, setVersion] = useState(0);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [menu, setMenu] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const refrescar = useCallback(() => setVersion((v) => v + 1), []);

  // Aviso de pedido nuevo mientras el panel esté abierto (sonido + notificación del navegador).
  useEffect(() => {
    if (demoLocal) {
      const canal = new BroadcastChannel("dentibox_demo");
      canal.onmessage = ({ data }) => {
        setAviso({ numero: data.numero_pedido, id: data.id });
        refrescar();
      };
      return () => canal.close();
    }
    if (!esAdmin) return;
    const supabase = createClient();
    if (!supabase) return;
    const canal = supabase
      .channel("pedidos-nuevos")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "pedidos" }, (payload) => {
        const p = payload.new as { id: string; numero_pedido: number; origen: string };
        if (p.origen !== "online") return refrescar();
        setAviso({ numero: p.numero_pedido, id: p.id });
        refrescar();
        try {
          const ctx = audioRef.current ?? new AudioContext();
          audioRef.current = ctx;
          [0, 0.18].forEach((t) => {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.frequency.value = 880;
            g.gain.setValueAtTime(0.18, ctx.currentTime + t);
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.15);
            o.connect(g).connect(ctx.destination);
            o.start(ctx.currentTime + t);
            o.stop(ctx.currentTime + t + 0.16);
          });
        } catch {
          // sin sonido
        }
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            const notificacion = new Notification(`Pedido nuevo #${p.numero_pedido}`, { body: "Toca para verlo en el panel de DentiBox.", tag: p.id });
            notificacion.onclick = () => {
              window.focus();
              window.location.assign("/admin/pedidos?f=nuevos");
            };
          } catch {
            // Algunos navegadores móviles solo admiten notificaciones de un service worker.
          }
        }
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [esAdmin, refrescar]);

  useEffect(() => setMenu(false), [pathname]);

  async function salir() {
    const supabase = createClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  if (loading) return <div className="p-10 text-center text-muted">Cargando…</div>;

  if (!esAdmin && !demoLocal) {
    return (
      <div className="mx-auto max-w-sm px-4 py-20">
        <div className="tarjeta p-8 text-center">
          <h1 className="font-heading text-xl font-bold text-navy">Panel del depósito</h1>
          <p className="mb-6 mt-2 text-sm text-muted">
            {user ? "Esta cuenta no tiene permiso de administrador." : "Ingresa con la cuenta del depósito para ver el panel."}
          </p>
          <Link href="/cuenta" className="btn-oscuro w-full">Ir a ingresar</Link>
        </div>
      </div>
    );
  }

  const esRemision = pathname.startsWith("/admin/remision");

  return (
    <PanelCtx.Provider value={{ version, refrescar }}>
      {demoLocal && <div className="no-imprimir flex items-center justify-between gap-2 bg-navy px-4 py-2 text-xs text-white">
        <span>Panel de prueba · Datos locales</span>
        <Link className="font-semibold underline" href="/">Volver al catálogo</Link>
      </div>}
      <div className="min-h-dvh bg-paper md:flex">
        {/* Barra lateral (computador) */}
        <aside className="no-imprimir sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface md:flex">
          <Link href="/admin" className="flex items-center gap-2 px-5 py-4">
            <Image src={LOGO_URL} alt="DentiBox" width={480} height={299} className="h-9 w-auto" />
          </Link>
          <nav className="flex-1 space-y-0.5 px-3" aria-label="Panel">
            {[...PRINCIPAL, ...SECUNDARIO].map(({ href, label, icono: Icono }) => (
              <Link
                key={href}
                href={href}
                className={`flex min-h-[44px] items-center gap-3 rounded-md px-3 text-sm font-medium ${
                  activo(pathname, href) ? "bg-accent-soft text-deep" : "text-muted hover:bg-bg-soft hover:text-ink"
                }`}
              >
                <Icono size={18} aria-hidden /> {label}
              </Link>
            ))}
          </nav>
          <div className="space-y-0.5 border-t border-border p-3">
            <Link href="/" className="flex min-h-[44px] items-center gap-3 rounded-md px-3 text-sm text-muted hover:bg-bg-soft">
              <Store size={18} aria-hidden /> Ver tienda
            </Link>
            {!demoLocal && <button type="button" onClick={salir} className="flex min-h-[44px] w-full items-center gap-3 rounded-md px-3 text-sm text-muted hover:bg-bg-soft">
              <LogOut size={18} aria-hidden /> Cerrar sesión
            </button>}
            <p className="truncate px-3 pt-1 text-xs text-muted-light">{user?.email}</p>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {aviso && (
            <div className="no-imprimir sticky top-0 z-40 flex items-center justify-between gap-3 bg-deep px-4 py-2.5 text-sm text-white">
              <span className="flex items-center gap-2">
                <Bell size={18} aria-hidden /> Entró el pedido #{aviso.numero}
              </span>
              <span className="flex items-center gap-2">
                <Link href="/admin/pedidos" onClick={() => setAviso(null)} className="rounded bg-white/15 px-3 py-1 font-semibold">Ver</Link>
                <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="p-1"><X size={18} /></button>
              </span>
            </div>
          )}
          <main className={esRemision ? "" : "mx-auto max-w-5xl px-4 pb-28 pt-5 sm:px-6 md:pb-10"}>{children}</main>
        </div>

        {/* Navegación inferior (celular) */}
        {!esRemision && (
          <nav className="no-imprimir pb-seguro fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-surface md:hidden" aria-label="Panel">
            {PRINCIPAL.map(({ href, label, icono: Icono }) => (
              <Link
                key={href}
                href={href}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  activo(pathname, href) ? "text-deep" : "text-muted"
                }`}
                aria-current={activo(pathname, href) ? "page" : undefined}
              >
                <Icono size={22} aria-hidden /> {label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => setMenu(true)}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                SECUNDARIO.some((s) => activo(pathname, s.href)) ? "text-deep" : "text-muted"
              }`}
            >
              <Ellipsis size={22} aria-hidden /> Más
            </button>
          </nav>
        )}

        {menu && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Más opciones">
            <button type="button" className="absolute inset-0 bg-navy/40" onClick={() => setMenu(false)} aria-label="Cerrar" />
            <div className="pb-seguro absolute inset-x-0 bottom-0 rounded-t-lg bg-surface p-3">
              {[...SECUNDARIO, { href: "/", label: "Ver tienda", icono: Store }].map(({ href, label, icono: Icono }) => (
                <Link key={href} href={href} className="flex min-h-[52px] items-center gap-3 rounded-md px-3 font-medium hover:bg-bg-soft">
                  <Icono size={20} className="text-muted" aria-hidden /> {label}
                </Link>
              ))}
              {!demoLocal && <button type="button" onClick={salir} className="flex min-h-[52px] w-full items-center gap-3 rounded-md px-3 font-medium text-danger hover:bg-danger-soft">
                <LogOut size={20} aria-hidden /> Cerrar sesión
              </button>}
            </div>
          </div>
        )}
      </div>
    </PanelCtx.Provider>
  );
}
