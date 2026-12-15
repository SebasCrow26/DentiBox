import test from "node:test";
import assert from "node:assert/strict";
import { leerNumero, leerTabla } from "../lib/importar";
import { destinoDe, type PedidoAdmin } from "../lib/admin";
import { enlacesGoogleMaps, leerCoordenadas, matrizAproximada, obtenerMatriz, ordenarParadas, type Parada } from "../lib/ruta";

const paradas = (n: number): Parada[] => Array.from({ length: n }, (_, i) => ({
  id: String(i + 1), lat: 4.6 + i / 100, lng: -74.06, urgente: false,
}));

function* permutar(resto: number[], prefijo: number[] = []): Generator<number[]> {
  if (!resto.length) yield prefijo;
  for (const x of resto) yield* permutar(resto.filter((v) => v !== x), [...prefijo, x]);
}

test("el óptimo coincide con todas las permutaciones válidas, incluso entre grupos de prioridad", () => {
  const matriz = (n: number, k: number) => Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => i === j ? 0 : (i * 17 + j * 29 + i * j * k) % 53 + k));
  for (let n = 1; n <= 7; n++) {
    const m = { tiempos: matriz(n, 3), distancias: matriz(n, 73), fuente: "calles" as const };
    for (const mixto of [false, true]) {
      const ps = paradas(n).map((p, i) => ({ ...p, urgente: mixto && i % 2 === 1 }));
      const validas = [...permutar(ps.map((p) => Number(p.id)))].filter((orden) =>
        orden.every((v, i) => !i || !ps[v - 1].urgente || ps[orden[i - 1] - 1].urgente));
      for (const volver of [true, false]) {
        const costo = (orden: number[], t: number[][]) =>
          (volver ? [...orden, 0] : orden).reduce((sum, v, i) => sum + t[orden[i - 1] ?? 0][v], 0);
        for (const criterio of ["tiempos", "distancias"] as const) {
          const r = ordenarParadas(ps, m, volver, criterio);
          const orden = r.orden.map(Number);
          assert.ok(validas.some((v) => v.join() === orden.join()));
          assert.equal(costo(orden, m[criterio]), Math.min(...validas.map((v) => costo(v, m[criterio]))));
          assert.equal(r.segundos, costo(orden, m.tiempos));
          assert.equal(r.metros, costo(orden, m.distancias));
        }
      }
    }
  }
});

test("rutas grandes conservan cada parada y respetan urgencias", () => {
  const ps = paradas(24);
  ps[18].urgente = true;
  const r = ordenarParadas(ps, matrizAproximada([{ lat: 4.62, lng: -74.08 }, ...ps]), true);
  assert.equal(r.orden[0], ps[18].id);
  assert.equal(new Set(r.orden).size, ps.length);
});

test("si falla el servicio de calles se identifica la estimación", async () => {
  const m = await obtenerMatriz(paradas(3), AbortSignal.abort());
  assert.equal(m.fuente, "aproximada");
  assert.ok(m.distancias[0][1] > 0);
});

test("los enlaces de Maps enlazan los tramos y usan la ubicación del lugar", () => {
  const ps = paradas(10);
  const urls = enlacesGoogleMaps(ps[0], ps.slice(1)).map((u) => new URL(u));
  assert.equal(urls.length, 3);
  assert.equal(urls[0].searchParams.get("destination"), urls[1].searchParams.get("origin"));
  assert.equal(leerCoordenadas(urls[2].href)?.lat, 4.69);
  assert.equal(leerCoordenadas("maps/@4.00,-74.11/data=!3d4.68!4d-74.05")?.lat, 4.68);
});

test("otra dirección no hereda el GPS de la ficha", () => {
  const p = { direccion_entrega: "Calle 2", clientes: { direccion: "Calle 1", lat: 4.6, lng: -74.06 } } as PedidoAdmin;
  assert.equal(destinoDe(p).lat, null);
  assert.equal(destinoDe({ ...p, direccion_entrega: "Calle 1" }).lng, -74.06);
});

test("Excel y CSV conservan precios, categorías, tildes y campos entre comillas", () => {
  assert.equal(leerNumero("$ 1.250.000"), 1250000);
  assert.equal(leerNumero("12.500,50"), 12500.5);
  assert.equal(leerNumero("12,500.50"), 12500.5);
  assert.equal(leerNumero("12500.5"), 12500.5);
  const t = leerTabla("Artículo\tCategoría\tPrecio de venta\tStock\tMínimo\r\nResina\tRestauración\t$ 98.000\t12\t3");
  assert.deepEqual(t.errores, []);
  assert.equal(t.filas[0].categoria, "restauracion");
  assert.equal(t.filas[0].precio, 98000);
  assert.equal(t.filas[0].stock_minimo, 3);
  const csv = leerTabla('Nombre,Precio,Existencias\n"Guantes, M","25.000,00",8');
  assert.equal(csv.filas[0].nombre, "Guantes, M");
  assert.equal(csv.filas[0].precio, 25000);
  assert.equal(csv.filas[0].stock, 8);
});

test("avisa si los datos de inventario son ambiguos", () => {
  const t = leerTabla("Nombre;Precio;Stock\nResina;12abc;8\nGuantes;5.000;-1\n;12;5\nLimas;12.3.4;4");
  assert.equal(t.filas.length, 0);
  assert.equal(t.errores.length, 4);
});
