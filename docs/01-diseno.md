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

El sello frontal no usa la paleta: es la imagen que mandó la marca, con «Minsalud» (`src/components/Sello.astro`).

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
| 0–600 ms | Las manos entran 28 px desde su borde, con un leve giro |
| 350–1500 ms | "aburrido?" salta letra por letra y vuelve a su sitio |
| Desde 600 ms | Cae todo el cereal, desde alturas distintas, y queda quieto en unos 4 s en un celular y 6 s en 1440 × 900. Rebota en el borde de las bolsas y se apila abajo. La gravedad fuerte dura los primeros 2,5 s de caída, no del reloj: si la página carga más abajo, al volver a la portada cae igual de rápido |
| Después | Las piezas duermen. Despiertan al tocarlas o arrastrarlas, y con mouse al pasarles por encima. Con el scroll se van con las manos y la física espera; un scroll brusco las sacude en su mismo sentido. Al volver, la física sigue cuando falta el último 5 % del regreso: ese tramo tarda casi un segundo y, si esperara el final, el cereal que venía cayendo se vería colgado en el aire |
| Al salir | Pausa total del motor y del canvas |

- **Piezas:** mitad racimos y mitad granos sueltos, a pedido de la marca. Los racimos miden la mitad que en la primera versión. La marca pidió el doble de quinoa, y que caiga toda: al arrancar no hay nada en el piso. Cada pieza sale de una altura al azar, hasta dos altos del escenario por encima, así que llega de a poco y no toda a la vez. Caen las que llenan el espacio entre el fondo y el botón sin tapar la frase: 462 en un celular de 390 × 664, 640 en una ventana de 760 px de ancho y 800 en 1440 × 900. Máximos: 480 en teléfono, 640 en tableta y 800 en escritorio. Sobre la bolsa pequeña, la de la derecha, el montón se veía muy alto: de lo que le cae encima se suelta un tercio, la mitad del resto cae a su lado y la otra mitad no sale. Encima cae más de lo que cabe y lo demás rueda, así que con un tercio queda la mitad del montón, y el piso recibe lo mismo que antes. En un celular de 390 × 664 el montón sube por detrás del botón, que va encima. Donde manda el tope, como en 1440 × 900, queda por debajo. Nunca llega a la frase: en las medidas, lo más alto queda a 27 px o más de ella. Para eso los racimos chocan con un hexágono algo menor que su dibujo y se traban un poco entre ellos, como el cereal de verdad. Se dibujan 16 racimos y 12 granos al arrancar, que se reparten girados y a escala. Dibujar uno por pieza congelaba unos 300 ms el arranque en un portátil lento.
- **Costo:** lo quieto se dibuja una sola vez en una capa que solo se rehace donde algo entra o sale. Cada cuadro copia la capa y dibuja aparte nada más lo que se mueve. Ninguna pieza pasa delante o detrás de otra que toca sin moverse. La capa guarda las piezas en el orden en que quedaron quietas: lo que se duerme entra encima de lo que ya estaba, como mientras se movía, y espera si lo toca algo que todavía se mueve por debajo. Lo que se ve moverse sale con lo que tiene encima y lo toca, aunque esté quieto, y se dibuja sobre la capa en ese mismo orden. Lo que despierta y no se corre más de medio píxel se queda en la capa. Lo que se queda quieto, o casi (menos de medio píxel por paso durante 8 pasos), queda fijo: lo que cae después se apoya en él sin moverlo. Sin esto, mientras seguía cayendo cereal, cada golpe mantenía despierto el montón entero y la física costaba el doble. Los granos fijos salen de la física: son chicos, y lo que cae los atraviesa o casi no los nota. Mientras cae cereal, los granos chocan solo con el piso, las bolsas y lo fijo: con los racimos que todavía se mueven eran la mitad de los choques. Van detrás de los racimos, así que si alguno pasa por detrás de uno no se nota. Cuando todo cayó, chocan también con los racimos. Los granos no chocan entre sí, chocan como cuadrados y los racimos como hexágonos. Así, con la CPU cuatro veces más lenta, un paso de física con las 800 piezas de 1440 × 900 toma entre 3 y 6 ms, y la caída va a 60 cuadros por segundo: menos del 1 % de los cuadros llega tarde, en celular y en computador, como cuando la mitad ya estaba en el piso. Jugar con el montón suelta solo lo fijo que se toca: con esa CPU, barrerlo de lado a lado con el mouse en 1440 × 900 no deja cuadros tarde. Lo que cae, rebota o sale empujado no pasa de unos 15 px por paso: más rápido, un grano atravesaría el borde de una bolsa. Solo lo que va de la mano del puntero puede ir más rápido. En la salida todo se mueve, así que cada pieza se dibuja aparte: el doble de dibujo que con la mitad del cereal.
- **Por qué procedurales:** probé recortarlas de las fotos. Los racimos sueltos miden 130 px o menos y quedan con huecos y bordes rotos.
- **Arrastre:** solo sobre las piezas y con el botón principal. Se agarra la pieza que se ve en el punto que se toca, la de encima; entre piezas, la más cercana. Para saber qué se ve, los dibujos se leen de a uno cuando el cereal está quieto y la portada en su sitio. Con la CPU cuatro veces más lenta, leerlos al primer toque lo demoraba por lo general entre 5 y 15 ms, y hasta unos 30; ya leídos, escoger la pieza toma 1 o 2 ms. El gesto vertical siempre hace scroll. Lo que cae sin que nadie lo toque se apoya en el piso fijo, aunque el mouse lo roce en el aire. Cuando un toque llega al piso, lo que suelta y lo que mueve sueltan, antes de cada paso de física, lo fijo que alcanzarían a tocar, mientras van rápido: a 2 px o más por paso. La pieza que va de la mano lo hace siempre, contando lo que el arrastre la lleva hacia el puntero. Así el montón se abre a su paso como si todo tuviera física, y lo que se duerme deja de soltar. La pieza que abrió el piso mientras iba de la mano lo sigue abriendo después de soltarla, mientras va rápido. Los granos fijos vuelven a la física cuando algo los suelta. Lo poco que Matter lo saca de sus vecinos se dibuja de a poco, en unos 200 ms, en vez de saltar. Con dos dedos, zoom: el arrastre se suelta. Mientras se arrastra, el navegador no selecciona texto, no arrastra la foto de debajo ni abre su menú, tampoco justo después de levantar el dedo, que es cuando llega en Windows. El clic derecho del mouse abre el menú como siempre. Lo que se tuvo quieto en la mano empieza a contar su calma al soltarlo, así que cae aunque se suelte en el aire. Al soltar, la pieza queda fija apenas se queda quieta y la animación se detiene.
- **Salida:** lo de la capa se dibuja debajo y lo que se mueve encima, igual que en reposo. La capa empieza en una fila entera de píxeles, así que cae justo donde se dibuja cada pieza. El sacudón del scroll crece con la salida de cada pieza, y los granos giran solo con ella: nada salta cuando empieza.
- **Movimiento reducido:** la marca quiere las animaciones en todos los dispositivos, así que el ajuste de movimiento reducido del teléfono no las apaga: en un iPhone con ese ajuste no se veía ninguna. El cereal cae igual.
- **Cuándo se rehace:** solo si cambia el tamaño del escenario. Cambia con la ventana: el ancho, o en computador también el alto (pantalla completa, la barra de favoritos). En táctil el alto no cambia con las barras del navegador (ver `--svh`); solo cambia si, con la página arriba, la pantalla se achica, como al dividirla en dos. En computador, mientras el carrito está abierto no se rehace. Donde la barra de scroll ocupa espacio, como en Windows, se va al abrirlo y vuelve al cerrarlo, y el cereal sigue como estaba. Al cerrarlo se rehace solo si el escenario quedó de otro tamaño que con el que se armó: porque la ventana cambió, también donde la barra no ocupa espacio, como en un Mac con trackpad, o porque se armó sin la barra y la barra volvió. En táctil el carrito no detiene nada: si el teléfono gira con el carrito abierto, se rehace enseguida, detrás del carrito. Si la GPU se reinicia y el navegador devuelve los canvas en blanco, se dibuja todo otra vez, igual que estaba: las mismas piezas, en el mismo orden.

## Storyboard 2 · En casa / Contigo

Escena fijada de 150 % del alto de pantalla.

| Scroll | Qué pasa |
|---|---|
| 0–25 % | Canela. La bolsa de 300 g en dos manos, bowl arriba. "En casa" |
| 25–60 % | La bolsa baja de tamaño al 52 % con Flip y, en el cruce, se convierte en la de 50 g |
| 35–75 % | Un **círculo mostaza** nace detrás de la bolsa y se abre hasta cubrir la pantalla |
| 75–100 % | La mini sale del bolso blanco. "Contigo". Aparece "Se acaba, se rellena" |

- El círculo se hace escalando una capa con `transform`, no con `clip-path`.
- **Sin JS:** dos bloques apilados, uno canela y otro mostaza, con las mismas fotos y textos.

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
- El encuentro Besties va destacado bajo «Donde ya estuvimos»: el video de principal y cuatro fotos del evento. En pantalla ancha, el video ocupa dos filas y las fotos, de 4:5, llenan las otras dos columnas, así que la columna queda llena aunque haya un solo evento. En el celular, video y fotos van en una fila del mismo alto que se desliza de lado, hasta los bordes de la pantalla. El video es un corte sin audio del resumen del evento (`scripts/media/manifest.mjs`): solo bolsas, el aviso, el salón de lejos, vasitos y manos sirviendo. Sin primeros planos de asistentes ni el logo del evento. Se carga cerca de la pantalla y se puede pausar, como los demás loops.
- Los demás eventos van en el carril, debajo. Si no hay ninguno, el carril no se muestra.
- En el celular va todo en una columna: titular, entrada, botón y el carril de lado a lado. En pantalla ancha, la invitación queda a la izquierda y los eventos a la derecha, con el carril hasta el borde de la pantalla: con pocas tarjetas no queda un vacío debajo del titular. Ya quieto, el carril deja la primera tarjeta alineada con el texto: con el titular en el celular y con «Donde ya estuvimos» en pantalla ancha. Con movimiento entra corrido desde la derecha y llega a ese punto cuando su centro pasa por el de la pantalla.
- Tarjetas vainilla sobre canela, en un carril horizontal: foto, nombre, mes, ciudad y lugar (hasta dos renglones), y una frase. Todas miden lo mismo, así que un evento nuevo o con más texto no mueve la página. La foto llena lo que deja el texto más largo de la fila, nunca menos que un cuadrado: todas terminan a la misma altura y una tarjeta sola no queda con un hueco. Lo que no cabe se corta al final, y el panel avisa antes de guardar.
- En el carril, del más reciente al más viejo. Los eventos fijos sin fecha van al final.
- Los eventos nuevos los sube el admin en `/admin/`. Se leen al construir el sitio y otra vez en el navegador, así que aparecen sin publicar de nuevo. Fotos sin asistentes reconocibles.

## Microinteracciones

| Elemento | Comportamiento |
|---|---|
| Agregar al carrito | La bolsa vuela al contador, que da un salto |
| Botón principal | Magnético solo con puntero fino |
| Marquesina | "Crunch que te cuida" cambia de velocidad con el scroll. Lleva botón de pausa |
| Tienda y ficha | La foto se transforma entre páginas con `view-transition-name` |
| Titulares | Se revelan por líneas, una vez. Solo titulares |
