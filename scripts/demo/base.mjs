import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";


const leer = (f) => readFileSync(new URL("../../sql/" + f, import.meta.url), "utf8");

export async function baseLocal() {
  const db = new PGlite();
// Simulación mínima de Supabase: esquema auth, roles y auth.uid()
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);

const base = leer("00_schema_base.sql")
  .replace("create extension if not exists pg_trgm;", "")
  .replace(/create index clientes_nombre_idx[^;]+;/, "");
await db.exec(base);
await db.exec(leer("crear_pedido.sql"));
await db.exec(leer("crear_pedido_invitado.sql"));
await db.exec(leer("profiles_and_admin.sql"));
await db.exec(leer("04_operacion.sql"));

// Permisos de tabla como en Supabase (los da la plataforma por defecto)
await db.exec(`grant select, insert, update, delete on all tables in schema public to anon, authenticated;`);
  return db;
}
