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
    "CF-Connecting-IP": opciones.ip || "203.0.113.10",
    "User-Agent": opciones.agente || "Agente de pruebas KEBRAO"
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
comprobar(r.estado === 200 && r.datos.usuarios.length === 2 && r.datos.total === 2 &&
  r.datos.pagina === 1 && r.datos.porPagina === 25 && r.datos.paginas === 1 &&
  r.datos.usuarios.every(usuario => usuario.identificador && usuario.correo && usuario.rol &&
    "nombre" in usuario && "creadoEn" in usuario && "ultimoAccesoEn" in usuario &&
    usuario.bloqueado === false && usuario.bloqueadoEn === null && usuario.motivoBloqueo === "" &&
    usuario.debeCambiarContrasena === false && typeof usuario.sesionesActivas === "number" &&
    typeof usuario.canciones === "number" && typeof usuario.meGusta === "number" &&
    "ultimaActividadEn" in usuario) &&
  !clavesAdmin.some(clave => clave !== "debeCambiarContrasena" &&
    /huella|token|sal|contrasena/i.test(clave)),
  "lista admin sin parámetros con perfil ampliado y conteos, sin huellas ni tokens");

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

const secretosActividad = ["contrasena-admin-larga", tokenAdmin];
async function totalActividad(tipo, usuarioBuscado) {
  let rutaActividad = "/api/admin/actividad?tipo=" + encodeURIComponent(tipo) + "&porPagina=1";
  if (usuarioBuscado) rutaActividad += "&usuario=" + encodeURIComponent(usuarioBuscado);
  const respuestaActividad = await llamar(rutaActividad, "GET", undefined, tokenAdmin);
  comprobar(respuestaActividad.estado === 200, "actividad filtrada por " + tipo);
  return respuestaActividad.datos.total;
}

r = await llamar("/api/admin/resumen", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.resumen.usuarios >= 12 &&
  r.datos.resumen.administradores === 1 && r.datos.resumen.bloqueados === 0 &&
  r.datos.resumen.altas7Dias >= 12 && r.datos.resumen.altas30Dias >= 12 &&
  r.datos.resumen.accesos24Horas >= 1 && r.datos.resumen.accesos7Dias >= 1 &&
  r.datos.resumen.fallos24Horas >= 1 && r.datos.resumen.sesionesActivas >= 1 &&
  r.datos.resumen.eventos24Horas > 0,
  "resumen admin con conteos de usuarios, accesos, fallos, sesiones y eventos");
comprobar(Array.isArray(r.datos.serie) && r.datos.serie.length === 14 &&
  r.datos.serie.every(entrada => /^\d{4}-\d{2}-\d{2}$/.test(entrada.dia) &&
    typeof entrada.altas === "number" && typeof entrada.accesos === "number" &&
    typeof entrada.fallos === "number") &&
  r.datos.serie[13].dia >= new Date(Date.now() - diaMs).toISOString().slice(0, 10) &&
  r.datos.serie[13].dia <= new Date().toISOString().slice(0, 10) &&
  r.datos.serie.reduce((suma, entrada) => suma + entrada.altas, 0) >= 12,
  "resumen admin con serie de 14 días hasta hoy");
comprobar(Array.isArray(r.datos.alertas) && r.datos.patron &&
  typeof r.datos.patron.valoracion === "string" &&
  typeof r.datos.resumen.fallosPrevios24Horas === "number" &&
  typeof r.datos.resumen.sesionesInactivas === "number" &&
  Array.isArray(r.datos.cuentasPrueba) && r.datos.cuentasPrueba.length > 0 &&
  r.datos.cuentasPrueba.every(cuenta => cuenta.correo.endsWith("@ejemplo.es")),
  "resumen admin con alertas, patrón semanal, tendencias y cuentas de prueba");
comprobar(_pruebas.esCuentaPrueba("alguien@ejemplo.es", "") &&
  _pruebas.esCuentaPrueba("prueba-3@correo.es", "") &&
  !_pruebas.esCuentaPrueba("javier@correo.es", "Javier"),
  "detección prudente de cuentas de prueba");
const idAdminPrueba = bd.prepare(
  "SELECT identificador FROM usuarios WHERE rol = 'administrador'").get().identificador;
const hace20Dias = new Date(Date.now() - 20 * diaMs).toISOString();
const caducaPronto = new Date(Date.now() + 30 * diaMs).toISOString();
bd.prepare("INSERT INTO sesiones (identificador, usuario, huella_token, dispositivo, " +
  "creado_en, caduca_en, ip, ultimo_uso_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
  .run("a".repeat(32), idAdminPrueba, "b".repeat(64), "Viejo",
    hace20Dias, caducaPronto, "203.0.113.99", hace20Dias);
bd.prepare("INSERT INTO sesiones (identificador, usuario, huella_token, dispositivo, " +
  "creado_en, caduca_en, ip, ultimo_uso_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
  .run("c".repeat(32), idAdminPrueba, "d".repeat(64), "Caducada",
    hace20Dias, hace20Dias, "203.0.113.98", hace20Dias);
r = await llamar("/api/admin/limpieza-sesiones", "POST", {}, tokenAdmin);
comprobar(r.estado === 200 && r.datos.inactivas >= 1 && r.datos.caducadas >= 1 &&
  r.datos.revocadas === r.datos.inactivas + r.datos.caducadas,
  "limpieza revoca sesiones inactivas y caducadas con resumen");
r = await llamar("/api/admin/resumen", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.resumen.sesionesCaducadas === 0,
  "la sesión actual sobrevive a la limpieza y el resumen sigue accesible");
comprobar(Array.isArray(r.datos.eventosRecientes) && r.datos.eventosRecientes.length > 0 &&
  r.datos.eventosRecientes.length <= 20 &&
  r.datos.eventosRecientes.every(evento => evento.identificador && evento.creadoEn &&
    evento.tipo && typeof evento.detalle === "object"),
  "resumen admin con eventos recientes y detalle como objeto");

const columnasUsuarios = Object.fromEntries(
  bd.prepare("PRAGMA table_info(usuarios)").all().map(columna => [columna.name, columna]));
const columnasSesiones = Object.fromEntries(
  bd.prepare("PRAGMA table_info(sesiones)").all().map(columna => [columna.name, columna]));
const indicesActividad = bd.prepare("PRAGMA index_list(actividad)").all().map(indice => indice.name);
comprobar(columnasUsuarios.bloqueado.type === "INTEGER" &&
  String(columnasUsuarios.bloqueado.dflt_value) === "0" &&
  columnasUsuarios.bloqueado_en.type === "TEXT" &&
  columnasUsuarios.motivo_bloqueo.type === "TEXT" &&
  columnasUsuarios.debe_cambiar_contrasena.type === "INTEGER" &&
  columnasSesiones.ip.type === "TEXT" && columnasSesiones.ultimo_uso_en.type === "TEXT" &&
  ["actividad_por_creado", "actividad_por_tipo_creado",
    "actividad_por_objetivo_creado", "actividad_por_actor_creado"]
    .every(indice => indicesActividad.includes(indice)),
  "esquema con columnas de bloqueo, sesión y tabla actividad indexada");

r = await llamar("/api/admin/usuarios", "POST",
  { correo: "temporal@ejemplo.es", nombre: "Temporal", rol: "usuario", modo: "correo" }, tokenAdmin);
comprobar(r.estado === 400, "crear usuario admin con modo no válido rechazado");
r = await llamar("/api/admin/usuarios", "POST",
  { correo: "temporal@ejemplo.es", nombre: "Temporal", rol: "jefe", modo: "temporal" }, tokenAdmin);
comprobar(r.estado === 400, "crear usuario admin con rol no válido rechazado");
r = await llamar("/api/admin/usuarios", "POST",
  { correo: "sin-arroba", nombre: "Temporal", rol: "usuario", modo: "temporal" }, tokenAdmin);
comprobar(r.estado === 400, "crear usuario admin con correo no válido rechazado");
r = await llamar("/api/admin/usuarios", "POST",
  { correo: "admin@ejemplo.es", nombre: "Duplicado", rol: "usuario", modo: "temporal" }, tokenAdmin);
comprobar(r.estado === 409, "crear usuario admin duplicado devuelve 409");

r = await llamar("/api/admin/usuarios", "POST",
  { correo: "temporal@ejemplo.es", nombre: "Temporal", rol: "usuario", modo: "temporal" },
  tokenAdmin, base, { ip: "198.51.100.5", agente: "Panel de pruebas" });
comprobar(r.estado === 201 && r.datos.usuario.correo === "temporal@ejemplo.es" &&
  r.datos.usuario.debeCambiarContrasena === true && r.datos.usuario.bloqueado === false &&
  /^[A-Za-z0-9]{4}(-[A-Za-z0-9]{4}){3}$/.test(r.datos.contrasenaTemporal) &&
  /[A-Z]/.test(r.datos.contrasenaTemporal) && /[a-z]/.test(r.datos.contrasenaTemporal) &&
  /[0-9]/.test(r.datos.contrasenaTemporal) &&
  !("enlaceRecuperacion" in r.datos) && !("caducaEn" in r.datos),
  "admin crea usuario con contraseña temporal fuerte, legible y debe cambiar");
const idTemporal = r.datos.usuario.identificador;
const contrasenaTemporalCreada = r.datos.contrasenaTemporal;
secretosActividad.push(contrasenaTemporalCreada);

r = await llamar("/api/acceso", "POST",
  { correo: "temporal@ejemplo.es", contrasena: contrasenaTemporalCreada, dispositivo: "Móvil temporal" },
  undefined, base, { ip: "198.51.100.6" });
comprobar(r.estado === 200 && r.datos.usuario.debeCambiarContrasena === true,
  "acceso con contraseña temporal entra pero debe cambiarla");
const tokenTemporal = r.datos.sesion.token;
secretosActividad.push(tokenTemporal);
r = await llamar("/api/sincronizacion", "GET", undefined, tokenTemporal);
comprobar(r.estado === 403 && r.datos.codigo === "cambio_contrasena_requerido",
  "debe cambiar bloquea la sincronización con su código");
r = await llamar("/api/perfil", "GET", undefined, tokenTemporal);
comprobar(r.estado === 200 && r.datos.usuario.debeCambiarContrasena === true,
  "debe cambiar permite ver el perfil");
r = await llamar("/api/perfil", "PATCH", { nombre: "No Debe" }, tokenTemporal);
comprobar(r.estado === 403 && r.datos.codigo === "cambio_contrasena_requerido",
  "debe cambiar bloquea editar el nombre");
r = await llamar("/api/cambiar-contrasena", "POST",
  { actual: contrasenaTemporalCreada, nueva: "contrasena-temporal-cambiada" }, tokenTemporal);
comprobar(r.estado === 200, "cambiar la temporal limpia el debe cambiar");
secretosActividad.push("contrasena-temporal-cambiada");
r = await llamar("/api/perfil", "GET", undefined, tokenTemporal);
comprobar(r.estado === 200 && r.datos.usuario.debeCambiarContrasena === false,
  "perfil ya sin debe cambiar tras cambiar la contraseña");
r = await llamar("/api/sincronizacion", "GET", undefined, tokenTemporal);
comprobar(r.estado === 200, "sincronización permitida tras cambiar la contraseña");

r = await llamar("/api/admin/usuarios", "POST",
  { correo: "enlace@ejemplo.es", nombre: "Enlace", rol: "usuario", modo: "enlace" }, tokenAdmin);
const coincidenciaEnlaceAdmin = r.datos.enlaceRecuperacion &&
  r.datos.enlaceRecuperacion.match(/^\/\?recuperacion=([a-f0-9]{64})$/);
const diasEnlaceAdmin = (Date.parse(r.datos.caducaEn) - Date.now()) / diaMs;
comprobar(r.estado === 201 && Boolean(coincidenciaEnlaceAdmin) &&
  diasEnlaceAdmin > 6.9 && diasEnlaceAdmin < 7.1 &&
  r.datos.usuario.debeCambiarContrasena === true && !("contrasenaTemporal" in r.datos),
  "admin crea usuario con enlace de recuperación de 7 días y debe cambiar");
const idEnlace = r.datos.usuario.identificador;
secretosActividad.push(coincidenciaEnlaceAdmin[1]);
r = await llamar("/api/recuperacion/confirmar", "POST",
  { token: coincidenciaEnlaceAdmin[1], contrasenaNueva: "contrasena-enlace-cambiada" });
comprobar(r.estado === 200, "enlace admin permite elegir contraseña");
secretosActividad.push("contrasena-enlace-cambiada");
r = await llamar("/api/acceso", "POST",
  { correo: "enlace@ejemplo.es", contrasena: "contrasena-enlace-cambiada" });
comprobar(r.estado === 200 && r.datos.usuario.debeCambiarContrasena === false,
  "confirmar el enlace limpia el debe cambiar");
const tokenEnlace = r.datos.sesion.token;
secretosActividad.push(tokenEnlace);

for (const [rutaSinPermiso, metodoSinPermiso, datosSinPermiso] of [
  ["/api/admin/resumen", "GET", undefined],
  ["/api/admin/usuarios", "POST", { correo: "x@ejemplo.es", modo: "temporal" }],
  ["/api/admin/actividad", "GET", undefined],
  ["/api/admin/usuarios/" + idAdmin, "GET", undefined],
  ["/api/admin/usuarios/" + idAdmin + "/sesiones", "DELETE", undefined]
]) {
  r = await llamar(rutaSinPermiso, metodoSinPermiso, datosSinPermiso, tokenEnlace);
  comprobar(r.estado === 403, "usuario normal sin acceso admin a " + metodoSinPermiso + " " + rutaSinPermiso);
}

r = await llamar("/api/admin/usuarios/" + idTemporal, "PATCH",
  { nombre: "Temporal Editado", rol: "administrador" }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.nombre === "Temporal Editado" &&
  r.datos.usuario.rol === "administrador",
  "admin edita nombre y rol en una misma combinación");
r = await llamar("/api/admin/usuarios/" + idTemporal, "PATCH", { rol: "usuario" }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.rol === "usuario", "admin devuelve el rol usuario");
comprobar(await totalActividad("admin_cambiar_rol", "temporal@ejemplo.es") >= 2,
  "cambios de rol registrados en actividad");
comprobar(await totalActividad("admin_editar_usuario", "temporal@ejemplo.es") >= 1,
  "edición admin de nombre registrada en actividad");

r = await llamar("/api/admin/usuarios/" + idEnlace, "PATCH",
  { restablecer: "temporal" }, tokenAdmin);
comprobar(r.estado === 200 && typeof r.datos.contrasenaTemporal === "string" &&
  r.datos.usuario.debeCambiarContrasena === true,
  "admin restablece con contraseña temporal");
const contrasenaTemporalRestablecida = r.datos.contrasenaTemporal;
secretosActividad.push(contrasenaTemporalRestablecida);
r = await llamar("/api/perfil", "GET", undefined, tokenEnlace);
comprobar(r.estado === 401, "restablecer revoca las sesiones anteriores");
r = await llamar("/api/acceso", "POST",
  { correo: "enlace@ejemplo.es", contrasena: "contrasena-enlace-cambiada" });
comprobar(r.estado === 401, "la contraseña anterior no sirve tras restablecer");
r = await llamar("/api/acceso", "POST",
  { correo: "enlace@ejemplo.es", contrasena: contrasenaTemporalRestablecida });
comprobar(r.estado === 200 && r.datos.usuario.debeCambiarContrasena === true,
  "acceso con la temporal restablecida debe cambiarla");
const tokenEnlaceTemporal = r.datos.sesion.token;
secretosActividad.push(tokenEnlaceTemporal);
r = await llamar("/api/sincronizacion", "GET", undefined, tokenEnlaceTemporal);
comprobar(r.estado === 403 && r.datos.codigo === "cambio_contrasena_requerido",
  "temporal restablecida bloquea sincronización hasta cambiarla");
r = await llamar("/api/cambiar-contrasena", "POST",
  { actual: contrasenaTemporalRestablecida, nueva: "contrasena-enlace-final" }, tokenEnlaceTemporal);
comprobar(r.estado === 200, "cambiar la temporal restablecida la limpia");
secretosActividad.push("contrasena-enlace-final");

r = await llamar("/api/admin/usuarios/" + idTemporal, "PATCH",
  { restablecer: "enlace" }, tokenAdmin);
const coincidenciaEnlaceRestablecido = r.datos.enlaceRecuperacion &&
  r.datos.enlaceRecuperacion.match(/^\/\?recuperacion=([a-f0-9]{64})$/);
comprobar(r.estado === 200 && Boolean(coincidenciaEnlaceRestablecido) &&
  r.datos.usuario.debeCambiarContrasena === true && Boolean(r.datos.caducaEn),
  "admin restablece con enlace de recuperación");
secretosActividad.push(coincidenciaEnlaceRestablecido[1]);
r = await llamar("/api/perfil", "GET", undefined, tokenTemporal);
comprobar(r.estado === 401, "restablecer con enlace revoca las sesiones anteriores");
r = await llamar("/api/recuperacion/confirmar", "POST",
  { token: coincidenciaEnlaceRestablecido[1], contrasenaNueva: "contrasena-temporal-final" });
comprobar(r.estado === 200, "enlace de restablecimiento permite elegir contraseña");
secretosActividad.push("contrasena-temporal-final");
r = await llamar("/api/acceso", "POST",
  { correo: "temporal@ejemplo.es", contrasena: "contrasena-temporal-final", dispositivo: "Web temporal" },
  undefined, base, { ip: "198.51.100.7" });
comprobar(r.estado === 200 && r.datos.usuario.debeCambiarContrasena === false,
  "acceso tras restablecer con enlace ya sin debe cambiar");
const tokenTemporalFinal = r.datos.sesion.token;
secretosActividad.push(tokenTemporalFinal);
comprobar(await totalActividad("admin_restablecer_contrasena") >= 2,
  "restablecimientos admin registrados en actividad");
comprobar(await totalActividad("admin_crear_usuario") >= 2,
  "creaciones admin registradas en actividad");

r = await llamar("/api/admin/usuarios", "POST",
  { correo: "pendiente@ejemplo.es", nombre: "Pendiente", rol: "usuario", modo: "temporal" },
  tokenAdmin);
comprobar(r.estado === 201 && r.datos.usuario.debeCambiarContrasena === true,
  "usuario pendiente de cambiar contraseña para filtrar");
const idPendiente = r.datos.usuario.identificador;
secretosActividad.push(r.datos.contrasenaTemporal);

r = await llamar("/api/admin/usuarios?busqueda=temporal", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuarios.some(usuario => usuario.correo === "temporal@ejemplo.es") &&
  !r.datos.usuarios.some(usuario => usuario.correo === "enlace@ejemplo.es"),
  "lista admin filtra por búsqueda en correo y nombre");
r = await llamar("/api/admin/usuarios?rol=administrador", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.total === 1 &&
  r.datos.usuarios[0].correo === "admin@ejemplo.es",
  "lista admin filtra por rol administrador");
r = await llamar("/api/admin/usuarios?estado=debe_cambiar", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 &&
  r.datos.usuarios.some(usuario => usuario.identificador === idPendiente) &&
  !r.datos.usuarios.some(usuario => usuario.identificador === idTemporal) &&
  r.datos.usuarios.every(usuario => usuario.debeCambiarContrasena),
  "lista admin filtra por debe cambiar");
r = await llamar("/api/admin/usuarios?estado=activos&porPagina=100", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.total >= 15 &&
  r.datos.usuarios.every(usuario => !usuario.bloqueado),
  "lista admin filtra por activos");
r = await llamar("/api/admin/usuarios?orden=correo&porPagina=100", "GET", undefined, tokenAdmin);
const correosOrdenados = r.datos.usuarios.map(usuario => usuario.correo);
comprobar(r.estado === 200 && correosOrdenados.every(
  (correo, indice) => indice === 0 || correosOrdenados[indice - 1] <= correo),
  "lista admin ordena por correo");
r = await llamar("/api/admin/usuarios?orden=recientes&porPagina=100", "GET", undefined, tokenAdmin);
const fechasRecientes = r.datos.usuarios.map(usuario => usuario.creadoEn);
comprobar(r.estado === 200 && fechasRecientes.every(
  (fecha, indice) => indice === 0 || fechasRecientes[indice - 1] >= fecha),
  "lista admin ordena por recientes");
r = await llamar("/api/admin/usuarios?orden=ultimo_acceso&porPagina=100", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuarios[0].ultimoAccesoEn !== null,
  "lista admin ordena por último acceso con acceso primero");
const primeraPaginaUsuarios = await llamar(
  "/api/admin/usuarios?pagina=1&porPagina=2", "GET", undefined, tokenAdmin);
const segundaPaginaUsuarios = await llamar(
  "/api/admin/usuarios?pagina=2&porPagina=2", "GET", undefined, tokenAdmin);
comprobar(primeraPaginaUsuarios.estado === 200 && primeraPaginaUsuarios.datos.usuarios.length === 2 &&
  primeraPaginaUsuarios.datos.total >= 15 && primeraPaginaUsuarios.datos.paginas >= 8 &&
  segundaPaginaUsuarios.datos.usuarios.length === 2 &&
  segundaPaginaUsuarios.datos.usuarios[0].identificador !==
    primeraPaginaUsuarios.datos.usuarios[0].identificador,
  "lista admin pagina con total y páginas");
r = await llamar("/api/admin/usuarios?porPagina=500", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.porPagina === 100,
  "lista admin recorta porPagina a 100 como máximo");
r = await llamar("/api/admin/usuarios?estado=inventado", "GET", undefined, tokenAdmin);
comprobar(r.estado === 400, "lista admin rechaza estado no válido");
r = await llamar("/api/admin/usuarios?orden=inventado", "GET", undefined, tokenAdmin);
comprobar(r.estado === 400, "lista admin rechaza orden no válido");

r = await llamar("/api/admin/usuarios/" + idTemporal, "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.correo === "temporal@ejemplo.es" &&
  typeof r.datos.usuario.sesionesActivas === "number" &&
  typeof r.datos.usuario.canciones === "number" && typeof r.datos.usuario.meGusta === "number" &&
  r.datos.usuario.ultimaActividadEn !== null,
  "detalle admin con usuario enriquecido");
comprobar(Array.isArray(r.datos.sesiones) && r.datos.sesiones.length === 1 &&
  r.datos.sesiones[0].dispositivo === "Web temporal" &&
  r.datos.sesiones[0].ip === "198.51.100.7" &&
  r.datos.sesiones[0].creadoEn && r.datos.sesiones[0].ultimoUsoEn &&
  r.datos.sesiones[0].caducaEn && r.datos.sesiones[0].actual === false,
  "detalle admin con sesiones, IP, dispositivo y último uso");
comprobar(Array.isArray(r.datos.actividad) && r.datos.actividad.length <= 30 &&
  r.datos.actividad.some(evento => evento.tipo === "admin_crear_usuario") &&
  r.datos.actividad.some(evento => evento.tipo === "acceso_correcto"),
  "detalle admin con actividad reciente del usuario");
r = await llamar("/api/admin/usuarios/" + idAdmin, "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.sesiones.some(sesion => sesion.actual === true),
  "detalle admin marca la sesión actual del administrador");
r = await llamar("/api/admin/usuarios/" + "2".repeat(32), "GET", undefined, tokenAdmin);
comprobar(r.estado === 404, "detalle admin de usuario inexistente devuelve 404");

bd.prepare("UPDATE sesiones SET ultimo_uso_en = ? WHERE usuario = ?")
  .run(new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), idTemporal);
r = await llamar("/api/perfil", "GET", undefined, tokenTemporalFinal);
const ultimoUsoActualizado = bd.prepare(
  "SELECT MAX(ultimo_uso_en) AS ultimo FROM sesiones WHERE usuario = ?").get(idTemporal).ultimo;
comprobar(r.estado === 200 && Date.parse(ultimoUsoActualizado) > Date.now() - 60000,
  "usar la sesión actualiza ultimo_uso_en si pasaron más de 10 minutos");

r = await llamar("/api/registro", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga", nombre: "Bloqueo" },
  undefined, base, { ip: "198.51.100.20" });
comprobar(r.estado === 201, "registro del usuario que será bloqueado");
const idBloqueo = r.datos.usuario.identificador;
const tokenBloqueo = r.datos.sesion.token;
secretosActividad.push("contrasena-bloqueo-larga", tokenBloqueo);
r = await llamar("/api/recuperacion", "POST", { correo: "bloqueo@ejemplo.es" },
  undefined, base, { ip: "198.51.100.30" });
comprobar(r.estado === 200 &&
  bd.prepare("SELECT COUNT(*) AS n FROM recuperaciones WHERE usuario = ?").get(idBloqueo).n === 1,
  "usuario a bloquear con recuperación pendiente");
r = await llamar("/api/admin/usuarios/" + idBloqueo, "PATCH",
  { bloqueado: true, motivoBloqueo: "Prueba de bloqueo" }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.bloqueado === true &&
  r.datos.usuario.motivoBloqueo === "Prueba de bloqueo" && r.datos.usuario.bloqueadoEn !== null,
  "admin bloquea con motivo y fecha");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM sesiones WHERE usuario = ?").get(idBloqueo).n === 0 &&
  bd.prepare("SELECT COUNT(*) AS n FROM recuperaciones WHERE usuario = ?").get(idBloqueo).n === 0,
  "bloquear revoca sesiones y recuperaciones");
r = await llamar("/api/perfil", "GET", undefined, tokenBloqueo);
comprobar(r.estado === 401, "sesión revocada al bloquear ya no sirve");
r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga" },
  undefined, base, { ip: "198.51.100.21" });
comprobar(r.estado === 403 && r.datos.codigo === "cuenta_bloqueada" &&
  r.datos.error === "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO." &&
  !("sesion" in r.datos) &&
  bd.prepare("SELECT COUNT(*) AS n FROM sesiones WHERE usuario = ?").get(idBloqueo).n === 0,
  "acceso correcto de bloqueado devuelve 403 cuenta_bloqueada sin crear sesión");
r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "incorrecta-larga" },
  undefined, base, { ip: "198.51.100.21" });
comprobar(r.estado === 401 && !("codigo" in r.datos),
  "contraseña mala de bloqueado sigue siendo 401 genérico");
r = await llamar("/api/admin/usuarios?estado=bloqueados", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 &&
  r.datos.usuarios.some(usuario => usuario.identificador === idBloqueo) &&
  r.datos.usuarios.every(usuario => usuario.bloqueado),
  "lista admin filtra por bloqueados");
comprobar(await totalActividad("acceso_bloqueado", "bloqueo@ejemplo.es") === 1,
  "acceso bloqueado registrado en actividad");
comprobar(await totalActividad("admin_bloquear", "bloqueo@ejemplo.es") === 1,
  "bloqueo admin registrado en actividad");
r = await llamar("/api/admin/usuarios/" + idBloqueo, "PATCH",
  { bloqueado: false }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.bloqueado === false &&
  r.datos.usuario.motivoBloqueo === "" && r.datos.usuario.bloqueadoEn === null,
  "admin desbloquea y limpia motivo y fecha");
r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga", dispositivo: "Sesión bloqueo" },
  undefined, base, { ip: "198.51.100.22" });
comprobar(r.estado === 200, "acceso permitido tras desbloquear");
const tokenBloqueo2 = r.datos.sesion.token;
secretosActividad.push(tokenBloqueo2);
bd.prepare("UPDATE usuarios SET bloqueado = 1 WHERE identificador = ?").run(idBloqueo);
r = await llamar("/api/perfil", "GET", undefined, tokenBloqueo2);
comprobar(r.estado === 403 && r.datos.codigo === "cuenta_bloqueada",
  "sesión existente de bloqueado rechazada en perfil");
r = await llamar("/api/sincronizacion", "GET", undefined, tokenBloqueo2);
comprobar(r.estado === 403 && r.datos.codigo === "cuenta_bloqueada",
  "sesión existente de bloqueado rechazada en sincronización");
r = await llamar("/api/salir", "POST", {}, tokenBloqueo2);
comprobar(r.estado === 200, "bloqueado con sesión sí puede salir");
r = await llamar("/api/perfil", "GET", undefined, tokenBloqueo2);
comprobar(r.estado === 401, "salir de bloqueado cierra su sesión");
r = await llamar("/api/admin/usuarios/" + idBloqueo, "PATCH",
  { bloqueado: false }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.bloqueado === false,
  "admin desbloquea tras la sesión bloqueada");
comprobar(await totalActividad("admin_desbloquear", "bloqueo@ejemplo.es") >= 1,
  "desbloqueo admin registrado en actividad");

r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga", dispositivo: "Sesión A" });
const tokenBloqueoA = r.datos.sesion.token;
r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga", dispositivo: "Sesión B" });
const tokenBloqueoB = r.datos.sesion.token;
secretosActividad.push(tokenBloqueoA, tokenBloqueoB);
r = await llamar("/api/admin/usuarios/" + idBloqueo, "GET", undefined, tokenAdmin);
const sesionBloqueoA = r.datos.sesiones.find(sesion => sesion.dispositivo === "Sesión A");
comprobar(r.estado === 200 && r.datos.sesiones.length === 2 && Boolean(sesionBloqueoA),
  "detalle admin lista las dos sesiones activas");
r = await llamar("/api/admin/usuarios/" + idBloqueo + "/sesiones/" + sesionBloqueoA.identificador,
  "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.revocadas === 1, "admin revoca una sesión concreta");
r = await llamar("/api/perfil", "GET", undefined, tokenBloqueoA);
comprobar(r.estado === 401, "sesión revocada por admin ya no sirve");
r = await llamar("/api/perfil", "GET", undefined, tokenBloqueoB);
comprobar(r.estado === 200, "la otra sesión sigue viva tras revocar una");
r = await llamar("/api/admin/usuarios/" + idBloqueo + "/sesiones/" + "3".repeat(32),
  "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 404, "revocar sesión inexistente devuelve 404");
r = await llamar("/api/admin/usuarios/" + idBloqueo + "/sesiones", "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.revocadas >= 1, "admin revoca todas las sesiones");
r = await llamar("/api/perfil", "GET", undefined, tokenBloqueoB);
comprobar(r.estado === 401, "todas las sesiones revocadas por admin dejan de servir");
comprobar(await totalActividad("admin_revocar_sesiones", "bloqueo@ejemplo.es") >= 2,
  "revocaciones admin registradas en actividad");

r = await llamar("/api/admin/usuarios/" + idAdmin, "PATCH", { bloqueado: true }, tokenAdmin);
comprobar(r.estado === 403, "administrador no puede bloquearse a sí mismo");
r = await llamar("/api/admin/usuarios/" + idAdmin, "PATCH",
  { restablecer: "temporal" }, tokenAdmin);
comprobar(r.estado === 403, "administrador no puede restablecerse a sí mismo");
r = await llamar("/api/admin/usuarios/" + idAdmin + "/sesiones", "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 403, "administrador no puede revocarse todas sus sesiones");
r = await llamar("/api/admin/usuarios/" + idAdmin, "GET", undefined, tokenAdmin);
const sesionAdminActual = r.datos.sesiones.find(sesion => sesion.actual);
r = await llamar("/api/admin/usuarios/" + idAdmin + "/sesiones/" + sesionAdminActual.identificador,
  "DELETE", undefined, tokenAdmin);
comprobar(r.estado === 403, "administrador no puede revocarse su sesión actual");
r = await llamar("/api/perfil", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuario.rol === "administrador" &&
  r.datos.usuario.bloqueado === false,
  "la propia cuenta admin queda intacta tras los intentos protegidos");

r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga", dispositivo: "General A" });
const tokenGeneralA = r.datos.sesion.token;
r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga", dispositivo: "General B" });
const tokenGeneralB = r.datos.sesion.token;
secretosActividad.push(tokenGeneralA, tokenGeneralB);
r = await llamar("/api/admin/usuarios/" + idBloqueo, "GET", undefined, tokenAdmin);
const sesionGeneralA = r.datos.sesiones.find(sesion => sesion.dispositivo === "General A");
r = await llamar("/api/admin/sesiones/revocar", "POST",
  { alcance: "una", sesion: sesionGeneralA.identificador, incluirActual: false }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.revocadas === 1 && r.datos.alcance === "una",
  "control revoca una sesión con alcance una");
r = await llamar("/api/perfil", "GET", undefined, tokenGeneralA);
comprobar(r.estado === 401, "la sesión revocada con alcance una ya no sirve");
r = await llamar("/api/admin/sesiones/revocar", "POST",
  { alcance: "cuenta", usuario: idBloqueo, incluirActual: false }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.revocadas >= 1 && r.datos.alcance === "cuenta",
  "control revoca las sesiones de una cuenta con alcance cuenta");
r = await llamar("/api/perfil", "GET", undefined, tokenGeneralB);
comprobar(r.estado === 401, "las sesiones revocadas por cuenta ya no sirven");
r = await llamar("/api/acceso", "POST",
  { correo: "bloqueo@ejemplo.es", contrasena: "contrasena-bloqueo-larga", dispositivo: "General C" });
const tokenGeneralC = r.datos.sesion.token;
secretosActividad.push(tokenGeneralC);
r = await llamar("/api/admin/sesiones/revocar", "POST",
  { alcance: "todas_menos_actual", incluirActual: false }, tokenAdmin);
comprobar(r.estado === 200 && r.datos.revocadas >= 1 &&
  r.datos.alcance === "todas_menos_actual" && r.datos.sesionActualRevocada === false,
  "control cierra todas las sesiones menos la actual");
r = await llamar("/api/perfil", "GET", undefined, tokenGeneralC);
comprobar(r.estado === 401, "las demás sesiones quedan cerradas");
r = await llamar("/api/perfil", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200, "la sesión actual se conserva al cerrar todas las demás");
comprobar(await totalActividad("admin_revocar_sesiones", "bloqueo@ejemplo.es") >= 4,
  "revocaciones de control registradas en actividad");

const primeraPaginaActividad = await llamar(
  "/api/admin/actividad?tipo=admin_crear_usuario&pagina=1&porPagina=1", "GET", undefined, tokenAdmin);
const segundaPaginaActividad = await llamar(
  "/api/admin/actividad?tipo=admin_crear_usuario&pagina=2&porPagina=1", "GET", undefined, tokenAdmin);
comprobar(primeraPaginaActividad.estado === 200 &&
  primeraPaginaActividad.datos.eventos.length === 1 &&
  primeraPaginaActividad.datos.total >= 3 && primeraPaginaActividad.datos.paginas >= 3 &&
  segundaPaginaActividad.datos.eventos.length === 1 &&
  segundaPaginaActividad.datos.eventos[0].identificador !==
    primeraPaginaActividad.datos.eventos[0].identificador &&
  JSON.stringify(primeraPaginaActividad.datos.tipos) === JSON.stringify(_pruebas.TIPOS_ACTIVIDAD) &&
  primeraPaginaActividad.datos.tipos.length === 30 &&
  primeraPaginaActividad.datos.tipos.includes("cambio_ranking") &&
  primeraPaginaActividad.datos.tipos.includes("cambio_foto"),
  "actividad admin pagina, filtra por tipo y devuelve los tipos");
const actividadBloqueoCorreo = await llamar(
  "/api/admin/actividad?usuario=" + encodeURIComponent("bloqueo@ejemplo.es") + "&porPagina=100",
  "GET", undefined, tokenAdmin);
const actividadBloqueoId = await llamar(
  "/api/admin/actividad?usuario=" + idBloqueo + "&porPagina=100", "GET", undefined, tokenAdmin);
comprobar(actividadBloqueoCorreo.estado === 200 && actividadBloqueoCorreo.datos.total > 0 &&
  actividadBloqueoCorreo.datos.total === actividadBloqueoId.datos.total &&
  actividadBloqueoCorreo.datos.eventos.every(evento =>
    evento.actorCorreo === "bloqueo@ejemplo.es" || evento.objetivoCorreo === "bloqueo@ejemplo.es"),
  "actividad admin filtra por usuario con correo o identificador");
r = await llamar("/api/admin/actividad?busqueda=" + encodeURIComponent("Prueba de bloqueo"),
  "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 &&
  r.datos.eventos.some(evento => evento.tipo === "admin_bloquear" &&
    evento.detalle.motivo === "Prueba de bloqueo"),
  "actividad admin busca también dentro del detalle");
const hoyUtc = new Date().toISOString().slice(0, 10);
const ayerUtc = new Date(Date.now() - diaMs).toISOString().slice(0, 10);
r = await llamar("/api/admin/actividad?desde=" + ayerUtc + "&hasta=" + hoyUtc + "&porPagina=100",
  "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.total > 0 &&
  r.datos.eventos.every(evento => evento.creadoEn.slice(0, 10) >= ayerUtc &&
    evento.creadoEn.slice(0, 10) <= hoyUtc),
  "actividad admin filtra por rango de fechas");
r = await llamar("/api/admin/actividad?desde=2999-01-01", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.total === 0 && r.datos.eventos.length === 0,
  "actividad admin sin eventos en un rango futuro");
r = await llamar("/api/admin/actividad?desde=basura", "GET", undefined, tokenAdmin);
comprobar(r.estado === 400, "actividad admin rechaza fecha no válida");
r = await llamar("/api/admin/actividad?porPagina=500", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.porPagina === 100,
  "actividad admin recorta porPagina a 100 como máximo");

bd.prepare(
  "INSERT INTO actividad (identificador, creado_en, tipo, resultado, actor, actor_correo, " +
  "objetivo, objetivo_correo, ip, dispositivo, detalle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
).run(
  "actividad-vieja-prueba", new Date(Date.now() - 91 * diaMs).toISOString(),
  "registro", "correcto", "", "viejo@ejemplo.es", "", "viejo@ejemplo.es", "", "", "{}"
);
r = await llamar("/api/acceso", "POST",
  { correo: "temporal@ejemplo.es", contrasena: "incorrecta-larga" },
  undefined, base, { ip: "198.51.100.23", agente: "Agente IP pruebas" });
comprobar(r.estado === 401, "acceso fallido para probar IP y poda de actividad");
comprobar(bd.prepare(
  "SELECT COUNT(*) AS n FROM actividad WHERE identificador = 'actividad-vieja-prueba'").get().n === 0,
  "escribir actividad poda los eventos de más de 90 días");
r = await llamar("/api/admin/actividad?tipo=acceso_fallido&usuario=" +
  encodeURIComponent("temporal@ejemplo.es") + "&porPagina=100", "GET", undefined, tokenAdmin);
const eventoIp = r.datos.eventos.find(evento => evento.ip === "198.51.100.23");
comprobar(r.estado === 200 && Boolean(eventoIp) &&
  eventoIp.dispositivo === "Agente IP pruebas" && eventoIp.resultado === "fallido" &&
  eventoIp.objetivoCorreo === "temporal@ejemplo.es",
  "actividad guarda IP de conexión y dispositivo o agente recortados");

r = await llamar("/api/registro", "POST",
  { correo: "sincro@ejemplo.es", contrasena: "contrasena-sincro-larga", nombre: "Sincro" },
  undefined, base, { ip: "198.51.100.40" });
comprobar(r.estado === 201, "registro para probar actividad de sincronización");
const tokenSincro = r.datos.sesion.token;
secretosActividad.push("contrasena-sincro-larga", tokenSincro);
r = await llamar("/api/sincronizacion", "GET", undefined, tokenSincro);
comprobar(r.estado === 200, "primera sincronización del usuario nuevo");
r = await llamar("/api/sincronizacion", "GET", undefined, tokenSincro);
comprobar(r.estado === 200, "segunda sincronización seguida del usuario nuevo");
r = await llamar("/api/admin/actividad?tipo=sincronizacion&usuario=" +
  encodeURIComponent("sincro@ejemplo.es"), "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.total === 1 &&
  r.datos.eventos[0].detalle.metodo === "GET" &&
  typeof r.datos.eventos[0].detalle.canciones === "number" &&
  typeof r.datos.eventos[0].detalle.borradas === "number" &&
  typeof r.datos.eventos[0].detalle.estadisticas === "number" &&
  typeof r.datos.eventos[0].detalle.ajustes === "number",
  "sincronización se registra una vez por hora con conteos");
const solicitudesAntes = await totalActividad("recuperacion_solicitada");
r = await llamar("/api/recuperacion", "POST", { correo: "nadie-nuevo@ejemplo.es" },
  undefined, base, { ip: "198.51.100.41" });
comprobar(r.estado === 200 &&
  await totalActividad("recuperacion_solicitada") === solicitudesAntes,
  "recuperación de cuenta inexistente no deja actividad");
r = await llamar("/api/recuperacion", "POST", { correo: "sincro@ejemplo.es" },
  undefined, base, { ip: "198.51.100.42" });
comprobar(r.estado === 200 &&
  await totalActividad("recuperacion_solicitada") === solicitudesAntes + 1,
  "recuperación de cuenta existente sí deja actividad sin revelar nada fuera");
r = await llamar("/api/cuenta", "DELETE", { contrasena: "contrasena-sincro-larga" }, tokenSincro);
comprobar(r.estado === 200, "borrado de la propia cuenta para probar su actividad");
r = await llamar("/api/admin/actividad?usuario=" + encodeURIComponent("sincro@ejemplo.es") +
  "&porPagina=100", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 &&
  r.datos.eventos.some(evento => evento.tipo === "cuenta_borrada" &&
    evento.objetivoCorreo === "sincro@ejemplo.es") &&
  r.datos.eventos.some(evento => evento.tipo === "registro") &&
  bd.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE correo = 'sincro@ejemplo.es'").get().n === 0,
  "actividad con correo sobrevive al borrado de la cuenta");
r = await llamar("/api/admin/actividad?usuario=" + encodeURIComponent("victima@ejemplo.es") +
  "&porPagina=100", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 &&
  r.datos.eventos.some(evento => evento.tipo === "admin_borrar_usuario" &&
    evento.objetivoCorreo === "victima@ejemplo.es" && evento.actorCorreo === "admin@ejemplo.es"),
  "actividad del borrado admin sobrevive con actor y objetivo");

r = await llamar("/api/acceso", "POST",
  { correo: "enlace@ejemplo.es", contrasena: "contrasena-enlace-final" });
comprobar(r.estado === 200, "acceso para probar cierre de todas las sesiones");
const tokenEnlaceFinal = r.datos.sesion.token;
secretosActividad.push(tokenEnlaceFinal);
r = await llamar("/api/salir-todas", "POST", {}, tokenEnlaceFinal);
comprobar(r.estado === 200, "cierre de todas las sesiones");
r = await llamar("/api/perfil", "GET", undefined, tokenEnlaceFinal);
comprobar(r.estado === 401, "salir de todas revoca la sesión actual");
for (const tipoEvento of [
  "registro", "acceso_correcto", "acceso_fallido", "cierre_sesion",
  "cierre_todas_sesiones", "cambio_contrasena", "cambio_nombre",
  "recuperacion_completada", "admin_borrar_usuario"
]) {
  comprobar(await totalActividad(tipoEvento) >= 1, "evento registrado: " + tipoEvento);
}

const textoActividad = JSON.stringify(bd.prepare("SELECT * FROM actividad").all());
comprobar(secretosActividad.every(secreto => secreto && !textoActividad.includes(secreto)),
  "ninguna contraseña, temporal, enlace ni token de sesión aparece en actividad");
r = await llamar("/api/admin/actividad?porPagina=100", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 &&
  secretosActividad.every(secreto => !JSON.stringify(r.datos).includes(secreto)),
  "la respuesta de actividad tampoco contiene secretos");

bd.exec("DROP TABLE actividad");
bd.exec("ALTER TABLE usuarios DROP COLUMN bloqueado");
bd.exec("ALTER TABLE usuarios DROP COLUMN bloqueado_en");
bd.exec("ALTER TABLE usuarios DROP COLUMN motivo_bloqueo");
bd.exec("ALTER TABLE usuarios DROP COLUMN debe_cambiar_contrasena");
bd.exec("ALTER TABLE sesiones DROP COLUMN ip");
bd.exec("ALTER TABLE sesiones DROP COLUMN ultimo_uso_en");
const baseSinActividad = { prepare: preparar, batch: base.batch };
r = await llamar("/api/perfil", "GET", undefined, tokenAdmin, baseSinActividad);
comprobar(r.estado === 200 && r.datos.usuario.bloqueado === false &&
  r.datos.usuario.bloqueadoEn === null && r.datos.usuario.motivoBloqueo === "" &&
  r.datos.usuario.debeCambiarContrasena === false &&
  bd.prepare("SELECT COUNT(*) AS n FROM actividad").get().n === 0,
  "migración automática crea actividad y columnas nuevas en una ruta con base");
r = await llamar("/api/acceso", "POST",
  { correo: "admin@ejemplo.es", contrasena: "incorrecta-larga" },
  undefined, baseSinActividad, { ip: "198.51.100.50" });
comprobar(r.estado === 401 &&
  bd.prepare("SELECT COUNT(*) AS n FROM actividad WHERE tipo = 'acceso_fallido' AND ip = ?")
    .get("198.51.100.50").n === 1,
  "tras migrar, la actividad nueva registra con IP");
r = await llamar("/api/admin/resumen", "GET", undefined, tokenAdmin, baseSinActividad);
comprobar(r.estado === 200 && r.datos.serie.length === 14 &&
  r.datos.resumen.usuarios >= 15,
  "resumen admin funciona sobre la base recién migrada");


comprobar(_pruebas.partesMadrid(new Date("2026-12-28T17:30:00.000Z")).diaSemana === 0 &&
  _pruebas.partesMadrid(new Date("2026-12-28T17:30:00.000Z")).hora === 18 &&
  _pruebas.partesMadrid(new Date("2026-12-28T17:30:00.000Z")).fecha === "2026-12-28",
  "partes de fecha en hora de Madrid: lunes 18:30");

r = await llamar("/api/registro", "POST",
  { correo: "patron1@ejemplo.es", contrasena: "contrasena-patron-larga", nombre: "Patrón Uno" },
  undefined, base, { ip: "198.51.100.60" });
comprobar(r.estado === 201 && r.datos.usuario.apareceEnRanking === true,
  "registro para patrón y ranking, visible por defecto");
const tokenPatron1 = r.datos.sesion.token;
const idPatron1 = r.datos.usuario.identificador;
r = await llamar("/api/registro", "POST",
  { correo: "patron2@ejemplo.es", contrasena: "contrasena-patron-larga" },
  undefined, base, { ip: "198.51.100.61" });
comprobar(r.estado === 201, "registro sin nombre visible para el alias del ranking");
const tokenPatron2 = r.datos.sesion.token;
const idPatron2 = r.datos.usuario.identificador;

r = await llamar("/api/detecciones", "POST", { titulo: "Tema Api", artista: "Artista Api" });
comprobar(r.estado === 401, "invitado no envía detecciones");
r = await llamar("/api/detecciones", "POST",
  { titulo: "Tema Api", artista: "Artista Api", momento: new Date(Date.now() + 60 * 60000).toISOString() },
  tokenPatron1);
comprobar(r.estado === 400, "detección en el futuro rechazada");
r = await llamar("/api/detecciones", "POST",
  { titulo: "Tema Api", artista: "Artista Api", momento: new Date(Date.now() - 8 * diaMs).toISOString() },
  tokenPatron1);
comprobar(r.estado === 400, "detección de hace más de 7 días rechazada");
r = await llamar("/api/detecciones", "POST",
  { titulo: "x".repeat(301), artista: "Artista Api" }, tokenPatron1);
comprobar(r.estado === 400, "título de detección demasiado largo rechazado");
r = await llamar("/api/detecciones", "POST", { titulo: "Sin artista" }, tokenPatron1);
comprobar(r.estado === 400, "detección sin artista rechazada");

let contadorDeteccion = 0;
function insertarDeteccion(usuario, correo, titulo, artista, momento) {
  contadorDeteccion++;
  bd.prepare(
    "INSERT INTO detecciones (identificador, usuario, correo, titulo, artista, clave, " +
    "genero, album, sello, lanzamiento, detectado_en, creado_en) " +
    "VALUES (?, ?, ?, ?, ?, ?, '', '', '', '', ?, ?)"
  ).run(
    String(contadorDeteccion).padStart(32, "0"), usuario, correo, titulo, artista,
    _pruebas.normalizarClave(artista) + "\n" + _pruebas.normalizarClave(titulo),
    new Date(momento).toISOString(), new Date(momento).toISOString()
  );
}
const ahoraPatron = Date.now();
const horaMs = 60 * 60000;
for (let indice = 0; indice < 6; indice++) {
  insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Viejo", "Artista Viejo",
    ahoraPatron - 12 * diaMs + indice * 2 * horaMs);
}
for (let indice = 0; indice < 4; indice++) {
  insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Base", "Artista Base",
    ahoraPatron - 11 * diaMs + indice * 3 * horaMs);
}
for (let indice = 0; indice < 2; indice++) {
  insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Disparado", "Artista Disparado",
    ahoraPatron - 10 * diaMs + indice * 5 * horaMs);
}
for (let indice = 0; indice < 10; indice++) {
  insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Anterior " + indice,
    "Artista Anterior " + indice, ahoraPatron - 9 * diaMs + indice * horaMs);
}
for (let indice = 0; indice < 8; indice++) {
  insertarDeteccion(indice < 6 ? idPatron1 : idPatron2,
    indice < 6 ? "patron1@ejemplo.es" : "patron2@ejemplo.es",
    "Tema Disparado", "Artista Disparado", ahoraPatron - diaMs + indice * horaMs);
}
for (let indice = 0; indice < 3; indice++) {
  const basePareja = ahoraPatron - (2 + indice) * diaMs;
  insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Base", "Artista Base", basePareja);
  insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Nuevo", "Artista Nuevo",
    basePareja + 10 * 60000);
}
insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Base", "Artista Base",
  ahoraPatron - 5 * diaMs);
for (let indice = 0; indice < 5; indice++) {
  insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Extra " + indice,
    "Artista Extra " + indice, ahoraPatron - 6 * diaMs + indice * 2 * horaMs);
}

r = await llamar("/api/detecciones", "POST", {
  titulo: "Tema Api", artista: "Artista Api", genero: "Breakbeat",
  momento: new Date(ahoraPatron - 2 * 60000).toISOString()
}, tokenPatron1);
comprobar(r.estado === 201 && r.datos.guardada === true, "detección nueva guardada con 201");
r = await llamar("/api/detecciones", "POST", {
  titulo: "TÉMA API", artista: "artista api",
  momento: new Date(ahoraPatron - 60000).toISOString()
}, tokenPatron1);
comprobar(r.estado === 200 && r.datos.guardada === false && r.datos.duplicada === true &&
  bd.prepare("SELECT COUNT(*) AS n FROM detecciones WHERE usuario = ? AND clave = ?")
    .get(idPatron1, "artista api\ntema api").n === 1,
  "duplicada en 8 minutos con acentos y mayúsculas no se inserta");

r = await llamar("/api/admin/patron?usuario=todos&dias=30", "GET", undefined, tokenAdmin);
const patron = r.datos;
comprobar(r.estado === 200 && patron.periodo.dias === 30 &&
  patron.totales.detecciones === 43 && patron.totales.usuarios === 2 &&
  patron.totales.primera && patron.totales.ultima &&
  patron.usuariosDisponibles.some(usuario => usuario.esYo) &&
  patron.usuariosDisponibles.some(usuario =>
    usuario.identificador === idPatron1 && usuario.detecciones === 41),
  "patrón de 30 días con totales y usuarios disponibles");
comprobar(patron.topCanciones[0].titulo === "Tema Disparado" &&
  patron.topCanciones[0].veces === 10 && patron.topCanciones[0].usuarios === 2 &&
  patron.topCanciones[0].intervaloMedioMinutos > 0 &&
  patron.topCanciones[0].horasPunta.length >= 1 &&
  patron.topArtistas[0].artista === "Artista Disparado" &&
  patron.topArtistas[0].canciones === 1,
  "top de canciones y artistas del patrón con intervalo y horas punta");
comprobar(patron.mapaCalor.length === 7 &&
  patron.mapaCalor.every(filaDia => filaDia.horas.length === 24) &&
  patron.mapaCalor[0].dia === "lunes" &&
  patron.mapaCalor.reduce((suma, filaDia) =>
    suma + filaDia.horas.reduce((total, veces) => total + veces, 0), 0) === 43 &&
  patron.franjasFuertes.length >= 1 && patron.franjasFuertes[0].porcentaje > 0,
  "mapa de calor 7x24 y franjas fuertes del patrón");
comprobar(patron.juntas.some(par => par.primera.titulo === "Tema Base" &&
  par.segunda.titulo === "Tema Nuevo" && par.veces >= 3),
  "parejas de temas que suenan juntos en ventana de 15 minutos");
comprobar(patron.comparacion.actual7.detecciones === 21 &&
  patron.comparacion.anterior7.detecciones === 22 &&
  patron.comparacion.textoValoracion.includes("21") &&
  patron.comparacion.textoValoracion.includes("22") &&
  patron.comparacion.temasNuevos.some(tema => tema.titulo === "Tema Nuevo") &&
  patron.comparacion.temasDesaparecidos.some(tema => tema.titulo === "Tema Viejo") &&
  patron.comparacion.concentracionActual > patron.comparacion.concentracionAnterior &&
  patron.comparacion.variedad.actual < patron.comparacion.variedad.anterior,
  "comparación de 7 días con valoración, novedades, concentración y variedad");
comprobar(patron.avisos.some(aviso => /Tema disparado/.test(aviso.titulo)) &&
  patron.avisos.some(aviso => /Menos variedad/.test(aviso.titulo)) &&
  !patron.avisos.some(aviso => /Datos insuficientes/.test(aviso.titulo)),
  "avisos del patrón por tema disparado y caída de variedad");
r = await llamar("/api/admin/patron?usuario=yo&dias=7", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.totales.detecciones === 0 &&
  r.datos.topCanciones.length === 0 &&
  r.datos.avisos.some(aviso => /Datos insuficientes/.test(aviso.titulo)) &&
  /Todavía no hay detecciones/.test(r.datos.comparacion.textoValoracion),
  "patrón vacío honesto al filtrar solo por el administrador");
r = await llamar("/api/admin/patron?usuario=" + idPatron2 + "&dias=14",
  "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.totales.detecciones === 2 &&
  r.datos.filtro.identificador === idPatron2,
  "patrón filtrado por un usuario concreto");
r = await llamar("/api/admin/patron?dias=15", "GET", undefined, tokenAdmin);
comprobar(r.estado === 400, "periodo de patrón no permitido rechazado");
r = await llamar("/api/admin/patron?usuario=inventado", "GET", undefined, tokenAdmin);
comprobar(r.estado === 400, "filtro de usuario de patrón no válido rechazado");
r = await llamar("/api/admin/patron?usuario=" + "f".repeat(32), "GET", undefined, tokenAdmin);
comprobar(r.estado === 404, "usuario de patrón inexistente responde 404");
r = await llamar("/api/admin/patron", "GET", undefined, tokenPatron1);
comprobar(r.estado === 403, "usuario normal sin acceso al patrón de emisión");
r = await llamar("/api/admin/patron", "GET");
comprobar(r.estado === 401, "patrón sin sesión rechazado");

r = await llamar("/api/detecciones", "POST",
  { titulo: "Tema Api", artista: "Artista Api" }, tokenPatron2);
comprobar(r.estado === 201 && r.datos.guardada === true,
  "la misma canción detectada por otra cuenta no es duplicada");
insertarDeteccion(idPatron1, "patron1@ejemplo.es", "Tema Antiguo", "Artista Antiguo",
  ahoraPatron - 181 * diaMs);
r = await llamar("/api/detecciones", "POST",
  { titulo: "Tema Poda", artista: "Artista Poda" }, tokenPatron1);
comprobar(r.estado === 201 &&
  bd.prepare("SELECT COUNT(*) AS n FROM detecciones WHERE titulo = 'Tema Antiguo'").get().n === 0,
  "la escritura de detecciones poda lo de más de 180 días");
bd.prepare("UPDATE usuarios SET bloqueado = 1 WHERE identificador = ?").run(idPatron2);
r = await llamar("/api/detecciones", "POST",
  { titulo: "Tema Bloqueado", artista: "Artista Bloqueado" }, tokenPatron2);
comprobar(r.estado === 403 && r.datos.codigo === "cuenta_bloqueada",
  "cuenta bloqueada no envía detecciones");
bd.prepare("UPDATE usuarios SET bloqueado = 0 WHERE identificador = ?").run(idPatron2);
r = await llamar("/api/admin/usuarios", "POST",
  { correo: "pendiente-patron@ejemplo.es", nombre: "Pendiente Patrón", rol: "usuario", modo: "temporal" },
  tokenAdmin);
const contrasenaPendiente = r.datos.contrasenaTemporal;
r = await llamar("/api/acceso", "POST",
  { correo: "pendiente-patron@ejemplo.es", contrasena: contrasenaPendiente },
  undefined, base, { ip: "198.51.100.62" });
const tokenPendiente = r.datos.sesion.token;
r = await llamar("/api/detecciones", "POST",
  { titulo: "Tema Pendiente", artista: "Artista Pendiente" }, tokenPendiente);
comprobar(r.estado === 403 && r.datos.codigo === "cambio_contrasena_requerido",
  "cuenta que debe cambiar la contraseña no envía detecciones");

const hoyMadrid = _pruebas.partesMadrid(new Date()).fecha;
const haceDiezDias = new Date(Date.now() - 10 * diaMs).toISOString().slice(0, 10);
bd.prepare("INSERT INTO estadisticas (usuario, dia, segundos_escucha, identificaciones, aciertos) " +
  "VALUES (?, ?, 7200, 0, 0)").run(idPatron1, hoyMadrid);
bd.prepare("INSERT INTO estadisticas (usuario, dia, segundos_escucha, identificaciones, aciertos) " +
  "VALUES (?, ?, 36000, 0, 0)").run(idPatron1, haceDiezDias);
bd.prepare("INSERT INTO estadisticas (usuario, dia, segundos_escucha, identificaciones, aciertos) " +
  "VALUES (?, ?, 3600, 0, 0)").run(idPatron2, hoyMadrid);
for (let indice = 0; indice < 3; indice++) {
  bd.prepare(
    "INSERT INTO canciones (usuario, artista, titulo, artista_normalizado, titulo_normalizado, " +
    "me_gusta, primera_vez_en, ultima_vez_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)"
  ).run(idPatron1, "Artista Favorito", "Favorito " + indice, "artista favorito",
    "favorito " + indice, new Date().toISOString(), new Date().toISOString(), Date.now());
}
for (let indice = 0; indice < 5; indice++) {
  bd.prepare(
    "INSERT INTO canciones (usuario, artista, titulo, artista_normalizado, titulo_normalizado, " +
    "me_gusta, primera_vez_en, ultima_vez_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)"
  ).run(idPatron2, "Artista Favorito", "Favorito Viejo " + indice, "artista favorito",
    "favorito viejo " + indice, new Date().toISOString(), new Date().toISOString(),
    Date.now() - 10 * diaMs);
}
r = await llamar("/api/ranking?periodo=7dias", "GET");
const rankingSemana = r.datos;
comprobar(r.estado === 200 && rankingSemana.periodo === "7dias" &&
  rankingSemana.categorias.identificaciones.some(entrada =>
    entrada.nombre === "Patrón Uno" && entrada.valor >= 19) &&
  rankingSemana.categorias.cancionesDistintas.some(entrada =>
    entrada.nombre === "Patrón Uno") &&
  rankingSemana.categorias.horasEscuchadas.some(entrada =>
    entrada.nombre === "Patrón Uno" && entrada.valor === 7200) &&
  rankingSemana.categorias.horasEscuchadas.some(entrada =>
    entrada.nombre === "Oyente KEBRAO" && entrada.valor === 3600) &&
  rankingSemana.categorias.meGusta.some(entrada =>
    entrada.nombre === "Patrón Uno" && entrada.valor === 3) &&
  !rankingSemana.categorias.meGusta.some(entrada => entrada.nombre === "Oyente KEBRAO"),
  "ranking público de 7 días con alias neutro y sin sesión");
comprobar(!JSON.stringify(rankingSemana).includes("@ejemplo.es") &&
  !JSON.stringify(rankingSemana).includes(idPatron1) &&
  !JSON.stringify(rankingSemana).includes(idPatron2),
  "el ranking no expone correos ni identificadores");
r = await llamar("/api/ranking?periodo=total", "GET");
comprobar(r.estado === 200 &&
  r.datos.categorias.horasEscuchadas.some(entrada =>
    entrada.nombre === "Patrón Uno" && entrada.valor === 43200) &&
  r.datos.categorias.meGusta.some(entrada =>
    entrada.nombre === "Oyente KEBRAO" && entrada.valor === 5) &&
  r.datos.categorias.identificaciones.every(entrada => entrada.posicion >= 1),
  "ranking total suma el histórico de escucha y favoritos");
r = await llamar("/api/ranking?periodo=mes", "GET");
comprobar(r.estado === 400, "periodo de ranking no válido rechazado");
r = await llamar("/api/ranking/visibilidad", "PATCH", { visible: false });
comprobar(r.estado === 401, "salir del ranking exige sesión");
r = await llamar("/api/ranking/visibilidad", "PATCH", { visible: "no" }, tokenPatron1);
comprobar(r.estado === 400, "visibilidad de ranking no booleana rechazada");
r = await llamar("/api/ranking/visibilidad", "PATCH", { visible: false }, tokenPatron1);
comprobar(r.estado === 200 && r.datos.usuario.apareceEnRanking === false,
  "salir del ranking desde la cuenta");
r = await llamar("/api/ranking?periodo=total", "GET");
comprobar(!Object.values(r.datos.categorias).flat()
  .some(entrada => entrada.nombre === "Patrón Uno"),
  "quien sale del ranking desaparece de todas las categorías");
r = await llamar("/api/ranking/visibilidad", "PATCH", { visible: true }, tokenPatron1);
comprobar(r.estado === 200 && r.datos.usuario.apareceEnRanking === true &&
  bd.prepare("SELECT COUNT(*) AS n FROM actividad WHERE tipo = 'cambio_ranking'").get().n >= 2,
  "volver al ranking y dejar actividad del cambio");
r = await llamar("/api/ranking?periodo=total", "GET");
comprobar(Object.values(r.datos.categorias).flat()
  .some(entrada => entrada.nombre === "Patrón Uno"),
  "al volver al ranking se aparece de nuevo");

function jpegSintetico(ancho, alto, relleno = 0) {
  const bytes = [0xff, 0xd8];
  let restante = relleno;
  while (restante > 0) {
    const trozo = Math.min(restante, 60000);
    const longitud = trozo + 2;
    bytes.push(0xff, 0xfe, longitud >> 8, longitud & 255);
    for (let i = 0; i < trozo; i++) bytes.push(0x61);
    restante -= trozo;
  }
  bytes.push(0xff, 0xc0, 0, 17, 8, alto >> 8, alto & 255, ancho >> 8, ancho & 255,
    3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9);
  return "data:image/jpeg;base64," + Buffer.from(bytes).toString("base64");
}
const fotoJpeg = jpegSintetico(256, 256);
const fotoWebp = "data:image/webp;base64," + "UklGRvQGAABXRUJQVlA4IOgGAABwOwCdASoAAQABPmEwlkekIyIhI+gIgAwJZW78f4/n9wht5XM/98B2jf4BxgH6AfyDX//SQbxf77Z7/o3y//X/eq0c/xPwA8FcfP1/1Y/nHiJ7E5Tfqd7gPavgD2ZPBvwD+nfYBwAH8A/QD7AO5n///QB///T/6QD//+kBvGf9A9kD9gP0A/gHyAfqr///0A4wD+AfwD/////wgtgB6f/v/vs13/O/sP+YF//f7XcC/1gzTd7Mkc6hp7412/VdLLPKCGepIm//9RBFX//+FBVn//x/+E1Jj9mxiH++Plmv//////////eIXDNaemto68un///////////7xC4ZrT0tSyI//////////yIg60aEntkT+D58f/////////3iGJRk1Sh////0F////////+FzHkWGhqvk////vZ////4//C5jyLJBvJqv7X/+SmA1R/////9nOlJLtk4b7T//N/+rj//zCv4CW6WN632n//////4p+oioMzNOllZhU//7gafmNo68un/5qxwD8STIC4//////////+AP8eiJqTB7qvk//////A///4TYluUpuljet+/jf////6QEGf//+xel+6csy8b9//sN/R8n///7MrV1dnTq4VP///woKswPyP////7gAAP78LdSOxgrUSSAi61KwiXD/wWAgw2yZzv16v3ZQ9IGBawuG0LbC4gtg2hHC3QgjhDKlPL68pQl1+Vfvj6/7/PeD2rgi4clB0x0n4+NCKDc71Jdd2UPR6BG9Yt6WxfX8XR9l6cUlL+j1mOh14+6OYjeLQc3Q7kgGjNhw1Ftld+nuCd3ITFNfAM93vMYopkU4TJoqr8741zUh//HNIMGQOUQRIWkpK0I/p8g5iAgWIXGjLSBuMJ2kw/TQBEwXqL3hDA8Jf28HZqpUkcy657tbYwUA7y/IGcBTArZlymQJvpfgqjx7w4zuXNfZqWrSB0ctKurT06VPFyDVHsYqx8xMq1mQdB7FbvKMcWd3s953g7NVsmKL3hDA+tgQedGrgsjzn7GhxA3EKj7URA35/lhsLhqg1wgq7ExwCgTCiAXimcqEiLNFhLKAj0e1Xl+RA048bexIB/bbFh8JZPO3TtCsybzAaXd5fptUy7Nrz/JV01SNl856jatN4CxdYVkIgMVxAJGlTb//Ioaup/CJ/bIU2kTU0M0tVIKcB7iy1cSiFl8dapTOgbnoJncf5jchxYgECYsiloK7W2NYpu5aj3LLqH61aMVpUecLKOPX0hxsUndsZz0A08/uNTdugtVgJ0ZhqAxh2ZNX2vA4spzbfiZ7zvB2ar+8U8Ce1sR59IfpaueP1FEvBlWLEJGngZAO5Fr2lnd0I5l26sUGlt/VVDxAifvVnfekOOYBBya2mGi2VcbEodf3GPmh7yAK6oUbpf28HZqpH4qP0ptoU4yz4l4w9LomspH+awkDrCKbMDJziY/EFl/V5VU82gi6PCT8CUff7+SL5c2ENgvR+wJWzyVUXvCGCO/wlk87c6t7mPweRolKfKG/Tz7TWkc0WgwcPVl8/pdBGEJiXe2U4/n00i2mqbif1pXvVnGIfNxzTIDOZb1s2jFJELltX10cxG8b92g2ySRcEql2tWXvZrJ4u6r47NUx84Zswju4c2/Lw0eXgF3ySRawgBoVYAUhvoig+7RYs1Q2F29VRu2lfve8ySFE9g9dNJPjlZk3mA/3oSyedudr1Sn4c/9laEY1NySm7Lu8o79dBY8A3DCi3xZCVH9ZomWTZbkGF88zlDmfJ9k1Eul2eny0YcnMunUwJ94j5AFdUKN95WZN5gNL6Gp9+h72berV2GriaLVNA7L+WQGXWp4E0zF3n/LD3eFcaznBbkz0UNxSyjr95WEhuo+L0IHqJ+hIVbL6ErXJG2KlRdqfxFF7whgffwBh+jYe9msni6IwN6aF7VTAzF9f+FEhhPxKzU7UxWReKJZV4A3Y7fawSfAYX5Rl+6waoEdB3xKk4j5AFdUKN95WZN5gNMGH9LhOuCyCsSqdnxzPPnfOdASRIRCpJb3AMxNovMgO6BYDu1jwy9wWXbIMgwu4eg2+4MQ8nEVcJQcoFDoG56CZ3H/vB6qLtTdrpB5z+qfkoIamBi4Lyj4R5kPtKSKy3eWgrFjdvqzOpgAGqo2V/SiHvnWQQ+DfMvynjGVHAtEfAC+IYcdFQ/dz0EzuPG5TmXTEe9m17KbcrjABFi68UivKGAyIxfgS8NYi71cmLny8CEXJTSRzCEnBVGbGMN03LANwCbdHbIA/3c9BM7j69WW3YBa3jCSSlCZT8qRctTeCk22W+9gPjK1D2B60+K3bvSQlidl+VQZY58bmTFYdDdaHw0G+DhnrgAAA";
comprobar(_pruebas.validarFotoPerfil(fotoJpeg).ancho === 256 &&
  _pruebas.validarFotoPerfil(fotoWebp).tipo === "webp",
  "validación de foto acepta JPEG y WebP cuadrados de 256");
comprobar(Boolean(_pruebas.validarFotoPerfil(jpegSintetico(512, 256)).error) &&
  Boolean(_pruebas.validarFotoPerfil(jpegSintetico(32, 32)).error) &&
  Boolean(_pruebas.validarFotoPerfil(jpegSintetico(1024, 1024)).error),
  "foto no cuadrada o fuera de 64-512 rechazada");
comprobar(Boolean(_pruebas.validarFotoPerfil(
  "data:image/jpeg;base64," + Buffer.from("no es una imagen").toString("base64")).error) &&
  Boolean(_pruebas.validarFotoPerfil(
    fotoWebp.replace("image/webp", "image/jpeg")).error) &&
  Boolean(_pruebas.validarFotoPerfil("data:image/png;base64,iVBORw0KGgo=").error) &&
  Boolean(_pruebas.validarFotoPerfil("https://ejemplo.es/foto.jpg").error),
  "foto con cabecera falsa, tipo cambiado, PNG o URL rechazada");
comprobar(Boolean(_pruebas.validarFotoPerfil(jpegSintetico(256, 256, 95000)).error),
  "foto de más de 90 KB rechazada");

r = await llamar("/api/perfil/foto", "PUT", { foto: fotoJpeg });
comprobar(r.estado === 401, "subir foto exige sesión");
r = await llamar("/api/perfil/foto", "GET", undefined, tokenPatron1);
comprobar(r.estado === 405, "método no permitido para la foto de perfil");
r = await llamar("/api/perfil", "GET", undefined, tokenPatron1);
comprobar(r.estado === 200 && r.datos.usuario.foto === null &&
  r.datos.usuario.tieneFoto === false, "perfil sin foto devuelve foto nula");
r = await llamar("/api/perfil/foto", "PUT", { foto: "basura" }, tokenPatron1);
comprobar(r.estado === 400, "foto no válida rechazada por la API");
r = await llamar("/api/perfil/foto", "PUT", { foto: fotoJpeg }, tokenPatron1);
comprobar(r.estado === 200 && r.datos.usuario.foto === fotoJpeg &&
  r.datos.usuario.tieneFoto === true && Boolean(r.datos.usuario.fotoActualizadaEn),
  "subir foto la guarda y la devuelve en el perfil propio");
r = await llamar("/api/ranking?periodo=total", "GET");
comprobar(Object.values(r.datos.categorias).flat().some(entrada =>
  entrada.nombre === "Patrón Uno" && entrada.foto === fotoJpeg),
  "el ranking devuelve la foto de quien aparece en él");
r = await llamar("/api/admin/usuarios?busqueda=patron1", "GET", undefined, tokenAdmin);
comprobar(r.estado === 200 && r.datos.usuarios[0].foto === null &&
  r.datos.usuarios[0].tieneFoto === true,
  "la lista de gestión no arrastra la foto, solo si tiene");
comprobar(!JSON.stringify(bd.prepare(
  "SELECT detalle FROM actividad WHERE tipo = 'cambio_foto'").all()).includes("data:image"),
  "la actividad de foto no guarda la imagen");
r = await llamar("/api/ranking/visibilidad", "PATCH", { visible: false }, tokenPatron1);
comprobar(r.estado === 200 && r.datos.usuario.foto === fotoJpeg,
  "salir del ranking no borra la foto del perfil propio");
r = await llamar("/api/ranking?periodo=total", "GET");
comprobar(!JSON.stringify(r.datos).includes(fotoJpeg.slice(0, 80)),
  "fuera del ranking la foto no se expone");
r = await llamar("/api/ranking/visibilidad", "PATCH", { visible: true }, tokenPatron1);
comprobar(r.estado === 200, "volver al ranking con foto");
r = await llamar("/api/perfil/foto", "PUT", { foto: fotoWebp }, tokenPatron1);
comprobar(r.estado === 200 && r.datos.usuario.foto === fotoWebp,
  "cambiar la foto por una WebP");
r = await llamar("/api/perfil/foto", "DELETE", undefined, tokenPatron1);
comprobar(r.estado === 200 && r.datos.usuario.foto === null &&
  r.datos.usuario.tieneFoto === false && r.datos.usuario.fotoActualizadaEn === null,
  "quitar la foto vuelve a la inicial");
r = await llamar("/api/ranking?periodo=total", "GET");
comprobar(Object.values(r.datos.categorias).flat().filter(entrada =>
  entrada.nombre === "Patrón Uno").every(entrada => entrada.foto === null),
  "sin foto el ranking devuelve foto nula");
r = await llamar("/api/perfil/foto", "DELETE", undefined, tokenPatron1);
comprobar(r.estado === 200, "quitar la foto sin tenerla no falla");

r = await llamar("/api/cuenta", "DELETE",
  { contrasena: "contrasena-patron-larga" }, tokenPatron2);
comprobar(r.estado === 200 &&
  bd.prepare("SELECT COUNT(*) AS n FROM detecciones WHERE usuario = ?").get(idPatron2).n === 0,
  "borrar la cuenta borra también sus detecciones");

bd.exec("DROP TABLE detecciones");
bd.exec("ALTER TABLE usuarios DROP COLUMN aparece_en_ranking");
bd.exec("ALTER TABLE usuarios DROP COLUMN foto_perfil");
bd.exec("ALTER TABLE usuarios DROP COLUMN foto_actualizado_en");
const baseSinDetecciones = { prepare: preparar, batch: base.batch };
r = await llamar("/api/perfil", "GET", undefined, tokenAdmin, baseSinDetecciones);
comprobar(r.estado === 200 && r.datos.usuario.apareceEnRanking === true &&
  r.datos.usuario.foto === null &&
  bd.prepare("SELECT COUNT(*) AS n FROM detecciones").get().n === 0,
  "migración automática crea detecciones, ranking y columnas de foto");
r = await llamar("/api/ranking?periodo=total", "GET", undefined, undefined, baseSinDetecciones);
comprobar(r.estado === 200 && Array.isArray(r.datos.categorias.identificaciones),
  "ranking funciona sobre la base recién migrada");


console.log("Todas las pruebas locales han pasado.");
