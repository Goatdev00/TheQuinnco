# Pendientes

Nada de esto impide publicar: cada dato que falta tiene una salida provisional en el sitio.

## Esperando a la marca

| Dato | Qué muestra hoy el sitio | Dónde se cambia |
|---|---|---|
| ¿El combo trae scoop? | "El scoop se vende aparte" | `src/pages/producto/[slug].astro` y la pregunta de la porción en `src/data/faq.ts` |
| Precios de 300 g ($38.000), 50 g ($9.500) y pack de 7 ($59.800) | Los del brief. La tienda anterior está caída y no se pudieron comparar | `src/data/products.ts` |
| Foto frontal de la bolsa de 300 g | Montaje de dos tomas de la misma bolsa; de cerca se nota la unión | `src/assets/img/recortes/familiar.webp` |
| Textos legales, razón social, NIT y correo | Estructura con aviso "en preparación", fuera de buscadores | `src/pages/legal/` y `legal` en `src/config/site.ts` |
| Texto legal definitivo de privacidad y términos con el pago en línea (Bold) y la base de datos (Supabase) | Hechos cortos que cambian según lo que esté encendido: qué recibe Bold, qué queda en la base, cómo queda en firme un pedido y con qué se paga. Lo demás dice "Pendiente" | `src/pages/legal/privacidad.astro` y `src/pages/legal/terminos.astro` |
| Alérgenos | La etiqueta no los declara y el sitio tampoco | Ficha de producto, junto a los ingredientes |
| TikTok | No se muestra | `tiktok` en `src/config/site.ts` |
| Forzar el candado en `thequinnco.co`. También protege la contraseña del panel de eventos | Abre con y sin `https`. `/admin/` pasa solo a `https` y sin él no pide la contraseña | **Settings → Pages → Enforce HTTPS** |
| **Supabase en producción** | Sin él, todo se pide por WhatsApp: no hay pago en línea, el portafolio muestra solo Besties y `/admin/` avisa que falta | Guía en `docs/04-supabase-y-bold.md`; variables `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY` en GitHub |
| **Llaves de Bold y webhook** | Pago en línea apagado | Secretos de las Edge Functions en Supabase; variable `PUBLIC_PAGOS_BOLD` = `1` en GitHub |
| Cuenta del admin de eventos | Nadie puede subir eventos | Supabase → Authentication, y `private.admins` (ver la guía) |
| Ciudad y fecha del encuentro Besties | La tarjeta sale sin lugar ni fecha, al final del portafolio | `src/data/events.ts` |
| Evento de Cali del sábado 19 de diciembre | Nada: el portafolio muestra solo eventos que ya pasaron | Después del evento: con Supabase, desde `/admin/`. Sin él, nombre, lugar, una frase y una foto sin asistentes reconocibles van a `src/data/events.ts` |
| Autorización de imagen en fotos de eventos | Solo manos, producto y Aleja. El panel pide fotos sin asistentes reconocibles | `src/data/events.ts` y `/admin/` |
| Envíos: qué pasa si algo llega mal, cambios y devoluciones | "En preparación" en la página de envíos | `src/pages/legal/envios.astro` |

## Por validar

- **Bold en modo de pruebas antes de activarlo.** Desde el computador, sin mostrarlo en el sitio (paso 11 de la guía). Tarjetas 4111 1111 1111 1111 (aprobada) y 4970 1100 0000 0062 (rechazada), y el banco de prueba de PSE. Revisar qué agrega Bold a la vuelta (`bold-tx-status`): solo "approved" está documentado. Después, un pago real pequeño con tarjeta de crédito en el sitio.
- **Ver los pagos.** Bold avisa cada venta en su panel. En Supabase, la tabla `orders` muestra `payment_status`: `no_aplica` (pedido por WhatsApp), `pendiente`, `pagado`, `rechazado` o `anulado`. Qué significa cada uno: «Día a día» en `docs/04-supabase-y-bold.md`. Un pedido en línea que sigue `pendiente` al día siguiente es un pago que no se terminó.

- **"Saludable" y "sin culpa".** Son las frases elegidas por la marca y están en la portada. El empaque lleva sello frontal, así que conviene mostrárselas a quien lleva el registro sanitario.
- **Transcripciones.** La del scoop se armó con los subtítulos del video. Está en `src/data/transcripts.ts`.
- **"Antojo que sabe a quinoa".** Salió de los textos del sitio, pero sigue impresa en la bolsa y se lee en las fotos.

## Decidido

- **Pedido de la marca del 2026-12-15:**
  - Combo a $46.000. Baby pack: "Ideal para llevar a todas partes".
  - Envíos a todo Colombia, los paga quien compra. Bogotá: $10.000, de 1 a 2 días hábiles. Medellín, Cali, Barranquilla, Cartagena, Bucaramanga, Pereira, Manizales y Cúcuta: $18.000, de 2 a 3 días hábiles. Otros municipios: se cotiza por WhatsApp. Tarifas en `src/data/shipping.ts`.
  - Pago en línea con Bold (tarjeta de crédito, tarjeta débito, PSE y Nequi) junto a "Pedir por WhatsApp".
  - Eventos: un portafolio de eventos donde ya estuvo la marca, que sube el admin en `/admin/`. La marca participa en eventos fitness y afines.
  - Texto corrido justificado. Para resaltar en un titular, color o mayúsculas, nunca otro tamaño.
  - Cereal de la portada: mitad racimos y mitad granos sueltos; los racimos, a la mitad del tamaño anterior.
  - Las preguntas nombran los endulzantes (alulosa y monk fruit). El pie ya no repite "Contiene edulcorantes"; la ficha sí lo dice.

- **Logo y etiqueta (2026-12-14):** el logo sale del SVG de la marca, con el color ajustado a cada fondo; el ícono de la pestaña es su Q. La tabla nutricional y los ingredientes son copia de la etiqueta v2, en `src/data/nutrition.ts`. La etiqueta dice "Rico en proteína" y "Fuente de fibra"; el sitio sigue con "Con proteína y fibra".

- **Invima:** la marca lo tiene. El sitio no lo menciona y usa la promesa completa: sin azúcar añadido, sin conservantes, con proteína y fibra.
  Queda a mano un modo `neutro`, sin declaraciones nutricionales: se cambia una palabra en `claims`, dentro de `src/config/site.ts`.
  Existe porque la [Resolución 810 de 2021](https://normograma.invima.gov.co/normograma/compilacion/docs/resolucion_minsaludps_0810_2021.htm), art. 16.3, limita esas declaraciones en productos con sello frontal, salvo las ya aprobadas por el Invima. Conviene que lo confirme quien lleva el registro sanitario.
- **WhatsApp:** +57 311 585 9482. **Instagram:** @thequinn_co. El número del sticker con QR y de la tarjeta impresa ya no se usa: ni ese QR ni ese número van en el sitio.
- **Carpeta de trabajo:** esta, dentro de OneDrive.
