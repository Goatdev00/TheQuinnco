# 04 · Supabase y Bold: puesta en marcha

Esta guía deja funcionando tres cosas:

- **Pedidos guardados** en una base de datos (Supabase), además del mensaje de WhatsApp.
- **Pago en línea con Bold**: tarjeta de crédito, débito, PSE y Nequi.
- **Portafolio de eventos**: desde `https://thequinnco.co/admin/` subes cada evento en el que la marca ya estuvo, con su foto.

Sin nada de esto el sitio sigue vendiendo por WhatsApp. Puedes hacerlo por partes: primero Supabase, después Bold.

Toma más o menos una hora. Ten a mano:

- Una cuenta en [supabase.com](https://supabase.com) (el plan gratuito alcanza).
- Acceso al panel de Bold con las llaves de **Botón de pagos**.
- Acceso al repositorio del sitio en GitHub, con permiso para cambiar su configuración.
- Un gestor de contraseñas para guardar lo que vas creando.

## Qué va en cada lado

Vuelve a esta tabla cuando dudes dónde va una llave.

| Qué | Dónde va | Nombre |
|---|---|---|
| Dirección del proyecto (`https://xxxx.supabase.co`) | GitHub, variable | `PUBLIC_SUPABASE_URL` |
| Clave **publishable** de Supabase (`sb_publishable_…`) | GitHub, variable | `PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Mostrar el pago en línea (después de probar) | GitHub, variable | `PUBLIC_PAGOS_BOLD` = `1` |
| Llave de identidad de Bold | Supabase, Edge Functions → Secrets | `BOLD_IDENTITY_KEY` |
| Llave secreta de Bold | Supabase, Edge Functions → Secrets | `BOLD_SECRET_KEY` |
| Modo de pruebas (solo mientras pruebas) | Supabase, Edge Functions → Secrets | `BOLD_MODO_PRUEBAS` = días de pruebas, `AAAA-MM-DD..AAAA-MM-DD` |
| Sitios que pueden pedir un pago (opcional) | Supabase, Edge Functions → Secrets | `ORIGENES_PERMITIDOS` |
| Clave **secreta** de Supabase (`sb_secret_…`) | En ningún lado: Supabase la usa sola | — |

**La llave secreta de Bold y la clave secreta de Supabase nunca van en GitHub, en el código, en un correo ni en un chat.** Con ellas alguien podría fingir pagos o leer los datos de tus clientes.

## 1. Crear el proyecto en Supabase

1. Entra a [supabase.com/dashboard](https://supabase.com/dashboard) y presiona **New project**.
2. Nombre: `thequinnco`. Región: **East US (North Virginia)**, la más cercana a Colombia con buena conexión.
3. Crea una contraseña para la base de datos y guárdala. La pide la línea de comandos; el resto de la guía no la usa.
4. Deja el plan **Free** y presiona **Create new project**. Tarda unos minutos.

Cuando esté listo, la dirección del navegador se ve así: `supabase.com/dashboard/project/abcdefghijklmnopqrst`. Esas 20 letras son la **referencia** del proyecto. La dirección del proyecto es `https://abcdefghijklmnopqrst.supabase.co`; también aparece en **Project Settings → Data API**.

## 2. Revisar las claves

1. Ve a **Project Settings → API Keys**, pestaña **Publishable and secret API keys**.
2. Si no hay claves, presiona **Create new API keys**. Los proyectos nuevos ya las traen.
3. Copia la clave **publishable** (empieza por `sb_publishable_`). Es la única que va en GitHub.
4. La clave **secret** (`sb_secret_…`) no la copies. Las funciones de pago la reciben solas.

## 3. Crear las tablas (migraciones)

Las migraciones son los archivos de `supabase/migrations/`. Crean las tablas, los permisos y las reglas de pago. Se corren **una sola vez, en orden de nombre**. Hoy son:

1. `20261214000100_tienda.sql`
2. `20261214191131_productos.sql`
3. `20261214230000_precio_por_confirmar.sql`
4. `20261215200000_eventos_y_pagos.sql`
5. `20261215203224_productos.sql`

Si cuando leas esto hay más, van en el mismo orden: el nombre empieza por la fecha. Cada cambio de precios o de envíos crea un archivo `…_productos.sql` nuevo; se corre igual que los demás.

Elige **un solo camino** y quédate con él. Si mezclas los dos, la línea de comandos intentará repetir lo que ya hiciste a mano y fallará.

**Camino A, a mano (el más simple):**

1. En Supabase, abre **SQL Editor** y presiona **New query**.
2. Abre el primer archivo, copia todo su contenido, pégalo y presiona **Run**. Debe decir *Success*.
3. Repite con cada archivo, en orden, en una consulta nueva.

Si un archivo da error, no sigas con el siguiente: copia el mensaje y revísalo con quien mantiene el sitio. No vuelvas a correr un archivo que ya funcionó.

**Camino B, con la línea de comandos** (desde la carpeta del sitio, con Node instalado):

```bash
npx supabase@3 login
npx supabase@3 link abcdefghijklmnopqrst
npx supabase@3 db push --remote
```

`login` abre el navegador para entrar a tu cuenta. `link` y `db push` te piden la contraseña de la base del paso 1.

Cada vez que cambien precios o envíos, `npm run sync:products` crea una migración nueva. Córrela igual que las demás.

## 4. Cerrar los registros públicos

Nadie debe poder crearse una cuenta en tu proyecto. Solo existirán las que crees tú.

1. Ve a **Authentication → Sign In / Providers**.
2. Apaga **Allow new users to sign up** y guarda.
3. Deja apagado **Allow anonymous sign-ins**.

## 5. Crear el usuario que administra los eventos

1. Ve a **Authentication → Users → Add user → Create new user**.
2. Escribe el correo y una contraseña fuerte. Marca **Auto Confirm User** y crea el usuario.
3. Abre **SQL Editor → New query**, pega esto con el correo que usaste y presiona **Run**:

   ```sql
   insert into private.admins (user_id)
   select id from auth.users where email = 'correo@ejemplo.com';
   ```

4. Entra a `https://thequinnco.co/admin/` con ese correo y esa contraseña. Funciona cuando termines el paso 10.

Crea un usuario por persona. Para quitarle el permiso a alguien:

```sql
delete from private.admins
where user_id = (select id from auth.users where email = 'correo@ejemplo.com');
```

Si alguien olvida su contraseña, lo más rápido es borrar el usuario en **Authentication → Users**, crearlo de nuevo y repetir el paso 5.3. Si Supabase no deja borrarlo, crea otro usuario con otro correo, repite el paso 5.3 con ese correo y quítale el permiso al viejo con el `delete` de arriba.

**Qué subir:** eventos fitness o acordes a la marca donde ya estuvo. La fecha no puede ser futura: el sitio muestra un portafolio, del más reciente al más viejo, no una agenda.

**Sobre las fotos:** sube fotos donde no se reconozca a los asistentes del evento, sin códigos QR de pago y sin marcas de otras empresas. Al cambiar la foto o borrar un evento, el panel borra las fotos viejas. Si se cortó la señal, las borra la próxima vez que abras la lista en ese mismo navegador. Si una foto que quitaste debe desaparecer cuanto antes, bórrala en **Storage → eventos**.

**Ocultar o borrar un evento:** quien visita la web deja de verlo enseguida. La copia publicada de la página, la que leen los buscadores y quien navega sin JavaScript, se actualiza en la publicación diaria de las 6:00 a. m. Para que cambie al momento, ve a **Actions → Publicar en GitHub Pages → Run workflow**. Lo mismo pasa al agregar o editar un evento.

**Si al guardar sale «No pudimos conectar. Intenta de nuevo.»:** presiona **Guardar evento** otra vez. El panel revisa si el primer intento quedó, no duplica el evento y guarda lo que tengas en el formulario: foto, textos y si está visible en la web. Si cancelas, la lista se recarga y muestra el evento si alcanzó a quedar. Mientras el botón dice «Preparando la foto…», «Subiendo la foto…» o «Guardando…», **Cancelar** y **Volver a los eventos** no hacen nada: espera a que termine y presiónalos después. Si la lista no carga, presiona **Intentar de nuevo** antes de crearlo otra vez. Al presionar **Agregar evento**, el panel también revisa si quedó.

## 6. Activar las llaves de Bold

1. Entra a tu cuenta de Bold: **Integraciones → Llaves de integración → Botón de pagos → Activar llaves**.
2. Verás dos pares: uno de **pruebas** y uno de **producción**. Cada par tiene una **llave de identidad** y una **llave secreta**.
3. Empieza con las de **pruebas**. Nunca mezcles una llave de pruebas con una de producción: Bold muestra el error `BTN-002`.

## 7. Subir las funciones de pago

Son dos funciones pequeñas que viven en Supabase:

- `bold-checkout`: prepara cada pago con el valor que dice la base y lo firma con la llave secreta.
- `bold-webhook`: recibe el aviso de Bold cuando un pago se aprueba, se rechaza o se anula.

**Camino A, con la línea de comandos (recomendado):**

```bash
npx supabase@3 login
npx supabase@3 link abcdefghijklmnopqrst
npx supabase@3 functions deploy bold-checkout bold-webhook --use-api --no-verify-jwt
```

No necesita Docker. Si ya hiciste `login` y `link` en el paso 3, basta la última línea.

**Camino B, desde el navegador:**

1. Ve a **Edge Functions → Deploy a new function → Via Editor**.
2. Nombre: `bold-checkout`, exacto.
3. Borra el código de ejemplo y pega el de `supabase/functions/bold-checkout/index.ts`.
4. Las dos funciones usan un archivo compartido, `supabase/functions/_shared/bold.ts`. Si el editor deja agregar archivos, crea uno llamado `bold.ts` con ese contenido y en `index.ts` cambia `'../_shared/bold.ts'` por `'./bold.ts'`. Si no deja, pega el contenido de `bold.ts` al comienzo de `index.ts` y borra el bloque `import { … } from '../_shared/bold.ts';`.
5. Presiona **Deploy function**.
6. Repite con `bold-webhook` y su archivo `supabase/functions/bold-webhook/index.ts`.

**En los dos caminos, revisa que la verificación de JWT esté apagada.** Bold y el navegador llaman estas funciones sin sesión de Supabase; con la verificación encendida, todo pago falla. Abre cada función en **Edge Functions** y busca, en sus detalles o ajustes, la opción de verificar JWT (puede llamarse *Verify JWT with legacy secret* o *Enforce JWT verification*). Debe quedar apagada.

Prueba rápida: abre en el navegador `https://abcdefghijklmnopqrst.supabase.co/functions/v1/bold-webhook`.

- Si ves `{"error":"metodo"}`, la función está bien: solo acepta los avisos de Bold.
- Si ves un error de autorización (401), la verificación de JWT sigue encendida.

## 8. Poner los secretos

1. Ve a **Edge Functions → Secrets**.
2. Agrega estos, con las llaves de **pruebas** de Bold:

   | Nombre | Valor |
   |---|---|
   | `BOLD_IDENTITY_KEY` | La llave de identidad |
   | `BOLD_SECRET_KEY` | La llave secreta |
   | `BOLD_MODO_PRUEBAS` | Los días en que vas a probar, por ejemplo `2026-12-15..2026-12-18` |
   | `ORIGENES_PERMITIDOS` | `https://thequinnco.co,http://localhost:4321` |

3. Guarda. Las funciones los leen de inmediato, sin volver a subirlas.

En la misma lista ya aparecen `SUPABASE_URL` y `SUPABASE_SECRET_KEYS` (o `SUPABASE_SERVICE_ROLE_KEY` en proyectos viejos). Los pone Supabase: no los cambies.

`BOLD_MODO_PRUEBAS` deja pasar los avisos de prueba de Bold, que vienen firmados con una llave vacía. Con esa llave cualquiera podría fingir un aviso, así que el modo de pruebas vale solo los días que escribas, en fecha de Colombia:

- Un tramo: el primer y el último día, unidos por `..`, como en `2026-12-15..2026-12-18`. Los dos días cuentan.
- Un solo día: `2026-12-15`. Vale solo ese día.
- Como mucho 7 días, contando el primero y el último. Un tramo más largo, al revés o mal escrito no vale nunca.

Antes del primer día no vale, y después del último se cierra solo, aunque olvides borrarlo. Si necesitas más días, escribe un tramo nuevo. Mientras no valga, cada aviso deja en **Logs** de `bold-webhook` una línea que dice por qué: está mal escrito o es de más de 7 días, todavía no empieza (con el día en que abre) o ya terminó.

`ORIGENES_PERMITIDOS` dice qué sitios pueden pedir un pago. Sin él, solo `https://thequinnco.co`. Mientras pruebas incluye `http://localhost:4321`, que es tu computador (paso 11).

## 9. Registrar el aviso de pagos en Bold

El *webhook* es la dirección a la que Bold avisa cada pago. Es lo que marca un pedido como pagado.

1. En Bold ve a **Integraciones → Webhooks → Configurar webhook** (o directo a `panel.bold.co/panel/integrations`).
2. En **URL de punto de conexión** pega `https://abcdefghijklmnopqrst.supabase.co/functions/v1/bold-webhook`.
3. Presiona **Crear webhook**.

Bold solo manda avisos si las llaves del paso 6 están activas. Al mismo webhook llegan también las ventas del datáfono y de los links de pago: la base las anota como `ignorado` y no toca ningún pedido.

## 10. Conectar el sitio

1. En GitHub, abre el repositorio: **Settings → Secrets and variables → Actions**, pestaña **Variables**.
2. Crea estas dos con **New repository variable**:

   | Nombre | Valor |
   |---|---|
   | `PUBLIC_SUPABASE_URL` | `https://abcdefghijklmnopqrst.supabase.co` |
   | `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | La clave `sb_publishable_…` |

   Pega solo la clave, sin comillas ni nada más. Si el valor no es una clave publishable, la publicación se detiene con un aviso y el sitio sigue como estaba. Si pegaste la clave secreta (`sb_secret_…`), además quedó a la vista en los registros de GitHub: cámbiala en Supabase (ver «Si algo no funciona»).

3. Ve a **Actions → Publicar en GitHub Pages → Run workflow** para publicar con los cambios.

Desde ahí el sitio guarda los pedidos y muestra los eventos que subas en `/admin/`, pero todavía no ofrece el pago en línea. Eso se enciende en el paso 12 con `PUBLIC_PAGOS_BOLD`, cuando Bold ya funcione.

## 11. Probar desde tu computador con las llaves de pruebas

Con las llaves de pruebas no se cobra nada. El pago de Bold muestra una etiqueta amarilla de **Modo de pruebas**. Se prueba desde tu computador: quien visita `thequinnco.co` no ve el pago en línea hasta el paso 12.

Antes de empezar, en la carpeta del sitio crea un archivo llamado `.env` (Git nunca lo sube) con esto:

```bash
SITE_URL=https://thequinnco.co
PUBLIC_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co
PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
PUBLIC_PAGOS_BOLD=1
```

`SITE_URL` dice a qué sitio te devuelve Bold después de pagar. Bold no acepta `http://localhost` como dirección de regreso, así que vuelves a la página de gracias publicada, `https://thequinnco.co/gracias/`. Esa página consulta el pago en la misma base de Supabase y muestra cómo quedó. Para eso, el paso 10 ya debe estar publicado.

Si cancelas en Bold, también vuelves al sitio publicado: al pedido de `https://thequinnco.co/checkout/`, sin tu carrito local. Regresa a `http://localhost:4321/checkout/`.

Corre `npm run dev` y abre `http://localhost:4321`.

1. En ese sitio local, agrega un producto y ve al pedido.
2. Escoge una ciudad con envío fijo (Bogotá, por ejemplo) y **Tarjeta de crédito**.
3. En el pago de Bold usa una de estas tarjetas, con una fecha de vencimiento futura:

   | Tarjeta | Resultado |
   |---|---|
   | 4111 1111 1111 1111 (Visa) | Aprobada |
   | 5100 0100 0000 0015 (Mastercard) | Aprobada |
   | 4970 1100 0000 0062 | Rechazada |
   | 5204 7300 0000 8404 | Falla |

   Con PSE, escoge **BANCO QUE APRUEBA**, **BANCO QUE RECHAZA** o **BANCO QUE SIMULA UN ERROR**.

4. En pruebas, Bold **no** manda el aviso solo. En el comprobante presiona **Probar el webhook**, pega la dirección del paso 9 y envíalo.
5. En Supabase, abre **Table Editor**:
   - En `orders`, el pedido debe tener `payment_status` = `pagado`.
   - En `payment_events` queda el aviso, con su resultado en `outcome`.
6. Presiona **Volver a la tienda** en Bold: llegas a `https://thequinnco.co/gracias/`, que muestra el estado del pago.

Si algo falla, mira los registros en **Edge Functions → bold-webhook → Logs** (o `bold-checkout`). Cada aviso deja una línea como `bold-webhook: SALE_APPROVED TQC-…: pagado`. Un aviso con la firma mala o un sitio que no está en `ORIGENES_PERMITIDOS` también dejan su línea (ver «Si algo no funciona»).

Al terminar, borra o comenta en el `.env` (con `#` al comienzo) las líneas `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `PUBLIC_PAGOS_BOLD`, y corre `npm run build`. `npm test` espera el sitio sin base: con la base real crearía pedidos de prueba. Si las dejas, todas las pruebas se detienen con un aviso, también las de `--project=registro`.

## 12. Pasar a producción

1. En **Edge Functions → Secrets**, cambia `BOLD_IDENTITY_KEY` y `BOLD_SECRET_KEY` por las llaves de **producción**.
2. **Borra `BOLD_MODO_PRUEBAS`.** Se cierra solo después del último día de su tramo, pero no esperes: mientras valga, cualquiera puede fingir el aviso de un pago aprobado.
3. Borra también `ORIGENES_PERMITIDOS` (o deja solo `https://thequinnco.co`), para que tu computador ya no pueda pedir pagos.
4. En GitHub, en el mismo lugar del paso 10, crea la variable `PUBLIC_PAGOS_BOLD` con el valor `1` y publica de nuevo (**Actions → Publicar en GitHub Pages → Run workflow**). Ahora el pedido ofrece tarjeta de crédito, débito, PSE y Nequi.
5. Haz una compra real pequeña con tarjeta de crédito en `thequinnco.co`, por ejemplo un scoop con envío a Bogotá.
6. Revisa que el pedido quede `pagado` en `orders`. Ahora el aviso llega solo, a veces con unos minutos de demora.
7. Si quieres devolver esa compra, anúlala en el panel de Bold **el mismo día, antes de las 9:00 p. m.** Bold solo anula pagos con tarjeta de crédito. El pedido pasa a `anulado`.

Si algo falla con clientes reales, borra `PUBLIC_PAGOS_BOLD` y publica de nuevo: el sitio vuelve a vender solo por WhatsApp mientras lo revisas.

## Día a día

**Ver los pedidos pagados:** en **Table Editor → orders**, filtra por `payment_status`:

| Estado | Qué significa |
|---|---|
| `no_aplica` | Pedido por WhatsApp. El pago se acuerda por chat |
| `pendiente` | Escogió pagar en línea y aún no hay aviso de Bold |
| `pagado` | Bold confirmó el pago. Tiene fecha (`paid_at`) y número de Bold (`bold_payment_id`) |
| `rechazado` | El pago no pasó. La persona puede intentar de nuevo durante 24 horas, hasta 10 intentos por pedido; al hacerlo, el pedido vuelve a `pendiente`. Después, el pedido sigue por WhatsApp |
| `anulado` | El pago se anuló en Bold |

Antes de despachar un pedido pagado, confirma que el pago aparece también en tu panel de Bold.

**Qué dice `payment_events`:** cada aviso de Bold, con lo que se hizo con él.

| `outcome` | Qué hacer |
|---|---|
| `pagado`, `rechazado`, `anulado` | Nada: el pedido ya cambió |
| `ignorado` | Nada. Es una venta del datáfono, de un link de pago o de algo que no es de la web. También una anulación que llega antes que su venta: cuando llega la venta, el pedido queda `anulado`, salvo que otro pago ya lo haya pagado o que lo hayas marcado a mano (ver «Marcar un pago a mano») |
| `duplicado` | Nada. Bold repite avisos, o avisó un pago que la base ya tenía con su número: lo cuenta una vez |
| `registrado` | Nada. Bold rechazó una anulación, o avisó una venta que ya estaba anulada |
| `rechazo_viejo` | Nada. Es el rechazo de un intento anterior: el pedido sigue con el intento más nuevo |
| `rechazo_tardio` | Nada. Un rechazo que llegó después del pago: no hubo un segundo cobro |
| `confirmado` | Casi siempre nada. El pedido se había marcado pagado a mano y llegó el aviso de Bold: la base guardó el número del pago. Si en Bold ves dos pagos de ese pedido, es un cobro doble que toca devolver: devuelve el que no está en `bold_payment_id` del pedido |
| `monto_distinto` | Revisa en Bold: el valor pagado no es el del pedido y el pedido no se marcó |
| `ya_pagado` | Revisa en Bold: se aprobó un segundo pago, con otro número, para un pedido que ya estaba pagado. Es un cobro doble que toca devolver. Devuelve el de este aviso (su `payment_id`), no el que está en `bold_payment_id` del pedido: si anulas ese, el pedido pasa a `anulado` aunque el otro pago siga cobrado |

**Otros municipios:** el envío se cotiza por WhatsApp y esos pedidos no se pagan en línea en el sitio. Si quieres cobrar en línea después de cotizar, crea un link de pago desde tu panel de Bold.

**Marcar un pago a mano:** si un pago aparece en Bold pero el pedido sigue `pendiente` (por ejemplo, porque Supabase estuvo pausado más de un día), corre esto en el SQL Editor con el código del pedido:

```sql
update public.orders
set payment_status = 'pagado', paid_at = now()
where code = 'TQC-XXXXXX';
```

Si después llega el aviso de Bold de ese pago, la base guarda su número en `bold_payment_id` y en `payment_events` lo anota como `confirmado`.

Si anulas en Bold el pago con que marcaste un pedido a mano, pasa también el pedido a `anulado`:

```sql
update public.orders
set payment_status = 'anulado'
where code = 'TQC-XXXXXX';
```

Hace falta porque, si la anulación llega antes que el aviso de la venta, la base no sabe que ese era el pago del pedido y no lo cambia sola.

## Si el proyecto gratuito se pausa

Supabase pausa los proyectos gratuitos que pasan 7 días sin actividad, y avisa por correo antes. El sitio se publica solo todos los días a las 6:00 a. m. y en ese paso consulta Supabase, así que normalmente no se pausa.

Si se pausa:

- **El sitio sigue vendiendo por WhatsApp.** El pago en línea falla de forma segura y la persona sigue por WhatsApp.
- La sección de eventos muestra los que había en la última publicación.
- Bold reintenta cada aviso durante 24 horas (a los 15 minutos, 1 hora, 4, 8 y 24 horas). Si el proyecto vuelve antes, no se pierde nada.

Para reanudarlo:

1. Entra a [supabase.com/dashboard](https://supabase.com/dashboard) y abre el proyecto.
2. Presiona el botón para reanudarlo (**Restore project**). Tarda unos minutos.
3. Corre de nuevo **Actions → Publicar en GitHub Pages → Run workflow**.
4. Revisa en Bold los pagos de los días en que estuvo pausado y marca a mano los que falten (ver arriba).

GitHub apaga las tareas programadas de un repositorio público que pasa 60 días sin cambios. Si en **Actions** ves ese aviso, presiona **Enable workflow**.

## Si algo no funciona

| Qué ves | Qué revisar |
|---|---|
| El pedido no ofrece pago en línea | Las variables de GitHub de los pasos 10 y 12, y publica de nuevo |
| "No pudimos abrir el pago" y sale WhatsApp | **Logs** de `bold-checkout`. «faltan BOLD_IDENTITY_KEY…»: faltan secretos del paso 8. «origen no permitido: …»: esa dirección no está en `ORIGENES_PERMITIDOS`; agrégala si es tu sitio. «la base falló»: falta alguna migración del paso 3 |
| Después de pagar, Bold te deja en `http://localhost:4321` y no en `/gracias/` | Falta `SITE_URL=https://thequinnco.co` en el `.env` (paso 11), o no empieza por `https://`. Corrígelo y reinicia `npm run dev` |
| Bold muestra `BTN-001` | Un dato del pago no es válido. Desde tu computador, `SITE_URL` está mal escrito: debe ser exactamente `https://thequinnco.co`. Corrígelo en el `.env` y reinicia `npm run dev` |
| Bold muestra `BTN-002` | Llave de identidad y llave secreta de ambientes distintos (pruebas con producción) |
| Bold muestra `BTN-000` | La llave de identidad está mal copiada |
| Pagaron y el pedido sigue `pendiente` | **Logs** de `bold-webhook`. «la firma no coincide»: revisa `BOLD_SECRET_KEY` (llaves de pruebas con pruebas, de producción con producción). Si es un aviso de prueba, `BOLD_MODO_PRUEBAS` debe valer hoy; si no vale, otra línea dice por qué. Revisa también el webhook del paso 9 |
| Toda llamada a las funciones da 401 | La verificación de JWT sigue encendida (paso 7) |
| "La clave de Supabase del sitio no sirve." | `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (paso 10) está mal copiada o es de otro proyecto. Pon la clave publishable (`sb_publishable_…`) de este proyecto y publica de nuevo |
| La publicación falla con «PUBLIC_SUPABASE_PUBLISHABLE_KEY no es una clave publishable» | La variable de GitHub (paso 10) tiene algo más que la clave: comillas, el nombre delante u otra clave. Pega solo la clave `sb_publishable_…` y publica de nuevo |
| La publicación falla con «PUBLIC_SUPABASE_PUBLISHABLE_KEY tiene la clave secreta de Supabase» | En la variable de GitHub está la clave secreta, y quedó a la vista en los registros de GitHub. Cámbiala en Supabase, en **Project Settings → API Keys**, pestaña **Publishable and secret API keys**: crea una clave secreta nueva y, si lo que pegaste es una `sb_secret_…`, borra esa clave. Las funciones de pago toman la nueva solas. Si lo que pegaste empieza por `eyJ` (la clave `service_role` heredada), en esa misma pantalla desactiva las claves heredadas. Después, en **Project Settings → JWT Keys**, lleva el secreto JWT heredado a **Previously used** (con **Migrate JWT secret** y **Rotate keys**, si aparecen) y revócalo; entre un paso y otro, Supabase puede pedirte esperar unos minutos. Así lo pide la guía de Supabase «Rotate a leaked API key». Luego pon la publishable en la variable (paso 10), publica de nuevo y prueba un pago (paso 11, o una compra pequeña como en el paso 12) |
| "Esta cuenta no tiene permiso para administrar eventos." | Falta el paso 5.3 para ese correo |
| "Correo o contraseña incorrectos." | Revisa el usuario en **Authentication → Users**. Si hace falta, créalo de nuevo |

## Cómo se protege cada cosa

- El navegador nunca manda precios. La base calcula productos y envío con sus propios valores, y la firma de Bold usa ese valor.
- El navegador solo usa la clave publishable. Con ella no se puede leer ninguna tabla: solo crear pedidos, suscribirse, ver los eventos publicados y preguntar el estado de un pago. Si en la variable del sitio hay algo que no es una clave publishable, como la clave secreta, la publicación se detiene antes de subirlo.
- Las fotos de eventos se pueden ver con su enlace, pero solo un admin sube, cambia o borra.
- La base no acepta eventos con fecha futura (fecha de Colombia): es un portafolio de eventos donde la marca ya estuvo.
- Para abrir un pago hay que saber el código del pedido y el celular con que se hizo.
- El aviso de Bold solo cuenta si trae la firma hecha con tu llave secreta. Un pedido se marca pagado solo si el valor y la moneda coinciden con los de la base.
- Los avisos de Bold pueden llegar tarde y en otro orden. El rechazo de un intento anterior no cambia el pedido, y si una anulación llega antes que su venta, el pedido queda `anulado` cuando llega la venta.

El **Security Advisor** de Supabase puede avisar de tablas con RLS sin políticas y de funciones *security definer* que llama `anon`. Es a propósito: nadie lee esas tablas directamente, y esas funciones son la única puerta, con sus propias revisiones.
