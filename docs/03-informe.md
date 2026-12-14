# 03 · Informe de construcción

14 de diciembre de 2026

## Resultados

| Medida | Meta | Resultado |
|---|---|---|
| Lighthouse móvil: rendimiento | 90 | 99–100 |
| Accesibilidad, buenas prácticas | 95 | 100 |
| SEO | 95 | 100. Checkout da 63 porque lleva `noindex` a propósito |
| LCP | < 2,5 s | 1,4–2,1 s |
| CLS | < 0,05 | 0 |
| JavaScript inicial de la portada | 130 KB | 75 KB |
| Imagen principal | 180 KB | 52 KB |
| `dist/` completo | 80 MB | 35 MB |
| Archivo más pesado | 10 MB | 7,5 MB |
| Scroll con el procesador 4× más lento | 60 fps | 58–60 fps en la primera versión |
| Recorrer la portada en escritorio, navegador ya usado | Sin tirones | Ningún cuadro de más de 28 ms en tres recorridos |
| El mismo recorrido en un navegador recién instalado | — | Unos 0,5 s de tirones repartidos, la primera vez |

Medido en el build local, con Chrome y la velocidad de red simulada de Lighthouse. INP no se puede medir en laboratorio; el tiempo de bloqueo fue de 0 a 110 ms. Falta probar en teléfonos reales, sobre todo dentro de Instagram en iPhone.

## Pruebas

- **49 pruebas de navegador**, en 390×844 y 1440×900: compra completa hasta el enlace de WhatsApp, formulario con errores, carrito alterado, sitio sin JavaScript, palabras de los titulares quietas al entrar, accesibilidad WCAG 2.2 AA automática en todas las páginas y desborde horizontal.
- **Con Supabase simulado:** el pedido sale sin precios, y la venta sigue si la base está caída o no responde.
- **Base de datos:** las migraciones se corrieron en un Postgres en memoria con 28 casos. `anon` no lee ninguna tabla y los precios enviados se ignoran. No se ha probado en un proyecto real de Supabase.
- **Enlaces:** 363 internos sin errores, en la raíz y bajo una subruta.
- **Capturas revisadas:** teléfono, teléfono acostado, tableta y escritorio. La portada, también con movimiento reducido.

## Qué se usó de cada carpeta

| Carpeta | Uso |
|---|---|
| `FOTOGRAFIAS` | Hero, manifiesto, cereal, En casa y Contigo, historia, fichas, cierre y recortes |
| `PR_BOX_SCOOP` | Fichas del scoop y de 300 g, recorte del scoop |
| `EVENTO_BESTIES` | Seis fotos de Comunidad: producto, manos y Aleja |
| `VIDEOS COMBOS Y MINIS` | Mini en la ciudad, como loop. Combo completo, con transcripción |
| `VIDEOS PR BOX Y ROSARIOS` | Video 3 hasta el segundo 22, en la ficha del scoop |
| `VIDEOS BESTIES` | Recap, como loop de producto sin audio |
| `ROSARIOS`, `AUDIO`, videos 1 y 2 | No se usan |

Los 33 originales elegidos están en `_raw/` y pesan 558 MB. El detalle, archivo por archivo, está en la [auditoría](00-auditoria.md).

## Por saber

- `npm audit` marca 8 avisos moderados en herramientas de construcción. Ninguna llega al navegador.
- La bolsa de 300 g de la tienda es un montaje de dos tomas. De cerca se nota la unión, y se reemplaza con la foto nueva.
- Lo que falta de la marca está en [PENDIENTES](PENDIENTES.md).
