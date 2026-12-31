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
const DIAS_ACTIVIDAD = 90;
const MINUTOS_SINCRONIZACION_ACTIVIDAD = 60;
const DIAS_ENLACE_ADMIN = 7;
const MINUTOS_DUPLICADA_DETECCION = 8;
const DIAS_RETENCION_DETECCIONES = 180;
const DIAS_MOMENTO_DETECCION = 7;
const MINUTOS_FUTURO_DETECCION = 15;
const MAXIMO_DETECCIONES_PATRON = 50000;
const MAXIMO_RANKING_POR_CATEGORIA = 10;
const MAXIMO_PETICIONES_RANKING_MINUTO = 120;
const MAXIMO_BYTES_FOTO = 90 * 1024;
const MAXIMO_CARACTERES_FOTO = 140000;
const MINIMO_LADO_FOTO = 64;
const MAXIMO_LADO_FOTO = 512;
const MAXIMO_CAMBIOS_FOTO_HORA = 30;
const DIAS_SESION_INACTIVA = 14;
const MAXIMO_SESIONES_ADMIN = 1000;
const MAXIMO_CANCIONES_FICHA = 500;
const MAXIMO_DETECCIONES_FICHA = 100;
const MAXIMO_ESTADISTICAS_FICHA = 366;
const MAXIMO_AJUSTES_FICHA = 100;
const MAXIMO_CARACTERES_AJUSTE_FICHA = 2000;
const MAXIMO_USUARIOS_EXPORTACION = 1000;
const MAXIMO_ACTIVIDAD_EXPORTACION = 10000;
const MINUTOS_AUDITORIA_SALUD = 60;
const NOMBRE_NEUTRAL = "Oyente KEBRAO";
const peticionesRanking = new Map();
const TIPOS_ACTIVIDAD = [
  "registro", "acceso_correcto", "acceso_fallido", "acceso_bloqueado",
  "cierre_sesion", "cierre_todas_sesiones", "cambio_contrasena", "cambio_nombre",
  "cambio_ranking", "cambio_foto",
  "sincronizacion", "recuperacion_solicitada", "recuperacion_completada",
  "cuenta_borrada", "admin_crear_usuario", "admin_bloquear", "admin_desbloquear",
  "admin_cambiar_rol", "admin_borrar_usuario", "admin_revocar_sesiones",
  "admin_restablecer_contrasena", "admin_editar_usuario",
  "admin_consultar_ficha", "admin_moderar_ranking", "admin_moderar_foto",
  "admin_moderar_nombre", "admin_exportar", "admin_consultar_salud",
  "copia_exportada", "copia_importada"
];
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
    cab["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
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

function errorConCodigo(peticion, estado, mensaje, codigo) {
  return respuesta(peticion, estado, { error: mensaje, codigo });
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

function perfilPublico(usuario, incluirFoto = false) {
  return {
    identificador: usuario.identificador,
    correo: usuario.correo,
    nombre: usuario.nombre_visible,
    rol: usuario.rol,
    creadoEn: usuario.creado_en,
    ultimoAccesoEn: usuario.ultimo_acceso_en || null,
    bloqueado: usuario.bloqueado === 1 || usuario.bloqueado === true,
    bloqueadoEn: usuario.bloqueado_en || null,
    motivoBloqueo: usuario.motivo_bloqueo || "",
    debeCambiarContrasena: usuario.debe_cambiar_contrasena === 1 ||
      usuario.debe_cambiar_contrasena === true,
    apareceEnRanking: !(usuario.aparece_en_ranking === 0 ||
      usuario.aparece_en_ranking === false),
    ocultarRanking: usuario.aparece_en_ranking === 0 ||
      usuario.aparece_en_ranking === false,
    foto: incluirFoto && typeof usuario.foto_perfil === "string" && usuario.foto_perfil
      ? usuario.foto_perfil : null,
    tieneFoto: Boolean(usuario.foto_perfil),
    fotoActualizadaEn: usuario.foto_actualizado_en || null
  };
}

function perfilEnriquecido(fila) {
  return {
    ...perfilPublico(fila),
    sesionesActivas: Number(fila.sesiones_activas) || 0,
    canciones: Number(fila.canciones_total) || 0,
    meGusta: Number(fila.me_gusta_total) || 0,
    ultimaActividadEn: fila.ultima_actividad_en || null,
    esPrueba: esCuentaPrueba(fila.correo, fila.nombre_visible)
  };
}

function detalleSeguro(valor, profundidad = 0) {
  if (valor === null || typeof valor === "boolean") return valor;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor === "string") return valor.slice(0, 300);
  if (profundidad >= 4) return "[recortado]";
  if (Array.isArray(valor)) {
    return valor.slice(0, 20).map(elemento => detalleSeguro(elemento, profundidad + 1));
  }
  if (valor && typeof valor === "object") {
    const resultado = {};
    for (const [clave, elemento] of Object.entries(valor).slice(0, 30)) {
      if (/contrasena|token|huella|secreto|clave|autorizacion|cookie/i.test(clave) ||
          /(^|_)sal(_|$)/i.test(clave)) continue;
      resultado[clave.slice(0, 80)] = detalleSeguro(elemento, profundidad + 1);
    }
    return resultado;
  }
  return String(valor).slice(0, 300);
}

async function registrarActividad(base, peticion, datos = {}) {
  const ahora = new Date();
  const detalle = datos.detalle && typeof datos.detalle === "object" &&
    !Array.isArray(datos.detalle) ? detalleSeguro(datos.detalle) : {};
  let textoDetalle = JSON.stringify(detalle);
  if (textoDetalle.length > 2000) textoDetalle = JSON.stringify({ truncado: true });
  const dispositivo = typeof datos.dispositivo === "string" && datos.dispositivo.trim()
    ? datos.dispositivo.trim()
    : (peticion && peticion.headers.get("User-Agent") || "");
  const ip = peticion ? (peticion.headers.get("CF-Connecting-IP") || "") : "";
  await base.prepare(
    "INSERT INTO actividad (identificador, creado_en, tipo, resultado, actor, actor_correo, " +
    "objetivo, objetivo_correo, ip, dispositivo, detalle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    aleatorioHex(16), ahora.toISOString(),
    String(datos.tipo || "").slice(0, 80),
    String(datos.resultado || "correcto").slice(0, 40),
    String(datos.actor || "").slice(0, 64),
    normalizarCorreo(datos.actorCorreo).slice(0, 254),
    String(datos.objetivo || "").slice(0, 64),
    normalizarCorreo(datos.objetivoCorreo).slice(0, 254),
    ip.trim().slice(0, 64), dispositivo.slice(0, 200), textoDetalle
  ).run();
  const limite = new Date(ahora.getTime() - DIAS_ACTIVIDAD * 24 * 60 * 60 * 1000).toISOString();
  await base.prepare("DELETE FROM actividad WHERE creado_en < ?").bind(limite).run();
}

function eventoPublico(fila) {
  let detalle = {};
  try {
    const analizado = JSON.parse(fila.detalle || "{}");
    if (analizado && typeof analizado === "object" && !Array.isArray(analizado)) {
      detalle = analizado;
    }
  } catch {
    detalle = {};
  }
  return {
    identificador: fila.identificador,
    creadoEn: fila.creado_en,
    tipo: fila.tipo,
    resultado: fila.resultado || "",
    actor: fila.actor || "",
    actorCorreo: fila.actor_correo || "",
    objetivo: fila.objetivo || "",
    objetivoCorreo: fila.objetivo_correo || "",
    ip: fila.ip || "",
    dispositivo: fila.dispositivo || "",
    detalle
  };
}

function retencionActividad(ahora = new Date()) {
  return {
    dias: DIAS_ACTIVIDAD,
    desde: new Date(ahora.getTime() - DIAS_ACTIVIDAD * 24 * 60 * 60 * 1000).toISOString()
  };
}

function paginacionDeConsulta(parametros) {
  const paginaBruta = Number(parametros.get("pagina"));
  const porPaginaBruta = Number(parametros.get("porPagina"));
  const pagina = Number.isInteger(paginaBruta) && paginaBruta >= 1 ? paginaBruta : 1;
  const porPagina = Number.isInteger(porPaginaBruta) && porPaginaBruta >= 1
    ? Math.min(porPaginaBruta, 100) : 25;
  return { pagina, porPagina, desplazamiento: (pagina - 1) * porPagina };
}

function patronBusqueda(texto) {
  return "%" + texto.toLowerCase().replace(/[\\%_]/g, caracter => "\\" + caracter) + "%";
}

async function crearSesion(base, usuario, dispositivo, peticion) {
  const token = aleatorioHex(32);
  const ahora = new Date();
  const caduca = new Date(ahora.getTime() + DIAS_SESION * 24 * 60 * 60 * 1000);
  const ip = peticion ? (peticion.headers.get("CF-Connecting-IP") || "") : "";
  await base.prepare(
    "INSERT INTO sesiones (identificador, usuario, huella_token, dispositivo, creado_en, caduca_en, ip, ultimo_uso_en) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    aleatorioHex(16), usuario.identificador, await huellaTexto(token),
    typeof dispositivo === "string" ? dispositivo.slice(0, 80) : "",
    ahora.toISOString(), caduca.toISOString(), ip.trim().slice(0, 64), ahora.toISOString()
  ).run();
  return { token, caducaEn: caduca.toISOString() };
}

async function usuarioDeSesion(base, peticion) {
  const autorizacion = peticion.headers.get("Authorization") || "";
  const coincidencia = autorizacion.match(/^Bearer\s+([a-f0-9]{64})$/i);
  if (!coincidencia) return null;
  const huella = await huellaTexto(coincidencia[1].toLowerCase());
  const ahora = new Date();
  const fila = await base.prepare(
    "SELECT u.*, s.identificador AS sesion, s.dispositivo AS sesion_dispositivo, " +
    "s.ip AS sesion_ip, s.creado_en AS sesion_creado_en, " +
    "s.ultimo_uso_en AS sesion_ultimo_uso_en, s.caduca_en AS sesion_caduca_en " +
    "FROM sesiones s JOIN usuarios u ON u.identificador = s.usuario " +
    "WHERE s.huella_token = ? AND s.caduca_en > ?"
  ).bind(huella, ahora.toISOString()).first();
  if (!fila) return null;
  const ultimoUso = fila.sesion_ultimo_uso_en ? Date.parse(fila.sesion_ultimo_uso_en) : 0;
  if (!ultimoUso || ultimoUso < ahora.getTime() - 10 * 60 * 1000) {
    fila.sesion_ultimo_uso_en = ahora.toISOString();
    await base.prepare("UPDATE sesiones SET ultimo_uso_en = ? WHERE identificador = ?")
      .bind(fila.sesion_ultimo_uso_en, fila.sesion).run();
  }
  return fila;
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
  await registrarActividad(base, contexto.request, {
    tipo: "registro", resultado: "correcto",
    actor: usuario.identificador, actorCorreo: correo,
    objetivo: usuario.identificador, objetivoCorreo: correo,
    dispositivo: datos.dispositivo, detalle: { rol: "usuario" }
  });
  const sesion = await crearSesion(base, usuario, datos.dispositivo, contexto.request);
  return respuesta(contexto.request, 201, { usuario: perfilPublico(usuario, true), sesion });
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
    await registrarActividad(base, contexto.request, {
      tipo: "acceso_fallido", resultado: "fallido",
      actor: "", actorCorreo: correo,
      objetivo: usuario ? usuario.identificador : "", objetivoCorreo: correo,
      dispositivo: datos.dispositivo, detalle: { motivo: "credenciales" }
    });
    return error(contexto.request, 401, "Correo o contraseña incorrectos.");
  }
  if (usuario.bloqueado === 1 || usuario.bloqueado === true) {
    await registrarActividad(base, contexto.request, {
      tipo: "acceso_bloqueado", resultado: "bloqueado",
      actor: usuario.identificador, actorCorreo: correo,
      objetivo: usuario.identificador, objetivoCorreo: correo,
      dispositivo: datos.dispositivo,
      detalle: { motivoBloqueo: usuario.motivo_bloqueo || "" }
    });
    return errorConCodigo(contexto.request, 403,
      "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO.",
      "cuenta_bloqueada");
  }
  await registrarIntento(base, clave, true);
  usuario.ultimo_acceso_en = new Date().toISOString();
  await base.prepare("UPDATE usuarios SET ultimo_acceso_en = ? WHERE identificador = ?")
    .bind(usuario.ultimo_acceso_en, usuario.identificador).run();
  const sesion = await crearSesion(base, usuario, datos.dispositivo, contexto.request);
  await registrarActividad(base, contexto.request, {
    tipo: "acceso_correcto", resultado: "correcto",
    actor: usuario.identificador, actorCorreo: correo,
    objetivo: usuario.identificador, objetivoCorreo: correo,
    dispositivo: datos.dispositivo, detalle: {}
  });
  return respuesta(contexto.request, 200, { usuario: perfilPublico(usuario, true), sesion });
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
  await base.prepare(
    "CREATE TABLE IF NOT EXISTS actividad (" +
    "identificador TEXT PRIMARY KEY, " +
    "creado_en TEXT NOT NULL, " +
    "tipo TEXT NOT NULL, " +
    "resultado TEXT NOT NULL DEFAULT '', " +
    "actor TEXT NOT NULL DEFAULT '', " +
    "actor_correo TEXT NOT NULL DEFAULT '', " +
    "objetivo TEXT NOT NULL DEFAULT '', " +
    "objetivo_correo TEXT NOT NULL DEFAULT '', " +
    "ip TEXT NOT NULL DEFAULT '', " +
    "dispositivo TEXT NOT NULL DEFAULT '', " +
    "detalle TEXT NOT NULL DEFAULT '{}')"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS actividad_por_creado ON actividad(creado_en)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS actividad_por_tipo_creado ON actividad(tipo, creado_en)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS actividad_por_objetivo_creado ON actividad(objetivo, creado_en)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS actividad_por_actor_creado ON actividad(actor, creado_en)"
  ).run();
  await base.prepare(
    "CREATE TABLE IF NOT EXISTS detecciones (" +
    "identificador TEXT PRIMARY KEY, " +
    "usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE, " +
    "correo TEXT NOT NULL DEFAULT '', " +
    "titulo TEXT NOT NULL, artista TEXT NOT NULL, clave TEXT NOT NULL, " +
    "genero TEXT NOT NULL DEFAULT '', album TEXT NOT NULL DEFAULT '', " +
    "sello TEXT NOT NULL DEFAULT '', lanzamiento TEXT NOT NULL DEFAULT '', " +
    "detectado_en TEXT NOT NULL, creado_en TEXT NOT NULL)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS detecciones_por_detectado ON detecciones(detectado_en)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS detecciones_por_usuario_detectado " +
    "ON detecciones(usuario, detectado_en)"
  ).run();
  await base.prepare(
    "CREATE INDEX IF NOT EXISTS detecciones_por_clave_detectado " +
    "ON detecciones(clave, detectado_en)"
  ).run();
  const columnas = [
    "ALTER TABLE canciones ADD COLUMN actualizado_en INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE canciones ADD COLUMN letra TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE usuarios ADD COLUMN bloqueado INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE usuarios ADD COLUMN bloqueado_en TEXT",
    "ALTER TABLE usuarios ADD COLUMN motivo_bloqueo TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE usuarios ADD COLUMN debe_cambiar_contrasena INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE usuarios ADD COLUMN aparece_en_ranking INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE usuarios ADD COLUMN foto_perfil TEXT",
    "ALTER TABLE usuarios ADD COLUMN foto_actualizado_en TEXT",
    "ALTER TABLE sesiones ADD COLUMN ip TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE sesiones ADD COLUMN ultimo_uso_en TEXT"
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
  const desdeActividad = new Date(
    Date.now() - MINUTOS_SINCRONIZACION_ACTIVIDAD * 60 * 1000
  ).toISOString();
  const sincronizacionReciente = await base.prepare(
    "SELECT identificador FROM actividad WHERE tipo = 'sincronizacion' " +
    "AND (actor = ? OR objetivo = ?) AND creado_en > ? LIMIT 1"
  ).bind(usuario.identificador, usuario.identificador, desdeActividad).first();
  if (!sincronizacionReciente) {
    const detalle = {
      metodo: contexto.request.method,
      canciones: estado.canciones.size,
      borradas: estado.borradas.size,
      estadisticas: estado.estadisticas.size,
      ajustes: estado.ajustes.size
    };
    if (entrante) {
      detalle.cancionesRecibidas = entrante.canciones.length;
      detalle.borradasRecibidas = entrante.borradas.length;
      detalle.estadisticasRecibidas = entrante.estadisticas.length;
      detalle.ajustesRecibidos = entrante.ajustes.size;
    }
    await registrarActividad(base, contexto.request, {
      tipo: "sincronizacion", resultado: "correcto",
      actor: usuario.identificador, actorCorreo: usuario.correo,
      objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
      dispositivo: usuario.sesion_dispositivo, detalle
    });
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

async function crearRecuperacion(base, identificadorUsuario, duracionMs) {
  const token = aleatorioHex(32);
  const ahora = new Date();
  const caduca = new Date(ahora.getTime() + duracionMs);
  await base.prepare("DELETE FROM recuperaciones WHERE usuario = ?")
    .bind(identificadorUsuario).run();
  await base.prepare(
    "INSERT INTO recuperaciones (identificador, usuario, huella_token, creado_en, caduca_en, usado_en) " +
    "VALUES (?, ?, ?, ?, ?, NULL)"
  ).bind(
    aleatorioHex(16), identificadorUsuario, await huellaTexto(token),
    ahora.toISOString(), caduca.toISOString()
  ).run();
  return { token, caducaEn: caduca.toISOString() };
}

async function solicitarRecuperacion(contexto, base, datos) {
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
  const usuario = correoValido(correo)
    ? await base.prepare("SELECT identificador, correo FROM usuarios WHERE correo = ?").bind(correo).first()
    : null;
  if (usuario) {
    const recuperacion = await crearRecuperacion(
      base, usuario.identificador, MINUTOS_RECUPERACION * 60 * 1000);
    await registrarActividad(base, contexto.request, {
      tipo: "recuperacion_solicitada", resultado: "correcto",
      actor: usuario.identificador, actorCorreo: usuario.correo,
      objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
      detalle: { envioActivado }
    });
    const envio = enviarCorreoRecuperacion(contexto.env, usuario.correo, recuperacion.token).catch(() => {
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
  const ahora = new Date().toISOString();
  const fila = await base.prepare(
    "SELECT r.identificador AS recuperacion, r.usuario, r.caduca_en, r.usado_en, u.correo " +
    "FROM recuperaciones r JOIN usuarios u ON u.identificador = r.usuario " +
    "WHERE r.huella_token = ?"
  ).bind(await huellaTexto(token)).first();
  if (!fila || fila.usado_en || fila.caduca_en <= ahora) return enlaceInvalido();
  const marca = await base.prepare(
    "UPDATE recuperaciones SET usado_en = ? WHERE identificador = ? AND usado_en IS NULL AND caduca_en > ?"
  ).bind(ahora, fila.recuperacion, ahora).run();
  if (marca && marca.meta && marca.meta.changes === 0) return enlaceInvalido();
  const sal = aleatorioHex(16);
  const huella = await huellaContrasena(datos.contrasenaNueva, sal, ITERACIONES);
  await base.prepare(
    "UPDATE usuarios SET huella_contrasena = ?, sal_contrasena = ?, iteraciones = ?, " +
    "debe_cambiar_contrasena = 0 WHERE identificador = ?"
  ).bind(huella, sal, ITERACIONES, fila.usuario).run();
  await base.prepare("DELETE FROM sesiones WHERE usuario = ?").bind(fila.usuario).run();
  await base.prepare("DELETE FROM recuperaciones WHERE usuario = ?").bind(fila.usuario).run();
  await registrarActividad(base, contexto.request, {
    tipo: "recuperacion_completada", resultado: "correcto",
    actor: fila.usuario, actorCorreo: fila.correo,
    objetivo: fila.usuario, objetivoCorreo: fila.correo,
    detalle: {}
  });
  return respuesta(contexto.request, 200, {
    estado: "Contraseña cambiada. Inicia sesión con la nueva; las sesiones anteriores se han cerrado."
  });
}

async function borrarDatosUsuario(base, identificador) {
  for (const tabla of ["detecciones", "sesiones", "recuperaciones", "canciones", "canciones_borradas", "estadisticas", "ajustes"]) {
    await base.prepare("DELETE FROM " + tabla + " WHERE usuario = ?").bind(identificador).run();
  }
  await base.prepare("DELETE FROM usuarios WHERE identificador = ?").bind(identificador).run();
}

function columnasUsuarioEnriquecido() {
  return "u.*, " +
    "(SELECT COUNT(*) FROM sesiones s WHERE s.usuario = u.identificador AND s.caduca_en > ?) AS sesiones_activas, " +
    "(SELECT COUNT(*) FROM canciones c WHERE c.usuario = u.identificador) AS canciones_total, " +
    "(SELECT COUNT(*) FROM canciones c WHERE c.usuario = u.identificador AND c.me_gusta = 1) AS me_gusta_total, " +
    "(SELECT MAX(a.creado_en) FROM actividad a WHERE a.actor = u.identificador OR a.objetivo = u.identificador) " +
    "AS ultima_actividad_en";
}

async function filaUsuarioEnriquecido(base, identificador) {
  return base.prepare(
    "SELECT " + columnasUsuarioEnriquecido() + " FROM usuarios u WHERE u.identificador = ?"
  ).bind(new Date().toISOString(), identificador).first();
}

async function obtenerObjetivoAdmin(base, identificador) {
  return base.prepare("SELECT * FROM usuarios WHERE identificador = ?")
    .bind(identificador).first();
}

function generarContrasenaTemporal() {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const limite = Math.floor(256 / alfabeto.length) * alfabeto.length;
  let contrasena = "";
  do {
    const caracteres = [];
    while (caracteres.length < 16) {
      const byte = crypto.getRandomValues(new Uint8Array(1))[0];
      if (byte < limite) caracteres.push(alfabeto[byte % alfabeto.length]);
    }
    contrasena = [0, 4, 8, 12]
      .map(inicio => caracteres.slice(inicio, inicio + 4).join(""))
      .join("-");
  } while (!/[A-Z]/.test(contrasena) || !/[a-z]/.test(contrasena) || !/[0-9]/.test(contrasena));
  return contrasena;
}

function esCuentaPrueba(correo, nombre) {
  const texto = String(correo || "").toLowerCase();
  const visible = String(nombre || "").toLowerCase();
  const dominio = texto.split("@")[1] || "";
  const local = texto.split("@")[0] || "";
  return ["ejemplo.es", "ejemplo.com", "example.com", "example.org", "example.net"]
      .includes(dominio) || dominio.endsWith(".test") ||
    /(^|[._-])(prueba|test|desechable|depuracion|temporal)([._-]|\d*$)/.test(local) ||
    /cuenta de prueba|usuario de prueba|desechable/.test(visible);
}

async function resumenAdmin(contexto, base, administrador) {
  const ahora = new Date();
  const limite = milisegundos => new Date(ahora.getTime() - milisegundos).toISOString();
  const diaMs = 24 * 60 * 60 * 1000;
  const fila = await base.prepare(
    "SELECT " +
    "(SELECT COUNT(*) FROM usuarios) AS usuarios, " +
    "(SELECT COUNT(*) FROM usuarios WHERE rol = 'administrador') AS administradores, " +
    "(SELECT COUNT(*) FROM usuarios WHERE bloqueado = 1) AS bloqueados, " +
    "(SELECT COUNT(*) FROM usuarios WHERE creado_en >= ?) AS altas_7_dias, " +
    "(SELECT COUNT(*) FROM usuarios WHERE creado_en >= ?) AS altas_30_dias, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_correcto' AND creado_en >= ?) AS accesos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_correcto' AND creado_en >= ?) AS accesos_7_dias, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_fallido' AND creado_en >= ?) AS fallos_24_horas, " +
    "(SELECT COUNT(*) FROM sesiones WHERE caduca_en > ?) AS sesiones_activas, " +
    "(SELECT COUNT(*) FROM actividad WHERE creado_en >= ?) AS eventos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_fallido' " +
    "AND creado_en >= ? AND creado_en < ?) AS fallos_previos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE creado_en >= ? AND creado_en < ?) " +
    "AS eventos_previos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_correcto' " +
    "AND creado_en >= ? AND creado_en < ?) AS accesos_previos_24_horas, " +
    "(SELECT COUNT(*) FROM usuarios WHERE creado_en >= ? AND creado_en < ?) " +
    "AS altas_previas_7_dias, " +
    "(SELECT COUNT(*) FROM sesiones WHERE caduca_en <= ?) AS sesiones_caducadas, " +
    "(SELECT COUNT(*) FROM sesiones WHERE caduca_en > ? AND identificador <> ? " +
    "AND COALESCE(ultimo_uso_en, creado_en) < ?) AS sesiones_inactivas"
  ).bind(
    limite(7 * diaMs), limite(30 * diaMs), limite(diaMs), limite(7 * diaMs),
    limite(diaMs), ahora.toISOString(), limite(diaMs),
    limite(2 * diaMs), limite(diaMs), limite(2 * diaMs), limite(diaMs),
    limite(2 * diaMs), limite(diaMs), limite(14 * diaMs), limite(7 * diaMs),
    ahora.toISOString(), ahora.toISOString(), administrador.sesion || "",
    limite(DIAS_SESION_INACTIVA * diaMs)
  ).first();
  const inicioSerie = new Date(Date.UTC(
    ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate() - 13
  ));
  const serie = [];
  const porDia = new Map();
  for (let indice = 0; indice < 14; indice++) {
    const dia = new Date(inicioSerie.getTime() + indice * diaMs).toISOString().slice(0, 10);
    const entrada = { dia, altas: 0, accesos: 0, fallos: 0 };
    serie.push(entrada);
    porDia.set(dia, entrada);
  }
  const filasAltas = (await base.prepare(
    "SELECT substr(creado_en, 1, 10) AS dia, COUNT(*) AS total FROM usuarios " +
    "WHERE creado_en >= ? GROUP BY substr(creado_en, 1, 10)"
  ).bind(inicioSerie.toISOString()).all()).results || [];
  for (const filaAlta of filasAltas) {
    const entrada = porDia.get(filaAlta.dia);
    if (entrada) entrada.altas = Number(filaAlta.total) || 0;
  }
  const filasActividad = (await base.prepare(
    "SELECT substr(creado_en, 1, 10) AS dia, tipo, COUNT(*) AS total FROM actividad " +
    "WHERE creado_en >= ? AND tipo IN ('acceso_correcto', 'acceso_fallido') " +
    "GROUP BY substr(creado_en, 1, 10), tipo"
  ).bind(inicioSerie.toISOString()).all()).results || [];
  for (const filaActividad of filasActividad) {
    const entrada = porDia.get(filaActividad.dia);
    if (!entrada) continue;
    if (filaActividad.tipo === "acceso_correcto") entrada.accesos = Number(filaActividad.total) || 0;
    if (filaActividad.tipo === "acceso_fallido") entrada.fallos = Number(filaActividad.total) || 0;
  }
  const eventosRecientes = (await base.prepare(
    "SELECT * FROM actividad ORDER BY creado_en DESC, rowid DESC LIMIT 20"
  ).all()).results || [];
  const filasDetecciones = filasDeteccion((await base.prepare(
    "SELECT usuario, titulo, artista, clave, detectado_en FROM detecciones " +
    "WHERE detectado_en >= ? AND detectado_en <= ? ORDER BY detectado_en ASC LIMIT ?"
  ).bind(limite(14 * diaMs),
    new Date(ahora.getTime() + MINUTOS_FUTURO_DETECCION * 60000).toISOString(),
    MAXIMO_DETECCIONES_PATRON).all()).results);
  const deteccionesActual = filasDetecciones.filter(
    filaDeteccion => filaDeteccion.momento >= ahora.getTime() - 7 * diaMs);
  const deteccionesAnterior = filasDetecciones.filter(
    filaDeteccion => filaDeteccion.momento < ahora.getTime() - 7 * diaMs);
  const patronCalculado = calcularPatron(
    deteccionesActual, deteccionesActual, deteccionesAnterior);
  const cuentasPrueba = ((await base.prepare(
    "SELECT identificador, correo, nombre_visible, creado_en FROM usuarios " +
    "WHERE rol <> 'administrador' AND identificador <> ? ORDER BY creado_en DESC LIMIT 100"
  ).bind(administrador.identificador).all()).results || [])
    .filter(cuenta => esCuentaPrueba(cuenta.correo, cuenta.nombre_visible))
    .slice(0, 20)
    .map(cuenta => ({
      identificador: cuenta.identificador, correo: cuenta.correo,
      nombre: cuenta.nombre_visible || "", creadoEn: cuenta.creado_en
    }));
  const sesionesPorCuenta = (await base.prepare(
    "SELECT u.identificador, u.correo, u.nombre_visible, COUNT(*) AS total, " +
    "COUNT(DISTINCT CASE WHEN s.ip <> '' THEN s.ip END) AS ips, " +
    "SUM(CASE WHEN COALESCE(s.ultimo_uso_en, s.creado_en) < ? THEN 1 ELSE 0 END) " +
    "AS inactivas FROM sesiones s JOIN usuarios u ON u.identificador = s.usuario " +
    "WHERE s.caduca_en > ? GROUP BY u.identificador ORDER BY total DESC LIMIT 20"
  ).bind(limite(DIAS_SESION_INACTIVA * diaMs), ahora.toISOString()).all()).results || [];
  const filaBloqueos = await base.prepare(
    "SELECT " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'admin_bloquear' AND creado_en >= ?) AS bloqueos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'admin_bloquear' AND creado_en >= ?) AS bloqueos_7_dias, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_bloqueado' AND creado_en >= ?) AS accesos_bloqueados_24_horas, " +
    "(SELECT MAX(detectado_en) FROM detecciones) AS ultima_deteccion_en"
  ).bind(limite(diaMs), limite(7 * diaMs), limite(diaMs)).first();
  const bloqueos24 = Number(filaBloqueos?.bloqueos_24_horas) || 0;
  const bloqueos7 = Number(filaBloqueos?.bloqueos_7_dias) || 0;
  const accesosBloqueados24 = Number(filaBloqueos?.accesos_bloqueados_24_horas) || 0;
  const detecciones24 = filasDetecciones.filter(
    filaDeteccion => filaDeteccion.momento >= ahora.getTime() - diaMs).length;
  const deteccionesPrevias24 = filasDetecciones.filter(
    filaDeteccion => filaDeteccion.momento >= ahora.getTime() - 2 * diaMs &&
      filaDeteccion.momento < ahora.getTime() - diaMs).length;
  const emisionResumen = {
    estado: "desconocido", comprobada: false, oyentes: null,
    ultimaDeteccionEn: filaBloqueos?.ultima_deteccion_en || null,
    detecciones24Horas: detecciones24,
    deteccionesPrevias24Horas: deteccionesPrevias24
  };
  const fallos24 = Number(fila.fallos_24_horas) || 0;
  const fallosPrevios = Number(fila.fallos_previos_24_horas) || 0;
  const sesionesInactivas = Number(fila.sesiones_inactivas) || 0;
  const sesionesCaducadas = Number(fila.sesiones_caducadas) || 0;
  const alertas = [];
  if (bloqueos24 > 0 || accesosBloqueados24 > 0) {
    alertas.push(conHuellaAviso({
      nivel: "aviso", seccion: "usuarios", clave: "bloqueos_recientes_24h",
      magnitud: bloqueos24 + accesosBloqueados24, titulo: "Bloqueos recientes",
      explicacion: bloqueos24 + " cuentas bloqueadas en 24 horas (" + bloqueos7 +
        " en 7 días) y " + accesosBloqueados24 +
        " intentos de acceso de cuentas bloqueadas en 24 horas. Revisa Actividad.",
      consejo: "Revisa en Actividad quién bloqueó qué cuenta y si el motivo " +
        "sigue vigente antes de desbloquear a nadie."
    }));
  }
  if (deteccionesPrevias24 >= 20 && detecciones24 <= deteccionesPrevias24 * 0.4) {
    alertas.push(conHuellaAviso({
      nivel: "aviso", seccion: "salud", clave: "caida_detecciones_24h",
      magnitud: deteccionesPrevias24 - detecciones24,
      titulo: "Posible caída de la emisión",
      explicacion: "Las detecciones caen de " + deteccionesPrevias24 + " a " +
        detecciones24 + " en 24 horas. La emisión no se comprueba desde esta API: " +
        "revisa Salud y escucha la radio.",
      consejo: "Escucha la radio ahora mismo; si no suena, revisa el servidor " +
        "de emisión antes de tocar cuentas o datos."
    }));
  }
  if (fallos24 >= 5 && fallos24 >= Math.max(5, fallosPrevios * 2)) {
    alertas.push(conHuellaAviso({
      nivel: "aviso", seccion: "actividad", clave: "fallos_acceso_alza_24h",
      magnitud: fallos24, titulo: "Fallos de acceso al alza",
      explicacion: fallos24 + " intentos rechazados en 24 horas, frente a " +
        fallosPrevios + " el día anterior. Revisa en Actividad si vienen de una " +
        "misma cuenta o dirección.",
      consejo: "Filtra Actividad por acceso_fallido; si se concentran en una " +
        "cuenta o dirección, bloquea esa cuenta y avisa a su dueño."
    }));
  }
  for (const cuenta of sesionesPorCuenta) {
    const totalSesiones = Number(cuenta.total) || 0;
    const ips = Number(cuenta.ips) || 0;
    if (totalSesiones >= 6 || ips >= 4) {
      alertas.push(conHuellaAviso({
        nivel: "aviso", seccion: "usuarios", usuario: cuenta.identificador,
        clave: "muchas_sesiones:" + cuenta.identificador,
        magnitud: Math.max(totalSesiones, ips),
        titulo: "Muchas sesiones en una cuenta",
        explicacion: (cuenta.nombre_visible || cuenta.correo) + " tiene " +
          totalSesiones + " sesiones activas" +
          (ips ? " desde " + ips + (ips === 1 ? " dirección" : " direcciones") : "") +
          ". Abre su ficha para revisar dispositivos y revocar las que sobren.",
        consejo: "Abre Sesiones, filtra por esta cuenta y revoca las sesiones " +
          "de dispositivos o direcciones que no reconozcas."
      }));
    }
  }
  if (deteccionesAnterior.length >= 20 &&
      deteccionesActual.length <= deteccionesAnterior.length * 0.6) {
    alertas.push(conHuellaAviso({
      nivel: "aviso", seccion: "patron", clave: "caida_detecciones_7d",
      magnitud: deteccionesAnterior.length - deteccionesActual.length,
      titulo: "Caída de detecciones",
      explicacion: "Esta semana van " + deteccionesActual.length +
        " detecciones frente a " + deteccionesAnterior.length +
        " la anterior. Puede ser menos escucha con cuenta o un problema al identificar.",
      consejo: "Comprueba que la radio suena y que identificar un tema guarda " +
        "la detección; si ambas cosas van, es solo menos escucha."
    }));
  }
  if (sesionesInactivas + sesionesCaducadas > 0) {
    alertas.push(conHuellaAviso({
      nivel: "info", seccion: "resumen", clave: "sesiones_para_limpiar",
      magnitud: sesionesInactivas + sesionesCaducadas,
      titulo: "Sesiones para limpiar",
      explicacion: sesionesInactivas + " sesiones llevan " + DIAS_SESION_INACTIVA +
        " días o más sin usarse y " + sesionesCaducadas +
        " ya caducaron. Puedes retirarlas sin cerrar tu sesión actual.",
      consejo: "Usa la limpieza de sesiones del resumen; conserva tu sesión " +
        "actual y obliga a volver a entrar en dispositivos olvidados."
    }));
  }
  if (cuentasPrueba.length) {
    alertas.push(conHuellaAviso({
      nivel: "info", seccion: "usuarios", clave: "cuentas_prueba_detectadas",
      magnitud: cuentasPrueba.length, titulo: "Cuentas de prueba detectadas",
      explicacion: cuentasPrueba.length === 1
        ? "Hay una cuenta con aspecto de prueba: " + cuentasPrueba[0].correo +
          ". Ábrela en Usuarios si quieres borrarla."
        : "Hay " + cuentasPrueba.length +
          " cuentas con aspecto de prueba. Están marcadas en Usuarios para revisarlas " +
          "y borrarlas si ya no hacen falta.",
      consejo: "Abre cada cuenta marcada en Usuarios y borra solo las que " +
        "confirmes que son de prueba y ya no hacen falta."
    }));
  }
  return respuesta(contexto.request, 200, {
    resumen: {
      usuarios: Number(fila.usuarios) || 0,
      administradores: Number(fila.administradores) || 0,
      bloqueados: Number(fila.bloqueados) || 0,
      altas7Dias: Number(fila.altas_7_dias) || 0,
      altas30Dias: Number(fila.altas_30_dias) || 0,
      accesos24Horas: Number(fila.accesos_24_horas) || 0,
      accesos7Dias: Number(fila.accesos_7_dias) || 0,
      fallos24Horas: Number(fila.fallos_24_horas) || 0,
      sesionesActivas: Number(fila.sesiones_activas) || 0,
      eventos24Horas: Number(fila.eventos_24_horas) || 0,
      fallosPrevios24Horas: fallosPrevios,
      eventosPrevios24Horas: Number(fila.eventos_previos_24_horas) || 0,
      accesosPrevios24Horas: Number(fila.accesos_previos_24_horas) || 0,
      altasPrevias7Dias: Number(fila.altas_previas_7_dias) || 0,
      sesionesInactivas,
      sesionesCaducadas,
      cuentasPrueba: cuentasPrueba.length,
      bloqueos24Horas: bloqueos24,
      bloqueos7Dias: bloqueos7,
      accesosBloqueados24Horas: accesosBloqueados24
    },
    emision: emisionResumen,
    retencionActividad: retencionActividad(ahora),
    alertas: alertas.slice(0, 10),
    cuentasPrueba,
    patron: {
      valoracion: patronCalculado.comparacion.textoValoracion,
      detecciones7Dias: deteccionesActual.length,
      deteccionesPrevias7Dias: deteccionesAnterior.length,
      avisos: patronCalculado.avisos
    },
    serie,
    eventosRecientes: eventosRecientes.map(eventoPublico)
  });
}

async function listaUsuariosAdmin(contexto, base) {
  const parametros = new URL(contexto.request.url).searchParams;
  const busqueda = (parametros.get("busqueda") || "").trim().slice(0, 100);
  const rol = parametros.get("rol") || "";
  const estado = parametros.get("estado") || "todos";
  const orden = parametros.get("orden") || "antiguos";
  if (rol && rol !== "usuario" && rol !== "administrador") {
    return error(contexto.request, 400, "El rol debe ser «usuario» o «administrador».");
  }
  if (!["todos", "activos", "bloqueados", "debe_cambiar"].includes(estado)) {
    return error(contexto.request, 400, "Estado de usuario no válido.");
  }
  const ordenes = {
    recientes: "u.creado_en DESC, u.rowid DESC",
    antiguos: "u.creado_en ASC, u.rowid ASC",
    ultimo_acceso: "(u.ultimo_acceso_en IS NULL) ASC, u.ultimo_acceso_en DESC, u.creado_en DESC",
    correo: "u.correo ASC"
  };
  if (!ordenes[orden]) return error(contexto.request, 400, "Orden de usuarios no válido.");
  const condiciones = [];
  const valores = [];
  if (busqueda) {
    const patron = patronBusqueda(busqueda);
    condiciones.push(
      "(LOWER(u.correo) LIKE ? ESCAPE '\\' OR LOWER(u.nombre_visible) LIKE ? ESCAPE '\\' " +
      "OR LOWER(u.identificador) LIKE ? ESCAPE '\\')"
    );
    valores.push(patron, patron, patron);
  }
  if (rol) {
    condiciones.push("u.rol = ?");
    valores.push(rol);
  }
  if (estado === "activos") condiciones.push("u.bloqueado = 0");
  if (estado === "bloqueados") condiciones.push("u.bloqueado = 1");
  if (estado === "debe_cambiar") condiciones.push("u.debe_cambiar_contrasena = 1");
  const donde = condiciones.length ? " WHERE " + condiciones.join(" AND ") : "";
  const filaTotal = await base.prepare(
    "SELECT COUNT(*) AS total FROM usuarios u" + donde
  ).bind(...valores).first();
  const total = Number(filaTotal.total) || 0;
  const { pagina, porPagina, desplazamiento } = paginacionDeConsulta(parametros);
  const lista = (await base.prepare(
    "SELECT " + columnasUsuarioEnriquecido() + " FROM usuarios u" + donde +
    " ORDER BY " + ordenes[orden] + " LIMIT ? OFFSET ?"
  ).bind(new Date().toISOString(), ...valores, porPagina, desplazamiento).all()).results || [];
  return respuesta(contexto.request, 200, {
    usuarios: lista.map(perfilEnriquecido),
    retencionActividad: retencionActividad(),
    total,
    pagina,
    porPagina,
    paginas: Math.ceil(total / porPagina)
  });
}

async function crearUsuarioAdmin(contexto, base, administrador) {
  const datos = await leerJson(contexto.request);
  if (!datos) return error(contexto.request, 400, "Datos no válidos.");
  const correo = normalizarCorreo(datos.correo);
  const nombre = datos.nombre === undefined ? "" :
    (typeof datos.nombre === "string" ? datos.nombre.trim() : null);
  const rol = datos.rol === undefined ? "usuario" : datos.rol;
  const modo = datos.modo;
  if (!correoValido(correo)) return error(contexto.request, 400, "Correo no válido.");
  if (nombre === null || !nombreValido(nombre)) {
    return error(contexto.request, 400, "Nombre no válido.");
  }
  if (rol !== "usuario" && rol !== "administrador") {
    return error(contexto.request, 400, "El rol debe ser «usuario» o «administrador».");
  }
  if (modo !== "temporal" && modo !== "enlace") {
    return error(contexto.request, 400, "El modo debe ser «temporal» o «enlace».");
  }
  const existente = await base.prepare("SELECT identificador FROM usuarios WHERE correo = ?")
    .bind(correo).first();
  if (existente) return error(contexto.request, 409, "Ese correo ya tiene una cuenta.");
  const contrasenaTemporal = modo === "temporal" ? generarContrasenaTemporal() : null;
  const contrasenaParaHuella = contrasenaTemporal || aleatorioHex(48);
  const sal = aleatorioHex(16);
  const usuario = {
    identificador: aleatorioHex(16),
    correo,
    nombre_visible: nombre,
    rol,
    creado_en: new Date().toISOString(),
    ultimo_acceso_en: null,
    bloqueado: 0,
    bloqueado_en: null,
    motivo_bloqueo: "",
    debe_cambiar_contrasena: 1
  };
  await base.prepare(
    "INSERT INTO usuarios (identificador, correo, huella_contrasena, sal_contrasena, iteraciones, " +
    "nombre_visible, rol, creado_en, bloqueado, bloqueado_en, motivo_bloqueo, debe_cambiar_contrasena) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, '', 1)"
  ).bind(
    usuario.identificador, correo,
    await huellaContrasena(contrasenaParaHuella, sal, ITERACIONES),
    sal, ITERACIONES, nombre, rol, usuario.creado_en
  ).run();
  let enlace = null;
  if (modo === "enlace") {
    enlace = await crearRecuperacion(
      base, usuario.identificador, DIAS_ENLACE_ADMIN * 24 * 60 * 60 * 1000);
  }
  await registrarActividad(base, contexto.request, {
    tipo: "admin_crear_usuario", resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    objetivo: usuario.identificador, objetivoCorreo: correo,
    dispositivo: administrador.sesion_dispositivo, detalle: { rol, modo }
  });
  const salida = { usuario: perfilPublico(usuario), retencionActividad: retencionActividad() };
  if (contrasenaTemporal) salida.contrasenaTemporal = contrasenaTemporal;
  if (enlace) {
    salida.enlaceRecuperacion = "/?recuperacion=" + enlace.token;
    salida.caducaEn = enlace.caducaEn;
  }
  return respuesta(contexto.request, 201, salida);
}

async function detalleUsuarioAdmin(contexto, base, administrador, identificador) {
  const fila = await filaUsuarioEnriquecido(base, identificador);
  if (!fila) return error(contexto.request, 404, "Usuario no encontrado.");
  const sesiones = (await base.prepare(
    "SELECT identificador, dispositivo, ip, creado_en, ultimo_uso_en, caduca_en FROM sesiones " +
    "WHERE usuario = ? AND caduca_en > ? " +
    "ORDER BY COALESCE(ultimo_uso_en, creado_en) DESC, creado_en DESC"
  ).bind(identificador, new Date().toISOString()).all()).results || [];
  const actividad = (await base.prepare(
    "SELECT * FROM actividad WHERE actor = ? OR objetivo = ? " +
    "ORDER BY creado_en DESC, rowid DESC LIMIT 30"
  ).bind(identificador, identificador).all()).results || [];
  return respuesta(contexto.request, 200, {
    usuario: perfilEnriquecido(fila),
    sesiones: sesiones.map(sesion => ({
      identificador: sesion.identificador,
      dispositivo: sesion.dispositivo || "",
      ip: sesion.ip || "",
      creadoEn: sesion.creado_en,
      ultimoUsoEn: sesion.ultimo_uso_en || null,
      caducaEn: sesion.caduca_en,
      actual: sesion.identificador === administrador.sesion
    })),
    actividad: actividad.map(eventoPublico),
    retencionActividad: retencionActividad()
  });
}

async function editarUsuarioAdmin(contexto, base, administrador, identificador, datosPrecargados = null) {
  const datos = datosPrecargados || await leerJson(contexto.request);
  if (!datos) return error(contexto.request, 400, "Datos no válidos.");
  if (identificador === administrador.identificador) {
    if ("rol" in datos) {
      return error(contexto.request, 403, "No puedes cambiar tu propio rol desde el panel.");
    }
    if ("bloqueado" in datos || "motivoBloqueo" in datos) {
      return error(contexto.request, 403,
        "No puedes bloquear ni desbloquear tu propia cuenta desde el panel.");
    }
    if ("restablecer" in datos) {
      return error(contexto.request, 403,
        "No puedes restablecer tu propia contraseña desde el panel.");
    }
    if ("nombre" in datos || datos.nombreNeutral === true) {
      return error(contexto.request, 403,
        "Tu propio nombre se cambia desde tu perfil, no desde el panel.");
    }
  }
  const objetivo = await obtenerObjetivoAdmin(base, identificador);
  if (!objetivo) return error(contexto.request, 404, "Usuario no encontrado.");
  const campos = ["rol", "bloqueado", "motivoBloqueo", "nombre", "restablecer",
    "apareceEnRanking", "ocultarRanking", "retirarFoto", "nombreNeutral"];
  if (!campos.some(campo => campo in datos)) {
    return error(contexto.request, 400, "No hay ningún cambio que aplicar.");
  }
  if ("rol" in datos && datos.rol !== "usuario" && datos.rol !== "administrador") {
    return error(contexto.request, 400, "El rol debe ser «usuario» o «administrador».");
  }
  if ("bloqueado" in datos && typeof datos.bloqueado !== "boolean") {
    return error(contexto.request, 400, "El bloqueo debe ser verdadero o falso.");
  }
  if ("motivoBloqueo" in datos &&
      (typeof datos.motivoBloqueo !== "string" || datos.motivoBloqueo.trim().length > 300)) {
    return error(contexto.request, 400, "Motivo de bloqueo no válido.");
  }
  if ("nombre" in datos &&
      (typeof datos.nombre !== "string" || !nombreValido(datos.nombre.trim()))) {
    return error(contexto.request, 400, "Nombre no válido.");
  }
  if ("restablecer" in datos && datos.restablecer !== "temporal" && datos.restablecer !== "enlace") {
    return error(contexto.request, 400, "El restablecimiento debe ser «temporal» o «enlace».");
  }
  if ("ocultarRanking" in datos && typeof datos.ocultarRanking !== "boolean") {
    return error(contexto.request, 400, "La visibilidad en el ranking debe ser verdadera o falsa.");
  }
  if ("apareceEnRanking" in datos && typeof datos.apareceEnRanking !== "boolean") {
    return error(contexto.request, 400, "La visibilidad en el ranking debe ser verdadera o falsa.");
  }
  if ("retirarFoto" in datos && typeof datos.retirarFoto !== "boolean") {
    return error(contexto.request, 400, "Retirar la foto debe ser verdadero o falso.");
  }
  if ("nombreNeutral" in datos && typeof datos.nombreNeutral !== "boolean") {
    return error(contexto.request, 400, "El nombre neutral debe ser verdadero o falso.");
  }
  const estabaBloqueado = objetivo.bloqueado === 1 || objetivo.bloqueado === true;
  const bloqueadoFinal = "bloqueado" in datos ? datos.bloqueado : estabaBloqueado;
  if ("motivoBloqueo" in datos && !bloqueadoFinal && datos.bloqueado !== false) {
    return error(contexto.request, 400,
      "El motivo de bloqueo solo se puede guardar en una cuenta bloqueada.");
  }
  const nombreFinal = datos.nombreNeutral === true ? NOMBRE_NEUTRAL
    : ("nombre" in datos ? datos.nombre.trim() : objetivo.nombre_visible);
  const rankingAnterior = !(objetivo.aparece_en_ranking === 0 ||
    objetivo.aparece_en_ranking === false);
  const rankingFinal = "apareceEnRanking" in datos ? datos.apareceEnRanking
    : ("ocultarRanking" in datos ? !datos.ocultarRanking : rankingAnterior);
  const fotoRetirada = datos.retirarFoto === true && Boolean(objetivo.foto_perfil);
  const nombreNeutralAplicado = datos.nombreNeutral === true &&
    nombreFinal !== objetivo.nombre_visible;
  const rolFinal = "rol" in datos ? datos.rol : objetivo.rol;
  const motivoFinal = bloqueadoFinal
    ? ("motivoBloqueo" in datos ? datos.motivoBloqueo.trim() : (objetivo.motivo_bloqueo || ""))
    : "";
  const ahora = new Date().toISOString();
  const bloqueadoEnFinal = bloqueadoFinal
    ? (estabaBloqueado && objetivo.bloqueado_en ? objetivo.bloqueado_en : ahora)
    : null;
  const contrasenaTemporal = datos.restablecer === "temporal" ? generarContrasenaTemporal() : null;
  const asignaciones = [
    "nombre_visible = ?", "rol = ?", "bloqueado = ?", "bloqueado_en = ?", "motivo_bloqueo = ?",
    "aparece_en_ranking = ?"
  ];
  const valores = [nombreFinal, rolFinal, bloqueadoFinal ? 1 : 0, bloqueadoEnFinal, motivoFinal,
    rankingFinal ? 1 : 0];
  if (datos.retirarFoto === true) {
    asignaciones.push("foto_perfil = NULL", "foto_actualizado_en = NULL");
  }
  if ("restablecer" in datos) {
    const sal = aleatorioHex(16);
    const contrasenaParaHuella = contrasenaTemporal || aleatorioHex(48);
    asignaciones.push(
      "huella_contrasena = ?", "sal_contrasena = ?", "iteraciones = ?",
      "debe_cambiar_contrasena = 1"
    );
    valores.push(await huellaContrasena(contrasenaParaHuella, sal, ITERACIONES), sal, ITERACIONES);
  }
  valores.push(identificador);
  await base.prepare(
    "UPDATE usuarios SET " + asignaciones.join(", ") + " WHERE identificador = ?"
  ).bind(...valores).run();
  if (datos.bloqueado === true || "restablecer" in datos) {
    await base.prepare("DELETE FROM sesiones WHERE usuario = ?").bind(identificador).run();
    await base.prepare("DELETE FROM recuperaciones WHERE usuario = ?").bind(identificador).run();
  }
  let enlace = null;
  if (datos.restablecer === "enlace") {
    enlace = await crearRecuperacion(
      base, identificador, DIAS_ENLACE_ADMIN * 24 * 60 * 60 * 1000);
  }
  const registrarAdmin = (tipo, detalle) => registrarActividad(base, contexto.request, {
    tipo, resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    objetivo: identificador, objetivoCorreo: objetivo.correo,
    dispositivo: administrador.sesion_dispositivo, detalle
  });
  if (rolFinal !== objetivo.rol) {
    await registrarAdmin("admin_cambiar_rol", { rolAnterior: objetivo.rol, rolNuevo: rolFinal });
  }
  const detalleEdicion = {};
  if (nombreFinal !== objetivo.nombre_visible && !nombreNeutralAplicado) {
    detalleEdicion.nombreAnterior = objetivo.nombre_visible;
    detalleEdicion.nombreNuevo = nombreFinal;
  }
  if (bloqueadoFinal && estabaBloqueado && motivoFinal !== (objetivo.motivo_bloqueo || "")) {
    detalleEdicion.motivoBloqueo = motivoFinal;
  }
  if (Object.keys(detalleEdicion).length) {
    await registrarAdmin("admin_editar_usuario", detalleEdicion);
  }
  if (bloqueadoFinal && !estabaBloqueado) {
    await registrarAdmin("admin_bloquear", { motivo: motivoFinal });
  }
  if (!bloqueadoFinal && estabaBloqueado) {
    await registrarAdmin("admin_desbloquear", {});
  }
  if ("restablecer" in datos) {
    await registrarAdmin("admin_restablecer_contrasena", { modo: datos.restablecer });
  }
  if (rankingFinal !== rankingAnterior) {
    await registrarAdmin("admin_moderar_ranking", {
      visibleAnterior: rankingAnterior, visibleNuevo: rankingFinal
    });
  }
  if (fotoRetirada) {
    await registrarAdmin("admin_moderar_foto", { accion: "retirada" });
  }
  if (nombreNeutralAplicado) {
    await registrarAdmin("admin_moderar_nombre", {
      nombreAnterior: objetivo.nombre_visible, nombreNuevo: nombreFinal
    });
  }
  objetivo.nombre_visible = nombreFinal;
  objetivo.rol = rolFinal;
  objetivo.bloqueado = bloqueadoFinal ? 1 : 0;
  objetivo.bloqueado_en = bloqueadoEnFinal;
  objetivo.motivo_bloqueo = motivoFinal;
  objetivo.aparece_en_ranking = rankingFinal ? 1 : 0;
  if (datos.retirarFoto === true) {
    objetivo.foto_perfil = null;
    objetivo.foto_actualizado_en = null;
  }
  if ("restablecer" in datos) objetivo.debe_cambiar_contrasena = 1;
  const salida = {
    usuario: perfilPublico(objetivo),
    moderacion: {
      apareceEnRanking: rankingFinal,
      fotoRetirada,
      nombreNeutralAplicado
    },
    retencionActividad: retencionActividad()
  };
  if (contrasenaTemporal) salida.contrasenaTemporal = contrasenaTemporal;
  if (enlace) {
    salida.enlaceRecuperacion = "/?recuperacion=" + enlace.token;
    salida.caducaEn = enlace.caducaEn;
  }
  return respuesta(contexto.request, 200, salida);
}

async function borrarUsuarioAdmin(contexto, base, administrador, identificador) {
  if (identificador === administrador.identificador) {
    return error(contexto.request, 403, "No puedes borrar tu propia cuenta desde el panel.");
  }
  const objetivo = await obtenerObjetivoAdmin(base, identificador);
  if (!objetivo) return error(contexto.request, 404, "Usuario no encontrado.");
  await registrarActividad(base, contexto.request, {
    tipo: "admin_borrar_usuario", resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    objetivo: identificador, objetivoCorreo: objetivo.correo,
    dispositivo: administrador.sesion_dispositivo, detalle: { rol: objetivo.rol }
  });
  await borrarDatosUsuario(base, identificador);
  return respuesta(contexto.request, 200, {
    estado: "usuario borrado", identificador, retencionActividad: retencionActividad()
  });
}

async function revocarSesionesAdmin(contexto, base, administrador, identificador, sesion) {
  if (identificador === administrador.identificador) {
    return error(contexto.request, 403, "No puedes revocar tus propias sesiones desde el panel.");
  }
  const objetivo = await obtenerObjetivoAdmin(base, identificador);
  if (!objetivo) return error(contexto.request, 404, "Usuario no encontrado.");
  let revocadas = 0;
  if (sesion) {
    const fila = await base.prepare(
      "SELECT identificador FROM sesiones WHERE identificador = ? AND usuario = ?"
    ).bind(sesion, identificador).first();
    if (!fila) return error(contexto.request, 404, "Sesión no encontrada.");
    await base.prepare("DELETE FROM sesiones WHERE identificador = ?").bind(sesion).run();
    revocadas = 1;
  } else {
    const fila = await base.prepare(
      "SELECT COUNT(*) AS total FROM sesiones WHERE usuario = ?"
    ).bind(identificador).first();
    revocadas = Number(fila.total) || 0;
    await base.prepare("DELETE FROM sesiones WHERE usuario = ?").bind(identificador).run();
  }
  await registrarActividad(base, contexto.request, {
    tipo: "admin_revocar_sesiones", resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    objetivo: identificador, objetivoCorreo: objetivo.correo,
    dispositivo: administrador.sesion_dispositivo,
    detalle: { cantidad: revocadas, alcance: sesion ? "una" : "cuenta", sesion: sesion || null }
  });
  return respuesta(contexto.request, 200, {
    estado: sesion ? "sesión revocada" : "sesiones revocadas",
    revocadas, alcance: sesion ? "una" : "cuenta",
    retencionActividad: retencionActividad()
  });
}

async function limpiarSesionesAdmin(contexto, base, administrador) {
  const ahora = new Date();
  const limiteInactividad = new Date(
    ahora.getTime() - DIAS_SESION_INACTIVA * 24 * 60 * 60 * 1000).toISOString();
  const fila = await base.prepare(
    "SELECT " +
    "SUM(CASE WHEN caduca_en <= ? THEN 1 ELSE 0 END) AS caducadas, " +
    "SUM(CASE WHEN caduca_en > ? AND COALESCE(ultimo_uso_en, creado_en) < ? " +
    "THEN 1 ELSE 0 END) AS inactivas FROM sesiones WHERE identificador <> ?"
  ).bind(ahora.toISOString(), ahora.toISOString(), limiteInactividad,
    administrador.sesion || "").first();
  const caducadas = Number(fila?.caducadas) || 0;
  const inactivas = Number(fila?.inactivas) || 0;
  await base.prepare(
    "DELETE FROM sesiones WHERE identificador <> ? AND " +
    "(caduca_en <= ? OR COALESCE(ultimo_uso_en, creado_en) < ?)"
  ).bind(administrador.sesion || "", ahora.toISOString(), limiteInactividad).run();
  await registrarActividad(base, contexto.request, {
    tipo: "admin_revocar_sesiones", resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    dispositivo: administrador.sesion_dispositivo,
    detalle: { cantidad: caducadas + inactivas, caducadas, inactivas,
      alcance: "limpieza", diasInactividad: DIAS_SESION_INACTIVA }
  });
  return respuesta(contexto.request, 200, {
    estado: "sesiones limpiadas", revocadas: caducadas + inactivas,
    caducadas, inactivas, diasInactividad: DIAS_SESION_INACTIVA,
    retencionActividad: retencionActividad()
  });
}

function conHuellaAviso(aviso) {
  const magnitud = Number(aviso.magnitud) || 0;
  return {
    ...aviso,
    magnitud,
    huella: aviso.clave + ":" + aviso.nivel + ":" + magnitud
  };
}

async function estadoEmisionAdmin(base, ahora = new Date()) {
  const diaMs = 24 * 60 * 60 * 1000;
  const fila = await base.prepare(
    "SELECT " +
    "(SELECT COUNT(*) FROM detecciones WHERE detectado_en >= ?) AS detecciones_24_horas, " +
    "(SELECT COUNT(*) FROM detecciones WHERE detectado_en >= ? AND detectado_en < ?) " +
    "AS detecciones_previas_24_horas, " +
    "(SELECT MAX(detectado_en) FROM detecciones) AS ultima_deteccion_en"
  ).bind(
    new Date(ahora.getTime() - diaMs).toISOString(),
    new Date(ahora.getTime() - 2 * diaMs).toISOString(),
    new Date(ahora.getTime() - diaMs).toISOString()
  ).first();
  return {
    estado: "desconocido",
    comprobada: false,
    motivo: "Esta API no tiene acceso server-side a la emisión ni a su origen, " +
      "así que no puede comprobarla sin exponerlo.",
    oyentes: null,
    ultimaDeteccionEn: fila?.ultima_deteccion_en || null,
    detecciones24Horas: Number(fila?.detecciones_24_horas) || 0,
    deteccionesPrevias24Horas: Number(fila?.detecciones_previas_24_horas) || 0
  };
}

async function saludAdmin(contexto, base, administrador) {
  const inicio = Date.now();
  const ahora = new Date();
  const diaMs = 24 * 60 * 60 * 1000;
  const desde24 = new Date(ahora.getTime() - diaMs).toISOString();
  const desdeAuditoria = new Date(
    ahora.getTime() - MINUTOS_AUDITORIA_SALUD * 60 * 1000).toISOString();
  const saludReciente = await base.prepare(
    "SELECT identificador FROM actividad WHERE tipo = 'admin_consultar_salud' " +
    "AND actor = ? AND creado_en > ? LIMIT 1"
  ).bind(administrador.identificador, desdeAuditoria).first();
  if (!saludReciente) {
    await registrarActividad(base, contexto.request, {
      tipo: "admin_consultar_salud", resultado: "correcto",
      actor: administrador.identificador, actorCorreo: administrador.correo,
      objetivo: administrador.identificador, objetivoCorreo: administrador.correo,
      dispositivo: administrador.sesion_dispositivo, detalle: {}
    });
  }
  const fila = await base.prepare(
    "SELECT " +
    "(SELECT COUNT(*) FROM usuarios) AS usuarios, " +
    "(SELECT COUNT(*) FROM usuarios WHERE bloqueado = 1) AS bloqueados, " +
    "(SELECT COUNT(*) FROM sesiones WHERE caduca_en > ?) AS sesiones_activas, " +
    "(SELECT COUNT(*) FROM sesiones) AS sesiones, " +
    "(SELECT COUNT(*) FROM canciones) AS canciones, " +
    "(SELECT COUNT(*) FROM canciones_borradas) AS canciones_borradas, " +
    "(SELECT COUNT(*) FROM estadisticas) AS estadisticas, " +
    "(SELECT COUNT(*) FROM ajustes) AS ajustes, " +
    "(SELECT COUNT(*) FROM detecciones) AS detecciones, " +
    "(SELECT COUNT(*) FROM actividad) AS actividad, " +
    "(SELECT COUNT(*) FROM recuperaciones) AS recuperaciones, " +
    "(SELECT COUNT(*) FROM intentos_acceso) AS intentos_acceso, " +
    "(SELECT COUNT(*) FROM actividad WHERE creado_en >= ?) AS eventos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_fallido' AND creado_en >= ?) AS fallos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'admin_bloquear' AND creado_en >= ?) AS bloqueos_24_horas, " +
    "(SELECT COUNT(*) FROM actividad WHERE tipo = 'acceso_bloqueado' AND creado_en >= ?) AS accesos_bloqueados_24_horas, " +
    "(SELECT COALESCE(SUM(LENGTH(correo) + LENGTH(nombre_visible) + " +
    "COALESCE(LENGTH(foto_perfil), 0) + 120), 0) FROM usuarios) + " +
    "(SELECT COALESCE(SUM(LENGTH(dispositivo) + LENGTH(ip) + 120), 0) FROM sesiones) + " +
    "(SELECT COALESCE(SUM(LENGTH(artista) + LENGTH(titulo) + LENGTH(portada) + " +
    "LENGTH(genero) + LENGTH(album) + LENGTH(sello) + LENGTH(anio) + LENGTH(letra) + 160), 0) FROM canciones) + " +
    "(SELECT COALESCE(SUM(LENGTH(artista) + LENGTH(titulo) + 100), 0) FROM canciones_borradas) + " +
    "(SELECT COALESCE(SUM(80), 0) FROM estadisticas) + " +
    "(SELECT COALESCE(SUM(LENGTH(clave) + LENGTH(valor) + 80), 0) FROM ajustes) + " +
    "(SELECT COALESCE(SUM(LENGTH(titulo) + LENGTH(artista) + LENGTH(genero) + " +
    "LENGTH(album) + LENGTH(sello) + LENGTH(lanzamiento) + 160), 0) FROM detecciones) + " +
    "(SELECT COALESCE(SUM(LENGTH(detalle) + LENGTH(dispositivo) + LENGTH(actor_correo) + " +
    "LENGTH(objetivo_correo) + LENGTH(ip) + 160), 0) FROM actividad) + " +
    "(SELECT COALESCE(SUM(120), 0) FROM recuperaciones) + " +
    "(SELECT COALESCE(SUM(80), 0) FROM intentos_acceso) AS bytes_estimados"
  ).bind(ahora.toISOString(), desde24, desde24, desde24, desde24).first();
  let tamanoBytes = null;
  try {
    const filaTamano = await base.prepare(
      "SELECT (SELECT page_count FROM pragma_page_count()) AS paginas, " +
      "(SELECT page_size FROM pragma_page_size()) AS tamano_pagina"
    ).first();
    const paginas = Number(filaTamano?.paginas) || 0;
    const tamanoPagina = Number(filaTamano?.tamano_pagina) || 0;
    if (paginas > 0 && tamanoPagina > 0) tamanoBytes = paginas * tamanoPagina;
  } catch {
    tamanoBytes = null;
  }
  const bytesEstimados = Number(fila?.bytes_estimados) || 0;
  const tamanoUsado = tamanoBytes === null ? bytesEstimados : tamanoBytes;
  const emision = await estadoEmisionAdmin(base, ahora);
  const fallos24 = Number(fila?.fallos_24_horas) || 0;
  const bloqueos24 = Number(fila?.bloqueos_24_horas) || 0;
  const accesosBloqueados24 = Number(fila?.accesos_bloqueados_24_horas) || 0;
  const eventos24 = Number(fila?.eventos_24_horas) || 0;
  const avisos = [];
  if (fallos24 >= 5) {
    avisos.push(conHuellaAviso({
      nivel: "aviso", seccion: "actividad", clave: "fallos_acceso_24h",
      magnitud: fallos24, titulo: "Fallos de acceso en 24 horas",
      explicacion: fallos24 + " intentos rechazados en las últimas 24 horas.",
      consejo: "Abre Actividad, filtra por acceso_fallido y comprueba si se " +
        "concentran en una cuenta o dirección; bloquea la cuenta si es un ataque."
    }));
  }
  if (bloqueos24 > 0 || accesosBloqueados24 > 0) {
    avisos.push(conHuellaAviso({
      nivel: "aviso", seccion: "usuarios", clave: "bloqueos_recientes_24h",
      magnitud: bloqueos24 + accesosBloqueados24, titulo: "Bloqueos recientes",
      explicacion: bloqueos24 + " cuentas bloqueadas y " + accesosBloqueados24 +
        " intentos de acceso bloqueados en 24 horas.",
      consejo: "Revisa en Actividad quién bloqueó qué cuenta y si el motivo " +
        "sigue vigente antes de desbloquear a nadie."
    }));
  }
  if (emision.deteccionesPrevias24Horas >= 20 &&
      emision.detecciones24Horas <= emision.deteccionesPrevias24Horas * 0.4) {
    avisos.push(conHuellaAviso({
      nivel: "aviso", seccion: "salud", clave: "caida_detecciones_24h",
      magnitud: emision.deteccionesPrevias24Horas - emision.detecciones24Horas,
      titulo: "Posible caída de la emisión",
      explicacion: "Las detecciones caen de " + emision.deteccionesPrevias24Horas +
        " a " + emision.detecciones24Horas + " en 24 horas.",
      consejo: "Escucha la radio ahora mismo; si no suena, revisa el servidor " +
        "de emisión antes de tocar cuentas o datos."
    }));
  }
  avisos.push(conHuellaAviso({
    nivel: "info", seccion: "salud", clave: "emision_no_comprobable", magnitud: 1,
    titulo: "Emisión no comprobable desde la API",
    explicacion: emision.motivo,
    consejo: "Comprueba la emisión escuchando la radio; las detecciones " +
      "recientes son solo una señal indirecta de que alguien identifica temas."
  }));
  const limiteAlmacenamiento = 5 * 1000 * 1000 * 1000;
  return respuesta(contexto.request, 200, {
    estado: avisos.some(aviso => aviso.nivel !== "info") ? "con_avisos" : "ok",
    generadoEn: ahora.toISOString(),
    api: { estado: "ok", tiempoRespuestaMs: Date.now() - inicio },
    baseDatos: {
      estado: "ok",
      conteos: {
        usuarios: Number(fila?.usuarios) || 0,
        bloqueados: Number(fila?.bloqueados) || 0,
        sesiones: Number(fila?.sesiones) || 0,
        sesionesActivas: Number(fila?.sesiones_activas) || 0,
        canciones: Number(fila?.canciones) || 0,
        cancionesBorradas: Number(fila?.canciones_borradas) || 0,
        estadisticas: Number(fila?.estadisticas) || 0,
        ajustes: Number(fila?.ajustes) || 0,
        detecciones: Number(fila?.detecciones) || 0,
        actividad: Number(fila?.actividad) || 0,
        recuperaciones: Number(fila?.recuperaciones) || 0,
        intentosAcceso: Number(fila?.intentos_acceso) || 0
      },
      tamanoBytes,
      tamanoEstimadoBytes: bytesEstimados,
      fuenteTamano: tamanoBytes === null ? "estimacion" : "pragma",
      metodoEstimacion: "Suma de longitudes de texto guardadas más un margen " +
        "fijo por fila; no incluye índices ni espacio libre interno de D1."
    },
    emision,
    correoRecuperacion: configuracionCorreoRecuperacion(contexto.env).activa,
    actividad24Horas: {
      eventos: eventos24, fallosAcceso: fallos24,
      bloqueos: bloqueos24, accesosBloqueados: accesosBloqueados24
    },
    limites: {
      referencia: "Plan gratuito de Cloudflare, como referencia; esta API no " +
        "puede leer el uso facturado real de la cuenta.",
      trabajadores: {
        peticionesDia: 100000,
        usoEstimadoDia: eventos24,
        esCotaInferior: true,
        porcentajeEstimado: Math.round(eventos24 / 100000 * 10000) / 100,
        nota: "El uso estimado cuenta solo eventos de actividad de 24 horas; " +
          "las peticiones reales son más."
      },
      baseDatos: {
        almacenamientoBytes: limiteAlmacenamiento,
        usoBytes: tamanoUsado,
        porcentaje: Math.round(tamanoUsado / limiteAlmacenamiento * 10000) / 100,
        filasLeidasDia: 5000000,
        filasEscritasDia: 100000,
        usoFilasLeidasDia: null,
        usoFilasEscritasDia: null,
        nota: "D1 no expone aquí filas leídas o escritas del día; quedan como " +
          "desconocidas, no como cero."
      }
    },
    avisos,
    retencionActividad: retencionActividad(ahora)
  });
}

function sesionPublicaAdmin(fila, administrador, ahora = new Date()) {
  const ultimoUso = fila.ultimo_uso_en || fila.creado_en;
  return {
    identificador: fila.identificador,
    usuario: {
      identificador: fila.usuario,
      correo: fila.correo,
      nombre: fila.nombre_visible || "",
      rol: fila.rol,
      bloqueado: fila.bloqueado === 1 || fila.bloqueado === true
    },
    dispositivo: fila.dispositivo || "",
    ip: fila.ip || "",
    creadoEn: fila.creado_en,
    ultimoUsoEn: fila.ultimo_uso_en || null,
    caducaEn: fila.caduca_en,
    actual: fila.identificador === administrador.sesion,
    inactiva: Date.parse(ultimoUso) <
      ahora.getTime() - DIAS_SESION_INACTIVA * 24 * 60 * 60 * 1000
  };
}

async function listaSesionesAdmin(contexto, base, administrador) {
  const ahora = new Date();
  const filaTotal = await base.prepare(
    "SELECT COUNT(*) AS total FROM sesiones WHERE caduca_en > ?"
  ).bind(ahora.toISOString()).first();
  const total = Number(filaTotal?.total) || 0;
  const filas = (await base.prepare(
    "SELECT s.identificador, s.usuario, s.dispositivo, s.ip, s.creado_en, " +
    "s.ultimo_uso_en, s.caduca_en, u.correo, u.nombre_visible, u.rol, u.bloqueado " +
    "FROM sesiones s JOIN usuarios u ON u.identificador = s.usuario " +
    "WHERE s.caduca_en > ? " +
    "ORDER BY COALESCE(s.ultimo_uso_en, s.creado_en) DESC, s.creado_en DESC LIMIT ?"
  ).bind(ahora.toISOString(), MAXIMO_SESIONES_ADMIN).all()).results || [];
  return respuesta(contexto.request, 200, {
    sesiones: filas.map(fila => sesionPublicaAdmin(fila, administrador, ahora)),
    total,
    limite: MAXIMO_SESIONES_ADMIN,
    truncado: total > filas.length,
    sesionActual: administrador.sesion || null,
    retencionActividad: retencionActividad(ahora)
  });
}

async function revocarSesionesAdminGeneral(contexto, base, administrador, datos) {
  const alcance = datos?.alcance;
  if (!["una", "todas_menos_actual", "cuenta"].includes(alcance)) {
    return error(contexto.request, 400,
      "El alcance debe ser «una», «todas_menos_actual» o «cuenta».");
  }
  const incluirActual = datos.incluirActual === true;
  let objetivo = null;
  let condicion = "";
  const valores = [];
  if (alcance === "una") {
    const sesion = typeof datos.sesion === "string" ? datos.sesion.trim().toLowerCase() : "";
    if (!/^[a-f0-9]{32}$/.test(sesion)) {
      return error(contexto.request, 400, "Indica la sesión a revocar.");
    }
    if (sesion === administrador.sesion && !incluirActual) {
      return errorConCodigo(contexto.request, 409,
        "Esa es tu sesión actual. Confirma con incluirActual para revocarla.",
        "confirmacion_requerida");
    }
    const fila = await base.prepare(
      "SELECT s.identificador, u.identificador AS usuario, u.correo FROM sesiones s " +
      "JOIN usuarios u ON u.identificador = s.usuario WHERE s.identificador = ?"
    ).bind(sesion).first();
    if (!fila) return error(contexto.request, 404, "Sesión no encontrada.");
    objetivo = { identificador: fila.usuario, correo: fila.correo };
    condicion = "identificador = ?";
    valores.push(sesion);
  } else if (alcance === "cuenta") {
    const usuarioObjetivo = typeof datos.usuario === "string"
      ? datos.usuario.trim().toLowerCase() : "";
    if (!/^[a-f0-9]{32}$/.test(usuarioObjetivo)) {
      return error(contexto.request, 400, "Indica la cuenta cuyas sesiones revocar.");
    }
    objetivo = await obtenerObjetivoAdmin(base, usuarioObjetivo);
    if (!objetivo) return error(contexto.request, 404, "Usuario no encontrado.");
    condicion = incluirActual ? "usuario = ?" : "usuario = ? AND identificador <> ?";
    valores.push(usuarioObjetivo);
    if (!incluirActual) valores.push(administrador.sesion || "");
  } else {
    condicion = incluirActual ? "1 = 1" : "identificador <> ?";
    if (!incluirActual) valores.push(administrador.sesion || "");
  }
  const filaTotal = await base.prepare(
    "SELECT COUNT(*) AS total, " +
    "SUM(CASE WHEN identificador = ? THEN 1 ELSE 0 END) AS incluye_actual " +
    "FROM sesiones WHERE " + condicion
  ).bind(administrador.sesion || "", ...valores).first();
  const revocadas = Number(filaTotal?.total) || 0;
  const sesionActualRevocada = Number(filaTotal?.incluye_actual) > 0;
  await base.prepare("DELETE FROM sesiones WHERE " + condicion).bind(...valores).run();
  await registrarActividad(base, contexto.request, {
    tipo: "admin_revocar_sesiones", resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    objetivo: objetivo ? objetivo.identificador : "",
    objetivoCorreo: objetivo ? objetivo.correo : "",
    dispositivo: administrador.sesion_dispositivo,
    detalle: {
      cantidad: revocadas, alcance,
      sesion: alcance === "una" ? datos.sesion.trim().toLowerCase() : null,
      incluyoActual: sesionActualRevocada
    }
  });
  return respuesta(contexto.request, 200, {
    estado: "sesiones revocadas", revocadas, alcance,
    sesionActualRevocada, retencionActividad: retencionActividad()
  });
}

async function fichaUsuarioAdmin(contexto, base, administrador, identificador) {
  const fila = await filaUsuarioEnriquecido(base, identificador);
  if (!fila) return error(contexto.request, 404, "Usuario no encontrado.");
  const ahora = new Date();
  const diaMs = 24 * 60 * 60 * 1000;
  const canciones = (await base.prepare(
    "SELECT artista, titulo, portada, genero, album, sello, anio, me_gusta, " +
    "reproducciones, primera_vez_en, ultima_vez_en, actualizado_en, " +
    "LENGTH(letra) AS caracteres_letra FROM canciones WHERE usuario = ? " +
    "ORDER BY ultima_vez_en DESC LIMIT ?"
  ).bind(identificador, MAXIMO_CANCIONES_FICHA).all()).results || [];
  const filaBiblioteca = await base.prepare(
    "SELECT (SELECT COUNT(*) FROM canciones WHERE usuario = ?) AS canciones, " +
    "(SELECT COUNT(*) FROM canciones WHERE usuario = ? AND me_gusta = 1) AS me_gusta, " +
    "(SELECT COALESCE(SUM(reproducciones), 0) FROM canciones WHERE usuario = ?) AS reproducciones, " +
    "(SELECT COUNT(*) FROM canciones_borradas WHERE usuario = ?) AS borradas"
  ).bind(identificador, identificador, identificador, identificador).first();
  const detecciones = (await base.prepare(
    "SELECT identificador, titulo, artista, genero, album, sello, lanzamiento, " +
    "detectado_en FROM detecciones WHERE usuario = ? " +
    "ORDER BY detectado_en DESC, rowid DESC LIMIT ?"
  ).bind(identificador, MAXIMO_DETECCIONES_FICHA).all()).results || [];
  const filaDetecciones = await base.prepare(
    "SELECT COUNT(*) AS total, COUNT(DISTINCT clave) AS distintas, " +
    "SUM(CASE WHEN detectado_en >= ? THEN 1 ELSE 0 END) AS ultimos_7_dias, " +
    "SUM(CASE WHEN detectado_en >= ? THEN 1 ELSE 0 END) AS ultimos_30_dias, " +
    "MIN(detectado_en) AS primera_en, MAX(detectado_en) AS ultima_en " +
    "FROM detecciones WHERE usuario = ?"
  ).bind(
    new Date(ahora.getTime() - 7 * diaMs).toISOString(),
    new Date(ahora.getTime() - 30 * diaMs).toISOString(),
    identificador
  ).first();
  const estadisticas = (await base.prepare(
    "SELECT dia, segundos_escucha, identificaciones, aciertos FROM estadisticas " +
    "WHERE usuario = ? ORDER BY dia DESC LIMIT ?"
  ).bind(identificador, MAXIMO_ESTADISTICAS_FICHA).all()).results || [];
  const filaEstadisticas = await base.prepare(
    "SELECT COUNT(*) AS dias, COALESCE(SUM(segundos_escucha), 0) AS segundos, " +
    "COALESCE(SUM(identificaciones), 0) AS identificaciones, " +
    "COALESCE(SUM(aciertos), 0) AS aciertos FROM estadisticas WHERE usuario = ?"
  ).bind(identificador).first();
  const ajustes = (await base.prepare(
    "SELECT clave, valor, actualizado_en FROM ajustes WHERE usuario = ? " +
    "ORDER BY clave ASC LIMIT ?"
  ).bind(identificador, MAXIMO_AJUSTES_FICHA).all()).results || [];
  const filaAjustes = await base.prepare(
    "SELECT COUNT(*) AS total FROM ajustes WHERE usuario = ?"
  ).bind(identificador).first();
  const totalCanciones = Number(filaBiblioteca?.canciones) || 0;
  const totalDetecciones = Number(filaDetecciones?.total) || 0;
  const totalEstadisticas = Number(filaEstadisticas?.dias) || 0;
  const totalAjustes = Number(filaAjustes?.total) || 0;
  await registrarActividad(base, contexto.request, {
    tipo: "admin_consultar_ficha", resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    objetivo: identificador, objetivoCorreo: fila.correo,
    dispositivo: administrador.sesion_dispositivo,
    detalle: { canciones: canciones.length, detecciones: detecciones.length }
  });
  return respuesta(contexto.request, 200, {
    usuario: {
      ...perfilEnriquecido(fila),
      foto: typeof fila.foto_perfil === "string" && fila.foto_perfil ? fila.foto_perfil : null
    },
    biblioteca: {
      totales: {
        canciones: totalCanciones,
        meGusta: Number(filaBiblioteca?.me_gusta) || 0,
        reproducciones: Number(filaBiblioteca?.reproducciones) || 0,
        borradas: Number(filaBiblioteca?.borradas) || 0
      },
      canciones: canciones.map(cancion => ({
        artista: cancion.artista,
        titulo: cancion.titulo,
        meGusta: cancion.me_gusta === 1 || cancion.me_gusta === true,
        favorito: cancion.me_gusta === 1 || cancion.me_gusta === true,
        veces: Number(cancion.reproducciones) || 0,
        genero: cancion.genero || "",
        album: cancion.album || "",
        sello: cancion.sello || "",
        lanzamiento: cancion.anio || "",
        caratula: cancion.portada || "",
        primeraVezEn: cancion.primera_vez_en || null,
        ultimaVezEn: cancion.ultima_vez_en || null,
        actualizadoEn: Number(cancion.actualizado_en) || 0,
        tieneLetra: Number(cancion.caracteres_letra) > 0,
        caracteresLetra: Number(cancion.caracteres_letra) || 0
      })),
      limite: MAXIMO_CANCIONES_FICHA,
      truncado: totalCanciones > canciones.length
    },
    detecciones: {
      totales: {
        total: totalDetecciones,
        distintas: Number(filaDetecciones?.distintas) || 0,
        ultimos7Dias: Number(filaDetecciones?.ultimos_7_dias) || 0,
        ultimos30Dias: Number(filaDetecciones?.ultimos_30_dias) || 0,
        primeraEn: filaDetecciones?.primera_en || null,
        ultimaEn: filaDetecciones?.ultima_en || null
      },
      recientes: detecciones.map(deteccion => ({
        identificador: deteccion.identificador,
        titulo: deteccion.titulo,
        artista: deteccion.artista,
        genero: deteccion.genero || "",
        album: deteccion.album || "",
        sello: deteccion.sello || "",
        lanzamiento: deteccion.lanzamiento || "",
        detectadoEn: deteccion.detectado_en
      })),
      limite: MAXIMO_DETECCIONES_FICHA,
      truncado: totalDetecciones > detecciones.length
    },
    estadisticas: {
      totales: {
        dias: totalEstadisticas,
        segundosEscucha: Number(filaEstadisticas?.segundos) || 0,
        identificaciones: Number(filaEstadisticas?.identificaciones) || 0,
        aciertos: Number(filaEstadisticas?.aciertos) || 0
      },
      dias: estadisticas.map(estadistica => ({
        dia: estadistica.dia,
        segundosEscucha: Number(estadistica.segundos_escucha) || 0,
        identificaciones: Number(estadistica.identificaciones) || 0,
        aciertos: Number(estadistica.aciertos) || 0
      })),
      limite: MAXIMO_ESTADISTICAS_FICHA,
      truncado: totalEstadisticas > estadisticas.length
    },
    ajustes: {
      total: totalAjustes,
      limite: MAXIMO_AJUSTES_FICHA,
      truncado: totalAjustes > ajustes.length,
      lista: ajustes.map(ajuste => {
        const sensible = /contrasena|token|huella|secreto|clave|autorizacion|cookie/i
          .test(ajuste.clave);
        const valor = typeof ajuste.valor === "string" ? ajuste.valor : "";
        return {
          clave: ajuste.clave,
          valor: sensible ? null : valor.slice(0, MAXIMO_CARACTERES_AJUSTE_FICHA),
          redactado: sensible,
          caracteres: valor.length,
          valorTruncado: !sensible && valor.length > MAXIMO_CARACTERES_AJUSTE_FICHA,
          actualizadoEn: ajuste.actualizado_en || null
        };
      })
    },
    retencionActividad: retencionActividad(ahora)
  });
}

async function moderarUsuarioAdmin(contexto, base, administrador, identificador) {
  const datos = await leerJson(contexto.request);
  if (!datos) return error(contexto.request, 400, "Datos no válidos.");
  const traducidos = {};
  if (datos.accion !== undefined) {
    const acciones = {
      ocultar_ranking: { apareceEnRanking: false },
      mostrar_ranking: { apareceEnRanking: true },
      retirar_foto: { retirarFoto: true },
      nombre_neutral: { nombreNeutral: true }
    };
    if (!acciones[datos.accion]) {
      return error(contexto.request, 400,
        "La acción debe ser «ocultar_ranking», «mostrar_ranking», " +
        "«retirar_foto» o «nombre_neutral».");
    }
    Object.assign(traducidos, acciones[datos.accion]);
  }
  for (const campo of ["apareceEnRanking", "retirarFoto", "nombreNeutral"]) {
    if (campo in datos) traducidos[campo] = datos[campo];
  }
  if (!Object.keys(traducidos).length) {
    return error(contexto.request, 400, "No hay ninguna acción de moderación que aplicar.");
  }
  return editarUsuarioAdmin(contexto, base, administrador, identificador, traducidos);
}

async function exportacionAdmin(contexto, base, administrador) {
  const ahora = new Date();
  const retencion = retencionActividad(ahora);
  await registrarActividad(base, contexto.request, {
    tipo: "admin_exportar", resultado: "correcto",
    actor: administrador.identificador, actorCorreo: administrador.correo,
    objetivo: administrador.identificador, objetivoCorreo: administrador.correo,
    dispositivo: administrador.sesion_dispositivo,
    detalle: {
      limiteUsuarios: MAXIMO_USUARIOS_EXPORTACION,
      limiteActividad: MAXIMO_ACTIVIDAD_EXPORTACION
    }
  });
  const filaTotales = await base.prepare(
    "SELECT (SELECT COUNT(*) FROM usuarios) AS usuarios, " +
    "(SELECT COUNT(*) FROM actividad WHERE creado_en >= ?) AS actividad"
  ).bind(retencion.desde).first();
  const totalUsuarios = Number(filaTotales?.usuarios) || 0;
  const totalActividad = Number(filaTotales?.actividad) || 0;
  const usuarios = (await base.prepare(
    "SELECT identificador, correo, nombre_visible, rol, creado_en, ultimo_acceso_en, " +
    "bloqueado, bloqueado_en, motivo_bloqueo, debe_cambiar_contrasena, " +
    "aparece_en_ranking, foto_perfil, foto_actualizado_en FROM usuarios " +
    "ORDER BY creado_en ASC, rowid ASC LIMIT ?"
  ).bind(MAXIMO_USUARIOS_EXPORTACION).all()).results || [];
  const actividad = ((await base.prepare(
    "SELECT * FROM actividad WHERE creado_en >= ? " +
    "ORDER BY creado_en DESC, rowid DESC LIMIT ?"
  ).bind(retencion.desde, MAXIMO_ACTIVIDAD_EXPORTACION).all()).results || []).reverse();
  const cab = cabeceras(contexto.request);
  cab["Content-Disposition"] = "attachment; filename=\"kebrao-exportacion-" +
    ahora.toISOString().slice(0, 10) + ".json\"";
  return new Response(JSON.stringify({
    exportadoEn: ahora.toISOString(),
    retencionActividad: retencion,
    limites: {
      usuarios: MAXIMO_USUARIOS_EXPORTACION,
      actividad: MAXIMO_ACTIVIDAD_EXPORTACION
    },
    totales: { usuarios: totalUsuarios, actividad: totalActividad },
    truncado: {
      usuarios: totalUsuarios > usuarios.length,
      actividad: totalActividad > actividad.length
    },
    usuarios: usuarios.map(usuario => perfilPublico(usuario)),
    actividad: actividad.map(eventoPublico)
  }), { status: 200, headers: cab });
}

async function registrarCopia(contexto, base, usuario) {
  const datos = await leerJson(contexto.request);
  if (!datos || (datos.accion !== "exportada" && datos.accion !== "importada")) {
    return error(contexto.request, 400,
      "Indica la acción de copia: «exportada» o «importada».");
  }
  const detalle = {};
  for (const campo of ["canciones", "bytes"]) {
    if (datos[campo] !== undefined) {
      if (!Number.isInteger(datos[campo]) || datos[campo] < 0 || datos[campo] > 100000000) {
        return error(contexto.request, 400, "El campo «" + campo + "» no es válido.");
      }
      detalle[campo] = datos[campo];
    }
  }
  if (datos.formato !== undefined) {
    if (typeof datos.formato !== "string" || datos.formato.trim().length > 40) {
      return error(contexto.request, 400, "El formato de copia no es válido.");
    }
    detalle.formato = datos.formato.trim();
  }
  const tipo = datos.accion === "exportada" ? "copia_exportada" : "copia_importada";
  await registrarActividad(base, contexto.request, {
    tipo, resultado: "correcto",
    actor: usuario.identificador, actorCorreo: usuario.correo,
    objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
    dispositivo: usuario.sesion_dispositivo, detalle
  });
  return respuesta(contexto.request, 201, { estado: "copia registrada", tipo });
}

function limiteActividad(valor, esHasta) {
  if (!valor) return null;
  const texto = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    const fecha = new Date(texto + "T00:00:00.000Z");
    if (!Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) {
      return undefined;
    }
    if (esHasta) fecha.setUTCDate(fecha.getUTCDate() + 1);
    return { fecha: fecha.toISOString(), exclusivo: esHasta };
  }
  const momento = Date.parse(texto);
  if (!Number.isFinite(momento)) return undefined;
  return { fecha: new Date(momento).toISOString(), exclusivo: false };
}

async function actividadAdmin(contexto, base) {
  const parametros = new URL(contexto.request.url).searchParams;
  const tipo = (parametros.get("tipo") || "").trim().slice(0, 80);
  const usuarioBuscado = (parametros.get("usuario") || "").trim().slice(0, 254);
  const busqueda = (parametros.get("busqueda") || "").trim().slice(0, 100);
  const desde = limiteActividad(parametros.get("desde"), false);
  const hasta = limiteActividad(parametros.get("hasta"), true);
  if (desde === undefined || hasta === undefined) {
    return error(contexto.request, 400, "Fecha de actividad no válida.");
  }
  const condiciones = [];
  const valores = [];
  if (tipo) {
    condiciones.push("a.tipo = ?");
    valores.push(tipo);
  }
  if (usuarioBuscado) {
    condiciones.push("(a.actor = ? OR a.objetivo = ? OR a.actor_correo = ? OR a.objetivo_correo = ?)");
    valores.push(
      usuarioBuscado, usuarioBuscado,
      usuarioBuscado.toLowerCase(), usuarioBuscado.toLowerCase()
    );
  }
  if (busqueda) {
    const patron = patronBusqueda(busqueda);
    const campos = [
      "a.tipo", "a.resultado", "a.actor_correo", "a.objetivo_correo",
      "a.ip", "a.dispositivo", "a.detalle"
    ];
    condiciones.push("(" + campos.map(campo => "LOWER(" + campo + ") LIKE ? ESCAPE '\\'").join(" OR ") + ")");
    for (let indice = 0; indice < campos.length; indice++) valores.push(patron);
  }
  if (desde) {
    condiciones.push("a.creado_en >= ?");
    valores.push(desde.fecha);
  }
  if (hasta) {
    condiciones.push(hasta.exclusivo ? "a.creado_en < ?" : "a.creado_en <= ?");
    valores.push(hasta.fecha);
  }
  const donde = condiciones.length ? " WHERE " + condiciones.join(" AND ") : "";
  const filaTotal = await base.prepare(
    "SELECT COUNT(*) AS total FROM actividad a" + donde
  ).bind(...valores).first();
  const total = Number(filaTotal.total) || 0;
  const { pagina, porPagina, desplazamiento } = paginacionDeConsulta(parametros);
  const eventos = (await base.prepare(
    "SELECT a.* FROM actividad a" + donde +
    " ORDER BY a.creado_en DESC, a.rowid DESC LIMIT ? OFFSET ?"
  ).bind(...valores, porPagina, desplazamiento).all()).results || [];
  return respuesta(contexto.request, 200, {
    eventos: eventos.map(eventoPublico),
    total,
    pagina,
    porPagina,
    paginas: Math.ceil(total / porPagina),
    tipos: TIPOS_ACTIVIDAD,
    retencionActividad: retencionActividad()
  });
}

const FORMATO_MADRID = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid", weekday: "short", hour: "2-digit", hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit"
});
const DIAS_SEMANA_MADRID = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
const NOMBRES_DIA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

function partesMadrid(fecha) {
  const partes = {};
  for (const parte of FORMATO_MADRID.formatToParts(fecha)) partes[parte.type] = parte.value;
  return {
    diaSemana: DIAS_SEMANA_MADRID[partes.weekday] ?? 0,
    hora: Number(partes.hour) % 24,
    fecha: partes.year + "-" + partes.month + "-" + partes.day
  };
}

function validarDeteccion(datos, ahora) {
  if (!esObjeto(datos)) throw errorValidacion("El cuerpo debe ser un objeto JSON.");
  const { artista, titulo } = validarArtistaTitulo(datos, "deteccion");
  let momento = ahora.getTime();
  if (datos.momento !== undefined && datos.momento !== null && datos.momento !== "") {
    momento = typeof datos.momento === "number" ? datos.momento : Date.parse(datos.momento);
    if (!Number.isFinite(momento)) {
      throw errorValidacion("deteccion.momento debe ser una fecha ISO válida.");
    }
  }
  if (momento > ahora.getTime() + MINUTOS_FUTURO_DETECCION * 60 * 1000) {
    throw errorValidacion("deteccion.momento no puede estar en el futuro.");
  }
  if (momento < ahora.getTime() - DIAS_MOMENTO_DETECCION * 24 * 60 * 60 * 1000) {
    throw errorValidacion("deteccion.momento es demasiado antiguo: máximo 7 días atrás.");
  }
  return {
    artista,
    titulo,
    genero: validarTexto(datos.genero, "deteccion.genero", 300, false),
    album: validarTexto(datos.album, "deteccion.album", 300, false),
    sello: validarTexto(datos.sello, "deteccion.sello", 300, false),
    lanzamiento: validarTexto(datos.lanzamiento, "deteccion.lanzamiento", 300, false),
    momento: Math.floor(momento)
  };
}

async function guardarDeteccion(contexto, base, usuario) {
  const datos = await leerJson(contexto.request);
  if (!datos) return error(contexto.request, 400, "Datos no válidos.");
  let deteccion;
  try {
    deteccion = validarDeteccion(datos, new Date());
  } catch (fallo) {
    if (fallo && fallo.estado) return error(contexto.request, fallo.estado, fallo.message);
    throw fallo;
  }
  const ahora = new Date();
  const limiteRetencion = new Date(
    ahora.getTime() - DIAS_RETENCION_DETECCIONES * 24 * 60 * 60 * 1000).toISOString();
  await base.prepare("DELETE FROM detecciones WHERE detectado_en < ?")
    .bind(limiteRetencion).run();
  const clave = claveCancion(deteccion.artista, deteccion.titulo);
  const ventanaMs = MINUTOS_DUPLICADA_DETECCION * 60 * 1000;
  const duplicada = await base.prepare(
    "SELECT identificador FROM detecciones WHERE usuario = ? AND clave = ? " +
    "AND detectado_en >= ? AND detectado_en <= ? LIMIT 1"
  ).bind(
    usuario.identificador, clave,
    new Date(deteccion.momento - ventanaMs).toISOString(),
    new Date(deteccion.momento + ventanaMs).toISOString()
  ).first();
  if (duplicada) {
    return respuesta(contexto.request, 200, { guardada: false, duplicada: true });
  }
  await base.prepare(
    "INSERT INTO detecciones (identificador, usuario, correo, titulo, artista, clave, " +
    "genero, album, sello, lanzamiento, detectado_en, creado_en) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(
    aleatorioHex(16), usuario.identificador, usuario.correo,
    deteccion.titulo, deteccion.artista, clave,
    deteccion.genero, deteccion.album, deteccion.sello, deteccion.lanzamiento,
    new Date(deteccion.momento).toISOString(), ahora.toISOString()
  ).run();
  return respuesta(contexto.request, 201, { guardada: true });
}

function filasDeteccion(filas) {
  return (filas || []).map(fila => ({
    usuario: fila.usuario,
    titulo: fila.titulo,
    artista: fila.artista,
    clave: fila.clave,
    artistaClave: String(fila.clave || "").split("\n")[0],
    momento: Date.parse(fila.detectado_en)
  })).filter(fila => Number.isFinite(fila.momento))
    .sort((a, b) => a.momento - b.momento);
}

function agruparCanciones(filas) {
  const mapa = new Map();
  for (const fila of filas) {
    let cancion = mapa.get(fila.clave);
    if (!cancion) {
      cancion = {
        clave: fila.clave, titulo: fila.titulo, artista: fila.artista,
        veces: 0, usuarios: new Set(), momentos: [], horas: new Map()
      };
      mapa.set(fila.clave, cancion);
    }
    cancion.titulo = fila.titulo;
    cancion.artista = fila.artista;
    cancion.veces++;
    cancion.usuarios.add(fila.usuario);
    cancion.momentos.push(fila.momento);
    const hora = partesMadrid(new Date(fila.momento)).hora;
    cancion.horas.set(hora, (cancion.horas.get(hora) || 0) + 1);
  }
  return mapa;
}

function intervaloMedioMinutos(momentos) {
  if (!momentos || momentos.length < 2) return null;
  let suma = 0;
  for (let indice = 1; indice < momentos.length; indice++) {
    suma += momentos[indice] - momentos[indice - 1];
  }
  return Math.round(suma / (momentos.length - 1) / 60000);
}

function resumenDetecciones(filas) {
  return {
    detecciones: filas.length,
    cancionesDistintas: new Set(filas.map(fila => fila.clave)).size,
    artistasDistintos: new Set(filas.map(fila => fila.artistaClave)).size,
    usuarios: new Set(filas.map(fila => fila.usuario)).size
  };
}

function concentracionDetecciones(filas) {
  if (!filas.length) return null;
  const canciones = [...agruparCanciones(filas).values()]
    .sort((a, b) => b.veces - a.veces).slice(0, 5);
  const suma = canciones.reduce((total, cancion) => total + cancion.veces, 0);
  return Math.round(suma / filas.length * 1000) / 10;
}

function variedadDetecciones(filas) {
  if (!filas.length) return null;
  const distintas = new Set(filas.map(fila => fila.clave)).size;
  return Math.round(distintas / filas.length * 1000) / 1000;
}

function horaPunta(filas) {
  if (!filas.length) return null;
  const horas = new Map();
  for (const fila of filas) {
    const hora = partesMadrid(new Date(fila.momento)).hora;
    horas.set(hora, (horas.get(hora) || 0) + 1);
  }
  const [hora, veces] = [...horas.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return { hora, veces, porcentaje: Math.round(veces / filas.length * 1000) / 10 };
}

function textoHora(hora) {
  return String(hora).padStart(2, "0") + ":00";
}

function valoracionPatron(actual, anterior, concentracionActual, concentracionAnterior) {
  if (!actual.length && !anterior.length) {
    return "Todavía no hay detecciones para valorar la emisión. Cuando la app nueva " +
      "identifique temas con cuenta durante al menos dos semanas, aquí aparecerá la comparación.";
  }
  if (!anterior.length) {
    return "Es la primera semana con datos: " + actual.length +
      (actual.length === 1 ? " detección" : " detecciones") +
      ". Aún no hay semana anterior con la que comparar, así que cualquier conclusión sería precipitada.";
  }
  if (!actual.length) {
    return "Esta semana no se ha registrado ninguna detección, frente a " + anterior.length +
      " la anterior. Puede deberse a que nadie ha identificado temas con cuenta, " +
      "no necesariamente a un cambio en la emisión.";
  }
  const frases = [];
  if (Math.min(actual.length, anterior.length) < 10) {
    frases.push("Hay pocas detecciones (" + actual.length + " frente a " + anterior.length +
      " la semana anterior), así que esta comparación es solo orientativa.");
  }
  const cambio = Math.round((actual.length - anterior.length) / anterior.length * 100);
  if (cambio >= 20) {
    frases.push("Se han registrado " + actual.length + " detecciones, un " + cambio +
      " % más que la semana anterior (" + anterior.length + ").");
  } else if (cambio <= -20) {
    frases.push("Se han registrado " + actual.length + " detecciones, un " +
      Math.abs(cambio) + " % menos que la semana anterior (" + anterior.length + ").");
  } else {
    frases.push("El volumen de detecciones se mantiene parecido: " + actual.length +
      " frente a " + anterior.length + " la semana anterior.");
  }
  const distintasActual = new Set(actual.map(fila => fila.clave)).size;
  const distintasAnterior = new Set(anterior.map(fila => fila.clave)).size;
  if (distintasActual > distintasAnterior) {
    frases.push("Han sonado más temas distintos (" + distintasActual + " frente a " +
      distintasAnterior + "), señal de una rotación más variada.");
  } else if (distintasActual < distintasAnterior) {
    frases.push("Han sonado menos temas distintos (" + distintasActual + " frente a " +
      distintasAnterior + "), señal de una rotación más concentrada.");
  } else {
    frases.push("El número de temas distintos se mantiene en " + distintasActual + ".");
  }
  if (concentracionActual !== null && concentracionAnterior !== null &&
      Math.abs(concentracionActual - concentracionAnterior) >= 10) {
    frases.push(concentracionActual > concentracionAnterior
      ? "Los cinco temas más detectados concentran el " + concentracionActual +
        " % de las detecciones, más que el " + concentracionAnterior + " % anterior."
      : "Los cinco temas más detectados concentran el " + concentracionActual +
        " % de las detecciones, menos que el " + concentracionAnterior + " % anterior.");
  }
  return frases.join(" ");
}

function avisosPatron(periodo, actual, anterior) {
  const avisos = [];
  const cancionesActual = agruparCanciones(actual);
  const cancionesAnterior = agruparCanciones(anterior);
  for (const cancion of [...cancionesActual.values()].sort((a, b) => b.veces - a.veces)) {
    const antes = cancionesAnterior.get(cancion.clave)?.veces || 0;
    if (cancion.veces >= 5 && antes >= 1 && cancion.veces >= antes * 2 &&
        cancion.veces - antes >= 4) {
      avisos.push(conHuellaAviso({
        nivel: "aviso", clave: "tema_disparado:" + cancion.clave.replace(/\n/g, "|"),
        magnitud: cancion.veces,
        titulo: "Tema disparado: " + cancion.titulo,
        explicacion: "«" + cancion.titulo + "» de " + cancion.artista + " se ha detectado " +
          cancion.veces + " veces esta semana, frente a " + antes +
          " la anterior. Conviene revisar si está sonando demasiado.",
        consejo: "Revisa la rotación y baja la frecuencia de este tema si se " +
          "está repitiendo más de lo buscado."
      }));
      break;
    }
  }
  if (anterior.length >= 20 && actual.length <= anterior.length * 0.6) {
    avisos.push(conHuellaAviso({
      nivel: "aviso", clave: "caida_detecciones_7d",
      magnitud: anterior.length - actual.length,
      titulo: "Caída de detecciones",
      explicacion: "Esta semana hay " + actual.length + " detecciones frente a " +
        anterior.length + " la anterior, una caída de al menos el 40 %. " +
        "Puede ser menos escucha con cuenta o un problema de identificación.",
      consejo: "Comprueba que la radio suena y que identificar un tema guarda " +
        "la detección; si ambas cosas van, es solo menos escucha."
    }));
  }
  const variedadActual = variedadDetecciones(actual);
  const variedadAnterior = variedadDetecciones(anterior);
  if (actual.length >= 20 && anterior.length >= 20 &&
      variedadActual !== null && variedadAnterior !== null &&
      variedadAnterior - variedadActual >= 0.15) {
    avisos.push(conHuellaAviso({
      nivel: "aviso", clave: "menos_variedad_rotacion",
      magnitud: Math.round((variedadAnterior - variedadActual) * 100),
      titulo: "Menos variedad en la rotación",
      explicacion: "La proporción de temas distintos por detección ha bajado de " +
        Math.round(variedadAnterior * 100) + " % a " + Math.round(variedadActual * 100) +
        " %. La emisión se está repitiendo más que la semana anterior.",
      consejo: "Amplía la rotación o revisa si algún bloque se está repitiendo " +
        "antes de que la variedad siga cayendo."
    }));
  }
  const puntaActual = horaPunta(actual);
  const puntaAnterior = horaPunta(anterior);
  if (actual.length >= 20 && anterior.length >= 20 && puntaActual && puntaAnterior &&
      puntaActual.porcentaje >= 20 && puntaAnterior.porcentaje >= 20 &&
      Math.abs(puntaActual.hora - puntaAnterior.hora) >= 3) {
    avisos.push(conHuellaAviso({
      nivel: "info", clave: "franja_fuerte_movida",
      magnitud: Math.abs(puntaActual.hora - puntaAnterior.hora),
      titulo: "La franja fuerte se ha movido",
      explicacion: "La hora con más detecciones ha pasado de las " +
        textoHora(puntaAnterior.hora) + " a las " + textoHora(puntaActual.hora) +
        " (hora de Madrid). Puede reflejar un cambio de horario de escucha o de programación.",
      consejo: "Contrasta la nueva franja con la programación antes de mover " +
        "bloques o directos."
    }));
  }
  if (periodo.length < 10 || !actual.length || !anterior.length) {
    avisos.push(conHuellaAviso({
      nivel: "info", clave: "patron_datos_insuficientes", magnitud: 1,
      titulo: "Datos insuficientes todavía",
      explicacion: "Con las detecciones actuales no se pueden sacar conclusiones fiables " +
        "sobre el patrón de emisión. Los datos empiezan con la app nueva y solo cuentan " +
        "las identificaciones hechas con cuenta.",
      consejo: "Espera a acumular detecciones con cuenta y no toques la " +
        "rotación basándote todavía en este patrón."
    }));
  } else if (Math.min(actual.length, anterior.length) < 10) {
    avisos.push(conHuellaAviso({
      nivel: "info", clave: "patron_comparacion_orientativa", magnitud: 1,
      titulo: "Comparación orientativa",
      explicacion: "Una de las dos semanas tiene menos de 10 detecciones, así que los " +
        "cambios pueden deberse al azar. Mejor esperar a tener más datos antes de tocar la rotación.",
      consejo: "Espera a que ambas semanas superen las 10 detecciones antes " +
        "de cambiar la rotación."
    }));
  }
  return avisos.slice(0, 6);
}

function calcularPatron(periodo, actual, anterior) {
  const canciones = agruparCanciones(periodo);
  const topCanciones = [...canciones.values()]
    .sort((a, b) => b.veces - a.veces ||
      b.momentos[b.momentos.length - 1] - a.momentos[a.momentos.length - 1])
    .slice(0, 10)
    .map(cancion => ({
      titulo: cancion.titulo,
      artista: cancion.artista,
      veces: cancion.veces,
      usuarios: cancion.usuarios.size,
      ultima: new Date(cancion.momentos[cancion.momentos.length - 1]).toISOString(),
      intervaloMedioMinutos: intervaloMedioMinutos(cancion.momentos),
      horasPunta: [...cancion.horas.entries()]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3)
        .map(([hora, veces]) => ({ hora, veces }))
    }));
  const artistas = new Map();
  for (const fila of periodo) {
    let artista = artistas.get(fila.artistaClave);
    if (!artista) {
      artista = {
        artista: fila.artista, veces: 0, canciones: new Set(),
        usuarios: new Set(), ultima: fila.momento
      };
      artistas.set(fila.artistaClave, artista);
    }
    artista.artista = fila.artista;
    artista.veces++;
    artista.canciones.add(fila.clave);
    artista.usuarios.add(fila.usuario);
    artista.ultima = Math.max(artista.ultima, fila.momento);
  }
  const topArtistas = [...artistas.values()]
    .sort((a, b) => b.veces - a.veces || b.ultima - a.ultima)
    .slice(0, 10)
    .map(artista => ({
      artista: artista.artista,
      veces: artista.veces,
      canciones: artista.canciones.size,
      usuarios: artista.usuarios.size,
      ultima: new Date(artista.ultima).toISOString()
    }));
  const mapaCalor = NOMBRES_DIA.map(dia => ({ dia, horas: Array(24).fill(0) }));
  for (const fila of periodo) {
    const partes = partesMadrid(new Date(fila.momento));
    mapaCalor[partes.diaSemana].horas[partes.hora]++;
  }
  const franjasFuertes = [];
  mapaCalor.forEach((filaDia, diaSemana) => {
    filaDia.horas.forEach((veces, hora) => {
      if (veces > 0) {
        franjasFuertes.push({
          dia: filaDia.dia, diaSemana, hora, detecciones: veces,
          porcentaje: periodo.length
            ? Math.round(veces / periodo.length * 1000) / 10 : 0
        });
      }
    });
  });
  franjasFuertes.sort((a, b) => b.detecciones - a.detecciones ||
    a.diaSemana - b.diaSemana || a.hora - b.hora);
  const pares = new Map();
  for (let indice = 1; indice < periodo.length; indice++) {
    const previa = periodo[indice - 1];
    const siguiente = periodo[indice];
    if (previa.clave === siguiente.clave) continue;
    if (siguiente.momento - previa.momento > 15 * 60 * 1000) continue;
    const clavePar = previa.clave + "\n" + siguiente.clave;
    let par = pares.get(clavePar);
    if (!par) {
      par = {
        primera: { titulo: previa.titulo, artista: previa.artista },
        segunda: { titulo: siguiente.titulo, artista: siguiente.artista },
        veces: 0, ultima: siguiente.momento
      };
      pares.set(clavePar, par);
    }
    par.primera = { titulo: previa.titulo, artista: previa.artista };
    par.segunda = { titulo: siguiente.titulo, artista: siguiente.artista };
    par.veces++;
    par.ultima = Math.max(par.ultima, siguiente.momento);
  }
  const juntas = [...pares.values()]
    .filter(par => par.veces >= 2)
    .sort((a, b) => b.veces - a.veces || b.ultima - a.ultima)
    .slice(0, 8)
    .map(par => ({
      primera: par.primera, segunda: par.segunda, veces: par.veces,
      ultima: new Date(par.ultima).toISOString()
    }));
  const concentracionActual = concentracionDetecciones(actual);
  const concentracionAnterior = concentracionDetecciones(anterior);
  const cancionesActual = agruparCanciones(actual);
  const cancionesAnterior = agruparCanciones(anterior);
  const hayComparacion = actual.length > 0 && anterior.length > 0;
  const temasNuevos = hayComparacion
    ? [...cancionesActual.values()]
      .filter(cancion => !cancionesAnterior.has(cancion.clave))
      .sort((a, b) => b.veces - a.veces).slice(0, 5)
      .map(cancion => ({ titulo: cancion.titulo, artista: cancion.artista, veces: cancion.veces }))
    : [];
  const temasDesaparecidos = hayComparacion
    ? [...cancionesAnterior.values()]
      .filter(cancion => !cancionesActual.has(cancion.clave))
      .sort((a, b) => b.veces - a.veces).slice(0, 5)
      .map(cancion => ({ titulo: cancion.titulo, artista: cancion.artista, veces: cancion.veces }))
    : [];
  return {
    totales: {
      ...resumenDetecciones(periodo),
      primera: periodo.length ? new Date(periodo[0].momento).toISOString() : null,
      ultima: periodo.length
        ? new Date(periodo[periodo.length - 1].momento).toISOString() : null
    },
    topCanciones,
    topArtistas,
    mapaCalor,
    franjasFuertes: franjasFuertes.slice(0, 5),
    juntas,
    comparacion: {
      actual7: resumenDetecciones(actual),
      anterior7: resumenDetecciones(anterior),
      textoValoracion: valoracionPatron(
        actual, anterior, concentracionActual, concentracionAnterior),
      temasNuevos,
      temasDesaparecidos,
      concentracionActual,
      concentracionAnterior,
      variedad: {
        actual: variedadDetecciones(actual),
        anterior: variedadDetecciones(anterior)
      }
    },
    avisos: avisosPatron(periodo, actual, anterior)
  };
}

async function patronAdmin(contexto, base, administrador) {
  const parametros = new URL(contexto.request.url).searchParams;
  const usuarioParam = (parametros.get("usuario") || "todos").trim();
  const diasParam = parametros.get("dias");
  const dias = diasParam === null ? 30 : Number(diasParam);
  if (![7, 14, 30, 90].includes(dias)) {
    return error(contexto.request, 400, "El periodo debe ser de 7, 14, 30 o 90 días.");
  }
  let filtroIdentificador = null;
  let filtroNombre = "";
  let filtroCorreo = "";
  if (usuarioParam === "yo") {
    filtroIdentificador = administrador.identificador;
    filtroNombre = administrador.nombre_visible || "";
    filtroCorreo = administrador.correo;
  } else if (usuarioParam !== "todos") {
    if (!/^[a-f0-9]{32}$/i.test(usuarioParam)) {
      return error(contexto.request, 400,
        "El filtro de usuario debe ser «todos», «yo» o un identificador válido.");
    }
    const objetivo = await obtenerObjetivoAdmin(base, usuarioParam.toLowerCase());
    if (!objetivo) return error(contexto.request, 404, "Usuario no encontrado.");
    filtroIdentificador = objetivo.identificador;
    filtroNombre = objetivo.nombre_visible || "";
    filtroCorreo = objetivo.correo;
  }
  const ahora = new Date();
  const diaMs = 24 * 60 * 60 * 1000;
  const desdePeriodo = new Date(ahora.getTime() - dias * diaMs);
  const desdeActual = new Date(ahora.getTime() - 7 * diaMs);
  const desdeAnterior = new Date(ahora.getTime() - 14 * diaMs);
  const desdeCarga = new Date(Math.min(desdePeriodo.getTime(), desdeAnterior.getTime()));
  const hasta = new Date(ahora.getTime() + MINUTOS_FUTURO_DETECCION * 60 * 1000);
  const condicionUsuario = filtroIdentificador ? " AND usuario = ?" : "";
  const valores = filtroIdentificador
    ? [desdeCarga.toISOString(), hasta.toISOString(), filtroIdentificador, MAXIMO_DETECCIONES_PATRON]
    : [desdeCarga.toISOString(), hasta.toISOString(), MAXIMO_DETECCIONES_PATRON];
  const filas = filasDeteccion((await base.prepare(
    "SELECT usuario, titulo, artista, clave, detectado_en FROM detecciones " +
    "WHERE detectado_en >= ? AND detectado_en <= ?" + condicionUsuario +
    " ORDER BY detectado_en ASC LIMIT ?"
  ).bind(...valores).all()).results);
  const periodo = filas.filter(fila => fila.momento >= desdePeriodo.getTime());
  const actual = filas.filter(fila => fila.momento >= desdeActual.getTime());
  const anterior = filas.filter(fila =>
    fila.momento >= desdeAnterior.getTime() && fila.momento < desdeActual.getTime());
  const disponibles = (await base.prepare(
    "SELECT u.identificador, u.correo, u.nombre_visible, COUNT(d.identificador) AS detecciones " +
    "FROM usuarios u LEFT JOIN detecciones d ON d.usuario = u.identificador " +
    "AND d.detectado_en >= ? AND d.detectado_en <= ? " +
    "GROUP BY u.identificador ORDER BY detecciones DESC, u.correo ASC LIMIT 500"
  ).bind(desdePeriodo.toISOString(), hasta.toISOString()).all()).results || [];
  return respuesta(contexto.request, 200, {
    generadoEn: ahora.toISOString(),
    periodo: { dias, desde: desdePeriodo.toISOString(), hasta: ahora.toISOString() },
    filtro: {
      usuario: usuarioParam === "yo" ? "yo" : filtroIdentificador || "todos",
      identificador: filtroIdentificador,
      correo: filtroCorreo,
      nombre: filtroNombre
    },
    usuariosDisponibles: disponibles.map(fila => ({
      identificador: fila.identificador,
      correo: fila.correo,
      nombre: fila.nombre_visible || "",
      detecciones: Number(fila.detecciones) || 0,
      esYo: fila.identificador === administrador.identificador
    })),
    ...calcularPatron(periodo, actual, anterior),
    retencionActividad: retencionActividad(ahora)
  });
}

function rankingPermitido(peticion) {
  const ip = (peticion.headers.get("CF-Connecting-IP") || "sin-ip").trim().slice(0, 64);
  const ahora = Date.now();
  if (peticionesRanking.size > 1000) {
    for (const [clave, registro] of peticionesRanking) {
      if (ahora - registro.inicio >= 60000) peticionesRanking.delete(clave);
    }
  }
  const registro = peticionesRanking.get(ip);
  if (!registro || ahora - registro.inicio >= 60000) {
    peticionesRanking.set(ip, { inicio: ahora, cantidad: 1 });
    return true;
  }
  registro.cantidad++;
  return registro.cantidad <= MAXIMO_PETICIONES_RANKING_MINUTO;
}

async function rankingPublico(contexto, base) {
  const parametros = new URL(contexto.request.url).searchParams;
  const periodo = parametros.get("periodo") || "7dias";
  if (periodo !== "7dias" && periodo !== "total") {
    return error(contexto.request, 400, "El periodo debe ser «7dias» o «total».");
  }
  if (!rankingPermitido(contexto.request)) {
    return error(contexto.request, 429,
      "Demasiadas consultas al ranking. Espera un minuto e inténtalo de nuevo.");
  }
  const ahora = new Date();
  const esSemana = periodo === "7dias";
  const limiteIso = new Date(ahora.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const hoyMadrid = partesMadrid(ahora).fecha;
  const partesHoy = hoyMadrid.split("-").map(Number);
  const diaLimite = new Date(Date.UTC(partesHoy[0], partesHoy[1] - 1, partesHoy[2] - 6))
    .toISOString().slice(0, 10);
  const visible = "u.aparece_en_ranking = 1 AND u.bloqueado = 0";
  const orden = " ORDER BY valor DESC, u.nombre_visible ASC, u.identificador ASC LIMIT ?";
  const consultas = {
    identificaciones: {
      sql: "SELECT u.nombre_visible AS nombre, u.foto_perfil AS foto, COUNT(*) AS valor FROM detecciones d " +
        "JOIN usuarios u ON u.identificador = d.usuario WHERE " + visible +
        (esSemana ? " AND d.detectado_en >= ?" : "") + " GROUP BY d.usuario" + orden,
      valores: esSemana ? [limiteIso, MAXIMO_RANKING_POR_CATEGORIA]
        : [MAXIMO_RANKING_POR_CATEGORIA]
    },
    cancionesDistintas: {
      sql: "SELECT u.nombre_visible AS nombre, u.foto_perfil AS foto, COUNT(DISTINCT d.clave) AS valor " +
        "FROM detecciones d JOIN usuarios u ON u.identificador = d.usuario WHERE " + visible +
        (esSemana ? " AND d.detectado_en >= ?" : "") + " GROUP BY d.usuario" + orden,
      valores: esSemana ? [limiteIso, MAXIMO_RANKING_POR_CATEGORIA]
        : [MAXIMO_RANKING_POR_CATEGORIA]
    },
    horasEscuchadas: {
      sql: "SELECT u.nombre_visible AS nombre, u.foto_perfil AS foto, SUM(e.segundos_escucha) AS valor " +
        "FROM estadisticas e JOIN usuarios u ON u.identificador = e.usuario WHERE " + visible +
        " AND e.dia <= ?" + (esSemana ? " AND e.dia >= ?" : "") +
        " GROUP BY e.usuario HAVING valor > 0" + orden,
      valores: esSemana ? [hoyMadrid, diaLimite, MAXIMO_RANKING_POR_CATEGORIA]
        : [hoyMadrid, MAXIMO_RANKING_POR_CATEGORIA]
    },
    meGusta: {
      sql: "SELECT u.nombre_visible AS nombre, u.foto_perfil AS foto, COUNT(*) AS valor FROM canciones c " +
        "JOIN usuarios u ON u.identificador = c.usuario WHERE " + visible +
        " AND c.me_gusta = 1" + (esSemana ? " AND c.actualizado_en >= ?" : "") +
        " GROUP BY c.usuario" + orden,
      valores: esSemana ? [ahora.getTime() - 7 * 24 * 60 * 60 * 1000,
        MAXIMO_RANKING_POR_CATEGORIA] : [MAXIMO_RANKING_POR_CATEGORIA]
    }
  };
  const categorias = {};
  const filasRacha = (await base.prepare(
    "SELECT e.usuario AS usuario, u.nombre_visible AS nombre, u.foto_perfil AS foto, e.dia AS dia " +
    "FROM estadisticas e JOIN usuarios u ON u.identificador = e.usuario WHERE " + visible +
    " AND e.segundos_escucha > 0 AND e.dia <= ?" + (esSemana ? " AND e.dia >= ?" : "") +
    " ORDER BY e.usuario ASC, e.dia DESC"
  ).bind(...(esSemana ? [hoyMadrid, diaLimite] : [hoyMadrid])).all()).results || [];
  const porUsuarioRacha = new Map();
  for (const fila of filasRacha) {
    if (!porUsuarioRacha.has(fila.usuario)) {
      porUsuarioRacha.set(fila.usuario, { nombre: fila.nombre, foto: fila.foto, dias: [] });
    }
    porUsuarioRacha.get(fila.usuario).dias.push(fila.dia);
  }
  const ayerMadrid = new Date(Date.UTC(partesHoy[0], partesHoy[1] - 1, partesHoy[2] - 1))
    .toISOString().slice(0, 10);
  categorias.racha = [...porUsuarioRacha.values()].map(entrada => {
    const dias = new Set(entrada.dias);
    let cursor = dias.has(hoyMadrid) ? hoyMadrid : ayerMadrid;
    let valor = 0;
    while (dias.has(cursor)) {
      valor++;
      const partes = cursor.split("-").map(Number);
      cursor = new Date(Date.UTC(partes[0], partes[1] - 1, partes[2] - 1))
        .toISOString().slice(0, 10);
    }
    return {
      nombre: String(entrada.nombre || "").trim() || "Oyente KEBRAO",
      foto: typeof entrada.foto === "string" && entrada.foto ? entrada.foto : null,
      valor
    };
  }).filter(entrada => entrada.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, MAXIMO_RANKING_POR_CATEGORIA)
    .map((entrada, indice) => ({ posicion: indice + 1, ...entrada }));
  for (const [categoria, consulta] of Object.entries(consultas)) {
    const filas = (await base.prepare(consulta.sql).bind(...consulta.valores).all()).results || [];
    categorias[categoria] = filas
      .filter(fila => Number(fila.valor) > 0)
      .map((fila, indice) => ({
        posicion: indice + 1,
        nombre: String(fila.nombre || "").trim() || "Oyente KEBRAO",
        foto: typeof fila.foto === "string" && fila.foto ? fila.foto : null,
        valor: Number(fila.valor) || 0
      }));
  }
  const cab = cabeceras(contexto.request);
  cab["Cache-Control"] = "public, max-age=30";
  return new Response(JSON.stringify({
    periodo, generadoEn: ahora.toISOString(), categorias
  }), { status: 200, headers: cab });
}

async function cambiarVisibilidadRanking(contexto, base, usuario) {
  const datos = await leerJson(contexto.request);
  if (!datos || typeof datos.visible !== "boolean") {
    return error(contexto.request, 400,
      "Indica si quieres aparecer en el ranking con «visible»: verdadero o falso.");
  }
  await base.prepare("UPDATE usuarios SET aparece_en_ranking = ? WHERE identificador = ?")
    .bind(datos.visible ? 1 : 0, usuario.identificador).run();
  usuario.aparece_en_ranking = datos.visible ? 1 : 0;
  await registrarActividad(base, contexto.request, {
    tipo: "cambio_ranking", resultado: "correcto",
    actor: usuario.identificador, actorCorreo: usuario.correo,
    objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
    dispositivo: usuario.sesion_dispositivo, detalle: { visible: datos.visible }
  });
  return respuesta(contexto.request, 200, { usuario: perfilPublico(usuario, true) });
}

function bytesDesdeBase64(texto) {
  if (!texto || texto.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(texto)) return null;
  try {
    const binario = atob(texto);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function dimensionesJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
      bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
  let posicion = 2;
  while (posicion + 4 <= bytes.length) {
    if (bytes[posicion] !== 0xff) return null;
    let marcador = bytes[posicion + 1];
    while (marcador === 0xff && posicion + 2 < bytes.length) {
      posicion++;
      marcador = bytes[posicion + 1];
    }
    if (marcador === 0xd9 || marcador === 0xda) break;
    if (marcador >= 0xd0 && marcador <= 0xd7 || marcador === 0x01) {
      posicion += 2;
      continue;
    }
    const longitud = (bytes[posicion + 2] << 8) + bytes[posicion + 3];
    if (longitud < 2 || posicion + 2 + longitud > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2].includes(marcador)) {
      if (longitud < 7) return null;
      const alto = (bytes[posicion + 5] << 8) + bytes[posicion + 6];
      const ancho = (bytes[posicion + 7] << 8) + bytes[posicion + 8];
      return { ancho, alto };
    }
    posicion += 2 + longitud;
  }
  return null;
}

function textoAscii(bytes, inicio, longitud) {
  let texto = "";
  for (let i = 0; i < longitud; i++) texto += String.fromCharCode(bytes[inicio + i]);
  return texto;
}

function dimensionesWebp(bytes) {
  if (bytes.length < 21 || textoAscii(bytes, 0, 4) !== "RIFF" ||
      textoAscii(bytes, 8, 4) !== "WEBP") return null;
  const tamanoRiff = bytes[4] + (bytes[5] << 8) + (bytes[6] << 16) + (bytes[7] << 24);
  if (tamanoRiff + 8 > bytes.length) return null;
  const tipo = textoAscii(bytes, 12, 4);
  if (tipo === "VP8X") {
    if (bytes.length < 30 || (bytes[20] & 0x02)) return null;
    const ancho = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
    const alto = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    return { ancho, alto };
  }
  if (tipo === "VP8L") {
    if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
    const bits = bytes[21] + (bytes[22] << 8) + (bytes[23] << 16) + (bytes[24] << 24);
    return { ancho: 1 + (bits & 0x3fff), alto: 1 + ((bits >> 14) & 0x3fff) };
  }
  if (tipo === "VP8 ") {
    if (bytes.length < 30 || bytes[23] !== 0x9d || bytes[24] !== 0x01 ||
        bytes[25] !== 0x2a) return null;
    const ancho = (bytes[26] + (bytes[27] << 8)) & 0x3fff;
    const alto = (bytes[28] + (bytes[29] << 8)) & 0x3fff;
    return { ancho, alto };
  }
  return null;
}

function validarFotoPerfil(valor) {
  if (typeof valor !== "string" || !valor || valor.length > MAXIMO_CARACTERES_FOTO) {
    return { error: "La foto es demasiado grande. Recórtala en cuadrado y vuelve a intentarlo." };
  }
  const coincidencia = valor.match(/^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!coincidencia) {
    return { error: "La foto debe enviarse como imagen JPEG o WebP en formato data URL." };
  }
  const bytes = bytesDesdeBase64(coincidencia[2]);
  if (!bytes || !bytes.length) return { error: "La foto no es una imagen válida." };
  if (bytes.length > MAXIMO_BYTES_FOTO) {
    return { error: "La foto supera los 90 KB tras comprimirla. Prueba con otra imagen." };
  }
  const tipo = coincidencia[1];
  const dimensiones = tipo === "jpeg" ? dimensionesJpeg(bytes) : dimensionesWebp(bytes);
  if (!dimensiones || !dimensiones.ancho || !dimensiones.alto) {
    return { error: "El contenido no coincide con una imagen JPEG o WebP válida." };
  }
  if (dimensiones.ancho !== dimensiones.alto ||
      dimensiones.ancho < MINIMO_LADO_FOTO || dimensiones.ancho > MAXIMO_LADO_FOTO) {
    return {
      error: "La foto debe ser cuadrada, de entre " + MINIMO_LADO_FOTO + " y " +
        MAXIMO_LADO_FOTO + " píxeles por lado."
    };
  }
  return {
    foto: "data:image/" + tipo + ";base64," + coincidencia[2],
    tipo, bytes: bytes.length, ancho: dimensiones.ancho, alto: dimensiones.alto
  };
}

async function leerJsonFoto(peticion) {
  const longitud = Number(peticion.headers.get("Content-Length") || 0);
  if (longitud > MAXIMO_CARACTERES_FOTO + 1024) return null;
  try {
    const texto = await peticion.text();
    if (texto.length > MAXIMO_CARACTERES_FOTO + 1024) return null;
    const datos = JSON.parse(texto);
    return datos && typeof datos === "object" && !Array.isArray(datos) ? datos : {};
  } catch {
    return null;
  }
}

async function cambiarFotoPerfil(contexto, base, usuario) {
  const desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const filaCambios = await base.prepare(
    "SELECT COUNT(*) AS total FROM actividad WHERE actor = ? AND tipo = 'cambio_foto' " +
    "AND creado_en > ?"
  ).bind(usuario.identificador, desde).first();
  if (Number(filaCambios.total) >= MAXIMO_CAMBIOS_FOTO_HORA) {
    return error(contexto.request, 429,
      "Has cambiado la foto muchas veces seguidas. Espera un rato e inténtalo de nuevo.");
  }
  let foto = null;
  let detalle = { accion: "retirada" };
  if (contexto.request.method === "PUT") {
    const datos = await leerJsonFoto(contexto.request);
    if (!datos) return error(contexto.request, 413, "La foto es demasiado grande.");
    const validada = validarFotoPerfil(datos.foto);
    if (validada.error) return error(contexto.request, 400, validada.error);
    foto = validada.foto;
    detalle = {
      accion: "subida", tipo: validada.tipo, bytes: validada.bytes,
      ancho: validada.ancho, alto: validada.alto
    };
  }
  const ahora = foto ? new Date().toISOString() : null;
  await base.prepare(
    "UPDATE usuarios SET foto_perfil = ?, foto_actualizado_en = ? WHERE identificador = ?"
  ).bind(foto, ahora, usuario.identificador).run();
  usuario.foto_perfil = foto;
  usuario.foto_actualizado_en = ahora;
  await registrarActividad(base, contexto.request, {
    tipo: "cambio_foto", resultado: "correcto",
    actor: usuario.identificador, actorCorreo: usuario.correo,
    objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
    dispositivo: usuario.sesion_dispositivo, detalle
  });
  return respuesta(contexto.request, 200, { usuario: perfilPublico(usuario, true) });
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
  await asegurarMigracion(base);

  if (ruta === "/api/ranking" && peticion.method === "GET") {
    return rankingPublico(contexto, base);
  }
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
  const esSalir = ruta === "/api/salir" && peticion.method === "POST";
  if ((usuario.bloqueado === 1 || usuario.bloqueado === true) && !esSalir) {
    return errorConCodigo(peticion, 403,
      "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO.",
      "cuenta_bloqueada");
  }
  const permitidoConCambioPendiente =
    (ruta === "/api/perfil" && peticion.method === "GET") ||
    (ruta === "/api/cambiar-contrasena" && peticion.method === "POST") ||
    esSalir ||
    (ruta === "/api/salir-todas" && peticion.method === "POST") ||
    (ruta === "/api/cuenta" && peticion.method === "DELETE");
  if ((usuario.debe_cambiar_contrasena === 1 || usuario.debe_cambiar_contrasena === true) &&
      !permitidoConCambioPendiente) {
    return errorConCodigo(peticion, 403,
      "Debes cambiar tu contraseña antes de continuar.",
      "cambio_contrasena_requerido");
  }

  if (ruta === "/api/copia/registro") {
    if (peticion.method !== "POST") {
      return error(peticion, 405, "Método no permitido para el registro de copia.");
    }
    return registrarCopia(contexto, base, usuario);
  }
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
  if (ruta === "/api/detecciones") {
    if (peticion.method !== "POST") {
      return error(peticion, 405, "Método no permitido para detecciones.");
    }
    return guardarDeteccion(contexto, base, usuario);
  }
  if (ruta === "/api/ranking/visibilidad") {
    if (peticion.method !== "PATCH") {
      return error(peticion, 405, "Método no permitido para la visibilidad en el ranking.");
    }
    return cambiarVisibilidadRanking(contexto, base, usuario);
  }
  if (ruta === "/api/perfil/foto") {
    if (peticion.method !== "PUT" && peticion.method !== "DELETE") {
      return error(peticion, 405, "Método no permitido para la foto de perfil.");
    }
    return cambiarFotoPerfil(contexto, base, usuario);
  }
  if (ruta === "/api/perfil" && peticion.method === "GET") {
    return respuesta(peticion, 200, { usuario: perfilPublico(usuario, true) });
  }
  if (ruta === "/api/perfil" && peticion.method === "PATCH") {
    const datos = await leerJson(peticion);
    const nombre = datos && typeof datos.nombre === "string" ? datos.nombre.trim() : null;
    if (nombre === null || !nombreValido(nombre)) return error(peticion, 400, "Nombre no válido.");
    const nombreAnterior = usuario.nombre_visible;
    await base.prepare("UPDATE usuarios SET nombre_visible = ? WHERE identificador = ?")
      .bind(nombre, usuario.identificador).run();
    usuario.nombre_visible = nombre;
    if (nombre !== nombreAnterior) {
      await registrarActividad(base, peticion, {
        tipo: "cambio_nombre", resultado: "correcto",
        actor: usuario.identificador, actorCorreo: usuario.correo,
        objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
        dispositivo: usuario.sesion_dispositivo,
        detalle: { nombreAnterior, nombreNuevo: nombre }
      });
    }
    return respuesta(peticion, 200, { usuario: perfilPublico(usuario, true) });
  }
  if (ruta === "/api/salir" && peticion.method === "POST") {
    await base.prepare("DELETE FROM sesiones WHERE identificador = ?").bind(usuario.sesion).run();
    await registrarActividad(base, peticion, {
      tipo: "cierre_sesion", resultado: "correcto",
      actor: usuario.identificador, actorCorreo: usuario.correo,
      objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
      dispositivo: usuario.sesion_dispositivo, detalle: {}
    });
    return respuesta(peticion, 200, { estado: "sesión cerrada" });
  }
  if (ruta === "/api/salir-todas" && peticion.method === "POST") {
    const filaSesiones = await base.prepare(
      "SELECT COUNT(*) AS total FROM sesiones WHERE usuario = ?"
    ).bind(usuario.identificador).first();
    await base.prepare("DELETE FROM sesiones WHERE usuario = ?").bind(usuario.identificador).run();
    await registrarActividad(base, peticion, {
      tipo: "cierre_todas_sesiones", resultado: "correcto",
      actor: usuario.identificador, actorCorreo: usuario.correo,
      objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
      dispositivo: usuario.sesion_dispositivo,
      detalle: { cantidad: Number(filaSesiones.total) || 0 }
    });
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
    await base.prepare(
      "UPDATE usuarios SET huella_contrasena = ?, sal_contrasena = ?, iteraciones = ?, " +
      "debe_cambiar_contrasena = 0 WHERE identificador = ?"
    ).bind(await huellaContrasena(datos.nueva, sal, ITERACIONES), sal, ITERACIONES, usuario.identificador).run();
    await base.prepare("DELETE FROM sesiones WHERE usuario = ? AND identificador <> ?")
      .bind(usuario.identificador, usuario.sesion).run();
    await base.prepare("DELETE FROM recuperaciones WHERE usuario = ?").bind(usuario.identificador).run();
    await registrarActividad(base, peticion, {
      tipo: "cambio_contrasena", resultado: "correcto",
      actor: usuario.identificador, actorCorreo: usuario.correo,
      objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
      dispositivo: usuario.sesion_dispositivo, detalle: {}
    });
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
    await registrarActividad(base, peticion, {
      tipo: "cuenta_borrada", resultado: "correcto",
      actor: usuario.identificador, actorCorreo: usuario.correo,
      objetivo: usuario.identificador, objetivoCorreo: usuario.correo,
      dispositivo: usuario.sesion_dispositivo, detalle: { rol: usuario.rol }
    });
    await borrarDatosUsuario(base, usuario.identificador);
    return respuesta(peticion, 200, { estado: "cuenta borrada" });
  }
  if (ruta === "/api/admin" || ruta.startsWith("/api/admin/")) {
    if (usuario.rol !== "administrador") {
      return error(peticion, 403, "Sin permisos de administrador.");
    }
    if (ruta === "/api/admin/resumen" && peticion.method === "GET") {
      return resumenAdmin(contexto, base, usuario);
    }
    if (ruta === "/api/admin/usuarios" && peticion.method === "GET") {
      return listaUsuariosAdmin(contexto, base);
    }
    if (ruta === "/api/admin/usuarios" && peticion.method === "POST") {
      return crearUsuarioAdmin(contexto, base, usuario);
    }
    if (ruta === "/api/admin/actividad" && peticion.method === "GET") {
      return actividadAdmin(contexto, base);
    }
    if (ruta === "/api/admin/limpieza-sesiones" && peticion.method === "POST") {
      return limpiarSesionesAdmin(contexto, base, usuario);
    }
    if (ruta === "/api/admin/patron" && peticion.method === "GET") {
      return patronAdmin(contexto, base, usuario);
    }
    if (ruta === "/api/admin/salud" && peticion.method === "GET") {
      return saludAdmin(contexto, base, usuario);
    }
    if (ruta === "/api/admin/exportacion" && peticion.method === "GET") {
      return exportacionAdmin(contexto, base, usuario);
    }
    if (ruta === "/api/admin/sesiones" && peticion.method === "GET") {
      return listaSesionesAdmin(contexto, base, usuario);
    }
    if (ruta === "/api/admin/sesiones/revocar" && peticion.method === "POST") {
      const datos = await leerJson(peticion);
      return datos ? revocarSesionesAdminGeneral(contexto, base, usuario, datos)
        : error(peticion, 400, "Datos no válidos.");
    }
    if (ruta === "/api/admin/sesiones" && peticion.method === "DELETE") {
      const parametros = new URL(peticion.url).searchParams;
      return revocarSesionesAdminGeneral(contexto, base, usuario, {
        alcance: parametros.get("alcance") || "",
        usuario: parametros.get("usuario") || "",
        sesion: parametros.get("sesion") || "",
        incluirActual: parametros.get("incluirActual") === "1" ||
          parametros.get("incluirActual") === "true"
      });
    }
    const coincidenciaSesionAdmin = ruta.match(
      /^\/api\/admin\/sesiones\/([a-f0-9]{32})$/
    );
    if (coincidenciaSesionAdmin && peticion.method === "DELETE") {
      const parametros = new URL(peticion.url).searchParams;
      return revocarSesionesAdminGeneral(contexto, base, usuario, {
        alcance: "una",
        sesion: coincidenciaSesionAdmin[1],
        incluirActual: parametros.get("incluirActual") === "1" ||
          parametros.get("incluirActual") === "true"
      });
    }
    const coincidenciaFicha = ruta.match(
      /^\/api\/admin\/usuarios\/([a-f0-9]{32})\/ficha$/
    );
    if (coincidenciaFicha && peticion.method === "GET") {
      return fichaUsuarioAdmin(contexto, base, usuario, coincidenciaFicha[1]);
    }
    const coincidenciaModeracion = ruta.match(
      /^\/api\/admin\/usuarios\/([a-f0-9]{32})\/moderacion$/
    );
    if (coincidenciaModeracion && peticion.method === "POST") {
      return moderarUsuarioAdmin(contexto, base, usuario, coincidenciaModeracion[1]);
    }
    const coincidenciaSesiones = ruta.match(
      /^\/api\/admin\/usuarios\/([a-f0-9]{32})\/sesiones(?:\/([a-f0-9]{32}))?$/
    );
    if (coincidenciaSesiones && peticion.method === "DELETE") {
      return revocarSesionesAdmin(
        contexto, base, usuario, coincidenciaSesiones[1], coincidenciaSesiones[2] || null
      );
    }
    const coincidenciaAdmin = ruta.match(/^\/api\/admin\/usuarios\/([a-f0-9]{32})$/);
    if (coincidenciaAdmin && peticion.method === "GET") {
      return detalleUsuarioAdmin(contexto, base, usuario, coincidenciaAdmin[1]);
    }
    if (coincidenciaAdmin && peticion.method === "PATCH") {
      return editarUsuarioAdmin(contexto, base, usuario, coincidenciaAdmin[1]);
    }
    if (coincidenciaAdmin && peticion.method === "DELETE") {
      return borrarUsuarioAdmin(contexto, base, usuario, coincidenciaAdmin[1]);
    }
    return error(peticion, 404, "Ruta no encontrada.");
  }
  return error(peticion, 404, "Ruta no encontrada.");
}

export const _pruebas = {
  ITERACIONES, correoValido, contrasenaValida, normalizarCorreo,
  huellaContrasena, huellaTexto, igualesSeguro, aleatorioHex,
  normalizarClave, fusionarDetalleEstadisticas, validarSincronizacion,
  configuracionCorreoRecuperacion, MINUTOS_RECUPERACION, TIPOS_ACTIVIDAD,
  registrarActividad, generarContrasenaTemporal,
  validarDeteccion, calcularPatron, partesMadrid, validarFotoPerfil, esCuentaPrueba,
  MAXIMO_BYTES_FOTO, MINIMO_LADO_FOTO, MAXIMO_LADO_FOTO
};
