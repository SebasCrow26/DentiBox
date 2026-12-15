import { CATEGORIAS } from "./categorias";

export type FilaImportada = {
  nombre: string;
  marca: string | null;
  presentacion: string | null;
  categoria: string | null;
  precio: number;
  stock: number;
  stock_minimo: number;
  registro_invima: string | null;
  descripcion: string | null;
};

export type ResultadoImportar = { filas: FilaImportada[]; errores: string[] };

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const COLUMNAS: Record<keyof FilaImportada, string[]> = {
  nombre: ["nombre", "producto", "descripcion del producto", "articulo", "item"],
  marca: ["marca", "fabricante", "laboratorio"],
  presentacion: ["presentacion", "unidad", "empaque"],
  categoria: ["categoria", "linea", "tipo"],
  precio: ["precio", "precio venta", "valor", "pvp", "precio de venta"],
  stock: ["stock", "existencias", "cantidad", "inventario", "unidades"],
  stock_minimo: ["minimo", "stock minimo", "stock_minimo", "cantidad minima"],
  registro_invima: ["invima", "registro invima", "registro_invima", "registro sanitario"],
  descripcion: ["descripcion", "detalle", "observaciones"],
};

/** "$ 12.500" → 12500 · "12.500,50" → 12500.5 · "12500.5" → 12500.5 */
export function leerNumero(texto: string): number {
  let t = (texto || "").trim().replace(/^COP\s*/i, "").replace(/^\$\s*/, "").replace(/\s*COP$/i, "").trim();
  if (!/^-?\d+(?:[.,]\d+)*$/.test(t)) return NaN;
  if (!t) return NaN;
  const tienePunto = t.includes(".");
  const tieneComa = t.includes(",");
  if (tienePunto && tieneComa) {
    if (!/^-?(?:\d{1,3}(?:\.\d{3})+,\d{1,2}|\d{1,3}(?:,\d{3})+\.\d{1,2})$/.test(t)) return NaN;
    if (t.lastIndexOf(",") > t.lastIndexOf(".")) t = t.replace(/\./g, "").replace(",", ".");
    else t = t.replace(/,/g, "");
  } else if (tienePunto || tieneComa) {
    const sep = tienePunto ? "." : ",";
    const partes = t.split(sep);
    // 12.500 o 1.250.000 → miles; 12.5 → decimal
    if (partes.length > 2 || partes[partes.length - 1].length === 3) {
      if (!partes.slice(1).every((v) => v.length === 3)) return NaN;
      t = partes.join("");
    }
    else t = t.replace(sep, ".");
  }
  return Number.isFinite(Number(t)) ? Number(t) : NaN;
}

function categoriaDe(texto: string): string | null {
  const t = normalizar(texto);
  if (!t) return null;
  const c = CATEGORIAS.find((c) => c.slug !== "todos" && (normalizar(c.nombre) === t || c.slug === t || t.startsWith(normalizar(c.nombre).slice(0, 6))));
  return c ? c.slug : null;
}

/** Lee lo que se pega desde Excel o Google Sheets (columnas separadas por tabulador, ; o ,). La primera fila son los títulos. */
export function leerTabla(texto: string): ResultadoImportar {
  const lineas = texto.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lineas.length < 2) return { filas: [], errores: ["Pega la fila de títulos y al menos un producto."] };
  const sep = lineas[0].includes("\t") ? "\t" : lineas[0].includes(";") ? ";" : ",";
  function columnas(linea: string) {
    const campos: string[] = [];
    let valor = "";
    let citado = false;
    for (let i = 0; i < linea.length; i++) {
      const c = linea[i];
      if (c === '"' && citado && linea[i + 1] === '"') {
        valor += c;
        i++;
      } else if (c === '"' && (citado || !valor.trim())) citado = !citado;
      else if (c === sep && !citado) {
        campos.push(valor.trim());
        valor = "";
      } else valor += c;
    }
    return citado ? [] : [...campos, valor.trim()];
  }
  const titulos = columnas(lineas[0]).map(normalizar);

  const indice = {} as Record<keyof FilaImportada, number>;
  (Object.keys(COLUMNAS) as (keyof FilaImportada)[]).forEach((k) => {
    indice[k] = titulos.findIndex((t) => COLUMNAS[k].includes(t));
  });
  // "descripcion" no debe robarse la columna del nombre
  if (indice.nombre === -1 && indice.descripcion !== -1) {
    indice.nombre = indice.descripcion;
    indice.descripcion = -1;
  }
  const errores: string[] = [];
  if (indice.nombre === -1) errores.push("Falta la columna “nombre” (o “producto”).");
  if (indice.precio === -1) errores.push("Falta la columna “precio”.");
  if (errores.length) return { filas: [], errores };

  const filas: FilaImportada[] = [];
  lineas.slice(1).forEach((linea, i) => {
    const celdas = columnas(linea);
    if (!celdas.length || celdas.length > titulos.length) {
      errores.push(`Fila ${i + 2}: revisa las comillas y los separadores.`);
      return;
    }
    const v = (k: keyof FilaImportada) => (indice[k] >= 0 ? celdas[indice[k]] ?? "" : "");
    const nombre = v("nombre");
    const precio = leerNumero(v("precio"));
    if (!nombre) { errores.push(`Fila ${i + 2}: falta el nombre.`); return; }
    if (!(precio > 0)) {
      errores.push(`Fila ${i + 2} (${nombre}): precio no válido “${v("precio")}”.`);
      return;
    }
    const stock = leerNumero(v("stock"));
    const minimo = leerNumero(v("stock_minimo"));
    if ((v("stock") && (!Number.isInteger(stock) || stock < 0)) ||
        (v("stock_minimo") && (!Number.isInteger(minimo) || minimo < 0))) {
      errores.push(`Fila ${i + 2}: revisa las existencias y el mínimo.`);
      return;
    }
    filas.push({
      nombre,
      marca: v("marca") || null,
      presentacion: v("presentacion") || null,
      categoria: categoriaDe(v("categoria")),
      precio,
      stock: Number.isFinite(stock) && stock > 0 ? Math.floor(stock) : 0,
      stock_minimo: Number.isFinite(minimo) && minimo > 0 ? Math.floor(minimo) : 0,
      registro_invima: v("registro_invima") || null,
      descripcion: v("descripcion") || null,
    });
  });
  return { filas, errores };
}
