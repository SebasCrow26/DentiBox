"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LogOut, Pencil, RotateCcw } from "lucide-react";
import { useCliente } from "@/lib/useCliente";
import { createClient } from "@/lib/supabase/client";
import { upsertMyCliente } from "@/lib/clientes";
import { ESTADO_LABEL, getMisPedidos, type PedidoConItems } from "@/lib/pedidos";
import { LOCALIDADES } from "@/lib/marca";
import { useCart } from "@/components/CartContext";
import { fmtCOP, fmtDateEs } from "@/lib/format";
import { demoLocal } from "@/lib/demo";
import { AuthPanel } from "./AuthPanel";

const ESTADO_CLASE: Record<string, string> = {
  pendiente: "bg-warn-soft text-warn",
  alistado: "bg-sky-soft text-deep",
  entregado: "bg-ok-soft text-ok",
  cancelado: "bg-danger-soft text-danger",
};

export function CuentaClient() {
  const { user, cliente, loading, clienteListo } = useCliente();
  const { cargar } = useCart();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({ nombre: "", telefono: "", consultorio: "", direccion: "", localidad: "" });
  const [msg, setMsg] = useState("");
  const [pedidos, setPedidos] = useState<PedidoConItems[]>([]);

  useEffect(() => {
    if (cliente) {
      setF({
        nombre: cliente.nombre || "",
        telefono: cliente.telefono || "",
        consultorio: cliente.consultorio || "",
        direccion: cliente.direccion || "",
        localidad: cliente.localidad || "",
      });
      const supabase = createClient();
      if (supabase) getMisPedidos(supabase, cliente.id).then(setPedidos);
    }
  }, [cliente]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!f.nombre.trim() || f.telefono.replace(/\D/g, "").length < 7 || !f.direccion.trim()) {
      return setMsg("Completa nombre, celular y dirección.");
    }
    const supabase = createClient();
    if (!supabase) return;
    setMsg("Guardando…");
    const { error } = await upsertMyCliente(supabase, user.id, user.email ?? null, {
      nombre: f.nombre.trim(),
      telefono: f.telefono.replace(/\D/g, ""),
      direccion: f.direccion.trim(),
      consultorio: f.consultorio.trim() || null,
      localidad: f.localidad || null,
      ...(cliente?.direccion !== f.direccion.trim() || cliente.localidad !== (f.localidad || null)
        ? { lat: null, lng: null, ubicacion_aprox: false } : {}),
    });
    if (error) return setMsg(error);
    setMsg("");
    setEditando(false);
    window.location.reload();
  }

  async function cerrarSesion() {
    const supabase = createClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  function repetir(p: PedidoConItems) {
    cargar(
      p.pedido_items.map((it) => ({
        id: it.producto_id,
        nombre: it.productos?.nombre ?? "Producto",
        precio: Number(it.precio_unitario),
        imagen_url: null,
        cantidad: it.cantidad,
      }))
    );
    router.push("/pedido");
  }

  if (loading) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-muted">Cargando…</div>;

  if (demoLocal) return <HistorialDemo repetir={repetir} />;
  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <h1 className="font-heading text-2xl font-bold text-navy">Ingresa a tu cuenta</h1>
        <p className="mb-6 mt-1 text-muted">
          Con cuenta ves tu historial y repites pedidos en un toque. Para pedir no es obligatoria.
        </p>
        <AuthPanel />
      </div>
    );
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-navy">{clienteListo && !editando ? `Hola, ${cliente?.nombre.split(" ")[0]}` : "Tus datos de entrega"}</h1>
        <button type="button" onClick={cerrarSesion} className="btn-borde text-sm">
          <LogOut size={16} aria-hidden /> Cerrar sesión
        </button>
      </div>

      {!clienteListo || editando ? (
        <form onSubmit={guardar} className="tarjeta mt-5 space-y-3 p-5">
          <p className="text-sm text-muted">Los usamos para llevarte cada pedido. Solo los ve el depósito.</p>
          <div>
            <label htmlFor="c-nombre" className="etiqueta">Nombre</label>
            <input id="c-nombre" className="campo" value={f.nombre} onChange={set("nombre")} autoComplete="name" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="c-tel" className="etiqueta">Celular</label>
              <input id="c-tel" className="campo num" type="tel" inputMode="tel" value={f.telefono} onChange={set("telefono")} autoComplete="tel" />
            </div>
            <div>
              <label htmlFor="c-cons" className="etiqueta">Consultorio <span className="font-normal text-muted-light">(opcional)</span></label>
              <input id="c-cons" className="campo" value={f.consultorio} onChange={set("consultorio")} autoComplete="organization" />
            </div>
          </div>
          <div>
            <label htmlFor="c-dir" className="etiqueta">Dirección</label>
            <input id="c-dir" className="campo" value={f.direccion} onChange={set("direccion")} autoComplete="street-address" />
          </div>
          <div>
            <label htmlFor="c-loc" className="etiqueta">Localidad</label>
            <select id="c-loc" className="campo" value={f.localidad} onChange={set("localidad")}>
              <option value="">Selecciona…</option>
              {LOCALIDADES.map((l) => <option key={l} value={l}>{l}</option>)}
              <option value="Fuera de Bogotá">Fuera de Bogotá</option>
            </select>
          </div>
          {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
          <div className="flex gap-2 pt-1">
            <button type="submit" className="btn-primario flex-1">Guardar</button>
            {clienteListo && <button type="button" onClick={() => setEditando(false)} className="btn-borde">Cancelar</button>}
          </div>
        </form>
      ) : (
        cliente && (
          <div className="tarjeta mt-5 flex flex-wrap items-start justify-between gap-3 p-5 text-sm">
            <div>
              <p className="font-semibold">{cliente.nombre}{cliente.consultorio ? ` · ${cliente.consultorio}` : ""}</p>
              <p className="text-muted">{cliente.direccion}{cliente.localidad ? `, ${cliente.localidad}` : ""}</p>
              <p className="num text-muted">{cliente.telefono}</p>
            </div>
            <button type="button" onClick={() => setEditando(true)} className="btn-suave text-sm">
              <Pencil size={16} aria-hidden /> Editar
            </button>
          </div>
        )
      )}

      <section className="mt-8" aria-labelledby="hist">
        <h2 id="hist" className="font-semibold">Tus pedidos</h2>
        {pedidos.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            Aún no tienes pedidos con esta cuenta. <Link href="/" className="text-deep hover:underline">Ir al catálogo</Link>
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {pedidos.map((p) => (
              <li key={p.id} className="tarjeta p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">Pedido #{p.numero_pedido}</p>
                  <span className={`chip ${ESTADO_CLASE[p.estado] ?? ""}`}>{ESTADO_LABEL[p.estado] ?? p.estado}</span>
                </div>
                <p className="mt-0.5 text-sm text-muted">{fmtDateEs(p.created_at)}</p>
                <p className="mt-2 line-clamp-2 text-sm">
                  {p.pedido_items.map((it) => `${it.cantidad} × ${it.productos?.nombre ?? "Producto"}`).join(", ")}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="num font-semibold">{fmtCOP(p.total)}</span>
                  <button type="button" onClick={() => repetir(p)} className="btn-suave text-sm">
                    <RotateCcw size={16} aria-hidden /> Pedir de nuevo
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function HistorialDemo({ repetir }: { repetir: (p: PedidoConItems) => void }) {
  const [pedidos, setPedidos] = useState<PedidoConItems[] | null>(null);
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    supabase.from("pedidos").select("*, pedido_items(*, productos(nombre))")
      .eq("origen","online").order("created_at",{ ascending:false })
      .then(({data}) => setPedidos(data ?? []));
  }, []);
  return (
    <section className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <h1 className="font-heading text-2xl font-bold text-navy">Mis pedidos</h1>
      <p className="text-sm text-muted">Estos son los pedidos enviados desde la tienda de prueba en esta sesión.</p>
      {pedidos === null && <p>Cargando…</p>}
      {pedidos?.map(p=>(
        <article className="tarjeta space-y-2 p-4" key={p.id}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Pedido #{p.numero_pedido}</h2>
            <span className={`chip ${ESTADO_CLASE[p.estado]}`}>{ESTADO_LABEL[p.estado]}</span>
          </div>
          <p className="text-sm text-muted">{fmtDateEs(p.created_at)}</p>
          {p.pedido_items.map(it=><p key={it.producto_id}>{it.cantidad} × {it.productos?.nombre}</p>)}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{fmtCOP(p.total)}</strong>
            <button type="button" onClick={()=>repetir(p)} className="btn-suave text-sm"><RotateCcw size={16} /> Pedir de nuevo</button>
          </div>
        </article>
      ))}
      <Link href="/" className="btn-primario">Ver catálogo</Link>
    </section>
  );
}
