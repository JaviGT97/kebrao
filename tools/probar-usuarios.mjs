import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onRequest, _pruebas } from "../functions/api/[[ruta]].js";

const bd = new DatabaseSync(":memory:");
bd.exec(readFileSync(new URL("../db/esquema-usuarios.sql", import.meta.url), "utf8"));

function preparar(sql) {
  let valores = [];
  return {
    bind(...nuevos) { valores = nuevos; return this; },
    async first() { return bd.prepare(sql).get(...valores) || null; },
    async all() { return { results: bd.prepare(sql).all(...valores) }; },
    async run() {
      const info = bd.prepare(sql).run(...valores);
      return { success: true, meta: { changes: Number(info.changes) } };
    }
  };
}
const base = {
  prepare: preparar,
  async batch(sentencias) {
    for (const sentencia of sentencias) await sentencia.run();
    return sentencias.map(() => ({ success: true }));
  }
};

async function llamar(ruta, metodo, datos, token, baseUsada = base, opciones = {}) {
  const cabeceras = {
    "Content-Type": "application/json", Origin: "https://javigt97.github.io",
    "CF-Connecting-IP": opciones.ip || "203.0.113.10"
  };
  if (token) cabeceras.Authorization = "Bearer " + token;
  const respuesta = await onRequest({
    request: new Request("https://kebrao-stream.pages.dev" + ruta, {
      method: metodo, headers: cabeceras,
      body: datos === undefined ? undefined : JSON.stringify(datos)
    }),
    env: { BASE_USUARIOS: baseUsada, ...(opciones.env || {}) }
  });
  return { estado: respuesta.status, datos: await respuesta.json() };
}

function comprobar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
  console.log("ok - " + mensaje);
}

comprobar(_pruebas.correoValido("a@b.es") && !_pruebas.correoValido("sin-arroba"), "validación de correo");
comprobar(!_pruebas.contrasenaValida("corta") && _pruebas.contrasenaValida("larga-y-segura"), "validación de contraseña");

const inicio = performance.now();
const huella = await _pruebas.huellaContrasena("contrasena-de-prueba", "00".repeat(16), _pruebas.ITERACIONES);
console.log("PBKDF2 " + _pruebas.ITERACIONES + " iteraciones en Node local: " + Math.round(performance.now() - inicio) + " ms");
comprobar(huella.length === 64, "huella PBKDF2 de 256 bits");

let r = await llamar("/api/registro", "POST", { correo: "Prueba@Ejemplo.es", contrasena: "contrasena-de-prueba", nombre: "Prueba" });
comprobar(r.estado === 201 && r.datos.sesion.token.length === 64, "registro crea cuenta y sesión");
const token = r.datos.sesion.token;

r = await llamar("/api/registro", "POST", { correo: "prueba@ejemplo.es", contrasena: "otra-contrasena-larga" });
comprobar(r.estado === 409, "correo duplicado rechazado");

r = await llamar("/api/acceso", "POST", { correo: "prueba@ejemplo.es", contrasena: "incorrecta-larga" });
comprobar(r.estado === 401, "acceso incorrecto rechazado sin revelar existencia");

r = await llamar("/api/perfil", "GET", undefined, token);
comprobar(r.estado === 200 && r.datos.usuario.correo === "prueba@ejemplo.es", "perfil con sesión");

r = await llamar("/api/perfil", "PATCH", { nombre: "Nombre Nuevo" }, token);
comprobar(r.estado === 200 && r.datos.usuario.nombre === "Nombre Nuevo", "actualizar perfil");

r = await llamar("/api/admin/usuarios", "GET", undefined, token);
comprobar(r.estado === 403, "usuario normal sin acceso de administrador");

r = await llamar("/api/cambiar-contrasena", "POST", { actual: "contrasena-de-prueba", nueva: "contrasena-nueva-segura" }, token);
comprobar(r.estado === 200, "cambio de contraseña");

r = await llamar("/api/salir", "POST", {}, token);
comprobar(r.estado === 200, "cerrar sesión");
r = await llamar("/api/perfil", "GET", undefined, token);
comprobar(r.estado === 401, "token revocado tras salir");

r = await llamar("/api/acceso", "POST", { correo: "prueba@ejemplo.es", contrasena: "contrasena-nueva-segura" });
comprobar(r.estado === 200, "acceso con contraseña nueva");
const token2 = r.datos.sesion.token;

const fila = bd.prepare("SELECT huella_contrasena, sal_contrasena FROM usuarios").get();
comprobar(!Object.values(fila).join(" ").includes("contrasena-nueva-segura"), "la contraseña no se guarda tal cual");
const sesion = bd.prepare("SELECT huella_token FROM sesiones").get();
comprobar(sesion.huella_token !== token2 && sesion.huella_token.length === 64, "token guardado solo como huella");

comprobar(_pruebas.normalizarClave("  José   ÁÉÍ  ") === "jose aei", "normalización sin acentos ni espacios repetidos");
const detalleConLista = _pruebas.fusionarDetalleEstadisticas(
  { valor: JSON.stringify({ inicio: 0, escuchaPorHora: [10, 50, 0] }), actualizadoEn: 100 },
  { valor: JSON.stringify({ inicio: 500, escuchaPorHora: [30, 20] }), actualizadoEn: 200 }
);
const detalleConListaFusionado = JSON.parse(detalleConLista.valor);
comprobar(detalleConListaFusionado.inicio === 500 &&
  JSON.stringify(detalleConListaFusionado.escuchaPorHora) === "[30,50,0]" &&
  detalleConLista.actualizadoEn === 200,
  "estadisticas_detalle fusiona listas por máximo e inicio ignora el cero");

const diaMs = 24 * 60 * 60 * 1000;
const t0 = Date.UTC(2026, 0, 1, 12);
const t1 = t0 + diaMs;
const t2 = t0 + 2 * diaMs;
const t3 = t0 + 3 * diaMs;
const t4 = t0 + 4 * diaMs;
const t5 = t0 + 5 * diaMs;
const t6 = t0 + 6 * diaMs;
const t7 = t0 + 7 * diaMs;
const t8 = t0 + 8 * diaMs;

r = await llamar("/api/sincronizacion", "GET");
comprobar(r.estado === 401, "sincronización sin sesión rechazada al bajar");
r = await llamar("/api/sincronizacion", "POST", { canciones: [], borradas: [], estadisticas: [], ajustes: {} });
comprobar(r.estado === 401, "sincronización sin sesión rechazada al subir");

r = await llamar("/api/sincronizacion", "GET", undefined, token2);
comprobar(r.estado === 200 && r.datos.canciones.length === 0 && r.datos.borradas.length === 0 &&
  r.datos.estadisticas.length === 0 && Object.keys(r.datos.ajustes).length === 0 &&
  typeof r.datos.sincronizadoEn === "number", "bajada inicial vacía con sincronizadoEn");

const detalleInicial = {
  inicio: t1,
  escuchaPorDia: { "2026-01-02": 600000 },
  escuchaPorHora: { "12": 600000 },
  identificacionesPorDia: { "2026-01-02": 4 },
  intentosIdentificacion: 4,
  identificacionesCorrectas: 3
};
r = await llamar("/api/sincronizacion", "POST", {
  canciones: [
    {
      artista: "José  Artista", titulo: "Canción Uno", momento: t1, actualizadoEn: t1, favorito: true,
      caratula: "https://ejemplo.es/uno.jpg", veces: 3, genero: "Breakbeat", album: "", sello: "",
      lanzamiento: "2024", letra: "letra uno"
    },
    {
      artista: "Otra", titulo: "Tema Dos", momento: t2, actualizadoEn: t2, favorito: false,
      caratula: "", veces: 1, genero: "", album: "", sello: "", lanzamiento: "", letra: ""
    }
  ],
  borradas: [],
  estadisticas: [{ dia: "2026-01-02", segundosEscucha: 600, identificaciones: 4, aciertos: 3 }],
  ajustes: {
    tema: { valor: "oscuro", actualizadoEn: t1 },
    estadisticas_detalle: { valor: JSON.stringify(detalleInicial), actualizadoEn: t1 }
  }
}, token2);
comprobar(r.estado === 200 && r.datos.canciones.length === 2 && r.datos.estadisticas.length === 1 &&
  r.datos.ajustes.tema.valor === "oscuro" && typeof r.datos.sincronizadoEn === "number",
  "subida inicial devuelve el estado fusionado");

r = await llamar("/api/sincronizacion", "GET", undefined, token2);
const cancionUno = r.datos.canciones.find(cancion => cancion.titulo === "Canción Uno");
comprobar(r.estado === 200 && cancionUno && cancionUno.favorito === true && cancionUno.veces === 3 &&
  cancionUno.letra === "letra uno" && cancionUno.momento === t1 && cancionUno.actualizadoEn === t1,
  "bajada conserva favorito, veces, letra y tiempos");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [{
    artista: "JOSE ARTISTA", titulo: "cancion   uno", momento: t3, actualizadoEn: t3, favorito: false,
    caratula: "", veces: 2, genero: "", album: "Álbum Nuevo", sello: "Sello Nuevo", lanzamiento: "", letra: ""
  }],
  borradas: [], estadisticas: [], ajustes: {}
}, token2);
const fusionadaUno = r.datos.canciones.filter(cancion => _pruebas.normalizarClave(cancion.titulo) === "cancion uno");
comprobar(r.estado === 200 && fusionadaUno.length === 1 && fusionadaUno[0].veces === 3 &&
  fusionadaUno[0].momento === t3 && fusionadaUno[0].favorito === false &&
  fusionadaUno[0].genero === "Breakbeat" && fusionadaUno[0].album === "Álbum Nuevo" &&
  fusionadaUno[0].letra === "letra uno" && fusionadaUno[0].caratula === "https://ejemplo.es/uno.jpg",
  "duplicado con acentos y mayúsculas fusiona con veces máximo y metadatos no vacíos");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [
    { artista: "Otra", titulo: "Tema Dos", momento: t4, actualizadoEn: t4, favorito: true, veces: 5 },
    { artista: "OTRA", titulo: "tema dos", momento: t4, actualizadoEn: t4, favorito: false, veces: 7 }
  ],
  borradas: [], estadisticas: [], ajustes: {}
}, token2);
let temaDos = r.datos.canciones.find(cancion => _pruebas.normalizarClave(cancion.titulo) === "tema dos");
comprobar(temaDos && temaDos.veces === 7 && temaDos.favorito === true,
  "empate de actualizadoEn protege el favorito y veces es el máximo");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [{ artista: "Otra", titulo: "Tema Dos", momento: t4, actualizadoEn: t5, favorito: false, veces: 7 }],
  borradas: [], estadisticas: [], ajustes: {}
}, token2);
temaDos = r.datos.canciones.find(cancion => _pruebas.normalizarClave(cancion.titulo) === "tema dos");
comprobar(temaDos && temaDos.favorito === false, "favorito sigue al actualizadoEn más reciente");

const subidaEstadisticas = {
  canciones: [], borradas: [],
  estadisticas: [
    { dia: "2026-01-02", segundosEscucha: 300, identificaciones: 9, aciertos: 2 },
    { dia: "2026-01-03", segundosEscucha: 120, identificaciones: 1, aciertos: 1 }
  ],
  ajustes: {}
};
r = await llamar("/api/sincronizacion", "POST", subidaEstadisticas, token2);
let diaDos = r.datos.estadisticas.find(estadistica => estadistica.dia === "2026-01-02");
comprobar(diaDos && diaDos.segundosEscucha === 600 && diaDos.identificaciones === 9 && diaDos.aciertos === 3 &&
  r.datos.estadisticas.length === 2, "estadísticas por día fusionan por máximo sin sumar");
r = await llamar("/api/sincronizacion", "POST", subidaEstadisticas, token2);
diaDos = r.datos.estadisticas.find(estadistica => estadistica.dia === "2026-01-02");
comprobar(diaDos && diaDos.segundosEscucha === 600 && diaDos.identificaciones === 9,
  "resincronizar estadísticas no duplica el conteo");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [], borradas: [], estadisticas: [],
  ajustes: { tema: { valor: "claro", actualizadoEn: t0 } }
}, token2);
comprobar(r.datos.ajustes.tema.valor === "oscuro" && r.datos.ajustes.tema.actualizadoEn === t1,
  "ajuste antiguo no pisa al reciente");
r = await llamar("/api/sincronizacion", "POST", {
  canciones: [], borradas: [], estadisticas: [],
  ajustes: {
    tema: { valor: "claro", actualizadoEn: t6 },
    estadisticas_detalle: {
      valor: JSON.stringify({
        inicio: t0,
        escuchaPorDia: { "2026-01-02": 300000, "2026-01-03": 120000 },
        escuchaPorHora: { "12": 300000, "13": 120000 },
        identificacionesPorDia: { "2026-01-03": 1 },
        intentosIdentificacion: 2,
        identificacionesCorrectas: 10
      }),
      actualizadoEn: t0
    }
  }
}, token2);
const detalleFusionado = JSON.parse(r.datos.ajustes.estadisticas_detalle.valor);
comprobar(r.datos.ajustes.tema.valor === "claro" && r.datos.ajustes.tema.actualizadoEn === t6,
  "ajuste reciente gana por actualizadoEn");
comprobar(detalleFusionado.inicio === t0 && detalleFusionado.escuchaPorDia["2026-01-02"] === 600000 &&
  detalleFusionado.escuchaPorDia["2026-01-03"] === 120000 && detalleFusionado.escuchaPorHora["13"] === 120000 &&
  detalleFusionado.intentosIdentificacion === 4 && detalleFusionado.identificacionesCorrectas === 10 &&
  r.datos.ajustes.estadisticas_detalle.actualizadoEn === t1,
  "estadisticas_detalle fusiona por máximos con inicio mínimo positivo");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [], estadisticas: [], ajustes: {},
  borradas: [{ artista: "otra", titulo: "TEMA DOS", borradoEn: t6 }]
}, token2);
comprobar(!r.datos.canciones.some(cancion => _pruebas.normalizarClave(cancion.titulo) === "tema dos") &&
  r.datos.borradas.length === 1 && r.datos.borradas[0].borradoEn === t6,
  "tumba elimina la canción y se conserva");
r = await llamar("/api/sincronizacion", "POST", {
  canciones: [{ artista: "Otra", titulo: "Tema Dos", momento: t5, actualizadoEn: t5, favorito: true, veces: 99 }],
  borradas: [], estadisticas: [], ajustes: {}
}, token2);
comprobar(!r.datos.canciones.some(cancion => _pruebas.normalizarClave(cancion.titulo) === "tema dos") &&
  r.datos.borradas.length === 1, "una copia anterior a la tumba no resucita la canción");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [{ artista: "Otra", titulo: "Tema Dos", momento: t7, actualizadoEn: t7, favorito: true, veces: 8, letra: "letra dos" }],
  borradas: [], estadisticas: [], ajustes: {}
}, token2);
temaDos = r.datos.canciones.find(cancion => _pruebas.normalizarClave(cancion.titulo) === "tema dos");
comprobar(temaDos && temaDos.favorito === true && temaDos.veces === 8 && r.datos.borradas.length === 0,
  "actualización posterior a la tumba revive la canción y retira la tumba");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [], estadisticas: [], ajustes: {},
  borradas: [{ artista: "José Artista", titulo: "Canción Uno", borradoEn: t3 }]
}, token2);
comprobar(!r.datos.canciones.some(cancion => _pruebas.normalizarClave(cancion.titulo) === "cancion uno") &&
  r.datos.borradas.length === 1, "tumba con borradoEn igual a actualizadoEn también elimina");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [{ artista: "", titulo: "Sin artista", momento: t1 }], borradas: [], estadisticas: [], ajustes: {}
}, token2);
comprobar(r.estado === 400 && typeof r.datos.error === "string", "canción sin artista rechazada con error claro");
r = await llamar("/api/sincronizacion", "POST", {
  canciones: [], borradas: [], estadisticas: [{ dia: "2026-02-30", segundosEscucha: 1 }], ajustes: {}
}, token2);
comprobar(r.estado === 400, "día de estadística imposible rechazado");
r = await llamar("/api/sincronizacion", "POST", {
  canciones: [], borradas: [], estadisticas: [], ajustes: { tema: { valor: 42, actualizadoEn: t1 } }
}, token2);
comprobar(r.estado === 400, "ajuste con valor no textual rechazado");
r = await llamar("/api/sincronizacion", "POST", { canciones: "no-es-lista" }, token2);
comprobar(r.estado === 400, "canciones que no es lista rechazado");
r = await llamar("/api/sincronizacion", "POST", {
  canciones: Array.from({ length: 1001 }, () => ({ artista: "A", titulo: "B", momento: t1 }))
}, token2);
comprobar(r.estado === 413, "más de 1000 canciones rechazado por tamaño");
r = await llamar("/api/sincronizacion", "DELETE", undefined, token2);
comprobar(r.estado === 405, "método no permitido en sincronización");
r = await llamar("/api/sincronizacion", "GET", undefined, token2);
comprobar(r.estado === 200 && r.datos.canciones.length === 1 && r.datos.borradas.length === 1,
  "los rechazos de validación no alteran el estado guardado");

bd.exec("DROP TABLE canciones_borradas");
bd.exec("ALTER TABLE canciones DROP COLUMN actualizado_en");
bd.exec("ALTER TABLE canciones DROP COLUMN letra");
const baseSinMigrar = { prepare: preparar, batch: base.batch };
r = await llamar("/api/sincronizacion", "GET", undefined, token2, baseSinMigrar);
temaDos = r.datos.canciones.find(cancion => _pruebas.normalizarClave(cancion.titulo) === "tema dos");
comprobar(r.estado === 200 && temaDos && temaDos.actualizadoEn === t7 && temaDos.letra === "" &&
  bd.prepare("SELECT COUNT(*) AS n FROM canciones_borradas").get().n === 0,
  "migración automática recrea tabla y columnas sobre el esquema de fase 1");
r = await llamar("/api/sincronizacion", "POST", {
  canciones: [{ artista: "Otra", titulo: "Tema Dos", momento: t7, actualizadoEn: t8, favorito: true, veces: 8, letra: "letra dos" }],
  borradas: [{ artista: "José Artista", titulo: "Canción Uno", borradoEn: t3 }],
  estadisticas: [], ajustes: {}
}, token2, baseSinMigrar);
temaDos = r.datos.canciones.find(cancion => _pruebas.normalizarClave(cancion.titulo) === "tema dos");
comprobar(r.estado === 200 && temaDos && temaDos.letra === "letra dos" && temaDos.actualizadoEn === t8 &&
  r.datos.borradas.length === 1, "tras migrar se guardan letra, actualizadoEn y tumbas");

r = await llamar("/api/cuenta", "DELETE", { contrasena: "contrasena-nueva-segura" }, token2);
comprobar(r.estado === 200, "borrado de cuenta");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM usuarios").get().n === 0, "usuario borrado de la base");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM sesiones").get().n === 0, "sesiones borradas con la cuenta");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM canciones").get().n === 0, "canciones borradas con la cuenta");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM canciones_borradas").get().n === 0, "tumbas borradas con la cuenta");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM estadisticas").get().n === 0, "estadísticas borradas con la cuenta");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM ajustes").get().n === 0, "ajustes borrados con la cuenta");


comprobar(!_pruebas.configuracionCorreoRecuperacion({}).activa &&
  !_pruebas.configuracionCorreoRecuperacion({
    CORREO_RESEND_CLAVE: "clave-de-prueba", CORREO_REMITENTE: "KEBRAO <cuentas@ejemplo.es>",
    URL_BASE_RECUPERACION: "http://ejemplo.es/"
  }).activa &&
  _pruebas.configuracionCorreoRecuperacion({
    CORREO_RESEND_CLAVE: "clave-de-prueba", CORREO_REMITENTE: "KEBRAO <cuentas@ejemplo.es>",
    URL_BASE_RECUPERACION: "https://ejemplo.es/"
  }).activa, "gancho de correo solo activo con clave, remitente y URL HTTPS");

r = await llamar("/api/salud", "GET");
comprobar(r.estado === 200 && r.datos.correoRecuperacion === false,
  "salud declara el correo de recuperación no activado sin variables");

r = await llamar("/api/registro", "POST",
  { correo: "admin@ejemplo.es", contrasena: "contrasena-admin-larga", nombre: "Admin" });
comprobar(r.estado === 201, "registro de la cuenta que será administradora");
const tokenAdmin = r.datos.sesion.token;
const idAdmin = r.datos.usuario.identificador;
bd.prepare("UPDATE usuarios SET rol = 'administrador' WHERE identificador = ?").run(idAdmin);

r = await llamar("/api/registro", "POST",
  { correo: "victima@ejemplo.es", contrasena: "contrasena-victima-larga", nombre: "Víctima" });
comprobar(r.estado === 201, "registro de usuario normal para el panel");
let tokenVictima = r.datos.sesion.token;
const idVictima = r.datos.usuario.identificador;

r = await llamar("/api/admin/usuarios", "GET", undefined, tokenAdmin);
const clavesAdmin = r.datos.usuarios.flatMap(usuario => Object.keys(usuario));
comprobar(r.estado === 200 && r.datos.usuarios.length === 2 &&
  r.datos.usuarios.every(usuario => usuario.identificador && usuario.correo && usuario.rol &&
    "nombre" in usuario && "creadoEn" in usuario && "ultimoAccesoEn" in usuario) &&
  !clavesAdmin.some(clave => /huella|token|sal|contrasena/i.test(clave)),
  "lista admin con id, nombre, correo, rol y fechas, sin huellas ni tokens");

r = await llamar("/api/admin/usuarios/" + idAdmin, "PATCH", { rol: "administrador" }, tokenVictima);
comprobar(r.estado === 403, "usuario normal no puede cambiar roles");
r = await llamar("/api/admin/usuarios/" + idAdmin, "DELETE", undefined, tokenVictima);
comprobar(r.estado === 403, "usuario normal no puede borrar usuarios");
r = await llamar("/api/admin/usuarios/" + idAdmin, "PATCH", { rol: "usuario" }, tokenAdmin);
comprobar(r.estado === 403 && /propio rol/.test(r.datos.error), "administrador no puede cambiarse su propio rol");
r = await llamar("/api/admin/usuarios/" + idAdmin, "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 403 && /propia cuenta/.test(r.datos.error), "administrador no puede borrarse desde el panel");
r = await llamar("/api/admin/usuarios/" + idVictima, "PATCH", { rol: "jefe" }, tokenAdmin);
comprobar(r.estado === 400, "rol no válido rechazado");
r = await llamar("/api/admin/usuarios/" + "0".repeat(32), "PATCH", { rol: "administrador" }, tokenAdmin);
comprobar(r.estado === 404, "cambiar rol de usuario inexistente devuelve 404");
r = await llamar("/api/admin/usuarios/" + idVictima, "PATCH", { rol: "administrador" }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.rol === "administrador", "promover a administrador");
r = await llamar("/api/admin/usuarios/" + idVictima, "PATCH", { rol: "usuario" }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.rol === "usuario", "quitar administrador");

const respuestaInexistente = await llamar("/api/recuperacion", "POST", { correo: "nadie@ejemplo.es" });
const respuestaExistente = await llamar("/api/recuperacion", "POST", { correo: "victima@ejemplo.es" });
comprobar(respuestaInexistente.estado === 200 &&
  JSON.stringify(respuestaInexistente.datos) === JSON.stringify(respuestaExistente.datos) &&
  respuestaExistente.datos.envioActivado === false &&
  /aún no está activado/.test(respuestaExistente.datos.estado) &&
  /no se ha enviado/.test(respuestaExistente.datos.estado),
  "recuperación responde idéntico exista o no la cuenta, sin fingir envío");
let filaRecuperacion = bd.prepare("SELECT * FROM recuperaciones WHERE usuario = ?").get(idVictima);
const minutosCaducidad = (Date.parse(filaRecuperacion.caduca_en) - Date.parse(filaRecuperacion.creado_en)) / 60000;
comprobar(filaRecuperacion && filaRecuperacion.huella_token.length === 64 &&
  filaRecuperacion.usado_en === null && minutosCaducidad === _pruebas.MINUTOS_RECUPERACION,
  "token de recuperación guardado solo como huella y caduca en 30 minutos");
const huellaPrimera = filaRecuperacion.huella_token;

const envCorreo = {
  CORREO_RESEND_CLAVE: "clave-de-prueba",
  CORREO_REMITENTE: "KEBRAO <cuentas@ejemplo.es>",
  URL_BASE_RECUPERACION: "https://ejemplo.es/kebrao/"
};
const envios = [];
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (url, opciones) => {
  envios.push({ url: String(url), opciones, cuerpo: JSON.parse(opciones.body) });
  return new Response(JSON.stringify({ id: "correo-de-prueba" }), { status: 200 });
};
try {
  r = await llamar("/api/salud", "GET", undefined, undefined, base, { env: envCorreo });
  comprobar(r.datos.correoRecuperacion === true, "salud declara el correo activado con las variables puestas");
  r = await llamar("/api/recuperacion", "POST", { correo: "victima@ejemplo.es" },
    undefined, base, { env: envCorreo });
} finally {
  globalThis.fetch = fetchOriginal;
}
comprobar(r.estado === 200 && r.datos.envioActivado === true && envios.length === 1 &&
  envios[0].url === "https://api.resend.com/emails" &&
  envios[0].opciones.headers.Authorization === "Bearer clave-de-prueba" &&
  envios[0].cuerpo.from === "KEBRAO <cuentas@ejemplo.es>" &&
  JSON.stringify(envios[0].cuerpo.to) === JSON.stringify(["victima@ejemplo.es"]),
  "gancho Resend envía solo con variables de entorno configuradas");
const coincidenciaToken = envios[0].cuerpo.text.match(/recuperacion=([a-f0-9]{64})/);
comprobar(Boolean(coincidenciaToken) && !JSON.stringify(r.datos).includes(coincidenciaToken[1]),
  "el token viaja en el enlace del correo y nunca en la respuesta");
const tokenRecuperacion = coincidenciaToken[1];
filaRecuperacion = bd.prepare("SELECT * FROM recuperaciones WHERE usuario = ?").get(idVictima);
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM recuperaciones WHERE usuario = ?").get(idVictima).n === 1 &&
  filaRecuperacion.huella_token !== huellaPrimera && filaRecuperacion.huella_token !== tokenRecuperacion,
  "pedir otro enlace invalida el anterior y la huella no es el token");

r = await llamar("/api/recuperacion/confirmar", "POST",
  { token: "f".repeat(64), contrasenaNueva: "contrasena-recuperada-larga" });
comprobar(r.estado === 400, "token de recuperación falso rechazado");
r = await llamar("/api/recuperacion/confirmar", "POST",
  { token: tokenRecuperacion, contrasenaNueva: "corta" });
comprobar(r.estado === 400 &&
  bd.prepare("SELECT COUNT(*) AS n FROM recuperaciones WHERE usuario = ?").get(idVictima).n === 1,
  "contraseña nueva corta rechazada sin consumir el enlace");
r = await llamar("/api/recuperacion/confirmar", "POST",
  { token: tokenRecuperacion, contrasenaNueva: "contrasena-recuperada-larga" });
comprobar(r.estado === 200, "confirmar recuperación cambia la contraseña");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM recuperaciones WHERE usuario = ?").get(idVictima).n === 0,
  "confirmar revoca los tokens de recuperación");
r = await llamar("/api/perfil", "GET", undefined, tokenVictima);
comprobar(r.estado === 401, "confirmar recuperación revoca las sesiones anteriores");
r = await llamar("/api/recuperacion/confirmar", "POST",
  { token: tokenRecuperacion, contrasenaNueva: "otra-contrasena-larga" });
comprobar(r.estado === 400, "el enlace de recuperación es de un solo uso");
r = await llamar("/api/acceso", "POST",
  { correo: "victima@ejemplo.es", contrasena: "contrasena-victima-larga" });
comprobar(r.estado === 401, "la contraseña anterior ya no sirve tras recuperar");
r = await llamar("/api/acceso", "POST",
  { correo: "victima@ejemplo.es", contrasena: "contrasena-recuperada-larga" });
comprobar(r.estado === 200, "acceso con la contraseña recuperada");
tokenVictima = r.datos.sesion.token;

envios.length = 0;
globalThis.fetch = async (url, opciones) => {
  envios.push({ url: String(url), opciones, cuerpo: JSON.parse(opciones.body) });
  return new Response(JSON.stringify({ id: "correo-de-prueba" }), { status: 200 });
};
try {
  r = await llamar("/api/recuperacion", "POST", { correo: "victima@ejemplo.es" },
    undefined, base, { env: envCorreo });
} finally {
  globalThis.fetch = fetchOriginal;
}
const tokenCaducado = envios[0].cuerpo.text.match(/recuperacion=([a-f0-9]{64})/)[1];
bd.prepare("UPDATE recuperaciones SET caduca_en = ? WHERE usuario = ?")
  .run(new Date(Date.now() - 60000).toISOString(), idVictima);
r = await llamar("/api/recuperacion/confirmar", "POST",
  { token: tokenCaducado, contrasenaNueva: "contrasena-tras-caducar" });
comprobar(r.estado === 400, "enlace de recuperación caducado rechazado");

const huellaAntesLimite = bd.prepare(
  "SELECT huella_token FROM recuperaciones WHERE usuario = ?").get(idVictima).huella_token;
envios.length = 0;
globalThis.fetch = async (url, opciones) => {
  envios.push({ url: String(url), opciones, cuerpo: JSON.parse(opciones.body) });
  return new Response(JSON.stringify({ id: "correo-de-prueba" }), { status: 200 });
};
try {
  r = await llamar("/api/recuperacion", "POST", { correo: "victima@ejemplo.es" },
    undefined, base, { env: envCorreo });
} finally {
  globalThis.fetch = fetchOriginal;
}
comprobar(r.estado === 200 && envios.length === 0 &&
  bd.prepare("SELECT huella_token FROM recuperaciones WHERE usuario = ?").get(idVictima).huella_token ===
    huellaAntesLimite,
  "límite por IP y correo: la cuarta petición en 15 minutos no crea token ni envía correo");

r = await llamar("/api/sincronizacion", "POST", {
  canciones: [{ artista: "A", titulo: "B", momento: t1, actualizadoEn: t1, favorito: true, veces: 1 }],
  borradas: [{ artista: "C", titulo: "D", borradoEn: t1 }],
  estadisticas: [{ dia: "2026-01-02", segundosEscucha: 10, identificaciones: 1, aciertos: 1 }],
  ajustes: { tema: { valor: "oscuro", actualizadoEn: t1 } }
}, tokenVictima);
comprobar(r.estado === 200, "víctima con datos sincronizados antes del borrado admin");
r = await llamar("/api/admin/usuarios/" + "1".repeat(32), "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 404, "borrar usuario inexistente devuelve 404");
r = await llamar("/api/admin/usuarios/" + idVictima, "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 200, "administrador borra a otro usuario");
for (const tabla of ["sesiones", "recuperaciones", "canciones", "canciones_borradas", "estadisticas", "ajustes"]) {
  comprobar(bd.prepare("SELECT COUNT(*) AS n FROM " + tabla + " WHERE usuario = ?").get(idVictima).n === 0,
    "borrado admin en cascada limpia " + tabla);
}
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE identificador = ?").get(idVictima).n === 0 &&
  bd.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE identificador = ?").get(idAdmin).n === 1,
  "borrado admin elimina al usuario y conserva al administrador");

bd.exec("DROP TABLE recuperaciones");
const baseSinRecuperaciones = { prepare: preparar, batch: base.batch };
r = await llamar("/api/recuperacion", "POST", { correo: "admin@ejemplo.es" },
  undefined, baseSinRecuperaciones, { ip: "203.0.113.99" });
comprobar(r.estado === 200 &&
  bd.prepare("SELECT COUNT(*) AS n FROM recuperaciones WHERE usuario = ?").get(idAdmin).n === 1,
  "migración automática crea recuperaciones sobre una base anterior a la fase 4");

r = await llamar("/api/registro", "POST",
  { correo: "enorme@ejemplo.es", contrasena: "contrasena-enorme-larga", nombre: "a".repeat(20000) });
comprobar(r.estado === 400, "cuerpo JSON enorme rechazado sin procesarlo");
r = await llamar("/api/acceso", "POST",
  { correo: "admin@ejemplo.es", contrasena: "a".repeat(201) });
comprobar(r.estado === 400, "contraseña de acceso de más de 200 caracteres rechazada sin huella");

let registrosCreados = 0;
for (let indice = 0; indice < 10; indice++) {
  r = await llamar("/api/registro", "POST",
    { correo: "limite" + indice + "@ejemplo.es", contrasena: "contrasena-limite-larga" },
    undefined, base, { ip: "203.0.113.77" });
  if (r.estado === 201) registrosCreados++;
}
comprobar(registrosCreados === 10, "diez registros desde una IP en una hora sí entran");
r = await llamar("/api/registro", "POST",
  { correo: "limite-extra@ejemplo.es", contrasena: "contrasena-limite-larga" },
  undefined, base, { ip: "203.0.113.77" });
comprobar(r.estado === 429, "el undécimo registro desde la misma IP en una hora devuelve 429");
r = await llamar("/api/registro", "POST",
  { correo: "limite-extra@ejemplo.es", contrasena: "contrasena-limite-larga" },
  undefined, base, { ip: "203.0.113.78" });
comprobar(r.estado === 201, "el límite de registro es por IP, no global");

console.log("Todas las pruebas locales han pasado.");
