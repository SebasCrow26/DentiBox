/**
 * Cálculo de la ruta de entregas.
 *
 * Regla de negocio: primero los pedidos URGENTES; dentro de cada grupo,
 * el orden que menos tiempo de manejo suma, saliendo de la bodega.
 *
 * - Con hasta 15 paradas por grupo se prueba la solución exacta
 *   (programación dinámica de Held-Karp): el mejor orden posible.
 * - Con más paradas se usa vecino más cercano + mejoras 2-opt y Or-opt,
 *   que en la práctica queda muy cerca del óptimo.
 *
 * La matriz de tiempos viene de OSRM (calles reales) y, si no responde,
 * de distancia en línea recta corregida (aproximación).
 */

export type Coord = { lat: number; lng: number };
export type Parada = Coord & { id: string; urgente: boolean };

export type Matriz = {
  /** segundos de manejo de i a j (índice 0 = bodega) */
  tiempos: number[][];
  /** metros de i a j */
  distancias: number[][];
  fuente: "calles" | "aproximada";
};

export type ResultadoRuta = {
  orden: string[]; // ids de parada en orden de visita
  segundos: number;
  metros: number;
  fuente: Matriz["fuente"];
};

const LIMITE_EXACTO = 15;

async function consultar(url: string, signal?: AbortSignal) {
  const abortar = new AbortController();
  const cancelar = () => abortar.abort();
  const timer = setTimeout(cancelar, 8000);
  if (signal?.aborted) cancelar();
  signal?.addEventListener("abort", cancelar);
  try {
    const res = await fetch(url, { signal: abortar.signal });
    if (!res.ok) throw new Error("No se pudo consultar el mapa");
    return await res.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancelar);
  }
}

// ------------------------------------------------------------------ matriz

export function haversineMetros(a: Coord, b: Coord): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Aproximación sin internet: en Bogotá las calles alargan ~35 % la línea recta y se avanza a ~22 km/h. */
export function matrizAproximada(puntos: Coord[]): Matriz {
  const n = puntos.length;
  const distancias = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : haversineMetros(puntos[i], puntos[j]) * 1.35))
  );
  const tiempos = distancias.map((fila) => fila.map((m) => m / (22000 / 3600)));
  return { tiempos, distancias, fuente: "aproximada" };
}

/** Tiempos reales por calles con el servidor público de OSRM; si falla, usa la aproximación. */
export async function obtenerMatriz(puntos: Coord[], signal?: AbortSignal): Promise<Matriz> {
  if (puntos.length < 2) return matrizAproximada(puntos);
  try {
    const coords = puntos.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
    const url = `https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`;
    const data = await consultar(url, signal);
    const valida = (m: number[][]) => Array.isArray(m) && m.length === puntos.length &&
      m.every((fila) => Array.isArray(fila) && fila.length === puntos.length &&
        fila.every((v) => Number.isFinite(v) && v >= 0));
    if (data.code !== "Ok" || !valida(data.durations) || !valida(data.distances)) {
      return matrizAproximada(puntos);
    }
    return { tiempos: data.durations, distancias: data.distances, fuente: "calles" };
  } catch {
    return matrizAproximada(puntos);
  }
}

// ------------------------------------------------------------------ optimización

/** Costo de recorrer `camino` (índices de la matriz) saliendo de `inicio`. */
function costoCamino(t: number[][], inicio: number, camino: number[], fin: number | null): number {
  let c = 0;
  let prev = inicio;
  for (const v of camino) {
    c += t[prev][v];
    prev = v;
  }
  if (fin != null && camino.length) c += t[prev][fin];
  return c;
}

/** Conserva la mejor ruta para cada parada final. Así el último urgente
 * se elige teniendo en cuenta también el recorrido de los demás pedidos. */
type Camino = { orden: number[]; costo: number; ultimo: number };
function exacto(t: number[][], inicios: Camino[], nodos: number[]): Camino[] {
  const n = nodos.length;
  if (!n) return inicios;
  const FULL = 1 << n;
  const dp = new Float64Array(FULL * n).fill(Infinity);
  const padre = new Int16Array(FULL * n).fill(-1);
  const prefijo: Camino[] = [];
  for (let i = 0; i < n; i++) {
    const pos = (1 << i) * n + i;
    for (const inicio of inicios) {
      const costo = inicio.costo + t[inicio.ultimo][nodos[i]];
      if (costo < dp[pos]) {
        dp[pos] = costo;
        prefijo[i] = inicio;
      }
    }
  }
  for (let mask = 1; mask < FULL; mask++) {
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      const actual = dp[mask * n + i];
      if (actual === Infinity) continue;
      for (let j = 0; j < n; j++) {
        if (mask & (1 << j)) continue;
        const nm = mask | (1 << j);
        const v = actual + t[nodos[i]][nodos[j]];
        if (v < dp[nm * n + j]) {
          dp[nm * n + j] = v;
          padre[nm * n + j] = i;
        }
      }
    }
  }
  return nodos.map((ultimo, final) => {
    const orden: number[] = [];
    let mask = FULL - 1;
    let i = final;
    while (true) {
      orden.push(nodos[i]);
      const anterior = padre[mask * n + i];
      if (anterior === -1) break;
      mask ^= 1 << i;
      i = anterior;
    }
    return { ultimo, orden: [...prefijo[i].orden, ...orden.reverse()], costo: dp[(FULL - 1) * n + final] };
  });
}

/** Heurística para muchas paradas: vecino más cercano + 2-opt + Or-opt hasta que no mejore. */
function heuristico(t: number[][], inicio: number, nodos: number[], fin: number | null): number[] {
  const pendientes = new Set(nodos);
  const camino: number[] = [];
  let prev = inicio;
  while (pendientes.size) {
    let mejor = -1;
    let mejorV = Infinity;
    for (const v of pendientes) {
      if (t[prev][v] < mejorV) {
        mejorV = t[prev][v];
        mejor = v;
      }
    }
    camino.push(mejor);
    pendientes.delete(mejor);
    prev = mejor;
  }

  let mejorCosto = costoCamino(t, inicio, camino, fin);
  let mejoro = true;
  let vueltas = 0;
  while (mejoro && vueltas++ < 200) {
    mejoro = false;
    // 2-opt: invertir un tramo
    for (let i = 0; i < camino.length - 1; i++) {
      for (let k = i + 1; k < camino.length; k++) {
        const cand = [...camino.slice(0, i), ...camino.slice(i, k + 1).reverse(), ...camino.slice(k + 1)];
        const c = costoCamino(t, inicio, cand, fin);
        if (c + 1e-9 < mejorCosto) {
          camino.splice(0, camino.length, ...cand);
          mejorCosto = c;
          mejoro = true;
        }
      }
    }
    // Or-opt: mover tramos de 1 a 3 paradas a otra posición
    for (let largo = 1; largo <= 3; largo++) {
      for (let i = 0; i + largo <= camino.length; i++) {
        const tramo = camino.slice(i, i + largo);
        const resto = [...camino.slice(0, i), ...camino.slice(i + largo)];
        for (let j = 0; j <= resto.length; j++) {
          if (j === i) continue;
          const cand = [...resto.slice(0, j), ...tramo, ...resto.slice(j)];
          const c = costoCamino(t, inicio, cand, fin);
          if (c + 1e-9 < mejorCosto) {
            camino.splice(0, camino.length, ...cand);
            mejorCosto = c;
            mejoro = true;
            break;
          }
        }
      }
    }
  }
  return camino;
}

export type Criterio = "tiempos" | "distancias";

/** Índice 0 = salida. Las paradas siguen el orden de la matriz. */
export function ordenarParadas(paradas: Parada[], matriz: Matriz, volverABodega = false, criterio: Criterio = "tiempos"): ResultadoRuta {
  const t = matriz[criterio];
  const urgentes = paradas.flatMap((p, i) => p.urgente ? [i + 1] : []);
  const normales = paradas.flatMap((p, i) => p.urgente ? [] : [i + 1]);
  let caminos: Camino[] = [{ orden: [], costo: 0, ultimo: 0 }];
  for (const grupo of [urgentes, normales]) {
    if (grupo.length <= LIMITE_EXACTO) {
      caminos = exacto(t, caminos, grupo);
    } else {
      const inicio = caminos.reduce((a, b) => a.costo <= b.costo ? a : b);
      const fin = volverABodega && (grupo === normales || !normales.length) ? 0 : null;
      const opt = heuristico(t, inicio.ultimo, grupo, fin);
      const orden = costoCamino(t, inicio.ultimo, opt, fin) <= costoCamino(t, inicio.ultimo, grupo, fin) ? opt : grupo;
      caminos = [{ orden: [...inicio.orden, ...orden], ultimo: orden[orden.length - 1], costo: inicio.costo + costoCamino(t, inicio.ultimo, orden, null) }];
    }
  }
  const total = (c: Camino) => c.costo + (volverABodega ? t[c.ultimo][0] : 0);
  const completo = caminos.reduce((a, b) => total(a) <= total(b) ? a : b).orden;
  let segundos = 0;
  let metros = 0;
  let prev = 0;
  for (const v of completo) {
    segundos += matriz.tiempos[prev][v];
    metros += matriz.distancias[prev][v];
    prev = v;
  }
  if (volverABodega && completo.length) {
    segundos += matriz.tiempos[prev][0];
    metros += matriz.distancias[prev][0];
  }
  return { orden: completo.map((i) => paradas[i - 1].id), segundos, metros, fuente: matriz.fuente };
}

/** Lo mismo pero en el orden en que vienen (para comparar cuánto se ahorra). */
export function costoEnOrden(n: number, matriz: Matriz, volverABodega = false): { segundos: number; metros: number } {
  let segundos = 0;
  let metros = 0;
  let prev = 0;
  for (let v = 1; v <= n; v++) {
    segundos += matriz.tiempos[prev][v];
    metros += matriz.distancias[prev][v];
    prev = v;
  }
  if (volverABodega && n) {
    segundos += matriz.tiempos[prev][0];
    metros += matriz.distancias[prev][0];
  }
  return { segundos, metros };
}

/** Línea por calles para dibujar en el mapa (OSRM). Si falla, null y el mapa une los puntos en recto. */
export async function trazoPorCalles(puntos: Coord[], signal?: AbortSignal): Promise<[number, number][] | null> {
  if (puntos.length < 2 || puntos.length > 90) return null;
  try {
    const coords = puntos.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
    const data = await consultar(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`, signal);
    const linea = data?.routes?.[0]?.geometry?.coordinates as [number, number][] | undefined;
    return linea ? linea.map(([lng, lat]) => [lat, lng]) : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ navegación

/**
 * Enlaces de Google Maps con las paradas en orden. Google Maps acepta pocas
 * paradas intermedias por enlace, así que se limita a tres paradas intermedias en el navegador móvil.
 */
export function enlacesGoogleMaps(origen: Coord, paradas: Coord[], porTramo = 3): string[] {
  const enlaces: string[] = [];
  let desde = origen;
  for (let i = 0; i < paradas.length; i += porTramo + 1) {
    const tramo = paradas.slice(i, i + porTramo + 1);
    const destino = tramo[tramo.length - 1];
    const intermedias = tramo.slice(0, -1);
    const f = (c: Coord) => `${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;
    const params = new URLSearchParams({
      api: "1",
      origin: f(desde),
      destination: f(destino),
      travelmode: "driving",
    });
    if (intermedias.length) params.set("waypoints", intermedias.map(f).join("|"));
    enlaces.push("https://www.google.com/maps/dir/?" + params.toString());
    desde = destino;
  }
  return enlaces;
}

export function enlaceWaze(c: Coord): string {
  return `https://waze.com/ul?ll=${c.lat.toFixed(6)},${c.lng.toFixed(6)}&navigate=yes`;
}

/** Lee coordenadas pegadas a mano: "4.65, -74.05" o un enlace de Google Maps con @lat,lng o ?q=lat,lng. */
export function leerCoordenadas(texto: string): Coord | null {
  let t = texto.trim();
  try { t = decodeURIComponent(t); } catch { return null; }
  // En los enlaces de un lugar, @ suele ser el centro de la vista.
  const lugar = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (lugar) t = lugar[1] + "," + lugar[2];
  const patrones = [/@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/];
  for (const re of patrones) {
    const m = t.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

/** Ubicación aproximada de una dirección escrita, con OpenStreetMap (Nominatim). Hay que confirmarla en el mapa. */
export async function buscarDireccion(direccion: string, signal?: AbortSignal): Promise<Coord | null> {
  const q = /bogot/i.test(direccion) ? direccion : `${direccion}, Bogotá, Colombia`;
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=co&viewbox=-74.25,4.85,-73.98,4.45&bounded=1&q=" +
    encodeURIComponent(q);
  try {
    const res = await fetch(url, { signal, headers: { "Accept-Language": "es" } });
    if (!res.ok) return null;
    const data = (await res.json()) as { lat: string; lon: string }[];
    if (!data.length) return null;
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
  } catch {
    return null;
  }
}

export function fmtDuracion(segundos: number): string {
  const min = Math.round(segundos / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function fmtKm(metros: number): string {
  return (metros / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 }) + " km";
}
