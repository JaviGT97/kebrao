# Cuentas KEBRAO, fase 1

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
- `DELETE /api/cuenta` con `contrasena`
- `GET /api/admin/usuarios` solo con rol administrador

Las rutas con sesión piden la cabecera `Authorization: Bearer <token>`. El token solo se
devuelve al registrarse o iniciar sesión y en la base de datos se guarda su huella.

Entrar como invitado no necesita API: la radio y la identificación siguen funcionando sin
cuenta, con la biblioteca local en cada dispositivo, como hasta ahora.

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
administrador y borrado de cuenta contra el código real de la API.
