# The Quinn Co

Sitio de venta del cereal. Estático, sin servidor: el pedido se arma en la página y se envía por WhatsApp.

## Correrlo

Necesitas Node 22.23.4 o más reciente.

```bash
npm install
npm run dev        # http://localhost:4321
```

Antes de publicar un cambio:

```bash
npm run verify     # tipos, estilo, construcción, enlaces y pesos
npm test           # compra completa y accesibilidad, en teléfono y escritorio
```

## Cambiar precios y productos

Abre `src/data/products.ts`. Los precios van en pesos, sin puntos: `price: 38_000`.

- **Un producto sin precio:** con `price: null` entra al carrito como "Por confirmar". Al ponerle el número, el carrito lo suma y, en un combo, aparece el ahorro.
- El ahorro y las porciones se calculan solos.
- Las tarifas y los tiempos de envío van aparte, en `src/data/shipping.ts`.
- Después de cambiar cualquiera de los dos archivos, corre `npm run sync:products` y sube a `main` la migración que crea: sin ella, la publicación se detiene. Con Supabase, córrela además en la base, como las demás (paso 3 de [la guía](docs/04-supabase-y-bold.md)): la base cobra con esos precios y esas tarifas, no con los del navegador.

## Cambiar textos y datos

| Qué                           | Dónde                                                   |
| ----------------------------- | ------------------------------------------------------- |
| WhatsApp, Instagram, promesas | `src/config/site.ts`                                    |
| Tarifas y tiempos de envío    | `src/data/shipping.ts`, y luego `npm run sync:products` |
| Preguntas frecuentes          | `src/data/faq.ts`                                       |
| Textos de la portada          | `src/components/home/`, un archivo por sección          |
| Textos legales                | `src/pages/legal/`                                      |
| Logo                          | `src/components/Wordmark.astro` y `public/favicon.svg`  |

## Cambiar fotos y videos

Los originales viven en `_raw/`, que no se sube al repositorio.

1. Deja la foto nueva en `_raw/`.
2. Cambia su `src` en `scripts/media/manifest.mjs`.
3. Corre `npm run media`.

Los videos necesitan [ffmpeg](https://ffmpeg.org) en el equipo, o su ruta en la variable `FFMPEG_PATH`.

`recortes/familiar.webp` es la excepción: se hizo a mano y se reemplaza directamente por un recorte con fondo transparente.

## Publicar

Cada cambio en `main` se revisa, se prueba y se publica solo en **https://thequinnco.co**. Si una prueba falla, no se publica. El avance se ve en la pestaña **Actions**.

El dominio necesita dos cosas, una sola vez:

1. En **Settings → Pages**: Source en **GitHub Actions**, y `thequinnco.co` en **Custom domain**.
2. En el DNS del dominio (Hostinger), en lugar de los registros que trae de fábrica para `@` y `www`:

   | Tipo  | Nombre | Valor                 |
   | ----- | ------ | --------------------- |
   | A     | `@`    | `185.199.108.153`     |
   | A     | `@`    | `185.199.109.153`     |
   | A     | `@`    | `185.199.110.153`     |
   | A     | `@`    | `185.199.111.153`     |
   | CNAME | `www`  | `goatdev00.github.io` |

Cuando GitHub muestre el dominio verificado, marca **Enforce HTTPS**.

Para usar otro dominio, crea la variable `SITE_URL` en **Settings → Secrets and variables → Actions → Variables**. Si el sitio queda en una subruta, crea también `BASE_PATH`.

Para publicarlo en otro servicio, construye con `SITE_URL=https://tu-dominio npm run build` y sube `dist/`.

## Base de datos, pago en línea y eventos (opcional)

Sin esto el sitio vende igual por WhatsApp. Con Supabase, cada pedido queda además en una base, aparece el formulario de suscripción y los eventos se suben en `/admin/`. Con Bold, el pedido ofrece pagar en línea con tarjeta, PSE o Nequi.

La puesta en marcha, paso a paso, está en [docs/04-supabase-y-bold.md](docs/04-supabase-y-bold.md). En las variables de Actions van `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` y, cuando Bold ya esté probado, `PUBLIC_PAGOS_BOLD` = `1`. Sin esta última, el pago en línea no aparece.

Usa solo la clave **publishable**. La secreta nunca va en el repositorio, en las variables `PUBLIC_` ni en el sitio. Los pedidos se leen desde el panel de Supabase.

## Más información

- [Pendientes de la marca](docs/PENDIENTES.md)
- [Supabase, Bold y eventos: puesta en marcha](docs/04-supabase-y-bold.md)
- [Auditoría del material](docs/00-auditoria.md), [dirección de diseño](docs/01-diseno.md) y [plan técnico](docs/02-tecnico.md)
- [Informe de construcción](docs/03-informe.md)
