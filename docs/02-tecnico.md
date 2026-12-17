# 02 · Plan técnico

> **Plan de la Fase 0.** Lo que cambió al construir:
>
> - **JavaScript inicial de la portada:** 77 KB con gzip, de 130. La física (27 KB) carga después.
> - **Flip no se usa.** Dos cálculos propios hacen lo mismo con menos peso.
> - **Lenis solo corre con mouse o trackpad.** En el teléfono manda el scroll nativo.
> - **Sin SplitText.** Al partir un titular volvía a calcular los renglones y las palabras se acomodaban a la vista. `src/motion/split.ts` lee los renglones que ya están en pantalla y los deja fijos.
> - **Fluidez:** las fotos se decodifican antes de entrar, los videos arrancan cuando el scroll descansa y un cuadro lento no hace brincar a Lenis. Nada de sombras gigantes ni `blur` en piezas que se mueven.
> - **Capas de CSS:** el orden se declara primero en `Base.astro`. Sin eso, en la página del pedido el reset le ganaba al botón del carrito.
> - **Código repetido en `create_order`:** la base lo rechaza y la venta sigue por WhatsApp.
> - **Carpeta:** el proyecto se queda en OneDrive, por decisión de la marca.

## Versiones

Consultadas en npm el 14 de diciembre de 2026.

| Paquete | Versión | Nota |
|---|---|---|
| astro | 7.5.1 | Pide Node ≥ 22.23.4. En este equipo hay 24.19.0 |
| **typescript** | **6.0.3** | **No la 7.0.2, que es la "latest":** `@astrojs/check` 0.9.12 acepta `^5 \|\| ^6` y `typescript-eslint` 8.75 pide `<6.1.0` |
| @astrojs/preact · preact | 6.1.7 · 11.3.0 | Solo la isla del carrito |
| @astrojs/sitemap · @astrojs/check | 3.7.8 · 0.9.12 | |
| gsap | 3.15.1 | Gratis también para uso comercial, con ScrollTrigger, SplitText y Flip |
| lenis | 1.3.30 | Respeta `prefers-reduced-motion` por defecto |
| matter-js | 0.20.0 | Import dinámico |
| nanostores · persistent · preact | 1.5.5 · 1.3.5 · 1.1.1 | |
| sharp | 0.35.6 | |
| eslint · eslint-plugin-astro | 10.17.0 · 3.2.3 | |
| prettier · prettier-plugin-astro | 3.10.3 · 1.1.2 | |
| @playwright/test · lighthouse | 1.66.0 · 13.8.0 | |
| @supabase/supabase-js | 2.120.0 | **No se instala.** Dos llamadas `fetch` a la API REST bastan |

Detalles de Astro 7 que afectan el proyecto:

- El compilador ya no corrige HTML inválido: las etiquetas sin cerrar rompen el build.
- `compressHTML` usa reglas de JSX: dos elementos en línea separados por un salto quedan pegados. Hay que poner `{" "}`.
- El CSS se minifica con Lightning CSS y puede perder prefijos. Se fija `vite.build.cssTarget` por el navegador interno de Instagram en iOS.

## Estructura

```
├─ .github/workflows/deploy.yml
├─ _raw/                      originales, ignorada
├─ docs/
├─ content/copy-actual.md     opcional, con prioridad
├─ public/media/              videos finales
├─ scripts/
│  ├─ media/                  manifiesto, imágenes, video
│  ├─ check-links.mjs         recorre dist/ bajo BASE_PATH
│  ├─ check-budgets.mjs       pesos de dist/, imágenes y JS
│  └─ sync-products.mjs       products.ts → SQL
├─ src/
│  ├─ assets/{img,fonts}/
│  ├─ config/site.ts          datos del negocio y claims
│  ├─ data/{products,faq}.ts
│  ├─ lib/                    url, money, cart, order, checkout/, analytics
│  ├─ motion/                 hero, casa-contigo, scoop, micro
│  ├─ components/ layouts/ styles/
│  └─ pages/
│     ├─ index · checkout · gracias · 404
│     ├─ producto/[slug]
│     └─ legal/{privacidad,terminos,envios}
├─ supabase/migrations/
└─ tests/
```

## Rutas y `base`

- `SITE_URL` y `BASE_PATH` llegan por entorno. Sin `BASE_PATH`, la base es `/`.
- `trailingSlash: 'always'` y `build.format: 'directory'`, que es como GitHub Pages sirve las carpetas.
- Todo enlace pasa por `url('producto/combo')`, en `src/lib/url.ts`. Una regla de ESLint marca los `href="/…"` escritos a mano.
- `check-links.mjs` sirve `dist/` bajo la subruta y falla si un enlace, imagen, fuente o video da 404.

## Presupuesto de JavaScript

Medido con esbuild, minificado y con gzip:

| Parte | Peso | Cuándo carga |
|---|---|---|
| GSAP + ScrollTrigger + SplitText + Flip | 57,5 KB | Inicial, con `defer` |
| Lenis | 6,3 KB | Inicial, con mouse o trackpad |
| Preact + nanostores | 7,3 KB | Inicial |
| **Subtotal de librerías, en un solo paquete** | **70,3 KB** | |
| Código propio, estimado | 20–25 KB | |
| **Total inicial** | **~95 KB de 130** | |
| Matter.js | 26,8 KB | Diferido, después del primer render |

## Imágenes y video

- Un manifiesto (`scripts/media/manifest.mjs`) dice qué archivo se usa, con qué nombre y con qué texto alternativo.
- Imágenes a 480, 768, 1080, 1600 y 2000 px, en AVIF y WebP, con `<Picture>` de Astro.
- Las dos piezas del hero pesan **49 KB y 34 KB** en AVIF, medidas: menos de la mitad del límite de 180 KB.
- La mostaza de la página y la de los recortes no tienen que coincidir tras comprimir, porque los recortes llevan transparencia.
- Video a 720×1280, H.264, `+faststart`, con póster. Loops sin pista de audio.

| Video | Duración | Límite |
|---|---|---|
| mini-loop | 8 s | 2,5 MB |
| combo | 29 s | 8 MB |
| scoop | 22 s | 8 MB |

Ninguno carga al entrar: los loops esperan a estar cerca de la pantalla y los que tienen voz, al clic.

## Movimiento

- Una sola entrada, `src/motion/index.ts`. Con `gsap.matchMedia()` decide qué montar según ancho y puntero. Las animaciones van siempre, también con movimiento reducido: lo pidió la marca.
- Lenis corre dentro del ticker de GSAP, según su guía oficial.
- Los titulares se parten con `src/motion/split.ts`, justo antes de entrar, y al terminar vuelven a ser texto corrido.
- Una clase `js` en `<html>` habilita los estados iniciales ocultos. Sin JS, todo se ve.
- Transiciones entre páginas con `@view-transition { navigation: auto }`: Chrome y Edge desde la 126, Safari desde la 18.2. Donde no exista, la navegación es normal.

## Venta

**Catálogo.** Una sola fuente, `src/data/products.ts`. Con los precios del brief:

| | Suelto | Pack | Ahorro calculado |
|---|---|---|---|
| Pack 7 días | 7 × $9.500 = $66.500 | $59.800 | $6.700 (10 %) |
| Combo | $38.000 + $9.500 = $47.500 | Pendiente | – |

El ahorro se calcula. Si algún día da cero o negativo, la etiqueta no sale.

**Qué hace "Pedir el combo":**

| WhatsApp | Precio del combo | Acción |
|---|---|---|
| Pendiente | – | Muestra "Pedidos próximamente" |
| Listo | Pendiente | Lo pone en el carrito con "Por confirmar" y abre el carrito |
| Listo | Listo | Lo pone en el carrito con su precio y abre el carrito |

Ningún botón de compra sale directo a WhatsApp: siempre carrito, datos y después el chat. "Pedir" abre el carrito; "Agregar al carrito" suma y deja seguir mirando. Con un precio por confirmar, el total dice "Total parcial" y el mensaje lo avisa. Con `externo` o `pasarela`, un producto sin precio no se puede pedir.

**Carrito.** Guarda solo SKU y cantidad, nunca precios: un precio viejo no sobrevive en el navegador de nadie. Se lee con validación, y un SKU que ya no existe se descarta.

**Pedido.**

1. El formulario valida y genera el código `TQC-XXXXXX`, sin caracteres que se confundan (0/O, 1/I).
2. Si hay Supabase, intenta registrar el pedido con ese código durante máximo 1,5 s. Si falla o tarda, sigue igual.
3. Navega a `/gracias/`, que muestra el resumen y un enlace real a `wa.me`, y lo abre solo una vez.

El paso 3 evita el fallo típico del navegador interno de Instagram, que bloquea ventanas abiertas después de una espera. Si no se abre, el botón está ahí.

```
Hola, quiero hacer este pedido:
Código: TQC-7K4M9X

1 × Pack familiar (300 g) — $38.000
2 × Baby pack (50 g) — $19.000

Total: $57.000
Envío: por confirmar

Nombre: …
Celular: …
Ciudad: …
Dirección: …
Notas: …
```

Los datos personales no se guardan en `localStorage`. El resumen vive en `sessionStorage` y se borra al cerrar la pestaña.

**`CheckoutProvider`** tiene tres modos:

- `whatsapp`: el que se construye.
- `externo`: queda implementado, pero hoy la tienda de destino está caída.
- `pasarela`: solo la interfaz, hasta que elijas proveedor.

El pago en línea con Bold no es otro modo: es un medio de pago más del pedido, junto a WhatsApp. Se muestra con Supabase y `PUBLIC_PAGOS_BOLD=1`. Está en `src/lib/checkout/methods.ts` y `bold.ts`.

## Supabase (opcional, Fase 5)

- Sin variables, el código no hace ninguna llamada.
- `products`, `orders` y `subscribers` con RLS, sin políticas de lectura para `anon`.
- `create_order` es `security definer` con `search_path` vacío: valida SKU y cantidades (1 a 20), recalcula con los precios de la base y devuelve solo el código. Si un producto tiene el precio por confirmar, el pedido se guarda con total nulo. Repetir un código no duplica el pedido.
- `subscribers` exige consentimiento y fecha. Honeypot en el formulario y restricciones de formato en la base.
- Después llegaron los envíos, el pago con Bold y los eventos. `create_order` también toma el envío de `shipping_zones`. La Edge Function `bold-checkout` pide el valor a la base (`start_bold_payment`) y lo firma con la llave secreta de Bold; `bold-webhook` anota cada aviso de Bold (`record_bold_event`, tabla `payment_events`). Los eventos van en `events` y sus fotos en el bucket `eventos`; solo los cambia quien está en `private.admins`.
- Puesta en marcha, secretos de Bold y estados del pago: `docs/04-supabase-y-bold.md`.

## Pruebas

| Qué | Cómo | Cuándo |
|---|---|---|
| Tipos, lint, formato | `astro check`, ESLint, Prettier | Cada push |
| Enlaces bajo subruta | `check-links.mjs` con `BASE_PATH=/demo` | Cada push |
| Presupuestos | `check-budgets.mjs` | Cada push |
| Compra completa | Playwright: agregar, cambiar, pagar, leer el enlace de WhatsApp | Cada push |
| Sin Supabase y con Supabase caído | Playwright con la red simulada | Fase 5 |
| Capturas 390×844 y 1440×900 | Playwright | Fin de cada fase |
| Lighthouse móvil | Contra el build local | Fases 2, 3, 4 y 6 |

## Deploy

Según la guía vigente de Astro: `actions/checkout@v7`, `withastro/action@v6` y `actions/deploy-pages@v5`.

Pasos manuales, una sola vez:

1. **Settings → Pages → Source:** GitHub Actions.
2. **Settings → Secrets and variables → Actions → Variables:** `SITE_URL` y `BASE_PATH`. Si hay Supabase, `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY`; con el pago en línea, también `PUBLIC_PAGOS_BOLD` = `1`. Los pasos completos están en `docs/04-supabase-y-bold.md`.
3. **Con dominio propio:** registrarlo en Settings → Pages, apuntar el DNS, y listo: el flujo ya usa `https://thequinnco.co` sin `BASE_PATH`.

Además de cada cambio en `main`, el flujo publica solo una vez al día (`schedule` en `deploy.yml`): trae al HTML los eventos nuevos y mantiene despierto el proyecto gratuito de Supabase.

`thequinn.co`, el dominio de la tienda anterior en Shopify, no se toca.

## Riesgos

| Riesgo | Qué hago |
|---|---|
| **El proyecto está dentro de OneDrive.** Sincronizaría `node_modules` (decenas de miles de archivos) y 2,2 GB de `_raw/`, y puede bloquear archivos durante el build | Propongo trabajar en `C:\dev\thequinnco`. Pregunta 4 del mensaje |
| La física baja los fps en gama media | Se mide en Fase 3 con CPU reducida 4×. Si no llega a 60, menos piezas o composición fija |
| Instagram interno en iOS y `svh` | Alturas con `svh` y respaldo en `vh`; prueba en teléfono real antes de publicar |
| Un precio cambia y el video lo contradice | El video del scoop se corta antes del precio |
