const ITERACIONES = 100000;
const DIAS_SESION = 90;
const VENTANA_INTENTOS_MS = 15 * 60 * 1000;
const MAXIMO_FALLOS = 5;
const MAXIMO_CANCIONES_SINCRONIZACION = 1000;
const MAXIMO_BORRADAS_SINCRONIZACION = 1000;
const MAXIMO_ESTADISTICAS_SINCRONIZACION = 1000;
const MAXIMO_AJUSTES_SINCRONIZACION = 100;
const MAXIMO_CARACTERES_SINCRONIZACION = 4 * 1024 * 1024;
const MAXIMO_CARACTERES_LETRA = 30000;
const MAXIMO_CARACTERES_AJUSTE = 262144;
const MAXIMO_MOMENTO = Date.UTC(2100, 0, 1);
const MINUTOS_RECUPERACION = 30;
const MAXIMO_SOLICITUDES_RECUPERACION_IP = 3;
const MAXIMO_SOLICITUDES_RECUPERACION_CORREO = 5;
const VENTANA_RECUPERACION_CORREO_MS = 60 * 60 * 1000;
const MAXIMO_FALLOS_CONFIRMACION = 10;
const MAXIMO_REGISTROS_POR_IP = 10;
const VENTANA_REGISTRO_MS = 60 * 60 * 1000;
const MAXIMO_CARACTERES_CUERPO = 16384;
const basesMigradas = new WeakSet();
const ORIGENES_PERMITIDOS = new Set([
  "https://javigt97.github.io",
  "https://kebrao-stream.pages.dev"
]);

function aHex(bytes) {
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}

function desdeHex(texto) {
  const bytes = new Uint8Array(texto.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(texto.substr(i * 2, 2), 16);
  return bytes;
}

function aleatorioHex(bytes) {
  return aHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function huellaTexto(texto) {
  const resumen = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return aHex(new Uint8Array(resumen));
}

async function huellaContrasena(contrasena, salHex, iteraciones) {
  const clave = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(contrasena), "PBKDF2", false, ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: desdeHex(salHex), iterations: iteraciones },
    clave, 256
  );
  return aHex(new Uint8Array(bits));
}

function igualesSeguro(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diferencia = 0;
  for (let i = 0; i < a.length; i++) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

function normalizarCorreo(correo) {
  return typeof correo === "string" ? correo.trim().toLowerCase() : "";
}

function correoValido(correo) {
  return correo.length >= 5 && correo.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo);
}

function contrasenaValida(contrasena) {
  return typeof contrasena === "string" && contrasena.length >= 10 && contrasena.length <= 200;
}

function nombreValido(nombre) {
  return typeof nombre === "string" && nombre.trim().length <= 60;
}

function cabeceras(peticion) {
  const origen = peticion.headers.get("Origin") || "";
  const cab = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };
  if (ORIGENES_PERMITIDOS.has(origen)) {
    cab["Access-Control-Allow-Origin"] = origen;
    cab["Vary"] = "Origin";
    cab["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS";
    cab["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
  }
  return cab;
}

function respuesta(peticion, estado, datos) {
  return new Response(JSON.stringify(datos), { status: estado, headers: cabeceras(peticion) });
}

function error(peticion, estado, mensaje) {
  return respuesta(peticion, estado, { error: mensaje });
}

async function leerJson(peticion) {
  const longitud = Number(peticion.headers.get("Content-Length") || 0);
  if (longitud > MAXIMO_CARACTERES_CUERPO) return null;
  try {
    const texto = await peticion.text();
    if (texto.length > MAXIMO_CARACTERES_CUERPO) return null;
    const datos = JSON.parse(texto);
    return datos && typeof datos === "object" && !Array.isArray(datos) ? datos : {};
  } catch {
    return null;
  }
}

function perfilPublico(usuario) {
  return {
    identificador: usuario.identificador,
    correo: usuario.correo,
    nombre: usuario.nombre_visible,
    rol: usuario.rol,
    creadoEn: usuario.creado_en,
    ultimoAccesoEn: usuario.ultimo_acceso_en
  };
}

async function crearSesion(base, usuario, dispositivo) {
  const token = aleatorioHex(32);
  const ahora = new Date();
  const caduca = new Date(ahora.getTime() + DIAS_SESION * 24 * 60 * 60 * 1000);
  await base.prepare(
    "INSERT INTO sesiones (identificador, usuario, huella_token, dispositivo, creado_en, caduca_en) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(
    aleatorioHex(16), usuario.identificador, await huellaTexto(token),
    typeof dispositivo === "string" ? dispositivo.slice(0, 80) : "",
    ahora.toISOString(), caduca.toISOString()
  ).run();
  return { token, caducaEn: caduca.toISOString() };
}

async function usuarioDeSesion(base, peticion) {
  const autorizacion = peticion.headers.get("Authorization") || "";
  const coincidencia = autorizacion.match(/^Bearer\s+([a-f0-9]{64})$/i);
  if (!coincidencia) return null;
  const huella = await huellaTexto(coincidencia[1].toLowerCase());
  const fila = await base.prepare(
    "SELECT u.*, s.identificador AS sesion FROM sesiones s JOIN usuarios u ON u.identificador = s.usuario WHERE s.huella_token = ? AND s.caduca_en > ?"
  ).bind(huella, new Date().toISOString()).first();
  return fila || null;
}

async function claveIntentos(peticion, correo) {
  const ip = peticion.headers.get("CF-Connecting-IP") || "sin-ip";
  return huellaTexto(ip + "|" + correo);
}

async function bloqueadoPorIntentos(base, clave, ventanaMs = VENTANA_INTENTOS_MS, maximo = MAXIMO_FALLOS) {
  const desde = new Date(Date.now() - ventanaMs).toISOString();
  const fila = await base.prepare(
    "SELECT COUNT(*) AS fallos FROM intentos_acceso WHERE clave = ? AND exito = 0 AND creado_en > ?"
  ).bind(clave, desde).first();
  return Boolean(fila && fila.fallos >= maximo);
}

async function registrarIntento(base, clave, exito) {
  await base.prepare(
    "INSERT INTO intentos_acceso (clave, exito, creado_en) VALUES (?, ?, ?)"
  ).bind(clave, exito ? 1 : 0, new Date().toISOString()).run();
  const limite = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  await base.prepare("DELETE FROM intentos_acceso WHERE creado_en < ?").bind(limite).run();
}

async function registrar(contexto, base, datos) {
  const correo = normalizarCorreo(datos.correo);
  const nombre = typeof datos.nombre === "string" ? datos.nombre.trim() : "";
  if (!correoValido(correo)) return error(contexto.request, 400, "Correo no válido.");
  if (!contrasenaValida(datos.contrasena)) {
    return error(contexto.request, 400, "La contraseña debe tener al menos 10 caracteres.");
  }
  if (!nombreValido(nombre)) return error(contexto.request, 400, "Nombre no válido.");
  const claveRegistro = await claveIntentos(contexto.request, "registro");
  if (await bloqueadoPorIntentos(base, claveRegistro, VENTANA_REGISTRO_MS, MAXIMO_REGISTROS_POR_IP)) {
    return error(contexto.request, 429,
      "Demasiadas cuentas creadas desde esta conexión. Espera una hora e inténtalo de nuevo.");
  }
  const existente = await base.prepare("SELECT identificador FROM usuarios WHERE correo = ?").bind(correo).first();
  if (existente) return error(contexto.request, 409, "Ese correo ya tiene una cuenta. Inicia sesión.");
  const sal = aleatorioHex(16);
  const usuario = {
    identificador: aleatorioHex(16),
    correo,
    nombre_visible: nombre,
    rol: "usuario",
    creado_en: new Date().toISOString(),
    ultimo_acceso_en: null
  };
  await base.prepare(
    "INSERT INTO usuarios (identificador, correo, huella_contrasena, sal_contrasena, iteraciones, nombre_visible, rol, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    usuario.identificador, correo,
    await huellaContrasena(datos.contrasena, sal, ITERACIONES),
    sal, ITERACIONES, nombre, "usuario", usuario.creado_en
  ).run();
  await registrarIntento(base, claveRegistro, false);
  const sesion = await crearSesion(base, usuario, datos.dispositivo);
  return respuesta(contexto.request, 201, { usuario: perfilPublico(usuario), sesion });
}

async function acceder(contexto, base, datos) {
  const correo = normalizarCorreo(datos.correo);
  if (!correoValido(correo) || typeof datos.contrasena !== "string" || datos.contrasena.length > 200) {
    return error(contexto.request, 400, "Datos de acceso no válidos.");
  }
  const clave = await claveIntentos(contexto.request, correo);
  if (await bloqueadoPorIntentos(base, clave)) {
    return error(contexto.request, 429, "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.");
  }
  const usuario = await base.prepare("SELECT * FROM usuarios WHERE correo = ?").bind(correo).first();
  const sal = usuario ? usuario.sal_contrasena : "00".repeat(16);
  const iteraciones = usuario ? usuario.iteraciones : ITERACIONES;
  const huella = await huellaContrasena(datos.contrasena, sal, iteraciones);
  if (!usuario || !igualesSeguro(huella, usuario.huella_contrasena)) {
    await registrarIntento(base, clave, false);
    return error(contexto.request, 401, "Correo o contraseña incorrectos.");
  }
  await registrarIntento(base, clave, true);
  usuario.ultimo_acceso_en = new Date().toISOString();
  await base.prepare("UPDATE usuarios SET ultimo_acceso_en = ? WHERE identificador = ?")
    .bind(usuario.ultimo_acceso_en, usuario.identificador).run();
  const sesion = await crearSesion(base, usuario, datos.dispositivo);
  return respuesta(contexto.request, 200, { usuario: perfilPublico(usuario), sesion });
}

async function asegurarMigracion(base) {
  if (basesMigradas.has(base)) return;
  await base.prepare(
    "CREATE TABLE IF NOT EXISTS canciones_borradas (" +
    "usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE, " +
    "artista TEXT NOT NULL, titulo TEXT NOT NULL, " +
    "artista_normalizado TEXT NOT NULL, titulo_normalizado TEXT NOT NULL, " +
    "borrado_en INTEGER NOT NULL DEFAULT 0, " +
    "PRIMARY KEY (usuario, artista_normalizado, titulo_normalizado))"
  ).run();
  await base.prepare(
    "CREATE TABLE IF NOT EXISTS recuperaciones (" +
    "identificador TEXT PRIMARY KEY, " +
    "usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE, " +
    "huella_token TEXT NOT NULL UNIQUE, " +
    "creado_en TEXT NOT NULL, caduca_en TEXT NOT NULL, usado_en TEXT)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS recuperaciones_por_usuario ON recuperaciones(usuario)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS recuperaciones_por_caducidad ON recuperaciones(caduca_en)"
  ).run();
  const columnas = [
    "ALTER TABLE canciones ADD COLUMN actualizado_en INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE canciones ADD COLUMN letra TEXT NOT NULL DEFAULT ''"
  ];
  for (const sentencia of columnas) {
    try {
      await base.prepare(sentencia).run();
    } catch (fallo) {
      const mensaje = String(fallo && fallo.message ? fallo.message : fallo);
      if (!/duplicate column|already exists/i.test(mensaje)) throw fallo;
    }
  }
  basesMigradas.add(base);
}

function errorValidacion(mensaje, estado = 400) {
  const fallo = new Error(mensaje);
  fallo.estado = estado;
  return fallo;
}

function esObjeto(valor) {
  return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor);
}

function normalizarClave(texto) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}

function claveCancion(artista, titulo) {
  return normalizarClave(artista) + "\n" + normalizarClave(titulo);
}

function momentoDesdeTexto(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) return Math.floor(valor);
  if (typeof valor === "string" && /^\d+$/.test(valor.trim())) return Number(valor.trim());
  const momento = Date.parse(valor);
  return Number.isFinite(momento) ? momento : 0;
}

function textoDesdeMomento(momento) {
  return new Date(momento).toISOString();
}

function validarTexto(valor, campo, maximo, obligatorio) {
  if (valor === undefined && !obligatorio) return "";
  if (typeof valor !== "string") throw errorValidacion(campo + " debe ser texto.");
  const texto = valor.trim();
  if (obligatorio && !texto) throw errorValidacion(campo + " no puede estar vacío.");
  if (texto.length > maximo) {
    throw errorValidacion(campo + " supera los " + maximo + " caracteres permitidos.");
  }
  return texto;
}

function validarMomento(valor, campo, defecto = null) {
  if (valor === undefined && defecto !== null) return defecto;
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0 || valor > MAXIMO_MOMENTO) {
    throw errorValidacion(campo + " debe ser un momento en milisegundos válido.");
  }
  return Math.floor(valor);
}

function validarEntero(valor, campo, minimo, maximo, defecto) {
  if (valor === undefined) return defecto;
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw errorValidacion(campo + " debe ser un entero entre " + minimo + " y " + maximo + ".");
  }
  return valor;
}

function validarArtistaTitulo(datos, campo) {
  const artista = validarTexto(datos.artista, campo + ".artista", 300, true);
  const titulo = validarTexto(datos.titulo, campo + ".titulo", 300, true);
  if (!normalizarClave(artista) || !normalizarClave(titulo)) {
    throw errorValidacion(campo + ".artista y " + campo + ".titulo deben contener letras o números.");
  }
  return { artista, titulo };
}

function validarCancion(datos, indice) {
  const campo = "canciones[" + indice + "]";
  if (!esObjeto(datos)) throw errorValidacion(campo + " debe ser un objeto.");
  const { artista, titulo } = validarArtistaTitulo(datos, campo);
  const momento = validarMomento(datos.momento, campo + ".momento");
  let favorito = false;
  if (datos.favorito !== undefined) {
    if (typeof datos.favorito === "boolean") favorito = datos.favorito;
    else if (datos.favorito === 0 || datos.favorito === 1) favorito = datos.favorito === 1;
    else throw errorValidacion(campo + ".favorito debe ser verdadero o falso.");
  }
  return {
    artista,
    titulo,
    momento,
    actualizadoEn: validarMomento(datos.actualizadoEn, campo + ".actualizadoEn", momento),
    favorito,
    caratula: validarTexto(datos.caratula, campo + ".caratula", 2048, false),
    veces: validarEntero(datos.veces, campo + ".veces", 1, 1000000, 1),
    genero: validarTexto(datos.genero, campo + ".genero", 300, false),
    album: validarTexto(datos.album, campo + ".album", 300, false),
    sello: validarTexto(datos.sello, campo + ".sello", 300, false),
    lanzamiento: validarTexto(datos.lanzamiento, campo + ".lanzamiento", 300, false),
    letra: validarTexto(datos.letra, campo + ".letra", MAXIMO_CARACTERES_LETRA, false),
    primeraVez: momento
  };
}

function validarBorrada(datos, indice) {
  const campo = "borradas[" + indice + "]";
  if (!esObjeto(datos)) throw errorValidacion(campo + " debe ser un objeto.");
  const { artista, titulo } = validarArtistaTitulo(datos, campo);
  return { artista, titulo, borradoEn: validarMomento(datos.borradoEn, campo + ".borradoEn") };
}

function validarEstadistica(datos, indice) {
  const campo = "estadisticas[" + indice + "]";
  if (!esObjeto(datos)) throw errorValidacion(campo + " debe ser un objeto.");
  const dia = validarTexto(datos.dia, campo + ".dia", 10, true);
  const partes = dia.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const fecha = partes ? new Date(Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]))) : null;
  if (!fecha || fecha.getUTCFullYear() !== Number(partes[1]) ||
      fecha.getUTCMonth() !== Number(partes[2]) - 1 || fecha.getUTCDate() !== Number(partes[3]) ||
      fecha.getUTCFullYear() < 2000 || fecha.getUTCFullYear() > 2100) {
    throw errorValidacion(campo + ".dia debe ser una fecha válida con formato AAAA-MM-DD.");
  }
  return {
    dia,
    segundosEscucha: validarEntero(datos.segundosEscucha, campo + ".segundosEscucha", 0, 172800, 0),
    identificaciones: validarEntero(datos.identificaciones, campo + ".identificaciones", 0, 1000000, 0),
    aciertos: validarEntero(datos.aciertos, campo + ".aciertos", 0, 1000000, 0)
  };
}

function validarAjustes(datos) {
  const ajustes = new Map();
  if (datos === undefined) return ajustes;
  if (!esObjeto(datos)) throw errorValidacion("ajustes debe ser un objeto.");
  const entradas = Object.entries(datos);
  if (entradas.length > MAXIMO_AJUSTES_SINCRONIZACION) {
    throw errorValidacion("ajustes supera los " + MAXIMO_AJUSTES_SINCRONIZACION + " ajustes permitidos.", 413);
  }
  for (const [clave, ajuste] of entradas) {
    if (!/^[A-Za-z0-9_.-]{1,80}$/.test(clave)) throw errorValidacion("Hay una clave de ajuste no válida.");
    if (!esObjeto(ajuste)) throw errorValidacion("ajustes." + clave + " debe ser un objeto con valor y actualizadoEn.");
    if (typeof ajuste.valor !== "string") throw errorValidacion("ajustes." + clave + ".valor debe ser texto.");
    if (ajuste.valor.length > MAXIMO_CARACTERES_AJUSTE) {
      throw errorValidacion("ajustes." + clave + ".valor supera los " + MAXIMO_CARACTERES_AJUSTE + " caracteres permitidos.", 413);
    }
    ajustes.set(clave, {
      valor: ajuste.valor,
      actualizadoEn: validarMomento(ajuste.actualizadoEn, "ajustes." + clave + ".actualizadoEn")
    });
  }
  return ajustes;
}

function validarLista(datos, campo, maximo, validar) {
  if (datos === undefined) return [];
  if (!Array.isArray(datos)) throw errorValidacion(campo + " debe ser una lista.");
  if (datos.length > maximo) {
    throw errorValidacion(campo + " supera los " + maximo + " elementos permitidos.", 413);
  }
  return datos.map((elemento, indice) => validar(elemento, indice));
}

function validarSincronizacion(datos) {
  if (!esObjeto(datos)) throw errorValidacion("El cuerpo debe ser un objeto JSON.");
  return {
    canciones: validarLista(datos.canciones, "canciones", MAXIMO_CANCIONES_SINCRONIZACION, validarCancion),
    borradas: validarLista(datos.borradas, "borradas", MAXIMO_BORRADAS_SINCRONIZACION, validarBorrada),
    estadisticas: validarLista(datos.estadisticas, "estadisticas", MAXIMO_ESTADISTICAS_SINCRONIZACION, validarEstadistica),
    ajustes: validarAjustes(datos.ajustes)
  };
}

async function leerJsonSincronizacion(peticion) {
  const longitud = Number(peticion.headers.get("Content-Length") || 0);
  if (longitud > MAXIMO_CARACTERES_SINCRONIZACION) {
    throw errorValidacion("La sincronización supera el tamaño permitido.", 413);
  }
  const texto = await peticion.text();
  if (texto.length > MAXIMO_CARACTERES_SINCRONIZACION) {
    throw errorValidacion("La sincronización supera el tamaño permitido.", 413);
  }
  try {
    return JSON.parse(texto);
  } catch {
    throw errorValidacion("El cuerpo no es JSON válido.");
  }
}

function fusionarCancion(existente, entrante) {
  const entranteMasReciente = entrante.actualizadoEn > existente.actualizadoEn;
  if (entrante.actualizadoEn === existente.actualizadoEn) {
    existente.favorito = existente.favorito || entrante.favorito;
  } else if (entranteMasReciente) {
    existente.favorito = entrante.favorito;
  }
  if (entranteMasReciente) {
    existente.artista = entrante.artista;
    existente.titulo = entrante.titulo;
  }
  for (const campo of ["caratula", "genero", "album", "sello", "lanzamiento", "letra"]) {
    if (entrante[campo] && (!existente[campo] || entranteMasReciente)) existente[campo] = entrante[campo];
  }
  existente.momento = Math.max(existente.momento, entrante.momento);
  existente.actualizadoEn = Math.max(existente.actualizadoEn, entrante.actualizadoEn);
  existente.veces = Math.max(existente.veces, entrante.veces);
  const primeras = [existente.primeraVez, entrante.primeraVez].filter(momento => momento > 0);
  existente.primeraVez = primeras.length ? Math.min(...primeras) : existente.momento;
  return existente;
}

function fusionarBorrada(existente, entrante) {
  if (entrante.borradoEn > existente.borradoEn) {
    existente.artista = entrante.artista;
    existente.titulo = entrante.titulo;
    existente.borradoEn = entrante.borradoEn;
  }
  return existente;
}

function fusionarEstadistica(existente, entrante) {
  existente.segundosEscucha = Math.max(existente.segundosEscucha, entrante.segundosEscucha);
  existente.identificaciones = Math.max(existente.identificaciones, entrante.identificaciones);
  existente.aciertos = Math.max(existente.aciertos, entrante.aciertos);
  return existente;
}

function fusionarValorDetalle(existente, entrante, clave, profundidad, preferirEntrante) {
  if (typeof existente === "number" && typeof entrante === "number" &&
      Number.isFinite(existente) && Number.isFinite(entrante)) {
    if (clave === "inicio") {
      if (existente > 0 && entrante > 0) return Math.min(existente, entrante);
      return Math.max(existente, entrante);
    }
    return Math.max(existente, entrante);
  }
  if (profundidad >= 12) return preferirEntrante ? entrante : existente;
  if (esObjeto(existente) && esObjeto(entrante)) {
    const fusionado = Object.create(null);
    for (const claveHija of new Set([...Object.keys(existente), ...Object.keys(entrante)])) {
      if (!(claveHija in entrante)) fusionado[claveHija] = existente[claveHija];
      else if (!(claveHija in existente)) fusionado[claveHija] = entrante[claveHija];
      else {
        fusionado[claveHija] = fusionarValorDetalle(
          existente[claveHija], entrante[claveHija], claveHija, profundidad + 1, preferirEntrante
        );
      }
    }
    return fusionado;
  }
  if (Array.isArray(existente) && Array.isArray(entrante)) {
    const longitud = Math.max(existente.length, entrante.length);
    const fusionado = [];
    for (let indice = 0; indice < longitud; indice++) {
      if (indice >= entrante.length) fusionado.push(existente[indice]);
      else if (indice >= existente.length) fusionado.push(entrante[indice]);
      else {
        fusionado.push(fusionarValorDetalle(
          existente[indice], entrante[indice], "", profundidad + 1, preferirEntrante
        ));
      }
    }
    return fusionado;
  }
  return preferirEntrante ? entrante : existente;
}

function fusionarDetalleEstadisticas(existente, entrante) {
  let detalleExistente;
  let detalleEntrante;
  try {
    detalleExistente = JSON.parse(existente.valor);
    detalleEntrante = JSON.parse(entrante.valor);
  } catch {
    return null;
  }
  if (!esObjeto(detalleExistente) || !esObjeto(detalleEntrante)) return null;
  const fusionado = fusionarValorDetalle(
    detalleExistente, detalleEntrante, "", 0, entrante.actualizadoEn > existente.actualizadoEn
  );
  return {
    valor: JSON.stringify(fusionado),
    actualizadoEn: Math.max(existente.actualizadoEn, entrante.actualizadoEn)
  };
}

function fusionarAjuste(clave, existente, entrante) {
  if (clave === "estadisticas_detalle") {
    const fusionado = fusionarDetalleEstadisticas(existente, entrante);
    if (fusionado) return fusionado;
  }
  return entrante.actualizadoEn > existente.actualizadoEn ? entrante : existente;
}

async function cargarEstado(base, identificadorUsuario) {
  const estado = {
    canciones: new Map(),
    borradas: new Map(),
    estadisticas: new Map(),
    ajustes: new Map()
  };
  const filasCanciones = (await base.prepare(
    "SELECT artista, titulo, portada, genero, album, sello, anio, letra, me_gusta, reproducciones, " +
    "primera_vez_en, ultima_vez_en, actualizado_en FROM canciones WHERE usuario = ?"
  ).bind(identificadorUsuario).all()).results || [];
  for (const fila of filasCanciones) {
    const momento = momentoDesdeTexto(fila.ultima_vez_en);
    const actualizadoEn = Number(fila.actualizado_en) > 0 ? Number(fila.actualizado_en) : momento;
    const primeraVez = momentoDesdeTexto(fila.primera_vez_en);
    const cancion = {
      artista: fila.artista,
      titulo: fila.titulo,
      momento,
      actualizadoEn,
      favorito: fila.me_gusta === 1 || fila.me_gusta === true,
      caratula: fila.portada || "",
      veces: Math.max(1, Number(fila.reproducciones) || 1),
      genero: fila.genero || "",
      album: fila.album || "",
      sello: fila.sello || "",
      lanzamiento: fila.anio || "",
      letra: fila.letra || "",
      primeraVez: primeraVez > 0 ? Math.min(primeraVez, momento || primeraVez) : momento
    };
    estado.canciones.set(claveCancion(cancion.artista, cancion.titulo), cancion);
  }
  const filasBorradas = (await base.prepare(
    "SELECT artista, titulo, borrado_en FROM canciones_borradas WHERE usuario = ?"
  ).bind(identificadorUsuario).all()).results || [];
  for (const fila of filasBorradas) {
    const borrada = { artista: fila.artista, titulo: fila.titulo, borradoEn: Number(fila.borrado_en) || 0 };
    estado.borradas.set(claveCancion(borrada.artista, borrada.titulo), borrada);
  }
  const filasEstadisticas = (await base.prepare(
    "SELECT dia, segundos_escucha, identificaciones, aciertos FROM estadisticas WHERE usuario = ?"
  ).bind(identificadorUsuario).all()).results || [];
  for (const fila of filasEstadisticas) {
    estado.estadisticas.set(fila.dia, {
      dia: fila.dia,
      segundosEscucha: Number(fila.segundos_escucha) || 0,
      identificaciones: Number(fila.identificaciones) || 0,
      aciertos: Number(fila.aciertos) || 0
    });
  }
  const filasAjustes = (await base.prepare(
    "SELECT clave, valor, actualizado_en FROM ajustes WHERE usuario = ?"
  ).bind(identificadorUsuario).all()).results || [];
  for (const fila of filasAjustes) {
    estado.ajustes.set(fila.clave, {
      valor: fila.valor,
      actualizadoEn: momentoDesdeTexto(fila.actualizado_en)
    });
  }
  return estado;
}

function resolverTumbas(estado) {
  for (const [clave, borrada] of [...estado.borradas]) {
    const cancion = estado.canciones.get(clave);
    if (!cancion) continue;
    const referencia = Math.max(cancion.actualizadoEn, cancion.momento);
    if (borrada.borradoEn >= referencia) estado.canciones.delete(clave);
    else estado.borradas.delete(clave);
  }
}

function huellasDe(mapa) {
  return new Map([...mapa].map(([clave, valor]) => [clave, JSON.stringify(valor)]));
}

async function persistirEstado(base, identificadorUsuario, estado, huellas) {
  const sentencias = [];
  for (const [clave, cancion] of estado.canciones) {
    if (huellas.canciones.get(clave) === JSON.stringify(cancion)) continue;
    sentencias.push(base.prepare(
      "INSERT INTO canciones (usuario, artista, titulo, artista_normalizado, titulo_normalizado, portada, " +
      "genero, album, sello, anio, letra, me_gusta, reproducciones, primera_vez_en, ultima_vez_en, actualizado_en) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) " +
      "ON CONFLICT(usuario, artista_normalizado, titulo_normalizado) DO UPDATE SET " +
      "artista = excluded.artista, titulo = excluded.titulo, portada = excluded.portada, genero = excluded.genero, " +
      "album = excluded.album, sello = excluded.sello, anio = excluded.anio, letra = excluded.letra, " +
      "me_gusta = excluded.me_gusta, reproducciones = excluded.reproducciones, " +
      "primera_vez_en = excluded.primera_vez_en, ultima_vez_en = excluded.ultima_vez_en, " +
      "actualizado_en = excluded.actualizado_en"
    ).bind(
      identificadorUsuario, cancion.artista, cancion.titulo,
      normalizarClave(cancion.artista), normalizarClave(cancion.titulo),
      cancion.caratula, cancion.genero, cancion.album, cancion.sello, cancion.lanzamiento, cancion.letra,
      cancion.favorito ? 1 : 0, cancion.veces,
      textoDesdeMomento(cancion.primeraVez), textoDesdeMomento(cancion.momento), cancion.actualizadoEn
    ));
  }
  for (const clave of huellas.canciones.keys()) {
    if (estado.canciones.has(clave)) continue;
    const [artistaNormalizado, tituloNormalizado] = clave.split("\n");
    sentencias.push(base.prepare(
      "DELETE FROM canciones WHERE usuario = ? AND artista_normalizado = ? AND titulo_normalizado = ?"
    ).bind(identificadorUsuario, artistaNormalizado, tituloNormalizado));
  }
  for (const [clave, borrada] of estado.borradas) {
    if (huellas.borradas.get(clave) === JSON.stringify(borrada)) continue;
    sentencias.push(base.prepare(
      "INSERT INTO canciones_borradas (usuario, artista, titulo, artista_normalizado, titulo_normalizado, borrado_en) " +
      "VALUES (?, ?, ?, ?, ?, ?) " +
      "ON CONFLICT(usuario, artista_normalizado, titulo_normalizado) DO UPDATE SET " +
      "artista = excluded.artista, titulo = excluded.titulo, borrado_en = excluded.borrado_en"
    ).bind(
      identificadorUsuario, borrada.artista, borrada.titulo,
      normalizarClave(borrada.artista), normalizarClave(borrada.titulo), borrada.borradoEn
    ));
  }
  for (const clave of huellas.borradas.keys()) {
    if (estado.borradas.has(clave)) continue;
    const [artistaNormalizado, tituloNormalizado] = clave.split("\n");
    sentencias.push(base.prepare(
      "DELETE FROM canciones_borradas WHERE usuario = ? AND artista_normalizado = ? AND titulo_normalizado = ?"
    ).bind(identificadorUsuario, artistaNormalizado, tituloNormalizado));
  }
  for (const [dia, estadistica] of estado.estadisticas) {
    if (huellas.estadisticas.get(dia) === JSON.stringify(estadistica)) continue;
    sentencias.push(base.prepare(
      "INSERT INTO estadisticas (usuario, dia, segundos_escucha, identificaciones, aciertos) VALUES (?, ?, ?, ?, ?) " +
      "ON CONFLICT(usuario, dia) DO UPDATE SET segundos_escucha = excluded.segundos_escucha, " +
      "identificaciones = excluded.identificaciones, aciertos = excluded.aciertos"
    ).bind(
      identificadorUsuario, estadistica.dia, estadistica.segundosEscucha,
      estadistica.identificaciones, estadistica.aciertos
    ));
  }
  for (const [clave, ajuste] of estado.ajustes) {
    if (huellas.ajustes.get(clave) === JSON.stringify(ajuste)) continue;
    sentencias.push(base.prepare(
      "INSERT INTO ajustes (usuario, clave, valor, actualizado_en) VALUES (?, ?, ?, ?) " +
      "ON CONFLICT(usuario, clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en"
    ).bind(identificadorUsuario, clave, ajuste.valor, textoDesdeMomento(ajuste.actualizadoEn)));
  }
  for (let indice = 0; indice < sentencias.length; indice += 100) {
    const trozo = sentencias.slice(indice, indice + 100);
    if (typeof base.batch === "function") await base.batch(trozo);
    else for (const sentencia of trozo) await sentencia.run();
  }
}

function compararTexto(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function estadoPublico(estado) {
  const ajustes = Object.create(null);
  for (const clave of [...estado.ajustes.keys()].sort(compararTexto)) {
    ajustes[clave] = estado.ajustes.get(clave);
  }
  return {
    canciones: [...estado.canciones.values()]
      .sort((a, b) => b.momento - a.momento || compararTexto(a.artista, b.artista) || compararTexto(a.titulo, b.titulo))
      .map(cancion => ({
        artista: cancion.artista,
        titulo: cancion.titulo,
        momento: cancion.momento,
        actualizadoEn: cancion.actualizadoEn,
        favorito: cancion.favorito,
        caratula: cancion.caratula,
        veces: cancion.veces,
        genero: cancion.genero,
        album: cancion.album,
        sello: cancion.sello,
        lanzamiento: cancion.lanzamiento,
        letra: cancion.letra
      })),
    borradas: [...estado.borradas.values()]
      .sort((a, b) => b.borradoEn - a.borradoEn || compararTexto(a.artista, b.artista) || compararTexto(a.titulo, b.titulo)),
    estadisticas: [...estado.estadisticas.values()].sort((a, b) => compararTexto(a.dia, b.dia)),
    ajustes,
    sincronizadoEn: Date.now()
  };
}

async function sincronizar(contexto, base, usuario, entrante) {
  await asegurarMigracion(base);
  const estado = await cargarEstado(base, usuario.identificador);
  if (entrante) {
    const huellas = {
      canciones: huellasDe(estado.canciones),
      borradas: huellasDe(estado.borradas),
      estadisticas: huellasDe(estado.estadisticas),
      ajustes: huellasDe(estado.ajustes)
    };
    for (const cancion of entrante.canciones) {
      const clave = claveCancion(cancion.artista, cancion.titulo);
      const existente = estado.canciones.get(clave);
      if (existente) fusionarCancion(existente, cancion);
      else estado.canciones.set(clave, cancion);
    }
    for (const borrada of entrante.borradas) {
      const clave = claveCancion(borrada.artista, borrada.titulo);
      const existente = estado.borradas.get(clave);
      if (existente) fusionarBorrada(existente, borrada);
      else estado.borradas.set(clave, borrada);
    }
    for (const estadistica of entrante.estadisticas) {
      const existente = estado.estadisticas.get(estadistica.dia);
      if (existente) fusionarEstadistica(existente, estadistica);
      else estado.estadisticas.set(estadistica.dia, estadistica);
    }
    for (const [clave, ajuste] of entrante.ajustes) {
      const existente = estado.ajustes.get(clave);
      estado.ajustes.set(clave, existente ? fusionarAjuste(clave, existente, ajuste) : ajuste);
    }
    resolverTumbas(estado);
    await persistirEstado(base, usuario.identificador, estado, huellas);
  } else {
    resolverTumbas(estado);
  }
  return respuesta(contexto.request, 200, estadoPublico(estado));
}


function configuracionCorreoRecuperacion(entorno) {
  const clave = typeof entorno.CORREO_RESEND_CLAVE === "string" ? entorno.CORREO_RESEND_CLAVE.trim() : "";
  const remitente = typeof entorno.CORREO_REMITENTE === "string" ? entorno.CORREO_REMITENTE.trim() : "";
  const urlBase = typeof entorno.URL_BASE_RECUPERACION === "string" ? entorno.URL_BASE_RECUPERACION.trim() : "";
  let url = null;
  try {
    url = new URL(urlBase);
  } catch {
    url = null;
  }
  const coincidenciaRemitente = remitente.match(/<([^>]+)>$/);
  const correoRemitente = coincidenciaRemitente ? coincidenciaRemitente[1].trim() : remitente;
  const activa = Boolean(clave && correoValido(correoRemitente.toLowerCase()) &&
    url && url.protocol === "https:");
  return { activa, clave, remitente, url };
}

async function enviarCorreoRecuperacion(entorno, correo, token) {
  const configuracion = configuracionCorreoRecuperacion(entorno);
  if (!configuracion.activa) return false;
  const enlace = new URL(configuracion.url.href);
  enlace.searchParams.set("recuperacion", token);
  const enlaceTexto = enlace.href;
  const enlaceHtml = enlaceTexto.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const respuestaCorreo = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + configuracion.clave,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: configuracion.remitente,
      to: [correo],
      subject: "Recupera tu contraseña de KEBRAO",
      text: "Has pedido recuperar tu contraseña de KEBRAO.\n\n" +
        "Abre este enlace para elegir una contraseña nueva. Caduca en " + MINUTOS_RECUPERACION +
        " minutos y solo sirve una vez:\n" + enlaceTexto + "\n\n" +
        "Si no lo has pedido tú, ignora este correo y tu contraseña seguirá igual.",
      html: "<div style=\"background:#070707;color:#F4F1E8;font-family:Arial,sans-serif;padding:28px\">" +
        "<p style=\"color:#C8FF2E;font-weight:800;letter-spacing:2px\">KEBRAO</p>" +
        "<h1 style=\"font-size:22px\">Recupera tu contraseña</h1>" +
        "<p>Abre el enlace para elegir una contraseña nueva. Caduca en " + MINUTOS_RECUPERACION +
        " minutos y solo sirve una vez.</p>" +
        "<p><a href=\"" + enlaceHtml + "\" style=\"color:#070707;background:#C8FF2E;" +
        "padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:800\">" +
        "Elegir contraseña nueva</a></p>" +
        "<p style=\"color:#8C8B84\">Si no lo has pedido tú, ignora este correo y tu contraseña seguirá igual.</p></div>"
    })
  });
  if (!respuestaCorreo.ok) throw new Error("El servicio de correo rechazó el envío.");
  return true;
}

async function solicitarRecuperacion(contexto, base, datos) {
  await asegurarMigracion(base);
  const correo = normalizarCorreo(datos.correo);
  const envioActivado = configuracionCorreoRecuperacion(contexto.env).activa;
  const respuestaGenerica = () => respuesta(contexto.request, 200, {
    estado: envioActivado
      ? "Si ese correo tiene una cuenta, el enlace de recuperación llegará a esa dirección."
      : "El envío por correo aún no está activado: no se ha enviado ningún enlace de recuperación.",
    envioActivado
  });
  const claveIp = await claveIntentos(contexto.request, "recuperacion|" + correo);
  const claveCorreo = await huellaTexto("recuperacion-correo|" + correo);
  const bloqueadaIp = await bloqueadoPorIntentos(
    base, claveIp, VENTANA_INTENTOS_MS, MAXIMO_SOLICITUDES_RECUPERACION_IP
  );
  const bloqueadaCorreo = await bloqueadoPorIntentos(
    base, claveCorreo, VENTANA_RECUPERACION_CORREO_MS, MAXIMO_SOLICITUDES_RECUPERACION_CORREO
  );
  if (bloqueadaIp || bloqueadaCorreo) return respuestaGenerica();
  await registrarIntento(base, claveIp, false);
  await registrarIntento(base, claveCorreo, false);
  const token = aleatorioHex(32);
  const huella = await huellaTexto(token);
  const usuario = correoValido(correo)
    ? await base.prepare("SELECT identificador, correo FROM usuarios WHERE correo = ?").bind(correo).first()
    : null;
  if (usuario) {
    const ahora = new Date();
    const caduca = new Date(ahora.getTime() + MINUTOS_RECUPERACION * 60 * 1000);
    await base.prepare("DELETE FROM recuperaciones WHERE usuario = ?").bind(usuario.identificador).run();
    await base.prepare(
      "INSERT INTO recuperaciones (identificador, usuario, huella_token, creado_en, caduca_en, usado_en) " +
      "VALUES (?, ?, ?, ?, ?, NULL)"
    ).bind(aleatorioHex(16), usuario.identificador, huella, ahora.toISOString(), caduca.toISOString()).run();
    const envio = enviarCorreoRecuperacion(contexto.env, usuario.correo, token).catch(() => {
      console.error("No se pudo enviar el correo de recuperación.");
    });
    if (typeof contexto.waitUntil === "function") contexto.waitUntil(envio);
    else await envio;
  }
  return respuestaGenerica();
}

async function confirmarRecuperacion(contexto, base, datos) {
  if (!contrasenaValida(datos.contrasenaNueva)) {
    return error(contexto.request, 400, "La contraseña nueva debe tener al menos 10 caracteres.");
  }
  const token = typeof datos.token === "string" ? datos.token.trim().toLowerCase() : "";
  const claveIp = await claveIntentos(contexto.request, "recuperacion-confirmar");
  if (await bloqueadoPorIntentos(base, claveIp, VENTANA_INTENTOS_MS, MAXIMO_FALLOS_CONFIRMACION)) {
    return error(contexto.request, 429, "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.");
  }
  const enlaceInvalido = async () => {
    await registrarIntento(base, claveIp, false);
    return error(contexto.request, 400,
      "El enlace de recuperación no es válido o ha caducado. Pide uno nuevo.");
  };
  if (!/^[a-f0-9]{64}$/.test(token)) return enlaceInvalido();
  await asegurarMigracion(base);
  const ahora = new Date().toISOString();
  const fila = await base.prepare(
    "SELECT r.identificador AS recuperacion, r.usuario, r.caduca_en, r.usado_en " +
    "FROM recuperaciones r WHERE r.huella_token = ?"
  ).bind(await huellaTexto(token)).first();
  if (!fila || fila.usado_en || fila.caduca_en <= ahora) return enlaceInvalido();
  const marca = await base.prepare(
    "UPDATE recuperaciones SET usado_en = ? WHERE identificador = ? AND usado_en IS NULL AND caduca_en > ?"
  ).bind(ahora, fila.recuperacion, ahora).run();
  if (marca && marca.meta && marca.meta.changes === 0) return enlaceInvalido();
  const sal = aleatorioHex(16);
  const huella = await huellaContrasena(datos.contrasenaNueva, sal, ITERACIONES);
  await base.prepare(
    "UPDATE usuarios SET huella_contrasena = ?, sal_contrasena = ?, iteraciones = ? WHERE identificador = ?"
  ).bind(huella, sal, ITERACIONES, fila.usuario).run();
  await base.prepare("DELETE FROM sesiones WHERE usuario = ?").bind(fila.usuario).run();
  await base.prepare("DELETE FROM recuperaciones WHERE usuario = ?").bind(fila.usuario).run();
  return respuesta(contexto.request, 200, {
    estado: "Contraseña cambiada. Inicia sesión con la nueva; las sesiones anteriores se han cerrado."
  });
}

async function borrarDatosUsuario(base, identificador) {
  await asegurarMigracion(base);
  for (const tabla of ["sesiones", "recuperaciones", "canciones", "canciones_borradas", "estadisticas", "ajustes"]) {
    await base.prepare("DELETE FROM " + tabla + " WHERE usuario = ?").bind(identificador).run();
  }
  await base.prepare("DELETE FROM usuarios WHERE identificador = ?").bind(identificador).run();
}

export async function onRequest(contexto) {
  const peticion = contexto.request;
  const ruta = new URL(peticion.url).pathname.replace(/\/+$/, "") || "/api";
  if (peticion.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cabeceras(peticion) });
  }
  if (ruta === "/api/salud" && peticion.method === "GET") {
    return respuesta(peticion, 200, {
      estado: "ok",
      cuentas: Boolean(contexto.env.BASE_USUARIOS),
      correoRecuperacion: configuracionCorreoRecuperacion(contexto.env).activa
    });
  }
  const base = contexto.env.BASE_USUARIOS;
  if (!base) return error(peticion, 503, "Las cuentas aún no están activadas.");

  if (ruta === "/api/registro" && peticion.method === "POST") {
    const datos = await leerJson(peticion);
    return datos ? registrar(contexto, base, datos) : error(peticion, 400, "Datos no válidos.");
  }
  if (ruta === "/api/acceso" && peticion.method === "POST") {
    const datos = await leerJson(peticion);
    return datos ? acceder(contexto, base, datos) : error(peticion, 400, "Datos no válidos.");
  }

  if (ruta === "/api/recuperacion" && peticion.method === "POST") {
    const datos = await leerJson(peticion);
    return solicitarRecuperacion(contexto, base, datos || {});
  }
  if (ruta === "/api/recuperacion/confirmar" && peticion.method === "POST") {
    const datos = await leerJson(peticion);
    return datos ? confirmarRecuperacion(contexto, base, datos)
      : error(peticion, 400, "Datos no válidos.");
  }

  const usuario = await usuarioDeSesion(base, peticion);
  if (!usuario) return error(peticion, 401, "Sesión no válida o caducada.");

  if (ruta === "/api/sincronizacion") {
    try {
      if (peticion.method === "GET") return await sincronizar(contexto, base, usuario, null);
      if (peticion.method === "POST") {
        const datos = await leerJsonSincronizacion(peticion);
        return await sincronizar(contexto, base, usuario, validarSincronizacion(datos));
      }
      return error(peticion, 405, "Método no permitido para sincronización.");
    } catch (fallo) {
      if (fallo && fallo.estado) return error(peticion, fallo.estado, fallo.message);
      throw fallo;
    }
  }
  if (ruta === "/api/perfil" && peticion.method === "GET") {
    return respuesta(peticion, 200, { usuario: perfilPublico(usuario) });
  }
  if (ruta === "/api/perfil" && peticion.method === "PATCH") {
    const datos = await leerJson(peticion);
    const nombre = datos && typeof datos.nombre === "string" ? datos.nombre.trim() : null;
    if (nombre === null || !nombreValido(nombre)) return error(peticion, 400, "Nombre no válido.");
    await base.prepare("UPDATE usuarios SET nombre_visible = ? WHERE identificador = ?")
      .bind(nombre, usuario.identificador).run();
    usuario.nombre_visible = nombre;
    return respuesta(peticion, 200, { usuario: perfilPublico(usuario) });
  }
  if (ruta === "/api/salir" && peticion.method === "POST") {
    await base.prepare("DELETE FROM sesiones WHERE identificador = ?").bind(usuario.sesion).run();
    return respuesta(peticion, 200, { estado: "sesión cerrada" });
  }
  if (ruta === "/api/salir-todas" && peticion.method === "POST") {
    await base.prepare("DELETE FROM sesiones WHERE usuario = ?").bind(usuario.identificador).run();
    return respuesta(peticion, 200, { estado: "sesiones cerradas" });
  }
  if (ruta === "/api/cambiar-contrasena" && peticion.method === "POST") {
    const datos = await leerJson(peticion);
    if (!datos || typeof datos.actual !== "string" || datos.actual.length > 200 ||
        !contrasenaValida(datos.nueva)) {
      return error(peticion, 400, "La contraseña nueva debe tener al menos 10 caracteres.");
    }
    const huella = await huellaContrasena(datos.actual, usuario.sal_contrasena, usuario.iteraciones);
    if (!igualesSeguro(huella, usuario.huella_contrasena)) {
      return error(peticion, 401, "La contraseña actual no es correcta.");
    }
    const sal = aleatorioHex(16);
    await base.prepare("UPDATE usuarios SET huella_contrasena = ?, sal_contrasena = ?, iteraciones = ? WHERE identificador = ?")
      .bind(await huellaContrasena(datos.nueva, sal, ITERACIONES), sal, ITERACIONES, usuario.identificador).run();
    await base.prepare("DELETE FROM sesiones WHERE usuario = ? AND identificador <> ?")
      .bind(usuario.identificador, usuario.sesion).run();
    await asegurarMigracion(base);
    await base.prepare("DELETE FROM recuperaciones WHERE usuario = ?").bind(usuario.identificador).run();
    return respuesta(peticion, 200, { estado: "contraseña cambiada" });
  }
  if (ruta === "/api/cuenta" && peticion.method === "DELETE") {
    const datos = await leerJson(peticion);
    if (!datos || typeof datos.contrasena !== "string" || datos.contrasena.length > 200) {
      return error(peticion, 400, "Confirma tu contraseña para borrar la cuenta.");
    }
    const huella = await huellaContrasena(datos.contrasena, usuario.sal_contrasena, usuario.iteraciones);
    if (!igualesSeguro(huella, usuario.huella_contrasena)) {
      return error(peticion, 401, "La contraseña no es correcta.");
    }
    await borrarDatosUsuario(base, usuario.identificador);
    return respuesta(peticion, 200, { estado: "cuenta borrada" });
  }
  if (ruta === "/api/admin/usuarios" && peticion.method === "GET") {
    if (usuario.rol !== "administrador") return error(peticion, 403, "Sin permisos de administrador.");
    const lista = await base.prepare(
      "SELECT identificador, correo, nombre_visible, rol, creado_en, ultimo_acceso_en FROM usuarios ORDER BY creado_en"
    ).all();
    return respuesta(peticion, 200, { usuarios: (lista.results || []).map(perfilPublico) });
  }
  const coincidenciaAdmin = ruta.match(/^\/api\/admin\/usuarios\/([a-f0-9]{32})$/);
  if (coincidenciaAdmin && (peticion.method === "PATCH" || peticion.method === "DELETE")) {
    if (usuario.rol !== "administrador") return error(peticion, 403, "Sin permisos de administrador.");
    const identificadorObjetivo = coincidenciaAdmin[1];
    if (identificadorObjetivo === usuario.identificador) {
      return error(peticion, 403, peticion.method === "PATCH"
        ? "No puedes cambiar tu propio rol desde el panel."
        : "No puedes borrar tu propia cuenta desde el panel.");
    }
    const objetivo = await base.prepare(
      "SELECT identificador, correo, nombre_visible, rol, creado_en, ultimo_acceso_en " +
      "FROM usuarios WHERE identificador = ?"
    ).bind(identificadorObjetivo).first();
    if (!objetivo) return error(peticion, 404, "Usuario no encontrado.");
    if (peticion.method === "PATCH") {
      const datos = await leerJson(peticion);
      if (!datos || (datos.rol !== "usuario" && datos.rol !== "administrador")) {
        return error(peticion, 400, "El rol debe ser «usuario» o «administrador».");
      }
      await base.prepare("UPDATE usuarios SET rol = ? WHERE identificador = ?")
        .bind(datos.rol, identificadorObjetivo).run();
      objetivo.rol = datos.rol;
      return respuesta(peticion, 200, { usuario: perfilPublico(objetivo) });
    }
    await borrarDatosUsuario(base, identificadorObjetivo);
    return respuesta(peticion, 200, { estado: "usuario borrado", identificador: identificadorObjetivo });
  }
  return error(peticion, 404, "Ruta no encontrada.");
}

export const _pruebas = {
  ITERACIONES, correoValido, contrasenaValida, normalizarCorreo,
  huellaContrasena, huellaTexto, igualesSeguro, aleatorioHex,
  normalizarClave, fusionarDetalleEstadisticas, validarSincronizacion,
  configuracionCorreoRecuperacion, MINUTOS_RECUPERACION
};
