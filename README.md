<div align="center">

# KEBR<span style="color:#C8FF2E">A</span>O

**Breakbeat radio · 24/7**

El breakbeat no para. Tú tampoco.

[![Escuchar en directo](https://img.shields.io/badge/▶_ESCUCHAR-EN_DIRECTO-C8FF2E?style=for-the-badge&labelColor=070707)](https://javigt97.github.io/kebrao/)

![HTML5](https://img.shields.io/badge/HTML5-070707?style=flat-square&logo=html5&logoColor=C8FF2E)
![JavaScript](https://img.shields.io/badge/JavaScript-070707?style=flat-square&logo=javascript&logoColor=C8FF2E)
![Web Audio](https://img.shields.io/badge/Web_Audio_API-070707?style=flat-square&logoColor=C8FF2E)
![Cloudflare](https://img.shields.io/badge/Cloudflare_Pages-070707?style=flat-square&logo=cloudflare&logoColor=C8FF2E)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-070707?style=flat-square&logo=github&logoColor=C8FF2E)

</div>

---

## Qué es

KEBRAO es una radio online de breakbeat que emite las 24 horas. Esta es su página de escucha: una sola página, sin anuncios y sin vueltas. Abrir, darle al play y sonar. La cuenta es opcional: como invitado todo queda en el navegador y con cuenta se sincronizan biblioteca, estadísticas y ajustes con la app.

Está pensada para el móvil primero, pero funciona igual en el ordenador, la tablet o la tele del salón.

## Qué trae el reproductor

| Función | Detalle |
| --- | --- |
| **Directo 24/7** | Reconexión automática si se corta la señal |
| **Visualizador** | Barras desplazadas al ritmo del audio real |
| **Modos de sonido** | Natural, Nitidez, Graves y Voz |
| **Amplificación** | Hasta +15 dB con limitador, para altavoces flojos sin distorsión |
| **Volumen** | Independiente del volumen del dispositivo |
| **Temporizador** | Apagado automático en 15, 30, 60 o 90 minutos |
| **Controles del sistema** | Play y pausa desde la pantalla de bloqueo y los auriculares |
| **Compartir** | Enlace directo con el botón de compartir del móvil |
| **Memoria** | Recuerda tu volumen, modo de sonido y amplificación |
| **Cuenta opcional** | Iniciar sesión, crear cuenta o entrar como invitado |
| **Gestión separada** | Panel web aparte, solo con rol administrador: ver usuarios, promoverlos o borrarlos |
| **Privacidad** | Sección en la propia página: qué se guarda, para qué y cómo borrarlo |
| **Biblioteca** | Historial y Me gusta sincronizados con la app, con búsqueda y exportación |
| **Canción** | Pantalla completa de la última canción identificada: portada, información, Me gusta y enlaces a YouTube Music y SoundCloud |
| **Estadísticas** | Tiempo de escucha, identificaciones, acierto, artistas y canciones más oídas |

> Consejo de altavoz Bluetooth: pon el volumen del móvil al máximo y ajusta la amplificación según el altavoz. Si notas saturación, baja unos dB.

## Cómo está montado

```mermaid
flowchart LR
    A[Servidor de emisión] -->|audio| B[Proxy HTTPS<br/>Cloudflare Pages Function]
    B -->|audio con CORS| C[Reproductor web<br/>GitHub Pages]
    C --> D[Ecualizador + ganancia<br/>+ limitador]
    D --> E[Tus oídos]
```

La página es HTML, CSS y JavaScript sin frameworks ni dependencias. El sonido pasa por el mismo motor que la app Android, portado a un AudioWorklet (`assets/motor-audio.js`): ecualizador, ganancia, compresor suave y limitador con anticipación, con la misma respuesta medida. Si el navegador no soporta AudioWorklet, cae a la cadena clásica de Web Audio.

El audio pasa por un proxy HTTPS propio por dos motivos:

1. **La dirección del servidor de emisión no aparece** ni en la página ni en este repositorio. Vive solo como variable secreta en Cloudflare.
2. **El navegador puede procesar el audio** —ecualizador, amplificación y visualizador— porque el proxy sirve la señal con CORS y por HTTPS.

## Estructura

```text
kebrao/
├── index.html              Página y reproductor
├── gestion.html            Panel web separado de gestión
├── manifest.webmanifest    Instalable como app en el móvil
├── assets/icon.svg         Icono
├── assets/motor-audio.js   Motor de audio de la web (AudioWorklet, el mismo que la app)
├── assets/cuenta-web.js    Cuenta, invitado, biblioteca y estadísticas de la web
├── assets/cuenta-web.css   Estilos de cuenta y biblioteca
├── assets/gestion-web.js    Acceso y gestión de usuarios del panel separado
├── assets/gestion-web.css   Estilos del panel separado
├── functions/api/          API de cuentas y sincronización en Cloudflare
├── functions/stream.js     Proxy HTTPS de la emisión
├── wrangler.toml           Configuración de Cloudflare Pages
├── android/                App Android nativa (Kotlin + Media3)
├── tools/audiotest/        Pruebas medidas del motor de audio (Java puro)
└── .nojekyll               Publicación directa en GitHub Pages
```

## App Android

En `android/` vive la app nativa de KEBRAO para Android (Kotlin + Media3), para llevar la radio en el bolsillo con controles en la notificación y la pantalla de bloqueo.

- **Segundo plano de verdad:** si grabas un audio, entra una llamada o suena otra app, la radio se pausa sola y **vuelve sola** al terminar, reconectando al directo.
- **Cierre limpio:** al cerrar la app desde recientes, la radio se para y la notificación desaparece.
- **Motor de audio propio** (ecualizador, ganancia, compresor suave y limitador con anticipación) dentro de la app: suena igual en todos los móviles y no depende de los efectos del fabricante. Hasta +15 dB sin pasar de -1 dBFS.
- Suena a través del mismo proxy HTTPS, así que la dirección del servidor tampoco aparece en la app.

Para compilarla hace falta Android Studio o Gradle con el SDK de Android:

```bash
cd android
gradle assembleRelease
```

El APK sale en `android/app/build/outputs/apk/release/`.

### Probar el motor de audio

El motor (`android/.../audio/KebraoDsp.java`) no depende de Android, así que se mide en cualquier ordenador con Java 17+:

```bash
javac -encoding UTF-8 -d /tmp/dsp android/app/src/main/java/com/kebrao/radio/audio/KebraoDsp.java tools/audiotest/DspTest.java
java -cp /tmp/dsp DspTest
```

Comprueba respuesta del ecualizador, exactitud de la ganancia, curva del compresor, techo del limitador con señales de peor caso, distorsión, latencia y velocidad. El workflow de GitHub lo ejecuta antes de compilar el APK.

## Copia de seguridad (formato v1)

La app y la web exportan e importan el mismo archivo JSON, sin contraseñas ni sesiones. La raíz lleva exactamente `aplicacion` (`"KEBRAO"`), `versionCopia` (`1`), `creadoEn` (fecha ISO 8601 en UTC), `origen` (`"app"` o `"web"`), `canciones`, `borradas`, `estadisticas` y `ajustes`.

- Cada canción lleva exactamente `artista`, `titulo`, `momento`, `actualizadoEn`, `favorito`, `caratula`, `veces`, `genero`, `album`, `sello`, `lanzamiento` y `letra`. Los momentos son milisegundos desde la época Unix y `favorito` marca Me gusta.
- Cada registro de `borradas` lleva `artista`, `titulo` y `borradoEn`: es la tumba que impide que una canción borrada resucite al fusionar.
- `estadisticas` lleva exactamente `inicio` (milisegundos, `0` si se desconoce), `dias`, `escuchaPorHoraMs` (24 enteros, milisegundos por hora del día), `intentos` y `correctas`. Cada día lleva `dia` (`AAAA-MM-DD`), `milisegundosEscucha`, `identificaciones`, `aciertos` y `meGusta`.
- `ajustes` solo admite `sonido_eq` (`"0"`–`"3"`), `ganancia_db` (`"0"`–`"15"`), `automatico` y `aviso_favorito` (`"true"`/`"false"`), `intervalo_min` (`"1"`, `"2"`, `"3"` o `"5"`) y `volumen_web` (`"0"`–`"100"`), cada uno como `{ "valor": texto, "actualizadoEn": milisegundos }`. Al importar también se aceptan `"1"`/`"0"` en `aviso_favorito` y se normalizan.

La importación valida el archivo entero antes de tocar nada (campos exactos, tipos, rangos, duplicados y fechas) y después fusiona sin duplicar canciones: gana la actualización más reciente, en las estadísticas se conserva el valor mayor de cada día y un ajuste solo se aplica si no es más antiguo que el local. Hay un ejemplo válido en `tools/ejemplo-copia-v1.json`.

## Probarlo en local

```bash
git clone https://github.com/JaviGT97/kebrao.git
cd kebrao
python3 -m http.server 8000
```

Y abre `http://localhost:8000`. El reproductor tirará del proxy público, así que suena sin configurar nada.

## Despliegue

- **Web:** GitHub Pages, rama `main`, carpeta raíz.
- **Proxy y cuentas:** Cloudflare Pages con `functions/stream.js`, la API de cuentas y la base D1 `kebrao-usuarios`. La variable secreta `EMISION_URL` apunta al servidor de emisión y nunca se sube al repositorio.
- **Recuperación de contraseña:** el flujo está hecho (enlace de un solo uso, 30 minutos), pero el envío por correo aún no está activado: falta dominio verificado y servicio de correo transaccional. Detalle y variables en `db/README-usuarios.md`.

## Identidad

Negro `#070707`, blanco hueso `#F4F1E8` y lima ácido `#C8FF2E`, con la A de KEBRAO en lima. Eslogan: «El breakbeat no para. Tú tampoco.». Iconos Material, textos directos y sin adornos: como un cartel de rave pegado en una pared de Sevilla.

---

<div align="center">

**KEBRAO · BREAKBEAT 24/7**

Si satura, baja unos dB.

</div>
