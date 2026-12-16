# 01 · Dirección de diseño

> **Plan de la Fase 0, con los cambios posteriores marcados aquí.** Si algo no coincide, manda el código.
>
> - **Titular:** "¿Quién dijo que ser saludable tenía que ser aburrido?", elegido por la marca. Lo que es el producto lo dice la línea de abajo: cereal de quinoa sabor a chocolate.
> - **Letra de los titulares:** un solo ancho (94 %), peso 800 y sin espacio negativo. Las letras apretadas y los anchos mezclados del plan se quitaron porque se veían amontonados.
> - **Entrada del titular:** "aburrido?" salta letra por letra, una vez. Ya no se anima el ancho de la letra.
> - **Manifiesto:** cierra con "El acto revolucionario de comer dulce sin culpa." El bowl lleva el botón "Pedir The Quinn Co", que baja a la tienda.
> - **Hero:** al bajar, cada mano sale por su lado y se lleva el cereal que tiene cerca. Al subir, vuelven.
> - **Cabecera:** al bajar solo queda el carrito; al subir vuelve completa, con el fondo de la sección.
> - **En casa / Contigo:** la bolsa se calcula con la posición de dos marcas sobre las fotos, sin el plugin Flip.
> - **Scoop:** el bowl empieza vacío y usa tres capas de una foto real, no los dibujos del hero.
> - **Manifiesto y otros textos:** los del sitio reemplazan a los del wireframe.

## La idea

**Dos manos, dos tamaños, un antojo.**

La portada no muestra un paquete en el centro: muestra el combo. Una mano entra por la izquierda con la bolsa que se queda en casa, otra entra por la derecha con la que va contigo, y el cereal cae entre las dos.

El anillo del germen, el anillito con cola que suelta la quinoa al abrirse, está en las fotos macro, en el patrón del empaque y en la Q del logo. En el sitio no se dibuja: la marca pidió quitarlo.

- En el hero cae mitad racimos y mitad granos sueltos, sin anillos. En el scoop caen solo racimos.
- La escena "Contigo" se abre con un círculo mostaza liso.
- El contador del carrito es un círculo lleno con el número.

## El hero construido

| Móvil, 390×844 | Escritorio, 1440×900 |
|---|---|
| ![Hero en móvil](img/hero-movil.webp) | ![Hero en escritorio](img/hero-escritorio.webp) |

## Revisión crítica: ¿serviría para cualquier granola?

El primer planteamiento, sí: bolsa al centro, titular grande y hojuelas cayendo. Esto cambió:

| Antes | Ahora | Por qué ya no es intercambiable |
|---|---|---|
| Una bolsa centrada | Dos manos con los dos tamaños | La portada es la oferta: casa + contigo |
| Migas genéricas | Racimos de quinoa | Solo este cereal tiene esa forma |
| Foto recortada sobre un color parecido | Página del mismo `#E9A739` que el fondo de estudio | Las manos salen del borde de la pantalla |
| Titular que describe el producto | Una pregunta en un solo tamaño, con "aburrido?" en mayúsculas y saltando | El chiste está en la palabra: dice aburrido y se mueve |
| El cereal tapaba el texto y el botón | Rebota en las bolsas y se apila abajo, siempre detrás del texto | Se probó en la maqueta: sin esa regla, el botón se perdía |

## Paleta

Medida sobre las fotos, no elegida de una carta.

| Nombre | Hex | De dónde sale | Uso |
|---|---|---|---|
| **Mostaza** | `#E9A739` | Fondo plano de `AMBOS-TAMAÑOS` | Color dominante: hero, scoop, cierre |
| **Cacao** | `#3D251C` | Sombra del cereal en el macro | Texto, botones, manifiesto |
| **Canela** | `#966859` | Fondo plano de las fotos café | "En casa" |
| **Vainilla** | `#ECECD4` | Camiseta de Aleja | Superficie clara: tienda, preguntas, checkout |
| **Germen** | `#986435` | Anillo de la quinoa en el macro | Solo piezas dibujadas, nunca texto. Hoy sin uso |
| **Sello** | `#2A272E` | Octágono del empaque | Solo el sello |

Contraste WCAG calculado:

| Texto / fondo | Ratio | Permitido |
|---|---|---|
| Cacao / Mostaza | 6,79 | Todo |
| Cacao / Vainilla y Vainilla / Cacao | 11,84 | Todo |
| Mostaza / Cacao | 6,79 | Todo |
| Blanco / Canela | 4,75 | Todo |
| Vainilla / Canela | 3,96 | Solo titulares |
| Blanco / Mostaza | 2,09 | **Nunca.** Solo existe dentro del empaque |

La paleta cae cerca del tic "crema, serif y terracota". Se evita así: manda el mostaza pleno, la superficie clara es un amarillo frío de camiseta y no crema, y no hay serif.

## Tipografía

| Rol | Familia | Peso del archivo | Por qué |
|---|---|---|---|
| Titulares | **Anybody** variable (ancho 50–150, peso 100–900) | 56 KB | Contraformas cuadradas y mucha masa: tiene mordida. Abierta y sin apretar se lee de lejos |
| Texto e interfaz | **Figtree** variable | 20 KB | Cercana y muy legible en tamaños pequeños, con cifras claras para precios |

Ambas con licencia SIL OFL, autoalojadas, subconjunto latino. Se compararon con Bricolage Grotesque, Unbounded, Fredoka y Roboto Flex sobre el mostaza real. Fredoka se acercaba al logo, pero volvía infantil todo el sitio.

| Token | Tamaño | Ancho / peso | Interlínea |
|---|---|---|---|
| `display` | 12,6 % del ancho de la columna del hero, igual en las cuatro líneas | 94 / 800 | 1,06 |
| `h2` | `clamp(2.375rem, 1.2rem + 5vw, 5.25rem)` | 94 / 800 | 1,02 |
| `h3` | `clamp(1.5rem, 1.2rem + 1.4vw, 2.25rem)` | 94 / 800 | 1,1 |
| `lead` | `clamp(1.125rem, 2.4vw, 1.5rem)` | Figtree 500 | 1,4 |
| `body` | `1.0625rem` | Figtree 400 | 1,55 |
| `small` | `0.9375rem` | Figtree 500 | 1,45 |

Líneas de máximo 62 caracteres. Nada por debajo de 15 px. Los títulos van en minúscula natural, sin rótulos encima.

- **Un solo tamaño por titular.** Para resaltar una parte se cambia el color o se pasa a mayúsculas, como el remate de la portada. Nunca el tamaño.
- **Texto justificado.** Los párrafos corridos van justificados, con guiones automáticos, a pedido de la marca (`p` en `global.css`). Quedan a la izquierda los titulares, las entradas (`.lead`), las etiquetas cortas, los precios, los formularios y lo que va en columnas angostas, como el aviso junto al sello o la transcripción de un video de hasta 25rem de ancho: ahí justificar abre huecos grandes entre palabras.

## Portada en móvil (390 px)

```
┌──────────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────────┐
│ The Quinn Co   (Carrito) │  │ CACAO                    │  │ CANELA                   │
│ Antojo                   │  │ Los cereales "fit"       │  │        ▒▒ bowl ▒▒        │
│ que sabe                 │  │ no saben a nada.         │  │ En casa                  │
│ a quinoa                 │  │ Las etiquetas no se      │  │ ┌──────────┐             │
│ ▓▓▓▓▓                    │  │ entienden.               │  │ │  300 g   │ desayunos,  │
│ ▓300g▓▓                  │  │                          │  │ │          │ yogur,      │
│  ▓▓▓▓▓       ▒▒▒▒        │  │ Nosotros hicimos otro.   │  │ └──────────┘ antojos     │
│            ▒50 g▒        │  │                          │  │ ── scroll ──             │
│ Una línea   ▒▒▒▒         │  │ Un antojo no debería     │  │ MOSTAZA                  │
│ [Pedir el combo]         │  │ convertirse en una deuda.│  │ Contigo   ┌────┐         │
│ ●◌●●●◌●●●●◌●●            │  │            — Aleja       │  │ bolso,    │50 g│         │
└──────────────────────────┘  └──────────────────────────┘  │ oficina   └────┘         │
  1 · Hero                      2 · Manifiesto              │ Se acaba, se rellena.    │
┌──────────────────────────┐  ┌──────────────────────────┐  │ [▶ Ver el combo, 29 s]   │
│▓▓▓ macro a sangre ▓▓▓▓▓▓▓│  │ VAINILLA                 │  └──────────────────────────┘
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│  │ Elige el tuyo            │    4 · En casa / Contigo
│ Cruje porque es quinoa.  │  │ ┌────────┐               │  ┌──────────────────────────┐
│                          │  │ │        │ ┌────┐        │  │ MOSTAZA                  │
│ Sin azúcar añadido       │  │ │ 300 g  │ │50 g│        │  │ 2 scoops                 │
│ Sin conservantes         │  │ │        │ │    │        │  │ Sin báscula,             │
│ Con proteína y fibra     │  │ └────────┘ └────┘        │  │ sin adivinar.            │
│                          │  │ Pack familiar   $38.000  │  │        ◯── scoop         │
│ ⬡ Contiene edulcorantes  │  │ [Agregar al carrito]     │  │     ╲▒▒▒▒▒▒╱  bowl       │
│   Te lo decimos de       │  │ Baby pack        $9.500  │  │ [Servir un scoop]        │
│   frente: de ahí viene   │  │ [Agregar al carrito]     │  │ 1 de 2                   │
│   el dulce.              │  │ ▯▯▯▯▯▯▯ Pack 7 · $59.800 │  │ Scoop medidor $4.000     │
└──────────────────────────┘  │ ▯▮ Combo        $46.000  │  │ [Agregar al carrito]     │
  3 · El cereal               │ [Agregar al carrito]     │  └──────────────────────────┘
                              └──────────────────────────┘    6 · Scoop
                                5 · Tienda
┌──────────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────────┐
│▓▓ Aleja, foto a sangre ▓▓│  │ CANELA                   │  │ VAINILLA                 │
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│  │ También vamos a eventos. │  │ Preguntas                │
│ Empezó con un bowl       │  │ [Llévanos a tu evento]   │  │ ¿Cuánto es una porción? +│
│ de cereal de chocolate   │  │ Donde ya estuvimos       │  │ ¿Con qué lo puedo       +│
│                          │  │ ┌──────┐┌──────┐┌──      │  │ acompañar?               │
│ Texto de la historia     │  │ │▓foto▓││▓foto▓││▓▓      │  │ ¿Tiene azúcar?          +│
│                          │  │ │nombre││nombre││        │  ├──────────────────────────┤
│ "Un antojo no debería    │  │ └──────┘└──────┘└──  →   │  │ MOSTAZA                  │
│  convertirse…"           │  │ Síguenos en Instagram    │  │ Comer rico y cuidarnos   │
└──────────────────────────┘  └──────────────────────────┘  │ no deberían ser enemigos │
  7 · Historia                  8 · Eventos                 │ [Pedir el combo]         │
                                                            └──────────────────────────┘
                                                              9 · Preguntas, 10 · Cierre
```

Los textos del wireframe son borrador. Si aparece `content/copy-actual.md`, manda ese archivo.

## Portada en escritorio (1440 px)

```
1 · HERO ─────────────────────────────────────────────────────────────────────────
│ The Quinn Co                                                        (Carrito 0) │
│                              Antojo                                             │
│ ▓▓▓▓▓▓                      que sabe                                            │
│ ▓300 g ▓▓                   a quinoa                                ▒▒▒▒▒       │
│ ▓▓▓▓▓▓▓▓                                                           ▒50 g▒       │
│  ▓▓▓▓▓▓            Una línea  ·  [Pedir el combo]                    ▒▒▒▒       │
│ ●◌●●   ●●◌●●●●●◌●●●●●●●●◌●●●●●●◌●●●●●●●●●●●●◌●●●●●●●●●●●●●●●◌●●●●●●    ●●      │

2 · MANIFIESTO (cacao)                    3 · EL CEREAL
│ Los cereales "fit" no saben      │      │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ Cruje porque    │
│ a nada. Las etiquetas no         │      │▓▓ macro, 62 % ▓▓▓▓│ es quinoa.      │
│ se entienden.                    │      │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ promesa         │
│        Un antojo no debería      │      │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ ⬡ sello         │
│        convertirse en una deuda. │      │     cuchara ▓▓▓▓▓▓ (se monta encima)  │

4 · EN CASA / CONTIGO (fijada, 150 % del alto)
│ CANELA                           ◯ MOSTAZA                                     │
│ En casa            ┌─────────┐ ←  → ┌────┐            Contigo                  │
│ desayunos, yogur   │  300 g  │  ◯   │50 g│            bolso, oficina           │

5 · TIENDA (vainilla): una repisa, todo apoyado en la misma línea de base
│ Elige el tuyo                                                                   │
│  ┌────────┐                                     ┌────────┐                      │
│  │        │    ┌────┐     ┌────┐┐┐┐┐┐┐          │        │┌────┐                │
│  │ 300 g  │    │50 g│     │ ×7 │││││││          │ 300 g  ││50 g│    ◯──         │
│ ─┴────────┴────┴────┴─────┴────┴┴┴┴┴┴──────────┴────────┴┴────┴──────────────── │
│  Familiar      Baby       Pack 7 días           Combo              Scoop        │
│  $38.000       $9.500     $59.800               $46.000            $4.000       │

6 · SCOOP           7 · HISTORIA                        8 · EVENTOS
│ bowl  │ 2 scoops │ ▓▓ Aleja ▓▓ │ texto, 62 caracteres │ ▓▓▓▓ │ ▓▓▓▓ │ ▓▓▓▓ │ ▓▓ →│
```

**La tienda es una repisa, no una rejilla.** Los productos comparten línea de base y escala: la mini mide el 52 % de la grande, medido en la foto `9O4A8230`. En móvil se conserva la misma regla, en dos filas.

## Ficha de producto

```
Móvil                                  Escritorio
┌──────────────────────────┐           │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ Pack familiar            │
│▓▓▓ foto a sangre ▓▓▓▓▓▓▓▓│           │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ $38.000 · 300 g          │
│ Pack familiar     $38.000│           │▓▓▓▓▓▓ foto ▓▓▓▓▓▓▓│ 10 porciones de 30 g     │
│ 300 g, 10 porciones      │           │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ [– 1 +] [Agregar]        │
│ ⬡ Contiene edulcorantes  │           │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ ⬡ Contiene edulcorantes  │
│ Formas de comerlo        │           │ más fotos         │ ☐ Súmale el scoop $4.000 │
├──────────────────────────┤
│ [– 1 +] [Agregar al carrito]  ← fija │
```

"10 porciones" sale de dividir 300 g entre los 30 g de una porción. El cálculo vive en el catálogo.

## Storyboard 1 · Hero "crunch"

| Tiempo | Qué pasa |
|---|---|
| 0 ms | El HTML ya muestra titular, bolsas y botón. Nada depende de JS |
| 0–450 ms | Las manos entran 24 px desde su borde |
| 350–1500 ms | "aburrido?" salta letra por letra y vuelve a su sitio |
| 600–1400 ms | Cae el cereal. Rebota en el borde de las bolsas y se apila abajo |
| Después | Las piezas duermen. Despiertan al arrastrarlas o con un scroll brusco, que las sacude hacia arriba |
| Al salir | Pausa total del motor y del canvas |

- **Piezas:** mitad racimos y mitad granos sueltos, a pedido de la marca. Los racimos miden la mitad que en la primera versión. Caben las que llenan el espacio entre el fondo y el botón sin tapar la frase: 232 en un celular de 390 × 664, 320 en una ventana de 760 px de ancho y 400 en 1440 × 900. Máximos: 240 en teléfono, 320 en tableta y 400 en escritorio. Se dibujan 16 racimos y 12 granos al arrancar, que se reparten girados y a escala. Dibujar uno por pieza congelaba unos 300 ms el arranque en un portátil lento.
- **Costo:** los granos no chocan entre sí, chocan como hexágonos y los racimos como octágonos, y lo que se queda quieto se duerme pronto. Así, con la CPU cuatro veces más lenta, un paso de física con 400 piezas toma unos 6 ms. Nada pasa de 15 px por paso: más rápido, un grano atravesaría el borde de una bolsa.
- **Por qué procedurales:** probé recortarlas de las fotos. Los racimos sueltos miden 130 px o menos y quedan con huecos y bordes rotos.
- **Arrastre:** solo sobre las piezas. El gesto vertical siempre hace scroll.
- **Movimiento reducido:** la misma composición con el cereal ya apilado, como imagen fija.

## Storyboard 2 · En casa / Contigo

Escena fijada de 150 % del alto de pantalla.

| Scroll | Qué pasa |
|---|---|
| 0–25 % | Canela. La bolsa de 300 g en dos manos, bowl arriba. "En casa" |
| 25–60 % | La bolsa baja de tamaño al 52 % con Flip y, en el cruce, se convierte en la de 50 g |
| 35–75 % | Un **círculo mostaza** nace detrás de la bolsa y se abre hasta cubrir la pantalla |
| 75–100 % | La mini sale del bolso blanco. "Contigo". Aparece "Se acaba, se rellena" |

- El círculo se hace escalando una capa con `transform`, no con `clip-path`.
- **Movimiento reducido o sin JS:** dos bloques apilados, uno canela y otro mostaza, con las mismas fotos y textos.

## Storyboard 3 · Scoop

| Toque | Bowl | Texto |
|---|---|---|
| 0 | Yogur | "Sirve el primero" |
| 1 | Medio lleno | "1 scoop" |
| 2 | Lleno, el scoop descansa al lado | **"30 g, una porción"** · "Sin báscula, sin adivinar." |
| 3 | Se vacía y vuelve a empezar | El botón dice "Servir otro bowl" |

- Es un `<button>` normal: funciona con teclado y anuncia el resultado con `aria-live`.
- El cereal son los mismos sprites del hero, animados con GSAP. No carga Matter.js otra vez.

## Pedido y pago

```
Móvil, 390 px
┌──────────────────────────┐
│ Nombre, Celular          │
│ Ciudad  [Elige tu ciudad ▾]   ← Bogotá, 8 ciudades principales, Otro municipio
│ Envío: $ 18.000. Llega en 2 a 3 días hábiles.
│ Dirección, Notas         │
│ Medio de pago            │
│ ┌──────────────────────┐ │
│ │ ◉ ▭ Tarjeta de crédito│ │  ← fila marcada en mostaza claro
│ │ ○ ▭ Tarjeta débito    │ │
│ │ ○ ⌂ PSE               │ │
│ │ ○ ▯ Nequi             │ │
│ │ ○ ▢ Pedir por WhatsApp│ │
│ └──────────────────────┘ │
│ [ Pagar $ 77.800 ]       │
└──────────────────────────┘
```

- Una lista de opciones con radio, ícono y dos líneas, como la de la app del banco que mandó la marca. Los íconos son dibujos propios: sin logos de bancos ni de franquicias.
- Las cuatro primeras abren el mismo pago de Bold. Bold no deja escoger el medio desde afuera: allá se elige otra vez, y la ayuda bajo el botón lo dice.
- Con "Otro municipio" o un producto sin precio, las opciones de Bold se apagan, queda marcada WhatsApp y una línea explica por qué. Al volver a una ciudad de la lista, regresa lo que se había elegido.
- El botón dice lo que va a pasar: "Pagar $ 77.800" o "Enviar pedido por WhatsApp".
- La lista sale solo con Supabase y `PUBLIC_PAGOS_BOLD=1`. Sin eso, el pedido sigue como antes, solo por WhatsApp.
- La página de gracias confirma el pago con la base, no con lo que Bold agrega a la dirección: "Estamos confirmando tu pago", "Listo: tu pedido está pagado", "Tu pago no pasó", "Este pago se anuló" o "Tu pago sigue en revisión".
- "Tu pago no pasó" ofrece "Intentar de nuevo" cuando se puede, con WhatsApp en segundo plano. Sin el pedido en la pestaña, con el tope de intentos o con un pedido que ya no se puede pagar (venció a las 24 horas o ya no está en la base), el botón se va, la entrada lo dice y WhatsApp queda como el camino.
- El botón de WhatsApp dice lo que manda el mensaje: "Enviar pedido por WhatsApp" o "Pedir por WhatsApp" si lleva el pedido, "Escríbenos por WhatsApp" si solo lleva el código (otra pestaña u otro navegador).

## Eventos

- Un portafolio de eventos donde la marca ya estuvo, no una agenda. El titular dice que la marca también va a eventos, fitness y afines, y el botón "Llévanos a tu evento" abre WhatsApp con el mensaje escrito. Ese enlace no es de compra: lleva `data-contacto`.
- Tarjetas vainilla sobre canela, en un carril horizontal: foto cuadrada, nombre, mes, ciudad y lugar (hasta dos renglones), y una frase. Todas miden lo mismo, así que un evento nuevo o con más texto no mueve la página: lo que no cabe se corta al final, y el panel avisa antes de guardar.
- Del más reciente al más viejo. Los eventos fijos sin fecha, como Besties, van al final.
- Los eventos nuevos los sube el admin en `/admin/`. Se leen al construir el sitio y otra vez en el navegador, así que aparecen sin publicar de nuevo. Fotos sin asistentes reconocibles.

## Microinteracciones

| Elemento | Comportamiento |
|---|---|
| Agregar al carrito | La bolsa vuela al contador, que da un salto |
| Botón principal | Magnético solo con puntero fino |
| Marquesina | "Crunch que te cuida" cambia de velocidad con el scroll. Lleva botón de pausa |
| Tienda y ficha | La foto se transforma entre páginas con `view-transition-name` |
| Titulares | Se revelan por líneas, una vez. Solo titulares |
