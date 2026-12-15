# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

DentiBox: depósito digital de insumos odontológicos (catálogo, carrito, checkout con o sin cuenta, panel admin). Next.js 15 (App Router) + TypeScript + Tailwind 3 + Supabase + Cloudinary. El idioma del proyecto es español (código de dominio, UI, commits y docs).

## Comandos

- `npm install` — `.npmrc` ya aplica `--legacy-peer-deps`.
- `npm run dev` — servidor local en http://localhost:3000.
- `npm run build` / `npm run lint` (`next lint`).
- `npm run pages:build` / `pages:preview` — build para Cloudflare Pages con `@cloudflare/next-on-pages`. Falla en Windows nativo (`spawn npx ENOENT`); usar WSL o dejar que Cloudflare construya desde el repo.
- No hay tests configurados.

## Entorno

Copiar `.env.local.example` a `.env.local` (variables de Supabase, Cloudinary y `NEXT_PUBLIC_SITE_URL`). `CLOUDINARY_API_SECRET` nunca lleva prefijo `NEXT_PUBLIC_`. En Cloudflare Pages hay que cargar las mismas variables aparte (Production y Preview). `middleware.ts` no hace nada si faltan las variables de Supabase.

## Arquitectura

- **Rutas** (`app/`): `/` es el catálogo (inicio y catálogo fusionados); `catalogo/[id]` es el detalle de producto; además `contacto`, `cuenta`, `admin`, `auth/callback` (OAuth/Supabase) y `api/admin/cloudinary-signature`.
- **Supabase**: `lib/supabase/client.ts` (navegador) y `lib/supabase/server.ts` (servidor). `middleware.ts` refresca la sesión con `@supabase/ssr` en cada request. Las consultas por entidad viven en `lib/*.ts` (`productos`, `pedidos`, `clientes`, `profiles`, `promociones`, `categorias`), que reciben el `SupabaseClient` como argumento.
- **Sesión del cliente**: el hook `lib/useCliente.ts` combina la sesión de auth, la ficha en `clientes` y `profiles.is_admin`; úsalo en vez de consultar esas tablas a mano.
- **Checkout**: el pedido se crea siempre mediante RPC de Postgres (descuenta stock de forma atómica), nunca con inserts directos. Con sesión y perfil completo → `crear_pedido`; sin cuenta → `crear_pedido_invitado` (crea la ficha de cliente y el pedido en un paso). Después se abre WhatsApp con el link `wa.me` de `lib/whatsapp.ts`; no sustituye al guardado en Supabase. El estado del carrito está en `components/CartContext.tsx`.
- **Admin**: `app/admin/page.tsx` solo renderiza `components/admin/AdminClient.tsx` (pestañas de productos, pedidos, clientes y promociones). El acceso depende de `profiles.is_admin`, no de un correo fijo. La subida de fotos usa firma del servidor: `api/admin/cloudinary-signature` verifica `is_admin` antes de firmar y el navegador sube directo a Cloudinary (`lib/cloudinary.ts`, `lib/cloudinaryUpload.ts`). Las imágenes remotas permitidas en `next.config.mjs` son solo `res.cloudinary.com`.
- **SQL** (`sql/`): se pega a mano en el SQL Editor de Supabase; no hay migraciones automáticas. Orden en proyecto nuevo: `00_schema_base.sql` → `crear_pedido.sql` → `crear_pedido_invitado.sql` → `profiles_and_admin.sql` (este promueve a admin al dueño del proyecto). `testimonios.sql` es heredado: los testimonios ya se quitaron de la UI. Si cambias una RPC o tabla, actualiza el `.sql` correspondiente además del código TS.

## Notas

- `.claude/worktrees/` contiene un worktree viejo con la versión anterior en HTML/JS estático (`js/`, `css/`, `index.html`); no es código vivo, ignóralo al buscar.
- Para dar admin a otra persona: que se registre y luego `update public.profiles set is_admin = true where email = '...'`.
