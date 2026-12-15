"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  LayoutGrid, List, RotateCcw, SlidersHorizontal, X, SearchX, Heart,
  Layers, ShieldCheck, Syringe, Package, ScanLine, Smile, Sparkles, Microscope,
  Blend, Shapes, Boxes, Wrench, Brush, ChevronDown, type LucideIcon,
} from "lucide-react";
import type { Producto } from "@/lib/productos";
import { CATEGORIAS } from "@/lib/categorias";
import { espacio } from "@/lib/demo";
import { useCart } from "@/components/CartContext";
import { fmtCOP } from "@/lib/format";
import { ProductCard } from "./ProductCard";

const iconos: Record<string, LucideIcon> = {
  todos: Layers, restauracion: Syringe, ortodoncia: ScanLine, bioseguridad: ShieldCheck,
  instrumental: Wrench, endodoncia: Microscope, impresion: Blend, estetica: Sparkles,
  higiene: Brush, esterilizacion: Shapes, equipos: Boxes, consumibles: Package,
};
const claveFavoritos = espacio + "_favoritos";

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function Tienda({ productos, error }: { productos: Producto[]; error?: boolean }) {
  const params = useSearchParams();
  const categoria = params.get("categoria") || "todos";
  const vistaLista = params.get("vista") === "lista";
  const ver = params.get("ver");
  const q = useDeferredValue(params.get("buscar")?.trim() ?? "");
  const marca = params.get("marca") ?? "";
  const stock = params.has("stock");
  const orden = params.get("orden") || "";
  const [abierto, setAbierto] = useState(false);
  const [favoritos, setFavoritos] = useState<string[]>([]);
  const [pagina, setPagina] = useState({ clave: "", limite: 24 });
  const clave = params.toString();
  const limite = pagina.clave === clave ? pagina.limite : 24;

  useEffect(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(claveFavoritos) ?? "[]");
      if (Array.isArray(ids)) setFavoritos(ids);
    } catch { /* Sigue en memoria si el navegador bloquea el almacenamiento. */ }
  }, []);
  function favorito(id: string) {
    const nuevos = favoritos.includes(id) ? favoritos.filter((v) => v !== id) : [...favoritos, id];
    setFavoritos(nuevos);
    try { localStorage.setItem(claveFavoritos, JSON.stringify(nuevos)); } catch { /* Solo en memoria. */ }
  }
  function filtrar(cambios: Record<string, string>) {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(cambios)) {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    }
    window.history.replaceState(null, "", url);
    window.scrollTo(0,0);
  }

  const indice = useMemo(() => productos.map((p) => ({
    p, texto: normalizar([p.nombre, p.marca, p.presentacion, p.descripcion, p.registro_invima,
      CATEGORIAS.find(c => c.slug === p.categoria)?.nombre].filter(Boolean).join(" ")),
  })), [productos]);
  const marcas = useMemo(() => Array.from(new Set(productos.map(p => p.marca).filter((v): v is string => !!v))).sort(), [productos]);
  const base = useMemo(() => {
    const palabras = normalizar(q).split(/\s+/);
    return indice.filter(({ p, texto }) =>
      (ver !== "favoritos" || favoritos.includes(p.id)) &&
      (ver !== "ofertas" || p.precio_anterior) &&
      (!stock || p.stock > 0) && (!marca || p.marca === marca) &&
      palabras.every(w => texto.includes(w))
    ).map(x => x.p);
  }, [indice, favoritos, ver, q, marca, stock]);
  const categorias = useMemo(() => {
    const usadas = new Set(productos.map(p => p.categoria));
    return CATEGORIAS.filter(c => c.slug === "todos" || usadas.has(c.slug)).map(c => ({
      ...c, cantidad: c.slug === "todos" ? base.length : base.filter(p => p.categoria === c.slug).length,
    }));
  }, [base, productos]);
  const filtrados = useMemo(() => {
    const datos = base.filter(p => categoria === "todos" || p.categoria === categoria);
    if (orden === "menor") datos.sort((a,b) => a.precio - b.precio);
    if (orden === "mayor") datos.sort((a,b) => b.precio - a.precio);
    if (orden === "nombre") datos.sort((a,b) => a.nombre.localeCompare(b.nombre, "es"));
    return datos;
  }, [base, categoria, orden]);

  const titulo = ver === "favoritos" ? "Favoritos" : ver === "ofertas" ? "Ofertas" :
    q ? "Resultados" : vistaLista ? "Pedido rápido" : "Catálogo";
  const hayFiltros = Boolean(marca || stock || q || categoria !== "todos");
  const limpiar = () => filtrar({ categoria:"", marca:"", stock:"", buscar:"" });
  const categoriasUI = (
    <div className="tarjeta p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="font-heading text-lg font-bold text-navy">Categorías</h2>
        <button className="p-1 lg:hidden" type="button" onClick={() => setAbierto(false)} aria-label="Cerrar filtros"><X size={19} /></button>
      </div>
      <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
        {categorias.map(c => {
          const Icono = iconos[c.slug] ?? Smile;
          return (
            <button type="button" key={c.slug} aria-pressed={categoria === c.slug}
              onClick={() => { filtrar({categoria: c.slug === "todos" ? "" : c.slug}); setAbierto(false); }}
              className={`flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-xs sm:gap-3 sm:px-3 sm:text-sm ${categoria === c.slug ? "bg-accent-soft font-semibold text-deep" : "text-muted hover:bg-paper hover:text-deep"}`}>
              <Icono size={17} className="shrink-0" aria-hidden />{c.slug === "todos" ? "Todas" : c.nombre}
              <span className="num ml-auto hidden text-xs lg:inline">{c.cantidad}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 border-t border-border pt-4">
        <label className="etiqueta" htmlFor="marca">Marca</label>
        <select className="campo text-sm" id="marca" value={marca} onChange={(e) => filtrar({marca:e.target.value})}>
          <option value="">Todas las marcas</option>
          {marcas.map(m => <option key={m}>{m}</option>)}
        </select>
        <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={stock} onChange={e=>filtrar({stock:e.target.checked ? "1":""})} className="size-4 accent-deep" />
          Solo en existencia
        </label>
        {hayFiltros && <button onClick={limpiar} type="button" className="mt-2 text-sm font-semibold text-deep hover:underline">Limpiar filtros</button>}
        <button className="btn-primario mt-3 w-full lg:hidden" type="button" onClick={()=>setAbierto(false)}>Ver productos ({filtrados.length})</button>
      </div>
    </div>
  );

  return (
    <section className="mx-auto max-w-page px-3 pb-10 pt-4 sm:px-6 sm:pt-6" aria-label="Catálogo de insumos odontológicos">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6">
        <aside className="hidden lg:block">{categoriasUI}</aside>
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h1 className="font-heading text-2xl font-bold text-navy sm:text-3xl">{titulo}</h1>
              <span aria-live="polite" className="num text-xs text-muted sm:text-sm">{filtrados.length} {filtrados.length===1?"producto":"productos"}</span>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <button type="button" aria-expanded={abierto} onClick={()=>setAbierto(!abierto)} className="btn-borde px-2 min-[360px]:px-3 text-sm lg:hidden">
                <SlidersHorizontal size={16} aria-hidden className="hidden min-[360px]:inline" /> Filtros{hayFiltros && " •"}
              </button>
              <label className="relative ml-auto min-w-0">
                <select aria-label="Ordenar productos" value={orden} onChange={e=>filtrar({orden:e.target.value})}
                  className="h-11 w-full appearance-none rounded-md border border-border-strong bg-white pl-3 pr-7 text-sm text-ink">
                  <option value="">Destacados</option>
                  <option value="menor">Menor precio</option><option value="mayor">Mayor precio</option>
                  <option value="nombre">Nombre A–Z</option>
                </select>
                <ChevronDown size={15} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </label>
              <div className="flex shrink-0 rounded-md border border-border-strong bg-white p-0.5">
                {([["",LayoutGrid,"Ver cuadrícula"],["lista",List,"Ver lista"]] as const).map(([modo,Icono,nombre])=>(
                  <button key={nombre} aria-label={nombre} aria-pressed={vistaLista === !!modo} type="button" onClick={()=>filtrar({vista:modo})}
                    className={`grid size-9 place-items-center rounded-sm ${vistaLista === !!modo ? "bg-accent-soft text-deep":"text-muted"}`}>
                    <Icono size={18} />
                  </button>
                ))}
              </div>
            </div>
          </div>
          {abierto && <div className="mb-4 lg:hidden">{categoriasUI}</div>}
          {hayFiltros && <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            {[q, categoria !== "todos" && categorias.find(c=>c.slug===categoria)?.nombre, marca, stock && "En existencia"].filter(Boolean).map((v,i)=>
              <span key={i} className="max-w-full truncate rounded-md bg-accent-soft px-3 py-1.5 text-deep">{v}</span>)}
            <button type="button" onClick={limpiar} className="font-medium text-muted underline">Limpiar</button>
          </div>}
          {!hayFiltros && !ver && <RepetirPedido productos={productos} />}
          {!filtrados.length ? (
            <div className="tarjeta px-5 py-12 text-center">
              {ver === "favoritos" ? <Heart className="mx-auto mb-3 text-deep" /> : <SearchX className="mx-auto mb-3 text-deep" />}
              <h2 className="font-heading text-xl font-bold text-navy">
                {error ? "No pudimos cargar el catálogo" : !productos.length ? "El catálogo aún no tiene productos" :
                  hayFiltros ? "No encontramos productos con esos filtros" : ver === "favoritos" ? "Guarda aquí tus insumos habituales" : "No hay ofertas vigentes"}
              </h2>
              {ver==="favoritos" && !hayFiltros && <p className="mt-2 text-sm text-muted">Toca el corazón de un producto para guardarlo en este dispositivo.</p>}
              {error ? <button className="btn-primario mt-4" onClick={()=>window.location.reload()}>Volver a intentar</button> :
                !productos.length ? <Link className="btn-borde mt-4" href="/admin/inventario">Administrar inventario</Link> :
                <Link href="/" className="btn-primario mt-4">Ver todo el catálogo</Link>}
            </div>
          ) : (
            <div className={vistaLista ? "grid grid-cols-1 gap-2" : "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4"}>
              {filtrados.slice(0,limite).map((p,i)=><ProductCard key={p.id} producto={p} prioridadImagen={i<4}
                lista={vistaLista} favorito={favoritos.includes(p.id)} alternar={()=>favorito(p.id)} />)}
            </div>
          )}
          {filtrados.length > limite && <button type="button" onClick={()=>setPagina({clave,limite:limite+24})} className="btn-borde mx-auto mt-5 flex">Mostrar más productos</button>}
        </div>
      </div>
    </section>
  );
}

/** "Lo de siempre": repite el último pedido hecho desde este dispositivo, con precios actuales. */
function RepetirPedido({ productos }: { productos: Producto[] }) {
  const { ultimoPedido, cargar, listo } = useCart();
  const router = useRouter();
  if (!listo || ultimoPedido.length === 0) return null;

  const porId = new Map(productos.map((p) => [p.id, p]));
  const vigentes = ultimoPedido
    .map((i) => ({ item: i, p: porId.get(i.id) }))
    .filter((x): x is { item: typeof x.item; p: Producto } => !!x.p);
  if (!vigentes.length) return null;
  const total = vigentes.reduce((s, x) => s + Number(x.p.precio) * x.item.cantidad, 0);

  function repetir() {
    cargar(
      vigentes.map(({ item, p }) => ({
        id: p.id,
        nombre: p.nombre,
        precio: Number(p.precio),
        imagen_url: p.imagen_url,
        presentacion: p.presentacion ?? null,
        cantidad: item.cantidad,
      })),
      "sumar"
    );
    router.push("/pedido");
  }

  return (
    <section className="mb-4" aria-label="Repetir pedido">
      <div className="tarjeta flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold">¿Lo mismo de la última vez?</p>
          <p className="truncate text-sm text-muted">
            {vigentes.map((x) => `${x.item.cantidad} × ${x.p.nombre}`).join(", ")}
          </p>
        </div>
        <button type="button" onClick={repetir} className="btn-primario shrink-0">
          <RotateCcw size={18} aria-hidden /> Repetir pedido · <span className="num">{fmtCOP(total)}</span>
        </button>
      </div>
    </section>
  );
}
