# Pendientes

Nada de esto impide publicar: cada dato que falta tiene una salida provisional en el sitio.

## Esperando a la marca

| Dato | Qué muestra hoy el sitio | Dónde se cambia |
|---|---|---|
| **Precio del combo** | "Precio por WhatsApp". Entra al carrito como "Por confirmar" | `price` en `src/data/products.ts` |
| ¿El combo trae scoop? | "El scoop se vende aparte" | `src/pages/producto/[slug].astro` y la pregunta de la porción en `src/data/faq.ts` |
| Precios de 300 g ($38.000), 50 g ($9.500) y pack de 7 ($59.800) | Los del brief. La tienda anterior está caída y no se pudieron comparar | `src/data/products.ts` |
| Costos y tiempos de envío | "El envío se confirma por WhatsApp" | `shipping` en `src/config/site.ts` |
| Foto frontal de la bolsa de 300 g | Montaje de dos tomas de la misma bolsa; de cerca se nota la unión | `src/assets/img/recortes/familiar.webp` |
| Textos legales, razón social, NIT y correo | Estructura con aviso "en preparación", fuera de buscadores | `src/pages/legal/` y `legal` en `src/config/site.ts` |
| Alérgenos | La etiqueta no los declara y el sitio tampoco | Ficha de producto, junto a los ingredientes |
| TikTok | No se muestra | `tiktok` en `src/config/site.ts` |
| Autorización de imagen de quienes salen en Comunidad | Solo manos, producto y Aleja | `src/components/home/Comunidad.astro` |
| Forzar el candado en `thequinnco.co` | Abre con y sin `https` | **Settings → Pages → Enforce HTTPS** |

## Por validar

- **"Saludable" y "sin culpa".** Son las frases elegidas por la marca y están en la portada. El empaque lleva sello frontal, así que conviene mostrárselas a quien lleva el registro sanitario.
- **Transcripciones.** La del scoop se armó con los subtítulos del video. Está en `src/data/transcripts.ts`.
- **"Antojo que sabe a quinoa".** Salió de los textos del sitio, pero sigue impresa en la bolsa y se lee en las fotos.

## Decidido

- **Logo y etiqueta (2026-12-14):** el logo sale del SVG de la marca, con el color ajustado a cada fondo; el ícono de la pestaña es su Q. La tabla nutricional y los ingredientes son copia de la etiqueta v2, en `src/data/nutrition.ts`. La etiqueta dice "Rico en proteína" y "Fuente de fibra"; el sitio sigue con "Con proteína y fibra".

- **Invima:** la marca lo tiene. El sitio no lo menciona y usa la promesa completa: sin azúcar añadido, sin conservantes, con proteína y fibra.
  Queda a mano un modo `neutro`, sin declaraciones nutricionales: se cambia una palabra en `claims`, dentro de `src/config/site.ts`.
  Existe porque la [Resolución 810 de 2021](https://normograma.invima.gov.co/normograma/compilacion/docs/resolucion_minsaludps_0810_2021.htm), art. 16.3, limita esas declaraciones en productos con sello frontal, salvo las ya aprobadas por el Invima. Conviene que lo confirme quien lleva el registro sanitario.
- **WhatsApp:** +57 311 585 9482. **Instagram:** @thequinn_co. El número del sticker con QR y de la tarjeta impresa ya no se usa: ni ese QR ni ese número van en el sitio.
- **Carpeta de trabajo:** esta, dentro de OneDrive.
