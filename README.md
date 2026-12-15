# DentiBox

Catálogo de insumos odontológicos para Bogotá con pedidos con o sin cuenta.
El consultorio envía su lista a cualquier hora. La entrega y el pago en
efectivo o transferencia se acuerdan por fuera de la página.

## Probar la tienda y el panel sin tocar los datos del cliente

Con las dependencias instaladas, abre **Abrir DentiBox.cmd** o ejecuta `npm run demo`. En [la tienda local](http://localhost:3123/) puedes hacer un pedido y verlo en [el panel](http://localhost:3123/admin). Deja la ventana del servidor abierta. Usa datos ficticios. Los 24 artículos, precios y pedidos son ejemplos y los cambios se pierden al cerrar el servidor. Las fotos de referencia de Dental 83 y Dental Supply Colombia se descargan solo para esta vista local.

Cierra la demostración antes de compilar o arrancar con `npm run dev`. Ambos usan la carpeta de compilación de Next.js. El modo normal se conecta a Supabase y restringe el panel a cuentas administradoras.

## Activar la nueva versión

Si el proyecto ya tiene el esquema y los perfiles anteriores, ejecuta
[sql/04_operacion.sql](sql/04_operacion.sql) en el editor de SQL de
Supabase antes de publicar. El script se puede repetir. Configura la vista
de precios, las funciones de pedidos, el inventario, los permisos y las rutas.
Luego ingresa como administrador, guarda la bodega en **Ajustes** y carga los
productos desde **Inventario**. El catálogo muestra solo productos activos. El pedido se envía directamente desde la tienda.

## 1. Configurar Supabase

1. Copia `.env.local.example` a `.env.local` y llena `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API).
2. Para una base nueva, ejecuta los siguientes archivos en el editor de SQL en el orden indicado.
   - `00_schema_base.sql` — las 7 tablas (clientes, productos, pedidos, pedido_items, facturas, promociones, solicitudes_producto) + RLS base. **Solo en un proyecto nuevo/vacío.**
   - `crear_pedido.sql` — checkout de un cliente con cuenta.
   - `crear_pedido_invitado.sql` — checkout sin cuenta (invitado).
   - `profiles_and_admin.sql` crea los perfiles y permisos de administración.
   - `04_operacion.sql` instala la operación diaria y reemplaza las funciones de pedidos anteriores.
3. Para dar acceso de admin a alguien más en el futuro: que se registre primero, luego `update public.profiles set is_admin = true where email = '...'`.

## 2. Configurar Cloudinary

Las fotos de producto se suben desde el panel admin con **firma del servidor** (más seguro que un preset sin firmar): el navegador pide una firma a `/api/admin/cloudinary-signature` (que revisa que seas admin) y sube directo a Cloudinary.

1. Dashboard de Cloudinary → copia Cloud name, API key y API secret.
2. Ponlos en `.env.local`: `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (este último **nunca** lleva el prefijo `NEXT_PUBLIC_`).

## 3. Correr en local

```bash
npm install       # usa --legacy-peer-deps automáticamente (ver .npmrc)
npm run dev
```

Abre `http://localhost:3000`. Para verificar los cambios ejecuta `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build`. Las pruebas usan PostgreSQL en memoria con PGlite y datos ficticios.

## 4. Desplegar en Cloudflare Pages

El dominio ya configurado es `dentibox.pages.dev`.

**Variables de entorno**: `.env.local` solo aplica en tu máquina — Cloudflare
Pages necesita las suyas propias. En el dashboard de Cloudflare Pages → tu
proyecto → Settings → Environment variables, agrega las mismas 6 variables
de `.env.local.example` (con los valores reales), tanto en Production como
en Preview. Sin esto, el sitio desplegado no podrá hablar con Supabase ni
Cloudinary aunque local sí funcione.

```bash
npm run pages:build      # compila con @cloudflare/next-on-pages
npm run pages:preview    # sirve ese build localmente con wrangler
```

Nota: `@cloudflare/next-on-pages` es poco confiable corriendo en Windows directo
(su propio CLI lo advierte) — si falla localmente con `spawn npx ENOENT`, no es
un problema del código: usa WSL, o simplemente conecta el repo a Cloudflare
Pages desde su dashboard y deja que el build corra allá (Linux), que es como
se despliega en la práctica.

## Pedidos y entregas

- En `/` se buscan productos por nombre, marca o presentación. En `/pedido`
  se revisan los precios vigentes, el nombre, el celular y la dirección. La
  ubicación es opcional. En `/cuenta` se consultan y repiten pedidos.
- El pedido se registra en Supabase mediante `crear_pedido` o
  `crear_pedido_invitado`. Se descuenta solo la cantidad disponible. La ficha
  del pedido muestra las unidades por encargo. Cancelar repone lo descontado.
- El aviso de pedido nuevo requiere el panel abierto y la publicación de
  `pedidos` en Supabase Realtime. El consultorio recibe la confirmación en la misma página.
- En `/admin` se registran también pedidos que llegan por chat, se marca lo
  alistado y se separa la entrega del cobro. La remisión se imprime o se guarda
  en PDF desde el navegador. La factura electrónica se gestiona aparte.
- En `/admin/ruta` se seleccionan pedidos y se comprueba cada ubicación.
  Se puede partir de la bodega o del GPS y volver al punto de salida. La ruta
  atiende primero a los urgentes. Se optimiza el tiempo o los kilómetros
  de los trayectos disponibles entre paradas. El orden se guarda en la base.
- El cálculo es exacto para la matriz recibida con hasta 15 paradas en cada
  grupo de prioridad. En grupos mayores usa una aproximación. No considera
  tráfico en vivo, tiempos de atención ni consumo del vehículo. Si falla OSRM,
  el panel avisa y usa distancias en línea recta ajustadas.
- La búsqueda manual de una dirección usa Nominatim, el mapa usa OpenStreetMap
  y el cálculo de recorridos envía coordenadas a OSRM. Google Maps y Waze
  se abren a petición del administrador.
