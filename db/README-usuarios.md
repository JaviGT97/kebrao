# Cuentas KEBRAO, fase 4

La API vive en `functions/api/[[ruta]].js` y responde bajo `/api/...` en el proyecto
Cloudflare Pages `kebrao-stream`. No toca `/stream` ni `/oyentes`. Sin base de datos
enlazada, `/api/salud` responde que las cuentas no están activadas y el resto de rutas
devuelve 503, así que desplegar este código no rompe la radio.

## Activación en Cloudflare

1. En el panel de Cloudflare, crear una base de datos D1 llamada `kebrao-usuarios`.
2. Aplicar el esquema de `db/esquema-usuarios.sql` en la consola SQL de esa base de datos,
   o con Wrangler: `npx wrangler d1 execute kebrao-usuarios --remote --file=db/esquema-usuarios.sql`.
3. En el proyecto Pages `kebrao-stream`, en Settings, Functions, D1 database bindings,
   añadir el binding `BASE_USUARIOS` apuntando a `kebrao-usuarios`, en producción y en
   preview si se quiere probar antes.
4. Volver a desplegar el proyecto y comprobar `https://kebrao-stream.pages.dev/api/salud`:
   debe responder `{"estado":"ok","cuentas":true}`.

En producción la D1 `kebrao-usuarios` ya existe con el esquema de fase 1 y no hay que
tocarla a mano: la primera sincronización, recuperación o borrado migra sola, creando
las tablas `canciones_borradas` y `recuperaciones` si faltan y añadiendo a `canciones`
las columnas `actualizado_en` y `letra` si faltan. El esquema versionado ya incluye
todo para instalaciones nuevas. Las canciones antiguas sin `actualizado_en` se sirven con
`actualizadoEn` igual a su `momento` hasta que una sincronización las actualice.

## Cuenta administradora

La cuenta de Javier no se crea desde código ni con contraseñas escritas en documentos.
Cuando la app o la web tengan pantalla de registro, Javier se registra él mismo con su
correo y una contraseña fuerte única de su gestor. Después se le da el rol en la consola
SQL de D1:

```sql
UPDATE usuarios SET rol = 'administrador' WHERE correo = 'correo-de-javier';
```

## Endpoints

- `GET /api/salud`
- `POST /api/registro` con `correo`, `contrasena`, `nombre` y `dispositivo` opcionales
- `POST /api/acceso` con `correo`, `contrasena` y `dispositivo` opcional
- `GET /api/perfil` y `PATCH /api/perfil` con `nombre`
- `POST /api/salir` y `POST /api/salir-todas`
- `POST /api/cambiar-contrasena` con `actual` y `nueva`
- `DELETE /api/cuenta` con `contrasena` (borra también sesiones, recuperaciones, canciones,
  tumbas, estadísticas y ajustes)
- `POST /api/recuperacion` con `correo` (sin sesión; respuesta genérica idéntica exista o no
  la cuenta, con `envioActivado` según la configuración de correo)
- `POST /api/recuperacion/confirmar` con `token` y `contrasenaNueva` (sin sesión)
- `GET /api/admin/usuarios` solo con rol administrador: `identificador`, `nombre`, `correo`,
  `rol`, `creadoEn` y `ultimoAccesoEn`, nunca huellas ni tokens
- `PATCH /api/admin/usuarios/:id` con `rol` (`usuario` o `administrador`), solo administrador
- `DELETE /api/admin/usuarios/:id` solo administrador, borra al usuario y todos sus datos
- `GET /api/sincronizacion` baja el estado completo del usuario
- `POST /api/sincronizacion` sube el estado del dispositivo y devuelve el estado ya fusionado

Las rutas con sesión piden la cabecera `Authorization: Bearer <token>`. El token solo se
devuelve al registrarse o iniciar sesión y en la base de datos se guarda su huella.

Entrar como invitado no necesita API: la radio y la identificación siguen funcionando sin
cuenta, con la biblioteca local en cada dispositivo, como hasta ahora.


## Panel web separado de gestión

La gestión vive en `gestion.html`, separada de la web pública y de la app. Pide iniciar
sesión de nuevo, guarda el token solo en `sessionStorage` con claves propias y la API
exige rol `administrador` en cada petición, así que separar la página no es la seguridad.
Un administrador puede promover a otros, quitarles el rol y borrarlos con todos sus
datos sincronizados (sesiones, recuperaciones, canciones, tumbas, estadísticas y
ajustes). No puede cambiarse su propio rol ni borrarse a sí mismo desde el panel: la
API responde 403 y la página no ofrece acciones en su fila. Para borrar su propia
cuenta sigue existiendo `DELETE /api/cuenta` con su contraseña. Borrar o degradar a
otro administrador sí está permitido, así que conviene tener claro quién tiene el rol.

## Recuperación de contraseña

`POST /api/recuperacion` responde siempre lo mismo exista o no la cuenta, también si el
correo no es válido o si se ha superado el límite, para no revelar qué correos están
registrados. Si la cuenta existe, crea un token aleatorio de 32 bytes, guarda solo su
huella SHA-256 en `recuperaciones`, invalida cualquier enlace anterior de ese usuario y
caduca en 30 minutos. Límite de solicitudes: 3 por IP y correo en 15 minutos y 5 por
correo en una hora; superado el límite no se crea token ni se envía correo, pero la
respuesta sigue siendo la genérica. Los intentos se guardan como huella en
`intentos_acceso` y se borran solos en 24 horas.

`POST /api/recuperacion/confirmar` exige contraseña nueva de al menos 10 caracteres,
comprueba huella, caducidad y un solo uso (marca el token como usado antes de cambiar
nada, para que dos confirmaciones a la vez no valgan las dos), guarda la contraseña con
PBKDF2 y sal nueva, y revoca todas las sesiones y tokens de recuperación del usuario.
Después hay que iniciar sesión con la contraseña nueva; no se crea sesión automática.
Cambiar la contraseña con sesión también revoca los enlaces de recuperación pendientes.
Los fallos de confirmación tienen su propio límite por IP (10 en 15 minutos, 429).

La web enlaza «¿Olvidaste tu contraseña?» en el acceso, muestra el mensaje genérico y
dice con honestidad si el envío por correo aún no está activado (lo sabe por
`envioActivado` en la respuesta y por `correoRecuperacion` en `GET /api/salud`). El
enlace que se enviará apunta a la web con `?recuperacion=TOKEN`; al abrirlo, la web
guarda el token en memoria, lo retira de la URL y muestra el formulario de contraseña
nueva. Ese flujo ya funciona: lo único que falta es que el correo salga.

### Qué falta para activar el envío por correo

Hoy no hay envío real: sin variables de entorno, la API crea el token pero no manda
nada, y la web lo dice tal cual en vez de fingir que el correo salió. El gancho ya está
programado contra la API de Resend y se activa solo cuando están las tres variables en
el proyecto Pages `kebrao-stream` (Settings, Environment variables; la clave como
secreto, nunca en el repositorio):

- `CORREO_RESEND_CLAVE`: clave API de Resend.
- `CORREO_REMITENTE`: remitente con dominio verificado, por ejemplo
  `KEBRAO <cuentas@tudominio.es>`.
- `URL_BASE_RECUPERACION`: URL pública HTTPS de la web, a la que se añade
  `?recuperacion=TOKEN`.

Pasos que quedan, en orden: tener un dominio propio, crear la cuenta en el servicio,
verificar el dominio con los registros DNS que pida (SPF y DKIM, y DMARC recomendable),
crear la clave API, poner las tres variables en Cloudflare Pages, redesplegar y probar
con una cuenta propia que el correo llega y el enlace cambia la contraseña. Hasta que
eso se haga, nadie debe prometer recuperación por correo a los usuarios.

Opciones gratuitas reales, con límites comprobados en diciembre de 2026 y sujetos a
cambio (confirmarlos en la página del servicio antes de decidir):

- **Resend** (el gancho programado): plan gratuito de 3.000 correos al mes con tope de
  100 al día y hasta 3 dominios. De sobra para recuperaciones de una radio pequeña; el
  tope diario es el límite que importa.
- **Brevo**: plan gratuito de 300 correos al día, transaccionales incluidos en ese
  mismo cupo y con marca de Brevo en el correo. Serviría igual, pero su API es otra:
  usarlo exige adaptar `enviarCorreoRecuperacion`, no solo cambiar variables.
- **Cloudflare Email Routing** no sirve para esto: solo recibe y reenvía correo de tu
  dominio, no envía transaccional a usuarios. El envío de Cloudflare (Email Sending)
  en el plan gratuito solo manda a direcciones verificadas de tu propia cuenta; para
  enviar a cualquier usuario hace falta el plan Workers de pago.

Sin dominio propio verificado, cualquier servicio serio limitará el envío a pruebas o
a tu propio correo, y los enlaces acabarían en spam: el dominio es el paso que no se
puede saltar.

## Privacidad en la web

La página incluye la sección «Qué guardamos y para qué», accesible sin sesión desde el
acceso y el pie: qué se guarda con cuenta (correo, nombre, fechas, dispositivo de
sesión, biblioteca, estadísticas y ajustes) y para sincronizar, invitado solo local,
contraseñas y tokens como huella, sin venta ni seguimiento publicitario, que no es
cifrado de extremo a extremo, borrado de cuenta desde la propia página y contacto de
derechos en el correo público de Javier. Si cambia lo que se guarda, hay que actualizar
esa sección a la vez que el código.

## Sincronización

Ambos métodos de `/api/sincronizacion` piden sesión y devuelven la misma forma:

```json
{
  "canciones": [
    {"artista": "...", "titulo": "...", "momento": 0, "actualizadoEn": 0, "favorito": false,
     "caratula": "", "veces": 1, "genero": "", "album": "", "sello": "", "lanzamiento": "", "letra": ""}
  ],
  "borradas": [{"artista": "...", "titulo": "...", "borradoEn": 0}],
  "estadisticas": [{"dia": "2026-01-02", "segundosEscucha": 0, "identificaciones": 0, "aciertos": 0}],
  "ajustes": {"clave": {"valor": "texto", "actualizadoEn": 0}},
  "sincronizadoEn": 0
}
```

El cuerpo del POST es el mismo objeto sin `sincronizadoEn`. Todos los tiempos
(`momento`, `actualizadoEn`, `borradoEn`, `sincronizadoEn`) van en milisegundos epoch.
Las canciones bajan ordenadas por `momento` descendente, las tumbas por `borradoEn`
descendente y las estadísticas por día ascendente. Si a una canción le falta
`actualizadoEn` se usa su `momento`; los metadatos que falten cuentan como vacíos.

### Reglas de fusión

- La clave de una canción o tumba es artista más título normalizados: minúsculas, sin
  acentos y con los espacios colapsados. «José Artista / Canción Uno» y
  «JOSE ARTISTA / cancion uno» son la misma canción; se muestra la grafía del registro
  con `actualizadoEn` más reciente.
- `veces` y `momento` se quedan con el máximo de los dos registros, nunca se suman, así
  resincronizar el mismo dispositivo no infla los conteos.
- Los metadatos (`caratula`, `genero`, `album`, `sello`, `lanzamiento`, `letra`) nunca
  se pierden por un vacío: un valor no vacío rellena el hueco y, si los dos tienen
  valor, gana el del registro más reciente.
- `favorito` es el del registro con `actualizadoEn` más reciente, para que quitar un
  Me gusta en un dispositivo se propague; si hay empate gana `favorito: true`, para
  proteger Me gusta.
- Una tumba con `borradoEn` mayor o igual que el mayor de `actualizadoEn` y `momento`
  de la canción la elimina y la tumba se conserva, así una copia antigua de otro
  dispositivo no la resucita. Una canción con `actualizadoEn` o `momento` posterior a
  `borradoEn` revive y retira la tumba.
- Las estadísticas se fusionan por día con el máximo de cada campo
  (`segundosEscucha`, `identificaciones`, `aciertos`), sin sumar, para no contar dos
  veces al resincronizar.
- En ajustes gana el `actualizadoEn` más reciente, excepto la clave
  `estadisticas_detalle`: su valor es JSON y se fusiona en profundidad por máximos
  numéricos (mapas por día y hora, totales y listas elemento a elemento), con
  `inicio` quedándose con el mínimo positivo. El `actualizadoEn` resultante es el
  máximo de los dos. Si alguno de los dos valores no es un objeto JSON válido, se
  aplica la regla general de fecha.
- La fusión es idempotente: subir dos veces el mismo estado devuelve lo mismo y no
  reescribe filas que no cambian. Solo se escriben las filas nuevas o modificadas y
  los borrados que toquen, en lotes.

### Límites y validación

Sin sesión, 401. Cuerpo no JSON o campos con tipos, fechas o longitudes no válidos,
400 con un mensaje que señala el campo; superar un límite de tamaño o cantidad, 413.
Todo se valida antes de escribir nada, así un rechazo deja el estado guardado intacto.
Límites por subida: 4 millones de caracteres de cuerpo, 1000 canciones, 1000 tumbas,
1000 días de estadísticas, 100 ajustes, artista y título de hasta 300 caracteres,
letra de hasta 30.000, carátula de hasta 2048 y valor de ajuste de hasta 262.144.
Los tiempos deben estar entre 1970 y 2100 y el día de estadística debe ser una fecha
real con formato `AAAA-MM-DD`.

## Seguridad y límite de CPU

Contraseñas con PBKDF2-SHA256 de Web Crypto, sal aleatoria de 16 bytes e iteraciones
guardadas por usuario. Cloudflare Workers limita PBKDF2 a 100.000 iteraciones por llamada,
por debajo de las 600.000 que recomienda OWASP, así que se usan 100.000, el máximo de la
plataforma, compensado con límite de intentos por IP y correo y contraseña mínima de 10
caracteres. El registro admite como máximo 10 cuentas nuevas por IP en una hora (429 al
superarlo, contado como huella en `intentos_acceso`) y los cuerpos JSON que no son de
sincronización se rechazan por encima de 16.384 caracteres, así ninguna petición de
cuenta puede obligar a procesar un cuerpo enorme. En local, 100.000 iteraciones tardan
unos 18 ms en Node; el plan gratuito de Workers da 10 ms de CPU por petición, así que
hay que medir el acceso real una vez
desplegado: si Cloudflare corta por CPU, las salidas honestas son Workers Paid o acceso
con Google, no bajar las iteraciones a niveles inseguros.

## Pruebas locales

`node tools/probar-usuarios.mjs` levanta el esquema en SQLite en memoria y prueba registro,
duplicado, acceso, perfil, cambio de contraseña, cierre de sesión, permisos de
administrador y borrado de cuenta contra el código real de la API. De la fase 4 prueba la
lista admin sin huellas, promover y quitar administrador, la protección de la propia
cuenta, el borrado admin en cascada, la respuesta genérica de recuperación exista o no la
cuenta, huella y caducidad de 30 minutos, invalidación del enlace anterior, un solo uso,
caducidad, revocación de sesiones, el límite por IP y correo, el gancho de Resend con
`fetch` simulado (sin variables no envía; con variables envía el enlace y el token nunca
va en la respuesta) y la migración automática de `recuperaciones`. De sincronización
prueba subida y bajada, fusión de duplicados con acentos y mayúsculas, `veces` máximo,
favorito por fecha y en empate, tumba que no resucita ni con fecha igual, revival
posterior, estadísticas por máximo sin doble conteo al resincronizar, ajustes por fecha,
fusión de `estadisticas_detalle`, rechazos de validación sin tocar el estado, 401 sin
sesión, la migración automática desde el esquema de fase 1 y que borrar la cuenta
borra también canciones, tumbas, estadísticas y ajustes.
