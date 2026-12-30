const ITERACIONES = 100000;
const DIAS_SESION = 90;
const VENTANA_INTENTOS_MS = 15 * 60 * 1000;
const MAXIMO_FALLOS = 5;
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
  try {
    const datos = await peticion.json();
    return datos && typeof datos === "object" ? datos : {};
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

async function bloqueadoPorIntentos(base, clave) {
  const desde = new Date(Date.now() - VENTANA_INTENTOS_MS).toISOString();
  const fila = await base.prepare(
    "SELECT COUNT(*) AS fallos FROM intentos_acceso WHERE clave = ? AND exito = 0 AND creado_en > ?"
  ).bind(clave, desde).first();
  return fila && fila.fallos >= MAXIMO_FALLOS;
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
  const sesion = await crearSesion(base, usuario, datos.dispositivo);
  return respuesta(contexto.request, 201, { usuario: perfilPublico(usuario), sesion });
}

async function acceder(contexto, base, datos) {
  const correo = normalizarCorreo(datos.correo);
  if (!correoValido(correo) || typeof datos.contrasena !== "string") {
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

export async function onRequest(contexto) {
  const peticion = contexto.request;
  const ruta = new URL(peticion.url).pathname.replace(/\/+$/, "") || "/api";
  if (peticion.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cabeceras(peticion) });
  }
  if (ruta === "/api/salud" && peticion.method === "GET") {
    return respuesta(peticion, 200, { estado: "ok", cuentas: Boolean(contexto.env.BASE_USUARIOS) });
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

  const usuario = await usuarioDeSesion(base, peticion);
  if (!usuario) return error(peticion, 401, "Sesión no válida o caducada.");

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
    if (!datos || typeof datos.actual !== "string" || !contrasenaValida(datos.nueva)) {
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
    return respuesta(peticion, 200, { estado: "contraseña cambiada" });
  }
  if (ruta === "/api/cuenta" && peticion.method === "DELETE") {
    const datos = await leerJson(peticion);
    if (!datos || typeof datos.contrasena !== "string") {
      return error(peticion, 400, "Confirma tu contraseña para borrar la cuenta.");
    }
    const huella = await huellaContrasena(datos.contrasena, usuario.sal_contrasena, usuario.iteraciones);
    if (!igualesSeguro(huella, usuario.huella_contrasena)) {
      return error(peticion, 401, "La contraseña no es correcta.");
    }
    for (const tabla of ["sesiones", "canciones", "estadisticas", "ajustes"]) {
      await base.prepare("DELETE FROM " + tabla + " WHERE usuario = ?").bind(usuario.identificador).run();
    }
    await base.prepare("DELETE FROM usuarios WHERE identificador = ?").bind(usuario.identificador).run();
    return respuesta(peticion, 200, { estado: "cuenta borrada" });
  }
  if (ruta === "/api/admin/usuarios" && peticion.method === "GET") {
    if (usuario.rol !== "administrador") return error(peticion, 403, "Sin permisos de administrador.");
    const lista = await base.prepare(
      "SELECT identificador, correo, nombre_visible, rol, creado_en, ultimo_acceso_en FROM usuarios ORDER BY creado_en"
    ).all();
    return respuesta(peticion, 200, { usuarios: (lista.results || []).map(perfilPublico) });
  }
  return error(peticion, 404, "Ruta no encontrada.");
}

export const _pruebas = {
  ITERACIONES, correoValido, contrasenaValida, normalizarCorreo,
  huellaContrasena, huellaTexto, igualesSeguro, aleatorioHex
};
