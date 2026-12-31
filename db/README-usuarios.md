# Cuentas KEBRAO y portal admin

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

En producción la D1 `kebrao-usuarios` ya existe con un esquema anterior y no hay que
tocarla a mano: la primera petición con base de datos (todas salvo `GET /api/salud` y
`OPTIONS`) migra sola de forma idempotente. Crea si faltan las tablas
`canciones_borradas`, `recuperaciones`, `actividad` y `detecciones` con sus índices, y
añade si faltan las columnas `actualizado_en` y `letra` en `canciones`; `bloqueado`,
`bloqueado_en`, `motivo_bloqueo`, `debe_cambiar_contrasena`, `aparece_en_ranking`,
`foto_perfil` y `foto_actualizado_en` en `usuarios`; e `ip` y `ultimo_uso_en` en `sesiones`. El esquema versionado ya incluye todo para instalaciones nuevas. Las
canciones antiguas sin `actualizado_en` se sirven con `actualizadoEn` igual a su
`momento` hasta que una sincronización las actualice.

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
- `PUT /api/perfil/foto` con sesión y `foto` como data URL
  `data:image/jpeg;base64,...` o `data:image/webp;base64,...`: la imagen debe ser
  cuadrada, de 64 a 512 píxeles por lado (la web y la app la recortan a 256) y de
  90 KB como máximo ya comprimida; el servidor comprueba la cabecera real y las
  dimensiones, no solo el tipo declarado. Devuelve el `usuario` actualizado
- `DELETE /api/perfil/foto` con sesión: quita la foto y devuelve el `usuario`
  actualizado con `foto: null`
- `POST /api/salir` y `POST /api/salir-todas`
- `POST /api/cambiar-contrasena` con `actual` y `nueva`
- `DELETE /api/cuenta` con `contrasena` (borra también sesiones, recuperaciones, canciones,
  tumbas, estadísticas, ajustes y detecciones)
- `POST /api/detecciones` con sesión y `titulo`, `artista` y, opcionales, `genero`,
  `album`, `sello`, `lanzamiento` y `momento` ISO: guarda una identificación para el
  patrón de emisión (ver la sección de abajo)
- `GET /api/ranking?periodo=7dias|total` público, sin sesión: clasificaciones agregadas
  de la comunidad, solo con nombre visible (ver la sección de abajo)
- `PATCH /api/ranking/visibilidad` con sesión y `visible` verdadero o falso: entra o
  sale del ranking público; devuelve el `usuario` actualizado
- `POST /api/recuperacion` con `correo` (sin sesión; respuesta genérica idéntica exista o no
  la cuenta, con `envioActivado` según la configuración de correo)
- `POST /api/recuperacion/confirmar` con `token` y `contrasenaNueva` (sin sesión)
- `GET /api/admin/resumen` solo administrador: conteos (`usuarios`, `administradores`,
  `bloqueados`, altas de 7 y 30 días, accesos de 24 horas y 7 días, fallos de 24 horas,
  `sesionesActivas`, eventos de 24 horas), `serie` de 14 días con `dia`, `altas`,
  `accesos` y `fallos`, y `eventosRecientes` con los 20 últimos eventos de actividad
- `GET /api/admin/usuarios` solo administrador, con `busqueda`, `rol`,
  `estado` (`todos`, `activos`, `bloqueados`, `debe_cambiar`), `orden` (`recientes`,
  `antiguos`, `ultimo_acceso`, `correo`), `pagina` y `porPagina` (25 por defecto, 100
  máximo). Devuelve `usuarios` enriquecidos con `sesionesActivas`, `canciones`,
  `meGusta` y `ultimaActividadEn`, más `total`, `pagina`, `porPagina` y `paginas`. Sin
  parámetros sigue devolviendo `usuarios`, como antes
- `POST /api/admin/usuarios` solo administrador, con `correo`, `nombre`, `rol` y `modo`
  (`temporal` o `enlace`): 201 con `usuario` y, según el modo, `contrasenaTemporal` o
  `enlaceRecuperacion` (`/?recuperacion=TOKEN`) con `caducaEn` a 7 días. Duplicado, 409
- `GET /api/admin/usuarios/:id` solo administrador: `usuario` enriquecido, `sesiones`
  activas (`identificador`, `dispositivo`, `ip`, `creadoEn`, `ultimoUsoEn`, `caducaEn`,
  `actual`) y `actividad` con los 30 últimos eventos del usuario
- `PATCH /api/admin/usuarios/:id` solo administrador, acepta combinaciones de `rol`,
  `bloqueado`, `motivoBloqueo`, `nombre` y `restablecer` (`temporal` o `enlace`):
  devuelve `usuario` y, si se restablece, `contrasenaTemporal` o `enlaceRecuperacion`
  con `caducaEn`
- `DELETE /api/admin/usuarios/:id` solo administrador, borra al usuario y todos sus datos
- `DELETE /api/admin/usuarios/:id/sesiones` solo administrador, revoca todas sus sesiones
- `DELETE /api/admin/usuarios/:id/sesiones/:sesion` solo administrador, revoca una sesión
- `GET /api/admin/patron` solo administrador, con `usuario`
  (`todos`, `yo` o un identificador) y `dias` (7, 14, 30 o 90; 30 por defecto):
  patrón de emisión calculado en el servidor en hora de Europa/Madrid (ver abajo)
- `GET /api/admin/actividad` solo administrador, con `tipo`, `usuario` (identificador o
  correo), `busqueda`, `desde`, `hasta`, `pagina` y `porPagina`: devuelve `eventos` con
  `detalle` ya como objeto, `total`, `pagina`, `porPagina`, `paginas` y `tipos`
- `GET /api/sincronizacion` baja el estado completo del usuario
- `POST /api/sincronizacion` sube el estado del dispositivo y devuelve el estado ya fusionado

Las rutas con sesión piden la cabecera `Authorization: Bearer <token>`. El token solo se
devuelve al registrarse o iniciar sesión y en la base de datos se guarda su huella. El
perfil público incluye `bloqueado`, `bloqueadoEn`, `motivoBloqueo`,
`debeCambiarContrasena`, `apareceEnRanking`, `tieneFoto` y `fotoActualizadaEn`, nunca
huellas ni tokens. El campo `foto` (data URL o `null`) solo viaja en las respuestas
de la propia cuenta: registro, acceso, `GET` y `PATCH /api/perfil`,
`PUT` y `DELETE /api/perfil/foto` y `PATCH /api/ranking/visibilidad`. En las listas
de administración `foto` va siempre a `null` para no arrastrar imágenes, y
`tieneFoto` dice si esa cuenta tiene una. Todas las rutas admin vuelven a exigir
el rol `administrador` en cada petición, leído de la base de datos en ese momento.

Entrar como invitado no necesita API: la radio y la identificación siguen funcionando sin
cuenta, con la biblioteca local en cada dispositivo, como hasta ahora.


## Panel web separado de gestión

La gestión vive en `gestion.html`, separada de la web pública y de la app. Pide iniciar
sesión de nuevo, guarda el token solo en `sessionStorage` con claves propias y la API
exige rol `administrador` en cada petición, así que separar la página no es la seguridad.
Un administrador puede ver el resumen, el patrón de emisión y la actividad, buscar y
filtrar usuarios, crear
cuentas con contraseña temporal o enlace de recuperación, editar nombre y rol, bloquear
y desbloquear con motivo, restablecer contraseñas, revocar sesiones y borrar usuarios
con todos sus datos sincronizados (sesiones, recuperaciones, canciones, tumbas,
estadísticas, ajustes y detecciones). Su propia cuenta está protegida en el panel: no puede cambiarse
el rol, bloquearse, restablecerse, revocarse las sesiones ni borrarse; la API responde
403. Para borrar su propia cuenta sigue existiendo `DELETE /api/cuenta` con su
contraseña. Borrar o degradar a otro administrador sí está permitido, así que conviene
tener claro quién tiene el rol.

Crear con modo `temporal` genera una contraseña fuerte y legible en bloques separados
por guiones, que solo se devuelve esa vez en la respuesta; crear con modo `enlace` deja
una contraseña aleatoria inutilizable y un enlace de recuperación de 7 días para que la
persona elija la suya. En ambos casos, y también al restablecer, la cuenta queda con
`debeCambiarContrasena`: puede iniciar sesión, ver su perfil, cambiar la contraseña,
salir, salir de todas y borrar su cuenta, pero el resto de rutas responde 403 con
`codigo: "cambio_contrasena_requerido"` hasta que la cambie. Cambiarla con sesión o
confirmar un enlace de recuperación limpia esa marca. Restablecer revoca las sesiones y
los enlaces anteriores.

## Patrón de emisión y ranking de la comunidad

La app, cuando identifica un tema con sesión iniciada, puede enviarlo a
`POST /api/detecciones` con `titulo`, `artista` y, si los tiene, `genero`, `album`,
`sello`, `lanzamiento` y `momento` en ISO (sin `momento` se usa la hora del servidor).
Como invitado no se envía nada: sin sesión la ruta responde 401, y una cuenta bloqueada
o con cambio de contraseña pendiente recibe el mismo 403 que en sincronización. Título y
artista son obligatorios y todos los textos admiten hasta 300 caracteres; el `momento`
no puede estar más de 15 minutos en el futuro ni más de 7 días atrás. Si la misma cuenta
ya detectó el mismo tema (artista y título normalizados, sin acentos ni mayúsculas)
dentro de una ventana de 8 minutos, responde 200 con
`{"guardada": false, "duplicada": true}` y no inserta nada; si es nueva, 201 con
`{"guardada": true}`. Cada fila guarda identificador, usuario, correo, título, artista,
clave normalizada, género, álbum, sello, lanzamiento, `detectado_en` y `creado_en`, con
índices por fecha, por usuario y fecha y por clave y fecha. La retención es de 180 días:
cada escritura poda las detecciones más antiguas. Borrar la cuenta, por el propio usuario
o desde el panel, borra también sus detecciones. No se registra actividad por cada
detección, para no inundar el registro.

`GET /api/admin/patron` es solo para administradores (401 sin sesión, 403 sin rol) y
acepta `usuario=todos|yo|<identificador>` y `dias=7|14|30|90` (30 por defecto; valores
fuera de eso, 400, y usuario inexistente, 404). Todo se calcula en el servidor con la
zona Europe/Madrid y se devuelve en una sola respuesta: `generadoEn`, `periodo`
(`dias`, `desde`, `hasta`), `filtro`, `usuariosDisponibles` (identificador, correo,
nombre, detecciones en el periodo y `esYo`, para el selector del panel), `totales`
(detecciones, canciones y artistas distintos, usuarios, primera y última), `topCanciones`
(10, con veces, cuentas, última vez, intervalo medio en minutos entre detecciones del
mismo tema o `null` si solo hay una, y sus tres horas punta), `topArtistas` (10, con
veces, temas distintos, cuentas y última vez), `mapaCalor` de 7 días (lunes a domingo)
por 24 horas, `franjasFuertes` (las 5 casillas día-hora con más detecciones y su
porcentaje), `juntas` (parejas de temas detectados seguidos, a 15 minutos o menos, al
menos dos veces, hasta 8), `comparacion` y `avisos`.

La comparación es siempre de los últimos 7 días frente a los 7 anteriores, con el mismo
filtro de usuario, sea cual sea el periodo elegido: `actual7` y `anterior7` con sus
conteos, `textoValoracion` generado por reglas en lenguaje llano, `temasNuevos` y
`temasDesaparecidos` (hasta 5; vacíos si alguna semana no tiene datos, para no inventar
novedades), `concentracionActual` y `concentracionAnterior` (porcentaje de detecciones
que suman los cinco temas más detectados, o `null` sin datos) y `variedad` (temas
distintos por detección en cada semana, o `null`). Cada detección cuenta una vez: si
varias cuentas identifican el mismo tema a la vez, son varias detecciones, y el panel lo
dice tal cual en vez de fingir emisiones exactas.

Los `avisos` usan umbrales prudentes y nunca se inventan con pocos datos: tema disparado
(5 o más detecciones esta semana, al menos el doble que la anterior y 4 o más de
diferencia), caída de detecciones (semana anterior con 20 o más y caída del 40 % o más),
caída de variedad (ambas semanas con 20 o más y la proporción de temas distintos baja
0,15 o más) y franja fuerte que se mueve (ambas semanas con 20 o más, hora punta con el
20 % o más de las detecciones en cada semana y desplazamiento de 3 horas o más). Si el
periodo tiene menos de 10 detecciones o alguna de las dos semanas está vacía, el aviso es
de datos insuficientes; si una semana tiene menos de 10, la comparación se marca como
orientativa. En el panel, la sección «Patrón» muestra filtros por cuenta y periodo, la
valoración destacada, los avisos, las tarjetas de totales, los tops con barras e
intervalos, el mapa de calor día por hora con leyenda, las franjas fuertes, las parejas
que suenan juntas y las novedades de la semana, con un estado vacío honesto mientras no
haya detecciones.

El ranking público, `GET /api/ranking?periodo=7dias|total` (7 días por defecto; otro
valor, 400), no pide sesión y devuelve solo agregados seguros: top 10 por categoría con
`posicion`, `nombre` (el nombre visible, o «Oyente KEBRAO» si la cuenta no tiene nombre),
`foto` (la foto de perfil como data URL, o `null` si esa cuenta no tiene) y `valor`.
La foto solo sale de cuentas que aparecen en el ranking: quien sale deja de exponerla
al momento, aunque su foto sigue en su perfil propio. Nunca salen correos ni
identificadores. Las categorías son `identificaciones`
(detecciones en el periodo), `cancionesDistintas` (temas distintos detectados),
`horasEscuchadas` (segundos de escucha sincronizados; en 7 días, los últimos 7 días de
calendario en hora de Madrid hasta hoy) y `meGusta` (temas en Me gusta; en 7 días, los
actualizados esa semana). En el total, identificaciones y canciones distintas cuentan lo
conservado, es decir, los últimos 180 días. Quedan fuera las cuentas bloqueadas y las que
hayan salido del ranking. Como antiabuso hay un límite de 120 consultas por minuto e IP
(429 al superarlo) y la respuesta lleva `Cache-Control: public, max-age=30`, así que un
cambio de visibilidad puede tardar hasta medio minuto en verse en una copia cacheada.

Aparecer en el ranking es lo normal al crear la cuenta (columna `aparece_en_ranking` a 1
por defecto, también en cuentas antiguas al migrar). Con sesión,
`PATCH /api/ranking/visibilidad` con `{"visible": false}` sale de todas las categorías y
con `true` vuelve; el perfil público lo refleja en `apareceEnRanking`, la web lo ofrece
como interruptor en la cuenta y el cambio queda en la actividad como `cambio_ranking`.
Subir o quitar la foto queda como `cambio_foto`, con el tipo, los bytes y las
dimensiones en el detalle, nunca la imagen; hay un límite de 30 cambios por hora y
cuenta.
Como invitado no se aparece ni se sube ningún dato, aunque el ranking sí se puede ver.

## Bloqueos y actividad

Bloquear una cuenta revoca al momento sus sesiones y sus enlaces de recuperación y
guarda fecha y motivo. Si intenta entrar con la contraseña correcta, la API responde 403
con `codigo: "cuenta_bloqueada"` y el mensaje «Esta cuenta está bloqueada. Contacta con
el administrador de KEBRAO.», sin crear sesión; con la contraseña mala sigue siendo el
401 genérico de siempre, para no revelar nada a quien no conoce la contraseña. Una
sesión que ya existiera de una cuenta bloqueada recibe ese mismo 403 en todo salvo en
`POST /api/salir`. Desbloquear limpia fecha y motivo.

La tabla `actividad` registra registro, accesos correctos, fallidos y bloqueados,
cierres de sesión, cambios de contraseña y de nombre, sincronizaciones (como máximo una
por usuario y hora, con conteos), recuperaciones solicitadas (solo si la cuenta existe,
sin cambiar la respuesta genérica) y completadas, borrado de cuenta y todas las acciones
admin: crear, bloquear, desbloquear, cambiar rol, borrar, revocar sesiones, restablecer
y editar. Cada evento guarda actor y objetivo con su correo, para que el registro
sobreviva aunque la cuenta se borre, el resultado, la IP de conexión
(`CF-Connecting-IP`, recortada), el dispositivo o agente recortado y un detalle JSON
seguro y truncado. Nunca se guardan contraseñas, contraseñas temporales, tokens ni
huellas. La retención es de 90 días: cada escritura en `actividad` poda los eventos de
más de 90 días. Las sesiones guardan también su IP y su último uso, que se actualiza
cuando han pasado más de 10 minutos desde el anterior.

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
Confirmar un enlace limpia también `debeCambiarContrasena`. Los enlaces que crea un
administrador al crear o restablecer una cuenta usan la misma tabla y el mismo flujo de
confirmación, pero caducan en 7 días en vez de 30 minutos y se entregan en la respuesta
del panel como `/?recuperacion=TOKEN`, sin enviar correo. Bloquear una cuenta revoca
también estos enlaces.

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
derechos en el correo público de Javier. Con el portal admin se guardan además la IP y
el último uso de cada sesión y el registro de actividad con IP y dispositivo, con
retención de 90 días; el texto de privacidad de la web y de la app debe reflejarlo. La
web incluye además las detecciones con cuenta (canción, artista, hora y datos del tema,
para el patrón de emisión, 180 días, solo administradores, invitado no envía) y el
ranking público (solo nombre visible y cifras agregadas, cómo salir desde la cuenta,
invitado no aparece). Si cambia lo que se guarda, hay que actualizar esa sección a la
vez que el código.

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
administrador y borrado de cuenta contra el código real de la API. Del portal admin
prueba el resumen con su serie de 14 días, la lista sin parámetros y con búsqueda, rol,
estado, orden y paginación, el detalle con sesiones y actividad, crear y restablecer
con contraseña temporal y con enlace de 7 días, que `debeCambiarContrasena` bloquea la
sincronización y se limpia al cambiarla, bloquear con motivo (403 `cuenta_bloqueada` con
la contraseña correcta, 401 genérico con la mala, revocación de sesiones y
recuperaciones), desbloquear, la sesión existente de un bloqueado, revocar una sesión y
todas, la protección de la propia cuenta, el 403 de quien no es administrador, la
actividad con IP y dispositivo, su poda de 90 días, sus filtros y paginación, que el
registro sobrevive al borrado con los correos, que ningún secreto aparece en actividad y
la migración automática de `actividad` y las columnas nuevas. De recuperación prueba la
respuesta genérica exista o no la cuenta, huella y caducidad de 30 minutos, invalidación
del enlace anterior, un solo uso, caducidad, revocación de sesiones, el límite por IP y
correo, el gancho de Resend con `fetch` simulado (sin variables no envía; con variables
envía el enlace y el token nunca va en la respuesta) y la migración automática de
`recuperaciones`. De sincronización prueba subida y bajada, fusión de duplicados con
acentos y mayúsculas, `veces` máximo, favorito por fecha y en empate, tumba que no
resucita ni con fecha igual, revival posterior, estadísticas por máximo sin doble conteo
al resincronizar, ajustes por fecha, fusión de `estadisticas_detalle`, rechazos de
validación sin tocar el estado, 401 sin sesión, el registro de sincronización una vez
por hora, la migración automática desde el esquema de fase 1 y que borrar la cuenta
borra también canciones, tumbas, estadísticas y ajustes. De detecciones y patrón prueba
el 401 de invitado, la deduplicación de 8 minutos con acentos y mayúsculas, la validación
de textos y de momento, la poda de 180 días, el patrón con totales, tops, intervalos,
mapa de calor en hora de Madrid, franjas, parejas, comparación de 7 días con valoración,
temas nuevos y desaparecidos, concentración, variedad y avisos por umbral, el estado
vacío honesto, los filtros por usuario y periodo, el 403 de quien no es administrador y
que borrar la cuenta borra sus detecciones. Del ranking prueba el acceso público sin
sesión, los periodos de 7 días y total en las cuatro categorías, el alias «Oyente
KEBRAO» sin correo ni identificadores en la respuesta, la salida y vuelta al ranking con
el interruptor de cuenta y que el invitado no aparece.
