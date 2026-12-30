# Cuentas KEBRAO, fase 2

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
tocarla a mano: la primera sincronización (o el borrado de cuenta) migra sola, creando
la tabla `canciones_borradas` si falta y añadiendo a `canciones` las columnas
`actualizado_en` y `letra` si faltan. El esquema versionado ya incluye todo para
instalaciones nuevas. Las canciones antiguas sin `actualizado_en` se sirven con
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
- `DELETE /api/cuenta` con `contrasena` (borra también canciones, tumbas, estadísticas y ajustes)
- `GET /api/admin/usuarios` solo con rol administrador
- `GET /api/sincronizacion` baja el estado completo del usuario
- `POST /api/sincronizacion` sube el estado del dispositivo y devuelve el estado ya fusionado

Las rutas con sesión piden la cabecera `Authorization: Bearer <token>`. El token solo se
devuelve al registrarse o iniciar sesión y en la base de datos se guarda su huella.

Entrar como invitado no necesita API: la radio y la identificación siguen funcionando sin
cuenta, con la biblioteca local en cada dispositivo, como hasta ahora.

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
caracteres. En local, 100.000 iteraciones tardan unos 18 ms en Node; el plan gratuito de
Workers da 10 ms de CPU por petición, así que hay que medir el acceso real una vez
desplegado: si Cloudflare corta por CPU, las salidas honestas son Workers Paid o acceso
con Google, no bajar las iteraciones a niveles inseguros.

## Pruebas locales

`node tools/probar-usuarios.mjs` levanta el esquema en SQLite en memoria y prueba registro,
duplicado, acceso, perfil, cambio de contraseña, cierre de sesión, permisos de
administrador y borrado de cuenta contra el código real de la API. De sincronización
prueba subida y bajada, fusión de duplicados con acentos y mayúsculas, `veces` máximo,
favorito por fecha y en empate, tumba que no resucita ni con fecha igual, revival
posterior, estadísticas por máximo sin doble conteo al resincronizar, ajustes por fecha,
fusión de `estadisticas_detalle`, rechazos de validación sin tocar el estado, 401 sin
sesión, la migración automática desde el esquema de fase 1 y que borrar la cuenta
borra también canciones, tumbas, estadísticas y ajustes.
