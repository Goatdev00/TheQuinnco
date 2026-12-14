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

- **Darle precio al combo:** cambia `price: null` por el número. Con eso el carrito lo suma, aparece el ahorro y deja de decir "Por confirmar".
- El ahorro y las porciones se calculan solos.
- Si usas Supabase, corre también `npm run sync:products` y sube la migración que crea.

## Cambiar textos y datos

| Qué                                  | Dónde                                                  |
| ------------------------------------ | ------------------------------------------------------ |
| WhatsApp, Instagram, envío, promesas | `src/config/site.ts`                                   |
| Preguntas frecuentes                 | `src/data/faq.ts`                                      |
| Textos de la portada                 | `src/components/home/`, un archivo por sección         |
| Textos legales                       | `src/pages/legal/`                                     |
| Logo                                 | `src/components/Wordmark.astro` y `public/favicon.svg` |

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

## Guardar los pedidos en Supabase (opcional)

Sin esto el sitio funciona igual. Con esto, cada pedido queda además en una base y aparece el formulario de suscripción.

1. Crea un proyecto en Supabase y aplica los archivos de `supabase/migrations/`, en orden, en el editor SQL.
2. En las variables de Actions crea `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Publica de nuevo.

Usa solo la clave **publishable**. La secreta nunca va en el repositorio, en las variables `PUBLIC_` ni en el sitio. Los pedidos se leen desde el panel de Supabase.

## Cobrar en línea más adelante

`checkout` en `src/config/site.ts` acepta tres modos:

- `whatsapp`: el actual.
- `externo`: lleva a otra tienda.
- `pasarela`: el espacio para Wompi u otro proveedor. Falta construirlo, y la firma del pago debe vivir en una función del servidor.

## Más información

- [Pendientes de la marca](docs/PENDIENTES.md)
- [Auditoría del material](docs/00-auditoria.md), [dirección de diseño](docs/01-diseno.md) y [plan técnico](docs/02-tecnico.md)
- [Informe de construcción](docs/03-informe.md)
