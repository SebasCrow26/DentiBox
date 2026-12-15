// Adaptador limitado a las consultas que usa la demostración con PostgreSQL en memoria.
const campos = {
  productos: "nombre marca presentacion precio activo categoria descripcion stock stock_minimo permite_encargo imagen_url registro_invima",
  clientes: "nombre telefono direccion consultorio localidad lat lng ubicacion_aprox",
  pedidos: "estado prioridad pagado pagado_at entregado_at ruta_orden lat lng",
  promociones: "producto_id tipo precio_promocional fecha_inicio fecha_fin activo",
  ajustes: "bodega_direccion bodega_lat bodega_lng updated_at",
};
const funciones = {
  crear_pedido_invitado: "p_nombre p_telefono p_direccion p_items p_consultorio p_localidad p_metodo_pago p_notas p_lat p_lng",
  crear_pedido_admin: "p_cliente_id p_items p_metodo_pago p_prioridad p_notas",
  cancelar_pedido: "p_pedido_id",
  registrar_movimiento: "p_producto_id p_cantidad p_tipo p_nota",
  guardar_ruta: "p_ids",
};
const consultas = {
  catalogo_vigente: "select * from catalogo_vigente order by id",
  productos: "select * from productos order by nombre",
  clientes: "select c.*,jsonb_build_array(jsonb_build_object('count',(select count(*) from pedidos p where p.cliente_id=c.id))) pedidos from clientes c order by nombre",
  pedidos: `select p.*,to_jsonb(c) clientes, (select jsonb_agg(to_jsonb(i)||jsonb_build_object('productos',to_jsonb(pr)))
    from pedido_items i join productos pr on pr.id=i.producto_id where i.pedido_id=p.id) pedido_items
    from pedidos p join clientes c on c.id=p.cliente_id order by p.created_at desc`,
  promociones: "select p.*,to_jsonb(pr) productos from promociones p join productos pr on pr.id=p.producto_id order by fecha_inicio desc",
  ajustes: "select * from ajustes",
};
async function guardar(db, tabla, fila, id) {
  const keys = campos[tabla].split(" ").filter(k=>Object.hasOwn(fila,k));
  if (!keys.length) throw new Error("Sin campos para guardar");
  const valores = keys.map(k=>fila[k]);
  const params = keys.map((_,i)=>"$"+(i+1));
  if (id) {
    const cambios = keys.map((k,i)=>k+"="+params[i]);
    return (await db.query(`update ${tabla} set ${cambios} where id=$${keys.length+1} returning *`,[...valores,id])).rows;
  }
  return (await db.query(`insert into ${tabla} (${keys}) values (${params}) returning *`,valores)).rows;
}
export async function responder(db,req,res,tabla,busqueda) {
  let raw = "";
  for await (const parte of req) {
    raw += parte;
    if (raw.length > 2000000) throw new Error("Archivo demasiado grande");
  }
  const cuerpo = raw ? JSON.parse(raw) : {};
  const id = busqueda.get("id")?.match(/^eq\.(.+)$/)?.[1];
  let datos;
  if (tabla.startsWith("rpc/") && req.method==="POST") {
    const nombre = tabla.slice(4);
    if (!Object.hasOwn(funciones,nombre)) throw new Error("Operación desconocida");
    const args = funciones[nombre].split(" ");
    const params = args.map((_,i)=>"$"+(i+1));
    const valores = args.map(k=>k==="p_items"?JSON.stringify(cuerpo[k]):cuerpo[k]??null);
    datos = (await db.query(`select * from ${nombre}(${params})`,valores)).rows[0];
  } else if (Object.hasOwn(consultas,tabla) && ["GET","HEAD"].includes(req.method)) {
    datos = (await db.query(consultas[tabla])).rows;
    for (const k of ["id","origen","activo","estado","cliente_id","pagado","created_at"]) {
      const valor = busqueda.get(k);
      if (!valor) continue;
      if (valor.startsWith("eq.")) datos=datos.filter(p=>String(p[k])===valor.slice(3));
      if (valor.startsWith("in.")) datos=datos.filter(p=>valor.slice(4,-1).split(",").includes(p[k]));
      if (valor.startsWith("gte.")) datos=datos.filter(p=>new Date(p[k])>=new Date(valor.slice(4)));
    }
    if (busqueda.get("order")==="stock.asc") datos.sort((a,b)=>a.stock-b.stock);
    if (busqueda.has("limit")) datos=datos.slice(0,Number(busqueda.get("limit")));
    res.setHeader("Content-Range","*/"+datos.length);
  } else if (Object.hasOwn(campos,tabla) && req.method==="PATCH" && id) {
    datos = await guardar(db,tabla,cuerpo,id);
  } else if (Object.hasOwn(campos,tabla) && req.method==="POST" && tabla!=="pedidos") {
    datos = [];
    for (const fila of Array.isArray(cuerpo)?cuerpo:[cuerpo]) {
      datos.push(...await guardar(db,tabla,fila,tabla==="ajustes"?1:null));
    }
  } else if (req.method==="DELETE" && id && ["clientes","promociones"].includes(tabla)) {
    await db.query(`delete from ${tabla} where id=$1`,[id]);
    datos=[];
  } else {
    throw new Error("Esta acción no está disponible en la demostración.");
  }
  if (Array.isArray(datos) && req.headers.accept?.includes("vnd.pgrst.object")) datos=datos[0]??null;
  res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});
  res.end(JSON.stringify(datos));
}
