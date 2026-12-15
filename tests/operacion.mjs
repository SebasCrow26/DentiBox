import { baseLocal } from "../scripts/demo/base.mjs";
import { readFileSync } from "node:fs";

const db = await baseLocal();
const leer = (f) => readFileSync(new URL("../sql/" + f, import.meta.url), "utf8");

let ok = 0, fallos = 0;
function check(nombre, cond, extra = "") {
  if (cond) { ok++; console.log("  ✓", nombre); } else { fallos++; console.log("  ✗", nombre, extra); }
}
async function esperaError(nombre, fn, patron) {
  try { await fn(); fallos++; console.log("  ✗", nombre, "(no dio error)"); }
  catch (e) { const bien = !patron || patron.test(e.message); bien ? ok++ : fallos++; console.log(bien ? "  ✓" : "  ✗", nombre, "→", e.message); }
}

// La migración debe admitir una segunda ejecución.
await db.exec(leer("04_operacion.sql"));

// Datos
await db.exec(`
  insert into productos (id, nombre, precio, stock, permite_encargo, stock_minimo) values
   ('00000000-0000-0000-0000-000000000001', 'Guantes nitrilo M', 25000, 10, true, 5),
   ('00000000-0000-0000-0000-000000000002', 'Anestesia lidocaína', 90000, 0, true, 0),
   ('00000000-0000-0000-0000-000000000003', 'Equipo especial', 500000, 0, false, 0);
  insert into auth.users values ('aaaaaaaa-0000-0000-0000-000000000001', 'admin@x.co'), ('bbbbbbbb-0000-0000-0000-000000000002', 'cliente@x.co');
  update profiles set is_admin = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
`);

const G = "00000000-0000-0000-0000-000000000001", A = "00000000-0000-0000-0000-000000000002", E = "00000000-0000-0000-0000-000000000003";
const stock = async (id) => (await db.query(`select stock from productos where id=$1`, [id])).rows[0].stock;
const como = async (rol, uid, sql, params) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try { return await db.query(sql, params); } finally { await db.exec("reset role;"); }
};

console.log("\nPedido sin cuenta (anon):");
const r1 = await como("anon", null,
  `select * from crear_pedido_invitado(p_nombre => 'Dra. Ana', p_telefono => '300 111 2233', p_direccion => 'Calle 1 # 2-3', p_items => $1::jsonb, p_metodo_pago => 'transferencia', p_lat => 4.6, p_lng => -74.1)`,
  [JSON.stringify([{ producto_id: G, cantidad: 3 }, { producto_id: A, cantidad: 2 }])]);
const p1 = r1.rows[0];
check("crea el pedido con total correcto", Number(p1.total) === 3 * 25000 + 2 * 90000, p1.total);
check("guarda forma de pago y dirección/ubicación en el pedido", p1.metodo_pago === "transferencia" && p1.direccion_entrega === "Calle 1 # 2-3" && p1.lat === 4.6);
check("descuenta guantes 10 → 7", (await stock(G)) === 7);
check("anestesia por encargo queda en 0 (no negativo)", (await stock(A)) === 0);

const r2 = await como("anon", null,
  `select * from crear_pedido_invitado(p_nombre => 'Otro nombre', p_telefono => '3001112233', p_direccion => 'Dirección distinta', p_items => $1::jsonb)`,
  [JSON.stringify([{ producto_id: G, cantidad: 1 }])]);
check("no mezcla la ubicación anterior con una dirección distinta", r2.rows[0].lat == null && r2.rows[0].lng == null);
check("no asigna efectivo a un pedido sin acuerdo de pago", r2.rows[0].metodo_pago === null);
const detalle = (await db.query("select producto_id, por_encargo from pedido_items where pedido_id=$1",[p1.id])).rows;
check("distingue existencias de encargos", detalle.find(i=>i.producto_id===G).por_encargo===0 && detalle.find(i=>i.producto_id===A).por_encargo===2);
const clientes = (await db.query(`select * from clientes`)).rows;
check("mismo celular reutiliza la ficha (1 cliente)", clientes.length === 1, clientes.length);
check("no sobrescribe nombre ni dirección del cliente", clientes[0].nombre === "Dra. Ana" && clientes[0].direccion === "Calle 1 # 2-3");
check("la dirección nueva queda en el pedido", r2.rows[0].direccion_entrega === "Dirección distinta");

await esperaError("producto sin encargo y sin existencias se rechaza", () => como("anon", null,
  `select * from crear_pedido_invitado('X', '3009998877', 'Cra 1', $1::jsonb)`, [JSON.stringify([{ producto_id: E, cantidad: 1 }])]), /No hay suficiente/);
await esperaError("sin celular se rechaza", () => como("anon", null,
  `select * from crear_pedido_invitado('X', '', 'Cra 1', $1::jsonb)`, [JSON.stringify([{ producto_id: G, cantidad: 1 }])]), /celular/);
await esperaError("anon no puede llamar la función interna", () => como("anon", null,
  `select * from _armar_pedido($1, '[]'::jsonb, 'online', 'efectivo', 'normal', null)`, [clientes[0].id]), /permission denied/);
await esperaError("anon no puede crear pedidos de admin", () => como("anon", null,
  `select * from crear_pedido_admin($1, $2::jsonb)`, [clientes[0].id, JSON.stringify([{ producto_id: G, cantidad: 1 }])]), /permission denied|administrador/);

console.log("\nCliente con cuenta:");
await como("authenticated", "bbbbbbbb-0000-0000-0000-000000000002",
  `insert into clientes (nombre, telefono, direccion, auth_user_id) values ('Dr. Luis', '3015550000', 'Av 68', 'bbbbbbbb-0000-0000-0000-000000000002')`);
const luis = (await db.query(`select id from clientes where nombre='Dr. Luis'`)).rows[0].id;
const r3 = await como("authenticated", "bbbbbbbb-0000-0000-0000-000000000002",
  `select * from crear_pedido(p_cliente_id => $1, p_items => $2::jsonb, p_metodo_pago => 'efectivo')`, [luis, JSON.stringify([{ producto_id: G, cantidad: 1 }])]);
check("crea pedido con su cuenta y copia su dirección", r3.rows[0].direccion_entrega === "Av 68");
await esperaError("no puede pedir a nombre de otro cliente", () => como("authenticated", "bbbbbbbb-0000-0000-0000-000000000002",
  `select * from crear_pedido($1, $2::jsonb)`, [clientes[0].id, JSON.stringify([{ producto_id: G, cantidad: 1 }])]), /No autorizado/);
await esperaError("cliente no puede cancelar pedidos", () => como("authenticated", "bbbbbbbb-0000-0000-0000-000000000002",
  `select * from cancelar_pedido($1)`, [p1.id]), /administrador/);
const vistos = await como("authenticated", "bbbbbbbb-0000-0000-0000-000000000002", `select id from pedidos`);
check("el cliente solo ve sus pedidos", vistos.rows.length === 1, vistos.rows.length);

console.log("\nAdmin:");
const ADM = "aaaaaaaa-0000-0000-0000-000000000001";
const antes = await stock(G);
const r4 = await como("authenticated", ADM, `select * from crear_pedido_admin(p_cliente_id => $1, p_items => $2::jsonb, p_prioridad => 'urgente')`, [luis, JSON.stringify([{ producto_id: G, cantidad: 2 }])]);
check("pedido manual: origen presencial y urgente", r4.rows[0].origen === "presencial" && r4.rows[0].prioridad === "urgente");
check("pedido manual descuenta stock", (await stock(G)) === antes - 2);
// Pedido p1: 3 guantes salieron de bodega, 2 anestesias fueron por encargo
const gAntes = await stock(G), aAntes = await stock(A);
await como("authenticated", ADM, `select * from cancelar_pedido($1)`, [p1.id]);
check("cancelar devuelve solo lo que salió de bodega (3 guantes)", (await stock(G)) === gAntes + 3, `${gAntes}→${await stock(G)}`);
check("cancelar no inventa anestesias que eran por encargo", (await stock(A)) === aAntes);
await esperaError("no se cancela dos veces", () => como("authenticated", ADM, `select * from cancelar_pedido($1)`, [p1.id]), /ya está/);
await como("authenticated", ADM, `select * from registrar_movimiento($1, 20, 'entrada', 'llegó')`, [A]);
check("entrada de mercancía suma existencias", (await stock(A)) === 20);
const upd = await como("authenticated", ADM, `update pedidos set pagado = true, ruta_orden = 1 where id = $1 returning id`, [r4.rows[0].id]);
check("admin marca cobrado y orden de ruta", upd.rows.length === 1);
await como("authenticated", ADM, `update ajustes set bodega_lat = 4.65, bodega_lng = -74.08 where id = 1`);
check("admin guarda ubicación de bodega", (await db.query(`select bodega_lat from ajustes`)).rows[0].bodega_lat === 4.65);
const ajAnon = await como("anon", null, `select * from ajustes`);
check("anon no ve ajustes", ajAnon.rows.length === 0);
const nc = await como("authenticated", ADM, `insert into clientes (nombre, direccion) values ('Nuevo WA', 'Cl 80') returning id`);
check("admin crea clientes (pedidos de WhatsApp)", nc.rows.length === 1);
const movs = (await db.query(`select tipo, cantidad from movimientos_inventario order by created_at`)).rows;
check("quedan registrados los movimientos", movs.some((m) => m.tipo === "devolucion") && movs.some((m) => m.tipo === "entrada"));

await como("authenticated", ADM, "select guardar_ruta($1::uuid[])", [[r3.rows[0].id, r2.rows[0].id]]);
const ruta = async () => (await db.query("select id from pedidos where ruta_orden is not null order by ruta_orden")).rows.map(p=>p.id);
check("reemplaza el orden de ruta completo", (await ruta()).join() === [r3.rows[0].id, r2.rows[0].id].join());
await esperaError("rechaza rutas con pedidos cancelados", () => como("authenticated", ADM, "select guardar_ruta($1::uuid[])",[[p1.id]]), /cambiaron/);
check("un fallo conserva la ruta anterior", (await ruta()).length === 2);
await como("authenticated", ADM, "select guardar_ruta('{}')");
check("borra la ruta", !(await ruta()).length);
await db.query("insert into promociones(producto_id,tipo,precio_promocional,fecha_inicio,fecha_fin) values ($1,'dia',19000,current_date-1,current_date+1)",[G]);
const pedir = items => como("anon", null, "select * from crear_pedido_invitado('Prueba','3000000000','Calle 45',$1::jsonb)", [JSON.stringify(items)]);
await esperaError("avisa si cambió el precio", () => pedir([{producto_id:G,cantidad:1,precio:25000}]), /precio/);
await esperaError("rechaza líneas duplicadas", () => pedir([{producto_id:G,cantidad:1},{producto_id:G,cantidad:1}]), /repetido/);
const promo = await pedir([{producto_id:G,cantidad:2,precio:19000}]);
check("precio vigente en el pedido",Number(promo.rows[0].total)===38000);
console.log(`\n${ok} bien, ${fallos} mal`);
await db.close();
process.exitCode = fallos ? 1 : 0;
