# The Quinn Co · sitio de venta

Astro estático, multipágina, para cereal de quinoa colombiano. La meta es vender: se pide por WhatsApp.

## Comandos

`npm run dev` · `npm run verify` (tipos, lint, formato, build, enlaces y pesos) · `npm test` (Playwright sobre `dist/`, construir antes) · `npm run lighthouse` · `npm run media` · `npm run sync:products`

En Git Bash de Windows escribe `BASE_PATH=repo`, sin barra inicial: con ella, Bash la convierte en una ruta de Windows.

## Dónde está cada cosa

- `src/config/site.ts`: datos del negocio. `null` es pendiente y activa su alternativa.
- `src/data/products.ts`: catálogo y precios, única fuente. Al cambiarlo, `npm run sync:products`.
- `src/lib/url.ts`: todo enlace interno pasa por `url()`. ESLint marca las rutas a mano.
- `src/motion/`: `scenes.ts` agrupa lo que usa GSAP; `crunch.ts` (Matter.js) y `scoop.ts` cargan aparte.
- `scripts/media/manifest.mjs`: qué original de `_raw/` se usa. `_raw/` nunca se sube.
- `docs/PENDIENTES.md`: lo que falta de la marca.
- `Contenido/`: material que manda la marca (logo, etiqueta). Como `_raw/`, nunca se sube.

## Reglas de contenido

- Español de Colombia, tuteo, frases cortas. Nombres de acción iguales en todo el recorrido: "Agregar al carrito" → "Agregado al carrito".
- **El cereal es quinoa y sabe a chocolate.** No escribir "sabe a quinoa".
- **Ningún botón de compra va directo a WhatsApp.** Siempre carrito, datos y después el chat. Sin precio, el producto entra como "Por confirmar".
- La marca se escribe siempre **The Quinn Co**, nunca "Quinnco".
- **No mencionar Invima.** No afirmar sin gluten, vegano, orgánico, "alto en proteína" ni beneficios médicos. Ingredientes y cifras nutricionales salen solo de la etiqueta, copiada en `src/data/nutrition.ts`.
- "Sin azúcar añadido" va acompañado de "Contiene edulcorantes" en la ficha y en las preguntas.
- Eslogan: "¿Quién dijo que ser saludable tenía que ser aburrido?". Segunda frase: "El acto revolucionario de comer dulce sin culpa."
- No culpar a quien compra por lo que come. No inventar precios, ingredientes ni testimonios.
- No mostrar asistentes identificables del evento, QR de pago ni marcas de terceros.

## Reglas de diseño

- Blanco nunca sobre mostaza. Germen (`#986435`) solo en piezas dibujadas.
- Los titulares usan una sola letra, definida en `global.css` para `h1`–`h3` y `.titular`: ancho 94 %, peso 800, sin espacio negativo. Cada sección cambia solo el tamaño. La marca no quiere letras apretadas ni condensadas.
- Se anima solo `transform` y `opacity`. Nada puede cambiar de tamaño ni reacomodar texto mientras se hace scroll; los titulares se parten con `src/motion/split.ts`.
- El texto café no puede caer sobre las mangas café de las fotos.
- Todo se ve sin JavaScript. `.js` y `.mueve` en `<html>` habilitan los estados animados; `.mueve` falta con movimiento reducido.
- Se diseña primero a 390 × 664 px: es lo que queda visible en un iPhone con las barras del navegador. Nada depende del hover.
- Alturas de pantalla con `var(--svh)` o `var(--alto)`, nunca `vh`, `svh` ni `dvh` directos: en táctil quedan fijas y la página no salta cuando la barra del navegador aparece o se esconde.
- `compressHTML` sigue reglas de JSX: entre elementos en línea separados por un salto hace falta `{' '}`.

## Seguridad

- Sin servidor ni secretos. En el cliente solo puede ir la clave publishable de Supabase.
- El navegador nunca envía precios. `create_order` recalcula con los de la base. RLS activo y `anon` no lee nada.
- Sin Supabase el sitio funciona igual; con Supabase caído, la venta sigue.
