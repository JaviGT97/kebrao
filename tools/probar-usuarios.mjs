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
  primeraPaginaActividad.datos.tipos.length === 20,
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

console.log("Todas las pruebas locales han pasado.");
