-- =====================================================================
-- 04_operacion.sql — operación diaria del depósito (rediseño 2026-12).
--
-- Agrega, SIN borrar datos:
--   · productos: marca, presentación, registro INVIMA, stock mínimo y
--     "se puede pedir por encargo" (vender aunque no haya existencias).
--   · clientes: consultorio, localidad, notas y ubicación (lat/lng) para
--     calcular rutas.
--   · pedidos: forma de pago (efectivo/transferencia, sin cobro en línea),
--     cobrado sí/no, prioridad, notas y orden dentro de la ruta.
--   · ajustes: ubicación de la bodega (punto de salida de la ruta).
--   · movimientos_inventario: entradas de mercancía y ajustes.
--   · Funciones (RPC): pedido web con y sin cuenta, pedido manual del
--     admin (los que llegan por WhatsApp), cancelar devolviendo stock,
--     entrada de mercancía.
--
-- Requisitos: haber corrido antes 00_schema_base.sql, crear_pedido.sql,
-- crear_pedido_invitado.sql y profiles_and_admin.sql.
-- Se puede correr más de una vez sin romper nada.
-- Pégalo en Supabase → SQL Editor → Run.
-- =====================================================================

-- ---------- helper: ¿el usuario actual es admin? ----------
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true);
$$;
grant execute on function public.es_admin() to anon, authenticated;

-- El rol solo lo administra el propietario de la base de datos.
drop policy if exists "profiles_update_own" on profiles;

-- ---------- columnas nuevas ----------
alter table productos add column if not exists marca text;
alter table productos add column if not exists presentacion text;
alter table productos add column if not exists registro_invima text;
alter table productos add column if not exists stock_minimo integer not null default 0;
alter table productos add column if not exists permite_encargo boolean not null default true;

alter table clientes add column if not exists consultorio text;
alter table clientes add column if not exists localidad text;
alter table clientes add column if not exists notas text;
alter table clientes add column if not exists lat double precision;
alter table clientes add column if not exists lng double precision;
alter table clientes add column if not exists ubicacion_aprox boolean not null default false;
create index if not exists clientes_telefono_idx on clientes (telefono);

alter table pedido_items add column if not exists por_encargo integer not null default 0;
alter table pedidos add column if not exists localidad_entrega text;
alter table pedidos add column if not exists metodo_pago text;
alter table pedidos alter column metodo_pago drop not null;
alter table pedidos alter column metodo_pago drop default;
alter table pedidos add column if not exists pagado boolean not null default false;
alter table pedidos add column if not exists pagado_at timestamptz;
alter table pedidos add column if not exists prioridad text not null default 'normal';
alter table pedidos add column if not exists notas text;
alter table pedidos add column if not exists ruta_orden integer;
-- Dirección y ubicación de ESTE pedido (copia de la del cliente al pedir).
alter table pedidos add column if not exists direccion_entrega text;
alter table pedidos add column if not exists lat double precision;
alter table pedidos add column if not exists lng double precision;

do $$ begin
  alter table pedidos add constraint pedidos_metodo_pago_chk check (metodo_pago in ('efectivo','transferencia'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table pedidos add constraint pedidos_prioridad_chk check (prioridad in ('normal','urgente'));
exception when duplicate_object then null; end $$;

-- Un único precio para catálogo, pedidos web y pedidos del administrador.
create or replace view public.catalogo_vigente with (security_invoker = true) as
  select p.*, least(p.precio, (
    select min(pr.precio_promocional) from promociones pr
    where pr.producto_id = p.id and pr.activo and pr.precio_promocional > 0
      and (now() at time zone 'America/Bogota')::date between pr.fecha_inicio and pr.fecha_fin
  )) as precio_vigente
  from productos p where p.activo;
grant select on public.catalogo_vigente to anon, authenticated;

-- ---------- ajustes (una sola fila) ----------
create table if not exists ajustes (
  id integer primary key default 1 check (id = 1),
  bodega_direccion text,
  bodega_lat double precision,
  bodega_lng double precision,
  updated_at timestamptz default now()
);
insert into ajustes (id) values (1) on conflict (id) do nothing;
alter table ajustes enable row level security;
drop policy if exists "ajustes_admin_all" on ajustes;
create policy "ajustes_admin_all" on ajustes
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- ---------- movimientos de inventario ----------
create table if not exists movimientos_inventario (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid references productos(id) on delete cascade not null,
  tipo text not null check (tipo in ('entrada','ajuste','venta','devolucion')),
  cantidad integer not null,
  nota text,
  pedido_id uuid references pedidos(id) on delete set null,
  created_at timestamptz default now()
);
alter table movimientos_inventario enable row level security;
drop policy if exists "movimientos_admin_select" on movimientos_inventario;
create policy "movimientos_admin_select" on movimientos_inventario
  for select to authenticated using (public.es_admin());

-- ---------- permisos de admin que faltaban ----------
drop policy if exists "admin_insert_clientes" on clientes;
create policy "admin_insert_clientes" on clientes
  for insert to authenticated with check (public.es_admin());

-- ---------- función interna: arma el pedido y descuenta stock ----------
-- No se expone: la usan las RPC de abajo después de validar quién llama.
create or replace function public._armar_pedido(
  p_cliente_id uuid,
  p_items jsonb,
  p_origen text,
  p_metodo_pago text,
  p_prioridad text,
  p_notas text,
  p_direccion text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cliente clientes%rowtype;
  v_pedido pedidos;
  v_item jsonb;
  v_producto productos%rowtype;
  v_cant integer;
  v_precios jsonb := '{}'::jsonb;
  v_total numeric(10,2) := 0;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido no tiene productos';
  end if;
  if coalesce(p_metodo_pago, 'efectivo') not in ('efectivo','transferencia') then
    raise exception 'Forma de pago no válida';
  end if;

  if (p_lat is null) <> (p_lng is null) or abs(p_lat) > 90 or abs(p_lng) > 180 then
    raise exception 'Ubicación no válida';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) item
             group by (item->>'producto_id')::uuid having count(*) > 1) then
    raise exception 'Producto repetido en el pedido';
  end if;

  -- 1) Bloquea y valida cada producto antes de escribir nada.
  for v_item in select value from jsonb_array_elements(p_items) order by (value->>'producto_id')::uuid loop
    v_cant := (v_item->>'cantidad')::integer;
    if v_cant is null or v_cant <= 0 then
      raise exception 'Cantidad no válida';
    end if;
    select * into v_producto from productos where id = (v_item->>'producto_id')::uuid for update;
    if not found or v_producto.activo is not true then
      raise exception 'Uno de los productos del pedido ya no está disponible';
    end if;
    select precio_vigente into v_producto.precio from catalogo_vigente where id = v_producto.id;
    v_precios := v_precios || jsonb_build_object(v_producto.id, v_producto.precio);
    if (v_item->>'precio')::numeric is distinct from v_producto.precio and v_item ? 'precio' then
      raise exception 'Cambió el precio de %. Vuelve a revisar tu pedido.', v_producto.nombre;
    end if;
    if v_producto.stock < v_cant and not v_producto.permite_encargo then
      raise exception 'No hay suficiente "%": quedan % unidades', v_producto.nombre, v_producto.stock;
    end if;
  end loop;

  select * into v_cliente from clientes where id = p_cliente_id;
  if not found then raise exception 'El cliente no existe'; end if;

  insert into pedidos (cliente_id, origen, metodo_pago, prioridad, notas, direccion_entrega, localidad_entrega, lat, lng)
    values (p_cliente_id, p_origen, p_metodo_pago,
            coalesce(nullif(p_prioridad, ''), 'normal'), nullif(trim(coalesce(p_notas, '')), ''),
            coalesce(nullif(trim(coalesce(p_direccion, '')), ''), v_cliente.direccion),
            case when p_direccion is null or trim(p_direccion) = v_cliente.direccion then v_cliente.localidad end,
            case when p_direccion is null then v_cliente.lat else p_lat end,
            case when p_direccion is null then v_cliente.lng else p_lng end)
    returning * into v_pedido;

  -- 2) Escribe ítems y descuenta lo que haya en bodega (lo demás queda por encargo).
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := (v_item->>'cantidad')::integer;
    select * into v_producto from productos where id = (v_item->>'producto_id')::uuid;

    v_producto.precio := (v_precios->>v_producto.id::text)::numeric;
    insert into pedido_items (pedido_id, producto_id, cantidad, precio_unitario, por_encargo)
      values (v_pedido.id, v_producto.id, v_cant, v_producto.precio, greatest(v_cant - v_producto.stock, 0));

    update productos set stock = greatest(stock - v_cant, 0) where id = v_producto.id;
    insert into movimientos_inventario (producto_id, tipo, cantidad, pedido_id)
      values (v_producto.id, 'venta', -least(v_cant, greatest(v_producto.stock, 0)), v_pedido.id);

    v_total := v_total + v_producto.precio * v_cant;
  end loop;

  update pedidos set total = v_total where id = v_pedido.id returning * into v_pedido;
  return v_pedido;
end;
$$;
revoke all on function public._armar_pedido(uuid, jsonb, text, text, text, text, text, double precision, double precision) from public, anon, authenticated;

-- ---------- pedido web: cliente con cuenta ----------
drop function if exists crear_pedido(uuid, jsonb);
create or replace function crear_pedido(
  p_cliente_id uuid,
  p_items jsonb,
  p_metodo_pago text default null,
  p_notas text default null,
  p_direccion text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns pedidos
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_cliente_id is distinct from (select id from clientes where auth_user_id = auth.uid()) then
    raise exception 'No autorizado para crear pedidos a nombre de este cliente';
  end if;
  return public._armar_pedido(p_cliente_id, p_items, 'online', p_metodo_pago, 'normal', p_notas, p_direccion, p_lat, p_lng);
end;
$$;
grant execute on function crear_pedido(uuid, jsonb, text, text, text, double precision, double precision) to authenticated;

-- ---------- pedido web: sin cuenta ----------
-- Si ya existe un cliente sin cuenta con el mismo celular, reutiliza su
-- ficha sin sobrescribir sus datos ni devolver su ubicación.
drop function if exists crear_pedido_invitado(text, text, text, jsonb);
create or replace function crear_pedido_invitado(
  p_nombre text,
  p_telefono text,
  p_direccion text,
  p_items jsonb,
  p_consultorio text default null,
  p_localidad text default null,
  p_metodo_pago text default null,
  p_notas text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cliente_id uuid;
  v_pedido pedidos;
  v_tel text := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
begin
  if p_nombre is null or trim(p_nombre) = '' then
    raise exception 'El nombre es obligatorio';
  end if;
  if length(v_tel) < 7 then
    raise exception 'El celular es obligatorio';
  end if;
  if p_direccion is null or trim(p_direccion) = '' then
    raise exception 'La dirección es obligatoria';
  end if;

  select id into v_cliente_id from clientes
    where auth_user_id is null and regexp_replace(coalesce(telefono, ''), '\D', '', 'g') = v_tel
    order by created_at desc limit 1;

  if v_cliente_id is null then
    insert into clientes (nombre, telefono, direccion, consultorio, localidad, lat, lng)
      values (trim(p_nombre), v_tel, trim(p_direccion), nullif(trim(coalesce(p_consultorio, '')), ''),
              nullif(trim(coalesce(p_localidad, '')), ''), p_lat, p_lng)
      returning id into v_cliente_id;
  end if;

  v_pedido := public._armar_pedido(v_cliente_id, p_items, 'online', p_metodo_pago, 'normal', p_notas,
                                    trim(p_direccion), p_lat, p_lng);
  update pedidos set localidad_entrega = nullif(trim(p_localidad), '')
    where id = v_pedido.id returning * into v_pedido;
  return v_pedido;
end;
$$;
grant execute on function crear_pedido_invitado(text, text, text, jsonb, text, text, text, text, double precision, double precision) to anon, authenticated;

-- ---------- pedido manual del admin (llegó por WhatsApp o en persona) ----------
create or replace function crear_pedido_admin(
  p_cliente_id uuid,
  p_items jsonb,
  p_metodo_pago text default null,
  p_prioridad text default 'normal',
  p_notas text default null
)
returns pedidos
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede crear pedidos manuales';
  end if;
  return public._armar_pedido(p_cliente_id, p_items, 'presencial', p_metodo_pago, p_prioridad, p_notas);
end;
$$;
grant execute on function crear_pedido_admin(uuid, jsonb, text, text, text) to authenticated;

-- ---------- cancelar pedido devolviendo el stock ----------
create or replace function cancelar_pedido(p_pedido_id uuid)
returns pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pedido pedidos;
  v_mov record;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede cancelar pedidos';
  end if;
  select * into v_pedido from pedidos where id = p_pedido_id for update;
  if not found then raise exception 'El pedido no existe'; end if;
  if v_pedido.estado in ('cancelado','entregado') then
    raise exception 'Este pedido ya está %', v_pedido.estado;
  end if;

  -- Devuelve solo lo que realmente salió de bodega (lo de encargo no).
  for v_mov in
    select producto_id, -sum(cantidad) as devolver
    from movimientos_inventario
    where pedido_id = p_pedido_id and tipo = 'venta'
    group by producto_id
  loop
    if v_mov.devolver > 0 then
      update productos set stock = stock + v_mov.devolver where id = v_mov.producto_id;
      insert into movimientos_inventario (producto_id, tipo, cantidad, pedido_id, nota)
        values (v_mov.producto_id, 'devolucion', v_mov.devolver, p_pedido_id, 'Pedido cancelado');
    end if;
  end loop;

  update pedidos set estado = 'cancelado', ruta_orden = null where id = p_pedido_id returning * into v_pedido;
  return v_pedido;
end;
$$;
grant execute on function cancelar_pedido(uuid) to authenticated;

-- ---------- entrada de mercancía / ajuste de inventario ----------
create or replace function registrar_movimiento(
  p_producto_id uuid,
  p_cantidad integer,
  p_tipo text default 'entrada',
  p_nota text default null
)
returns productos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_producto productos;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede mover inventario';
  end if;
  if p_tipo not in ('entrada','ajuste') then
    raise exception 'Tipo de movimiento no válido';
  end if;
  if p_cantidad is null or p_cantidad = 0 then
    raise exception 'La cantidad no puede ser cero';
  end if;
  if p_tipo = 'entrada' and p_cantidad < 0 then raise exception 'La entrada debe ser positiva'; end if;
  update productos set stock = stock + p_cantidad
    where id = p_producto_id returning * into v_producto;
  if not found then raise exception 'El producto no existe'; end if;
  if v_producto.stock < 0 then raise exception 'No hay suficientes existencias para este ajuste'; end if;
  insert into movimientos_inventario (producto_id, tipo, cantidad, nota)
    values (p_producto_id, p_tipo, p_cantidad, nullif(trim(coalesce(p_nota, '')), ''));
  return v_producto;
end;
$$;
grant execute on function registrar_movimiento(uuid, integer, text, text) to authenticated;

-- Una ruta activa por depósito. Reemplaza el orden anterior en una sola transacción.
create or replace function public.guardar_ruta(p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  actualizados integer;
begin
  if not public.es_admin() then raise exception 'Solo el administrador puede guardar rutas'; end if;
  perform 1 from ajustes where id = 1 for update;
  update pedidos set ruta_orden = null where ruta_orden is not null;
  update pedidos p set ruta_orden = r.pos
    from unnest(p_ids) with ordinality as r(id, pos)
    where p.id = r.id and p.estado in ('pendiente', 'alistado');
  get diagnostics actualizados = row_count;
  if actualizados <> cardinality(p_ids) then raise exception 'Los pedidos cambiaron. Actualiza la ruta.'; end if;
end $$;
revoke all on function public.guardar_ruta(uuid[]) from public, anon;
grant execute on function public.guardar_ruta(uuid[]) to authenticated;

-- ---------- avisos en tiempo real de pedidos nuevos (panel del admin) ----------
-- El panel escucha los INSERT de `pedidos`; RLS hace que solo el admin los reciba.
do $$ begin
  alter publication supabase_realtime add table pedidos;
exception when duplicate_object then null; when undefined_object then null; end $$;
