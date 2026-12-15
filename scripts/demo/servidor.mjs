// Servidor de demostración para un solo equipo. No se importa desde la aplicación.
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { baseLocal } from "./base.mjs";
import { responder } from "./datos.mjs";

const puerto = 3123;
const origen = "http://127.0.0.1:" + puerto;
const hosts = ["127.0.0.1:" + puerto, "localhost:" + puerto];
process.env.NODE_ENV = "development";
process.env.NEXT_PUBLIC_SUPABASE_URL = origen + "/demostracion";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "solo-demostracion-local";
process.env.NEXT_PUBLIC_SITE_URL = origen;
const { default: next } = await import("next");
const app = next({ dev: true, hostname: "127.0.0.1", port: puerto });
const manejar = app.getRequestHandler();
const fotos = join(tmpdir(), "dentibox-fotos");
await mkdir(fotos, { recursive: true });
const productos = JSON.parse(await readFile(new URL("./catalogo.json", import.meta.url), "utf8"));
const db = await baseLocal();
const admin = "aaaaaaaa-0000-0000-0000-000000000001";
await db.query("insert into auth.users values ($1,'demo@example.test')",[admin]);
await db.query("update profiles set is_admin=true where id=$1",[admin]);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
await db.exec("update ajustes set bodega_lat=4.635,bodega_lng=-74.075,bodega_direccion='Bodega de prueba, Bogotá'");
for (const [i,p] of productos.entries()) {
  const id = "10000000-0000-0000-0000-" + String(i+1).padStart(12,"0");
  p.id = id;
  await db.query(`insert into productos (id,nombre,marca,presentacion,categoria,precio,stock,stock_minimo,imagen_url)
    values ($1,$2,$3,$4,$5,$6,$7,3,$8)`,
    [id,p.nombre,p.marca,p.presentacion,p.categoria,p.precio,p.stock,"/demostracion/foto/"+i]);
  if (p.oferta) await db.query(`insert into promociones(producto_id,tipo,precio_promocional,fecha_inicio,fecha_fin)
    values ($1,'semana',$2,current_date-1,current_date+6)`,[id,p.oferta]);
}
for (const [i,nombre] of ["Consultorio Parque Central","Clínica del Norte","Consultorio El Lago","Consultorio Santa Clara"].entries()) {
  const c = await db.query("insert into clientes(nombre,direccion,lat,lng) values ($1,$2,$3,$4) returning id",
    [nombre,["Calle 50 # 12-10","Calle 93 # 15-20","Calle 78 # 13-52","Calle 63 # 10-25"][i],[4.637,4.676,4.663,4.649][i],[-74.064,-74.052,-74.06,-74.061][i]]);
  const items = [i,i+6].map(n=>({producto_id:productos[n].id,cantidad:1}));
  const {rows:[pedido]} = await db.query("select * from crear_pedido_admin($1,$2::jsonb)",[c.rows[0].id,JSON.stringify(items)]);
  if (i<3) await db.query("update pedidos set estado='alistado' where id=$1",[pedido.id]);
}
async function foto(indice,res) {
  const url = productos[indice]?.foto;
  if (!url) {res.writeHead(404).end(); return;}
  const archivo = join(fotos,basename(url));
  let imagen;
  try { imagen = await readFile(archivo); }
  catch {
    const r = await fetch(url, {signal:AbortSignal.timeout(12000)});
    if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) throw new Error("Foto no disponible");
    imagen = Buffer.from(await r.arrayBuffer());
    await writeFile(archivo,imagen);
  }
  const tipo = url.endsWith(".png") ? "png" : url.endsWith(".webp") ? "webp" : "jpeg";
  res.writeHead(200,{"Content-Type":"image/"+tipo,"Cache-Control":"private,max-age=86400"}).end(imagen);
}
await app.prepare();
const server = createServer(async (req,res)=>{
  if (!hosts.includes(req.headers.host)) return res.writeHead(403).end();
  const {pathname,searchParams} = new URL(req.url,origen);
  try {
    if (pathname.startsWith("/demostracion/")) {
      if (req.headers.origin && !hosts.some(h=>req.headers.origin==="http://"+h)) return res.writeHead(403).end();
      if (/^\/demostracion\/foto\/\d+$/.test(pathname)) return await foto(Number(pathname.split("/").pop()),res);
      if (pathname.startsWith("/demostracion/rest/v1/")) {
        return await responder(db,req,res,pathname.slice("/demostracion/rest/v1/".length),searchParams);
      }
      return res.writeHead(404).end();
    }
    if (pathname.startsWith("/api/admin/")) return res.writeHead(403).end();
    return await manejar(req,res);
  } catch (e) {
    if (!res.headersSent) res.writeHead(400,{"Content-Type":"application/json"});
    res.end(JSON.stringify({message:e.message}));
  }
});
server.listen(puerto,"127.0.0.1",()=>console.log("DentiBox · Demostración local en http://localhost:3123"));
