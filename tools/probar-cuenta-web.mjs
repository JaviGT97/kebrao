import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const logica = require("../assets/cuenta-web.js");
const logicaGestion = require("../assets/gestion-web.js");

const local = {
  canciones: [{
    artista: "Ed Solo", titulo: "When I Was a Yout", momento: 1000,
    actualizadoEn: 1000, favorito: false, veces: 2, caratula: "https://ejemplo.test/portada.jpg"
  }],
  borradas: [],
  estadisticas: [{ dia: "2026-12-30", segundosEscucha: 120, identificaciones: 2, aciertos: 2 }],
  ajustes: { ganancia_db: { valor: "9", actualizadoEn: 1000 } }
};
const remota = {
  canciones: [{
    artista: "Ed Solo", titulo: "When I Was a Yout", momento: 2000,
    actualizadoEn: 2000, favorito: true, veces: 3, genero: "Breakbeat"
  }, {
    artista: "Colombo", titulo: "Your Dream Will Go", momento: 3000,
    actualizadoEn: 3000, favorito: false, veces: 1
  }],
  borradas: [{ artista: "Colombo", titulo: "Your Dream Will Go", borradoEn: 4000 }],
  estadisticas: [{ dia: "2026-12-30", segundosEscucha: 90, identificaciones: 3, aciertos: 2 }],
  ajustes: {
    ganancia_db: { valor: "6", actualizadoEn: 500 },
    estadisticas_detalle: {
      valor: JSON.stringify({ inicio: 100, intentos: 4, correctas: 3 }),
      actualizadoEn: 2000
    }
  }
};

const fusionado = logica.fusionarEstados(local, remota);
assert.equal(fusionado.canciones.length, 1);
assert.equal(fusionado.canciones[0].favorito, true);
assert.equal(fusionado.canciones[0].veces, 3);
assert.equal(fusionado.canciones[0].genero, "Breakbeat");
assert.equal(fusionado.canciones[0].caratula, "https://ejemplo.test/portada.jpg");
assert.equal(fusionado.borradas.length, 1);
assert.equal(fusionado.ajustes.ganancia_db.valor, "9");

const empate = logica.fusionarEstados(
  { canciones: [{ artista: "A", titulo: "B", momento: 10, actualizadoEn: 10, favorito: true, veces: 1 }] },
  { canciones: [{ artista: "A", titulo: "B", momento: 10, actualizadoEn: 10, favorito: false, veces: 1 }] }
);
assert.equal(empate.canciones[0].favorito, true);

const resumen = logica.resumenEstadisticas(fusionado);
assert.equal(resumen.segundos, 120);
assert.equal(resumen.intentos, 4);
assert.equal(resumen.aciertos, 3);
assert.equal(resumen.porcentaje, 75);
assert.equal(resumen.artistas[0].artista, "Ed Solo");
assert.equal(logica.portadaSegura("javascript:alert(1)"), "");
assert.equal(logica.portadaSegura("https://ejemplo.test/a.jpg"), "https://ejemplo.test/a.jpg");
assert.equal(logica.normalizarClave("  Canción   KEBRAO "), "cancion kebrao");


const perfilAdmin = { identificador: "a".repeat(32), rol: "administrador" };
assert.equal(logica.esAdministrador(perfilAdmin), true);
assert.equal(logica.esAdministrador({ rol: "usuario" }), false);
assert.equal(logica.esAdministrador(null), false);
assert.equal(logica.puedeGestionarUsuario, undefined);
assert.equal(logicaGestion.esAdministrador(perfilAdmin), true);
assert.equal(logicaGestion.esAdministrador({ rol: "usuario" }), false);
assert.equal(logicaGestion.esAdministrador(null), false);
assert.equal(logicaGestion.puedeGestionar(perfilAdmin, { identificador: "b".repeat(32) }), true);
assert.equal(logicaGestion.puedeGestionar(perfilAdmin, { identificador: "a".repeat(32) }), false);
assert.equal(logicaGestion.puedeGestionar({ identificador: "a".repeat(32), rol: "usuario" },
  { identificador: "b".repeat(32) }), false);
assert.equal(logicaGestion.puedeGestionar(perfilAdmin, null), false);
assert.match(logicaGestion.fechaTexto("2026-12-30T10:00:00.000Z"), /30\/12\/2026/);
assert.equal(logicaGestion.fechaTexto("fecha-corrupta"), "");
assert.equal(logicaGestion.fechaTexto(null), "");
const usuariosGestion = [
  { identificador: "a".repeat(32), nombre: "Javier", correo: "javier@ejemplo.es",
    rol: "administrador", creadoEn: "2026-12-01T10:00:00.000Z", ultimoAccesoEn: null,
    contrasena: "no", huella: "no", token: "no" },
  { identificador: "b".repeat(32), nombre: "Lucía", correo: "lucia@ejemplo.es",
    rol: "usuario", creadoEn: null, ultimoAccesoEn: "2026-12-29T10:00:00.000Z" },
  { identificador: "", nombre: "Sin identificador", correo: "x@ejemplo.es", rol: "administrador" }
];
assert.deepEqual(logicaGestion.resumenUsuarios(usuariosGestion), { total: 2, administradores: 1 });
assert.equal(logicaGestion.filtrarUsuarios(usuariosGestion, "lucia", "todos")[0].correo,
  "lucia@ejemplo.es");
assert.equal(logicaGestion.filtrarUsuarios(usuariosGestion, "", "administrador").length, 1);
assert.equal(logicaGestion.filtrarUsuarios(usuariosGestion, "javier", "usuario").length, 0);
const usuarioLimpio = logicaGestion.limpiarUsuario(usuariosGestion[0]);
assert.deepEqual(Object.keys(usuarioLimpio).sort(),
  ["bloqueado", "bloqueadoEn", "canciones", "correo", "creadoEn", "debeCambiarContrasena",
    "esPrueba", "identificador", "meGusta", "motivoBloqueo", "nombre", "ocultarRanking", "rol",
    "sesionesActivas", "tieneFoto", "ultimaActividadEn", "ultimoAccesoEn"]);
assert.equal(usuarioLimpio.bloqueado, false);
assert.equal(logicaGestion.limpiarUsuario({ identificador: "c".repeat(32), correo: "c@ejemplo.es",
  bloqueado: true, motivoBloqueo: "Abuso", debeCambiarContrasena: true,
  sesionesActivas: 2, canciones: 7, meGusta: 3 }).motivoBloqueo, "Abuso");
assert.equal(logicaGestion.inicialAvatar("Lucía", "lucia@ejemplo.es"), "L");
assert.equal(logicaGestion.inicialAvatar("", "ana@ejemplo.es"), "A");
assert.equal(logicaGestion.inicialAvatar("", ""), "K");
assert.equal(logicaGestion.numeroTexto(12345), "12.345");
assert.match(logicaGestion.textoRelativo(Date.now() - 2 * 3600000), /hace 2 horas/);
const resumenAdmin = logicaGestion.limpiarResumen({ usuarios: 9, administradores: 1,
  bloqueados: "2", fallos24Horas: -3, sesionesActivas: 4.9 });
assert.deepEqual([resumenAdmin.usuarios, resumenAdmin.bloqueados,
  resumenAdmin.fallos24Horas, resumenAdmin.sesionesActivas], [9, 2, 0, 4]);
assert.equal(logicaGestion.tendenciaTexto(6, 0, "ayer"), "▲ 6 más que ayer (0)");
assert.equal(logicaGestion.tendenciaTexto(2, 5, "ayer"), "▼ 3 menos que ayer (5)");
assert.equal(logicaGestion.tendenciaTexto(4, 4, "ayer"), "Igual que ayer (4)");
assert.equal(logicaGestion.limpiarAlertas([
  { nivel: "aviso", titulo: "X", explicacion: "Y", seccion: "actividad", usuario: "zz" },
  { titulo: "" }, null])[0].seccion, "actividad");
assert.match(logicaGestion.lecturaResumen(
  { usuarios: 3, sesionesActivas: 12, fallos24Horas: 6 }, []), /3 cuentas · 12 sesiones/);
assert.match(logicaGestion.lecturaResumen(
  { usuarios: 3, sesionesActivas: 12, fallos24Horas: 6 },
  [{ nivel: "aviso", titulo: "X", seccion: "actividad" }]), /1 aviso/);
const serieAdmin = logicaGestion.limpiarSerie([
  { dia: "2026-12-30", altas: 2, accesos: 9, fallos: 1 },
  { dia: "2026-12-29", altas: 1, accesos: 4, fallos: 0 }, null, { altas: 5 }]);
assert.deepEqual(serieAdmin.map(punto => punto.dia), ["2026-12-29", "2026-12-30"]);
assert.equal(logicaGestion.maximoSerie(serieAdmin), 9);
assert.equal(logicaGestion.alturaBarra(9, 9), 100);
assert.equal(logicaGestion.alturaBarra(0, 9), 0);
assert.ok(logicaGestion.alturaBarra(1, 100) >= 4);
for (const [tipo, etiqueta] of [["registro", "Registro de cuenta"],
  ["acceso_correcto", "Acceso correcto"], ["acceso_fallido", "Acceso fallido"],
  ["acceso_bloqueado", "Acceso bloqueado"], ["cierre_sesion", "Cierre de sesión"],
  ["cierre_todas_sesiones", "Cierre de todas las sesiones"],
  ["cambio_contrasena", "Cambio de contraseña"], ["cambio_nombre", "Cambio de nombre"],
  ["sincronizacion", "Sincronización"],
  ["recuperacion_solicitada", "Recuperación solicitada"],
  ["recuperacion_completada", "Recuperación completada"],
  ["cuenta_borrada", "Cuenta borrada"]]) {
  assert.equal(logicaGestion.etiquetaEvento(tipo), etiqueta);
}
assert.match(logicaGestion.etiquetaEvento("admin_usuario_creado"), /^Admin: /);
assert.equal(logicaGestion.etiquetaEvento("admin_algo_nuevo"), "Admin: algo nuevo");
assert.equal(logicaGestion.tonoEvento("acceso_fallido", ""), "error");
assert.equal(logicaGestion.tonoEvento("admin_usuario_borrado", ""), "admin");
assert.equal(logicaGestion.tonoEvento("acceso_correcto", ""), "bien");
assert.equal(logicaGestion.detalleTexto({ rolNuevo: "administrador", sesiones: 3 }),
  "rol nuevo: administrador · sesiones: 3");
assert.equal(logicaGestion.detalleTexto(null), "");
const eventoLimpio = logicaGestion.limpiarEvento({ tipo: "acceso_fallido",
  actorCorreo: "a@ejemplo.es", ip: "1.2.3.4", detalle: { motivo: "clave" }, token: "no" });
assert.equal(eventoLimpio.token, undefined);
assert.equal(logicaGestion.limpiarSesion({ identificador: "s1", actual: true }).actual, true);
assert.equal(logicaGestion.limpiarSesion({ dispositivo: "Web" }), null);
assert.equal(logicaGestion.enlaceAbsoluto("/?recuperacion=abc",
  "https://kebrao-stream.pages.dev/gestion.html"),
  "https://kebrao-stream.pages.dev/?recuperacion=abc");
assert.equal(logicaGestion.enlaceAbsoluto("index.html?recuperacion=abc",
  "https://kebrao-stream.pages.dev/gestion.html"),
  "https://kebrao-stream.pages.dev/index.html?recuperacion=abc");
assert.equal(logicaGestion.enlaceAbsoluto("tok en",
  "https://kebrao-stream.pages.dev/gestion.html"),
  "https://kebrao-stream.pages.dev/index.html?recuperacion=tok+en");
assert.equal(logicaGestion.enlaceAbsoluto("https://ejemplo.es/x", "https://a.es/"),
  "https://ejemplo.es/x");
assert.deepEqual(logicaGestion.secretoDeRespuesta({ contrasenaTemporal: "clave-1" }, ""),
  { tipo: "temporal", valor: "clave-1", caducaEn: null });
assert.equal(logicaGestion.secretoDeRespuesta({}, ""), null);
assert.match(logicaGestion.validarCrearUsuario({ correo: "mal" }), /Revisa el correo/);
assert.equal(logicaGestion.validarCrearUsuario({ correo: "a@ejemplo.es", nombre: "Ana" }), "");
assert.equal(logicaGestion.parametrosUsuarios({ busqueda: "ana maría", rol: "usuario",
  estado: "bloqueados", orden: "correo", pagina: 2, porPagina: 50 }),
  "?busqueda=ana%20mar%C3%ADa&rol=usuario&estado=bloqueados&orden=correo&pagina=2&porPagina=50");
assert.equal(logicaGestion.parametrosUsuarios({ rol: "todos", estado: "todos" }),
  "?estado=todos&orden=recientes&pagina=1&porPagina=20");
assert.equal(logicaGestion.parametrosActividad({ tipo: "acceso_fallido",
  desde: "2026-12-01", hasta: "2026-12-30", pagina: 3 }),
  "?tipo=acceso_fallido&desde=2026-12-01&hasta=2026-12-30&pagina=3&porPagina=20");
assert.equal(logicaGestion.escaparCsv('a"b;c'), '"a""b;c"');
assert.equal(logicaGestion.escaparCsv("=SUMA(1)"), "\"'=SUMA(1)\"");
const csvPrueba = logicaGestion.csvActividad([{ creadoEn: "2026-12-30T10:00:00.000Z",
  tipo: "acceso_fallido", resultado: "rechazado", actorCorreo: "a@ejemplo.es",
  ip: "1.2.3.4", dispositivo: "Web", detalle: { motivo: 'dijo "no"; vale' } }]);
assert.ok(csvPrueba.startsWith("\uFEFF\"Fecha\";\"Tipo\""));
assert.ok(csvPrueba.includes('"Acceso fallido"'));
assert.ok(csvPrueba.includes('""no""'));
assert.ok(csvPrueba.endsWith("\r\n"));
assert.match(logicaGestion.paginacionTexto(2, 5, 87, "usuarios"), /Página 2 de 5/);

const tokenPrueba = "0123456789abcdef".repeat(4);
assert.equal(logica.tokenRecuperacionDesdeUrl("https://ejemplo.es/?recuperacion=" + tokenPrueba), tokenPrueba);
assert.equal(logica.tokenRecuperacionDesdeUrl("https://ejemplo.es/?recuperacion=corto"), "");
assert.equal(logica.tokenRecuperacionDesdeUrl("https://ejemplo.es/"), "");
assert.equal(logica.tokenRecuperacionDesdeUrl("no es una url"), "");
assert.match(logica.textoEstadoEnvioRecuperacion(false), /aún no está activado/);
assert.match(logica.textoEstadoEnvioRecuperacion(true), /caduca en 30 minutos/);
assert.match(logica.textoEstadoEnvioRecuperacion(null), /Comprobando/);

const pagina = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const guion = readFileSync(new URL("../assets/cuenta-web.js", import.meta.url), "utf8");
for (const id of ["recuperacionAbrir", "recuperacionPanel", "recuperacionCorreo", "recuperacionPedir",
  "recuperacionConfirmarPanel", "recuperacionContrasenaNueva", "recuperacionConfirmar",
  "privacidad"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #" + id + " en la página");
  assert.ok(guion.includes('$("' + id + '")') || id === "privacidad", "falta el enlace de #" + id);
}
assert.ok(pagina.includes("¿Olvidaste tu contraseña?"));
assert.ok(pagina.includes("garridoterronjavier@gmail.com"));
assert.match(pagina, /Sin venta ni seguimiento publicitario/);
assert.match(pagina, /Como invitado/);
assert.ok(guion.includes('"/recuperacion"') && guion.includes('"/recuperacion/confirmar"'));
assert.ok(!pagina.includes('id="panelAdmin"') && !pagina.includes('id="adminLista"'),
  "la web pública no lleva el panel de gestión");
assert.ok(!guion.includes("panelAdmin") && !guion.includes("adminLista") &&
  !guion.includes("/admin/usuarios"), "cuenta-web.js sin lógica ni endpoints de gestión");
assert.ok(!pagina.includes("enlaceGestion") && !pagina.includes("gestion.html") &&
  !pagina.includes("Abrir gestión"),
  "la web pública no enlaza a gestión, ni siquiera para administradores");
assert.ok(!guion.includes("enlaceGestion"), "cuenta-web.js sin enlace de gestión");

const paginaGestion = readFileSync(new URL("../gestion.html", import.meta.url), "utf8");
const guionGestion = readFileSync(new URL("../assets/gestion-web.js", import.meta.url), "utf8");
const estilosGestion = readFileSync(new URL("../assets/gestion-web.css", import.meta.url), "utf8");
const estilosCuenta = readFileSync(new URL("../assets/cuenta-web.css", import.meta.url), "utf8");
assert.ok(!estilosCuenta.includes(".admin-"), "cuenta-web.css sin estilos del panel retirado");
assert.match(paginaGestion, /name="robots" content="noindex, nofollow"/);
assert.ok(paginaGestion.includes('rel="manifest" href="gestion.webmanifest?v=20261231-gestion4"'));
assert.match(paginaGestion, /assets\/gestion-web\.css\?v=20261231-gestion4/);
assert.match(paginaGestion, /assets\/gestion-web\.js\?v=20261231-gestion4/);
assert.ok(paginaGestion.includes("Añadir a pantalla de inicio"));
for (const id of ["gestionAcceso", "gestionFormulario", "gestionCorreo", "gestionContrasena",
  "gestionEntrar", "gestionPanel", "gestionTotal", "gestionOyentes",
  "gestionLecturaResumen", "gestionAlertas", "gestionVerPatron",
  "gestionLimpiarSesiones", "gestionBuscar",
  "gestionFiltro", "gestionActualizar", "gestionSalir", "gestionLista", "gestionMensaje",
  "gestionPerfilNombre", "gestionPerfilCorreo", "gestionPerfilAvatar",
  "gestionSeccionResumen", "gestionSeccionPatron", "gestionSeccionUsuarios", "gestionSeccionActividad",
  "gestionPestanaPatron", "gestionPatronUsuario", "gestionPatronDias", "gestionPatronActualizar",
  "gestionPatronResumen", "gestionPatronVacio", "gestionPatronContenido", "gestionPatronValoracion",
  "gestionPatronComparacion", "gestionPatronAvisos", "gestionPatronCifras",
  "gestionPatronCanciones", "gestionPatronArtistas", "gestionPatronCalor",
  "gestionPatronFranjas", "gestionPatronJuntas", "gestionPatronNovedades",
  "gestionSesionesActivas", "gestionFallos24", "gestionEventos24",
  "gestionTotalNota", "gestionSesionesNota", "gestionFallosNota", "gestionEventosNota",
  "gestionPatronAccesoTexto", "gestionLimpiezaTexto", "gestionPruebaTexto",
  "gestionGrafica", "gestionGraficaTabla", "gestionEventosRecientes", "gestionVerActividad",
  "gestionEstado", "gestionOrden", "gestionPorPagina", "gestionVisibles",
  "gestionPaginaAnterior", "gestionPaginaSiguiente", "gestionPaginaInfo", "gestionCrearAbrir",
  "gestionActividadTipo", "gestionActividadBuscar", "gestionActividadUsuario",
  "gestionActividadDesde", "gestionActividadHasta", "gestionActividadPorPagina",
  "gestionActividadAplicar", "gestionActividadLimpiar", "gestionExportarCsv",
  "gestionActividadLista", "gestionActividadVisibles", "gestionActividadAnterior",
  "gestionActividadSiguiente", "gestionActividadPaginaInfo",
  "gestionCrearDialogo", "gestionCrearFormulario", "gestionCrearCorreo", "gestionCrearNombre",
  "gestionCrearRol", "gestionCrearEnviar", "gestionCrearCerrar", "gestionCrearResultado",
  "gestionCrearSecreto", "gestionCrearCopiar", "gestionCrearTerminar", "gestionCrearMensaje",
  "gestionFichaDialogo", "gestionFichaTitulo", "gestionFichaCerrar", "gestionFichaMensaje",
  "gestionFichaContenido", "gestionConfirmarDialogo", "gestionConfirmarTitulo",
  "gestionConfirmarTexto", "gestionConfirmarCampo", "gestionConfirmarCancelar",
  "gestionConfirmarAceptar", "gestionConfirmarError"]) {
  assert.ok(paginaGestion.includes('id="' + id + '"'), "falta #" + id + " en gestión");
  assert.ok(guionGestion.includes('"' + id + '"') ||
    ["gestionEntrar", "gestionCrearEnviar", "gestionPestanaPatron"].includes(id),
    "falta el enlace de #" + id + " en gestión");
}
for (const seccion of ["resumen", "patron", "usuarios", "actividad"]) {
  assert.ok(paginaGestion.includes('data-seccion="' + seccion + '"'),
    "falta la pestaña " + seccion);
}
assert.ok(paginaGestion.includes("Crear usuario") &&
  paginaGestion.includes("Exportar CSV") &&
  paginaGestion.includes("Se muestra una sola vez"));
for (const ruta of ['"/acceso"', '"/perfil"', '"/admin/resumen"', '"/admin/usuarios"',
  '"/admin/usuarios/"', '"/admin/actividad"', '"/admin/patron"',
  '"/admin/limpieza-sesiones"', '"/sesiones"', '"/salir"']) {
  assert.ok(guionGestion.includes(ruta), "falta la ruta " + ruta + " en gestión");
}
assert.ok(guionGestion.includes('dispositivo: "Gestión web"'),
  "el acceso de gestión se identifica como Gestión web");
for (const alcance of ['alcance: "una"', 'alcance: "cuenta"',
  'alcance: "todas_menos_actual"']) {
  assert.ok(guionGestion.includes(alcance),
    "gestión usa el alcance de sesiones " + alcance);
}
assert.ok(!guionGestion.includes('alcance: "todas"'),
  "gestión no usa el alcance de sesiones rechazado por la API");
assert.ok(guionGestion.includes("setTimeout(reiniciarUsuarios, 350)"),
  "buscador de usuarios con debounce");
assert.ok(!estilosGestion.includes("text-overflow:ellipsis"),
  "gestión sin truncados con puntos suspensivos");
assert.ok(estilosGestion.includes("@media(max-width:380px)") &&
  estilosGestion.includes("overflow-wrap:anywhere") &&
  estilosGestion.includes("prefers-reduced-motion") &&
  estilosGestion.includes(":focus-visible"));
assert.ok(guionGestion.includes("kebrao_gestion_token_sesion") &&
  guionGestion.includes("kebrao_gestion_perfil_sesion"));
assert.ok((guionGestion.match(/localStorage/g) || []).length === 2 &&
  guionGestion.includes("CLAVE_AVISOS_DESCARTADOS"),
  "en gestión localStorage solo guarda avisos descartados, nunca el token");
assert.ok(!guionGestion.includes("innerHTML"), "gestión pinta datos remotos con textContent");
assert.ok(guionGestion.includes("textContent"));
assert.ok(guionGestion.includes("no tiene rol de administrador"));
assert.ok(guionGestion.includes("sesión de gestión ha caducado"));
assert.ok(estilosGestion.includes("#070707") && estilosGestion.includes("#F4F1E8") &&
  estilosGestion.includes("#C8FF2E"));
const manifiestoGestion = JSON.parse(
  readFileSync(new URL("../gestion.webmanifest", import.meta.url), "utf8"));
assert.equal(manifiestoGestion.name, "KEBRAO Gestión");
assert.equal(manifiestoGestion.start_url, "gestion.html");
assert.equal(manifiestoGestion.scope, ".");
assert.equal(manifiestoGestion.theme_color, "#060605");
assert.equal(manifiestoGestion.background_color, "#060605");
assert.equal(manifiestoGestion.icons[0].src, "assets/icon.svg");
assert.ok(manifiestoGestion.icons.every((icono) => icono.src === "assets/icon.svg" &&
  icono.type === "image/svg+xml"), "manifiesto de gestión solo con el SVG publicado");
const manifiestoPublico = JSON.parse(
  readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
assert.ok(manifiestoPublico.icons.every((icono) => icono.src === "assets/icon.svg" &&
  icono.type === "image/svg+xml"), "manifiesto público solo con el SVG publicado");
assert.ok(!(pagina + paginaGestion).includes("assets/icono-"),
  "sin referencias a PNG de icono no publicados");
const widget = readFileSync(new URL(
  "../android/app/src/main/res/layout/widget_kebrao.xml", import.meta.url), "utf8");
assert.ok(widget.includes("@drawable/widget_fondo\"") &&
  !widget.includes("barras_rotas_widget"),
  "widget con el drawable vectorial publicado, sin PNG");
assert.ok(!new RegExp(["funk" + "tasty", "duck" + "dns"].join("|"), "i")
  .test(pagina + guion + paginaGestion + guionGestion + estilosGestion + estilosCuenta),
  "sin referencias prohibidas en la web");

assert.equal(logicaGestion.parametrosPatron({ usuario: "yo", dias: 14 }), "?usuario=yo&dias=14");
assert.equal(logicaGestion.parametrosPatron({ usuario: "inventado", dias: 15 }),
  "?usuario=todos&dias=30");
assert.equal(logicaGestion.parametrosPatron({ usuario: "a".repeat(32), dias: 90 }),
  "?usuario=" + "a".repeat(32) + "&dias=90");
const patronLimpio = logicaGestion.limpiarPatron({
  periodo: { dias: 14 },
  totales: { detecciones: 9, cancionesDistintas: 4, artistasDistintos: 3, usuarios: 2 },
  topCanciones: [{ titulo: "<b>Tema</b>", artista: "Artista", veces: 5, usuarios: 2,
    intervaloMedioMinutos: null, horasPunta: [{ hora: 18, veces: 3 }] }],
  mapaCalor: [{ dia: "lunes", horas: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7] }],
  comparacion: { actual7: { detecciones: 5 }, anterior7: { detecciones: 4 },
    textoValoracion: "Valoración", concentracionActual: 60.5, concentracionAnterior: null,
    variedad: { actual: 0.5, anterior: null } },
  avisos: [{ nivel: "aviso", titulo: "Aviso", explicacion: "Explicación" },
    { nivel: "raro", titulo: "Info", explicacion: "" }]
});
assert.equal(patronLimpio.periodo.dias, 14);
assert.equal(patronLimpio.totales.detecciones, 9);
assert.equal(patronLimpio.topCanciones[0].titulo, "<b>Tema</b>");
assert.equal(patronLimpio.topCanciones[0].intervaloMedioMinutos, null);
assert.equal(patronLimpio.mapaCalor.length, 7);
assert.equal(patronLimpio.mapaCalor[0].horas.length, 24);
assert.equal(patronLimpio.mapaCalor[0].horas[18], 7);
assert.equal(patronLimpio.comparacion.concentracionAnterior, null);
assert.equal(patronLimpio.avisos[1].nivel, "info");
assert.equal(logicaGestion.intensidadCalor(5, 10), 0.5);
assert.equal(logicaGestion.intensidadCalor(0, 10), 0);
assert.match(logicaGestion.textoIntervalo(45), /cada 45 minutos/);
assert.match(logicaGestion.textoIntervalo(125), /cada 2 horas y 5 min/);
assert.equal(logicaGestion.textoIntervalo(null), "sin intervalo todavía");
assert.equal(logicaGestion.textoHoraPatron(8), "08:00");
assert.ok(paginaGestion.includes("Patrón de emisión") &&
  paginaGestion.includes("Solo cuentan las identificaciones hechas con cuenta") &&
  paginaGestion.includes("Los datos empiezan con la app nueva") &&
  paginaGestion.includes("Mapa de calor"));
assert.ok(estilosGestion.includes(".gestion-patron-calor") &&
  estilosGestion.includes("repeat(4,minmax(0,1fr))"));

assert.equal(logica.parametrosRanking("total"), "?periodo=total");
assert.equal(logica.parametrosRanking("inventado"), "?periodo=7dias");
const rankingLimpio = logica.limpiarRanking({
  periodo: "total",
  categorias: {
    identificaciones: [{ nombre: "  Lucía  ", valor: 12, correo: "lucia@ejemplo.es" },
      { nombre: "", valor: 3 }, { nombre: "Cero", valor: 0 }],
    horasEscuchadas: [{ nombre: "Oyente KEBRAO", valor: 5400 }]
  }
});
assert.equal(rankingLimpio.categorias.identificaciones.length, 2);
assert.equal(rankingLimpio.categorias.identificaciones[0].nombre, "Lucía");
assert.equal(rankingLimpio.categorias.identificaciones[0].correo, undefined);
assert.equal(rankingLimpio.categorias.identificaciones[1].nombre, "Oyente KEBRAO");
assert.equal(rankingLimpio.categorias.meGusta.length, 0);
assert.equal(logica.formatoValorRanking("horasEscuchadas", 5400), "1 h 30 min");
assert.equal(logica.formatoValorRanking("horasEscuchadas", 2700), "45 min");
assert.equal(logica.formatoValorRanking("identificaciones", 1), "1 identificaciones");
assert.equal(logica.formatoValorRanking("cancionesDistintas", 64), "64 canciones");
assert.equal(logica.formatoValorRanking("meGusta", 37), "37 me gusta");
assert.ok(pagina.includes('id="vistaRanking"') && pagina.includes('id="rankingTitulo"'));
for (const id of ["rankingPeriodoSemana",
  "rankingPeriodoTotal", "rankingActualizar", "rankingMensaje", "rankingCategorias",
  "rankingVisible", "heroCancion", "heroCaratula", "heroEtiqueta", "heroTitulo",
  "heroArtista"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #\" + id + \" en la página");
  assert.ok(guion.includes('$("' + id + '")'), "falta el enlace de #\" + id + \"");
}
assert.ok(pagina.includes('data-navegacion="ranking"') &&
  pagina.includes('data-vista="ranking"') &&
  pagina.includes("Quién mantiene el ritmo, en cifras claras") &&
  pagina.includes("Aparecer en el ranking"));
assert.ok(guion.includes('"/ranking"') && guion.includes('"/ranking/visibilidad"') &&
  guion.includes("function pintarRanking") && guion.includes("function pintarHero"));
assert.ok(!pagina.includes('id="share"'), "sin botón de compartir en la cabecera");
assert.ok(!pagina.includes('class="logo"'), "sin logo gigante en el hero");
assert.ok(pagina.includes("Breakbeat 24/7") &&
  guion.includes("CANCIÓN IDENTIFICADA"));
assert.match(pagina, /Detecciones con cuenta/);
assert.match(pagina, /se conservan 180 días, solo pueden verlas los administradores/);
assert.match(pagina, /Como invitado no se envía ninguna detección/);
assert.match(pagina, /Ranking público/);
assert.match(pagina, /apagando «Aparecer en el ranking»/);
assert.match(pagina, /Como invitado no apareces ni se suben tus datos/);
assert.ok(estilosCuenta.includes(".ranking-podio") &&
  estilosCuenta.includes(".hero-caratula") &&
  estilosCuenta.includes(".ranking-interruptor"));

const resumenCorrupto = logica.resumenEstadisticas({
  canciones: [], borradas: [],
  estadisticas: [{ dia: "2026-12-30", segundosEscucha: 10, identificaciones: 2, aciertos: 9 }],
  ajustes: { estadisticas_detalle: { valor: JSON.stringify({ intentos: 3, correctas: 8 }), actualizadoEn: 1 } }
});
assert.equal(resumenCorrupto.porcentaje, 100);
assert.equal(logica.fechaTexto("fecha-corrupta"), "");
assert.equal(logica.fechaTexto(Number.NaN), "");
assert.equal(logica.fechaTexto(999999999999999999), "");
assert.equal(logica.fechaTexto(0), "");
assert.match(logica.fechaTexto("2026-12-30T10:00:00.000Z"), /30\/12/);
assert.match(logica.textoEstadoEnvioRecuperacion("desconocido"), /No hemos podido comprobar/);

const enviadoPrueba = {
  canciones: [{ artista: "A", titulo: "B", momento: 1000, actualizadoEn: 1000, favorito: false, veces: 1 }],
  borradas: [], estadisticas: [], ajustes: { ganancia_db: { valor: "9", actualizadoEn: 1000 } }
};
const actualPrueba = {
  canciones: [{ artista: "A", titulo: "B", momento: 1000, actualizadoEn: 5000, favorito: true, veces: 1 }],
  borradas: [{ artista: "C", titulo: "D", borradoEn: 5000 }],
  estadisticas: [], ajustes: { ganancia_db: { valor: "12", actualizadoEn: 5000 } }
};
const cambiosPrueba = logica.cambiosDuranteSincronizacion(enviadoPrueba, actualPrueba);
assert.equal(logica.hayCambiosSincronizacion(cambiosPrueba), true);
assert.equal(cambiosPrueba.canciones[0].favorito, true);
assert.equal(cambiosPrueba.borradas.length, 1);
assert.equal(cambiosPrueba.ajustes.ganancia_db.valor, "12");
assert.equal(logica.hayCambiosSincronizacion(
  logica.cambiosDuranteSincronizacion(enviadoPrueba, enviadoPrueba)), false);
const respuestaPrueba = logica.fusionarEstados(enviadoPrueba, cambiosPrueba);
assert.equal(respuestaPrueba.canciones[0].favorito, true);
assert.equal(respuestaPrueba.ajustes.ganancia_db.valor, "12");

assert.match(pagina, /assets\/cuenta-web\.css\?v=20261231-ritmo215/);
assert.match(pagina, /assets\/cuenta-web\.js\?v=20261231-ritmo215/);
assert.ok(guion.includes("accediendo"));
assert.ok(pagina.includes("Number.isInteger(oyentes)"));
assert.ok(pagina.includes("enteroSaneado"));
assert.ok(guion.includes('correoRecuperacionActivado = "desconocido"'));
assert.ok(!guion.includes("innerHTML"), "cuenta-web.js pinta datos con textContent");

assert.equal(logica.debeMostrarBienvenida({}), true);
assert.equal(logica.debeMostrarBienvenida({ sesion: true }), false);
assert.equal(logica.debeMostrarBienvenida({ invitado: true }), false);
assert.equal(logica.debeMostrarBienvenida({ recuperacion: true }), false);
assert.equal(logica.debeMostrarBienvenida({ destino: true }), false);
assert.equal(logica.debeMostrarBienvenida(null), true);
assert.equal(logica.correoValido("javier@ejemplo.es"), true);
assert.equal(logica.correoValido("javier@ejemplo"), false);
assert.equal(logica.correoValido("javier ejemplo.es"), false);
assert.match(logica.errorCorreo(""), /Escribe tu correo/);
assert.match(logica.errorCorreo("mal"), /Revisa el correo/);
assert.equal(logica.errorCorreo("javier@ejemplo.es"), "");
assert.match(logica.errorContrasena("", false), /Escribe tu contraseña/);
assert.match(logica.errorContrasena("corta", true), /mínimo de 10/);
assert.equal(logica.errorContrasena("corta", false), "");
assert.equal(logica.errorContrasena("una-clave-larga", true), "");
assert.match(logica.errorNombre("x".repeat(61)), /60 caracteres/);
assert.equal(logica.fortalezaContrasena("").nivel, 0);
assert.equal(logica.fortalezaContrasena("abcdefghij").nivel, 1);
assert.equal(logica.fortalezaContrasena("Breakbeat-2027-con-ritmo").nivel, 4);
assert.match(logica.fortalezaContrasena("Breakbeat-2027-con-ritmo").texto, /fuerte/);
const errorRegistro = logica.mensajeErrorAcceso(true, 409, "Ese correo ya tiene una cuenta. Inicia sesión.");
assert.match(errorRegistro, /No hemos podido crear la cuenta/);
assert.ok(!/ya tiene|existe/i.test(errorRegistro), "el registro no revela si el correo existe");
assert.equal(logica.mensajeErrorAcceso(false, 401, "lo que sea"),
  "Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.");
assert.match(logica.mensajeErrorAcceso(false, 429, ""), /Demasiados intentos/);
assert.match(logica.mensajeErrorAcceso(true, 503, "Las cuentas aún no están activadas."),
  /aún no están activadas/);
assert.ok(!guion.includes("ya tiene una cuenta"), "sin mensajes que revelen correos registrados");

for (const id of ["bienvenida", "bienvenidaTitulo", "bienvenidaIniciar", "bienvenidaCrear",
  "bienvenidaInvitado", "bienvenidaMensaje", "aplicacion", "accesoDialogo", "accesoCerrar",
  "accesoTitulo", "accesoTexto", "cuentaIniciar", "cuentaCrear", "cuentaFormulario",
  "cuentaNombreCampo", "cuentaNombre", "cuentaCorreo", "cuentaContrasena", "cuentaEnviar",
  "cuentaEnviarTexto", "cuentaFortaleza", "cuentaFortalezaMedidor", "cuentaInvitadoBoton",
  "accesoMensaje", "cuentaSinSesionIniciar", "cuentaSinSesionCrear", "cuentaSinSesionInvitado",
  "cuentaInvitadoAcceder", "cuentaInvitadoCrear", "cuentaCambiarCuenta", "cuentaSalir",
  "cuentaCorreoError", "cuentaContrasenaError", "cuentaNombreError", "recuperacionCorreoError",
  "cuentaContrasenaActualError", "cuentaContrasenaNuevaError", "cuentaContrasenaBorrarError",
  "recuperacionContrasenaNuevaError", "recuperacionContrasenaRepetidaError"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #" + id + " en la bienvenida o el acceso");
}
for (const id of ["bienvenidaIniciar", "bienvenidaCrear", "bienvenidaInvitado", "accesoDialogo",
  "accesoCerrar", "cuentaIniciar", "cuentaCrear", "cuentaFormulario", "cuentaEnviar",
  "cuentaInvitadoBoton", "cuentaSinSesionIniciar", "cuentaSinSesionCrear",
  "cuentaSinSesionInvitado", "cuentaInvitadoAcceder", "cuentaInvitadoCrear",
  "cuentaCambiarCuenta", "cuentaSalir"]) {
  assert.ok(guion.includes('$("' + id + '")'), "falta el enlace de #" + id);
}
assert.match(pagina, /El breakbeat no para\. <span>Tú tampoco\.<\/span>/);
assert.ok(pagina.includes("KEBRAO 2.0.15"));
assert.ok(pagina.includes("an.fftSize = 1024"));
assert.ok(pagina.includes("an.smoothingTimeConstant = .12"));
assert.ok(pagina.includes("src.connect(an)"));
assert.ok(pagina.includes("an.connect(silencio)"));
assert.ok(pagina.includes("getFloatFrequencyData(datosVisual)"));
assert.ok(pagina.includes("Math.pow(normalizado, 1.35)"));
assert.ok(pagina.includes("objetivo > nivelesVisual[indice] ? .014 : .16"));
assert.ok(!pagina.includes("getByteFrequencyData"));
assert.ok(!pagina.includes("const onda = .5 + .5 * Math.sin(momento"));
assert.match(pagina, /id="bienvenidaIniciar"[^>]*>Iniciar sesión</);
assert.match(pagina, /id="bienvenidaCrear"[^>]*>Crear cuenta</);
assert.match(pagina, /id="bienvenidaInvitado"[^>]*>[\s\S]*?Entrar como invitado</);
assert.match(pagina, /id="cuentaIniciar" type="button" role="tab" aria-selected="true"/);
assert.match(pagina, /id="cuentaCrear" type="button" role="tab" aria-selected="false"/);
assert.match(pagina, /id="cuentaEnviar" type="submit"/);
assert.match(pagina, /id="cuentaFormulario" novalidate/);
assert.match(pagina, /id="recuperacionFormulario" novalidate/);
assert.match(pagina, /id="cuentaCambiarFormulario" novalidate/);
assert.match(pagina, /id="cuentaBorrarFormulario" novalidate/);
assert.match(pagina, /id="recuperacionConfirmarFormulario" novalidate/);
assert.ok((pagina.match(/data-ver-clave=/g) || []).length >= 6,
  "mostrar y ocultar contraseña en todos los campos de clave");
assert.match(pagina, /aria-label="Mostrar la contraseña"/);
assert.match(pagina, /role="meter" aria-label="Fortaleza de la contraseña"/);
assert.match(pagina, /autocomplete="email" inputmode="email" autocapitalize="none"/);
assert.ok(pagina.includes('sessionStorage.getItem("kebrao_token_sesion")'));
assert.ok(pagina.includes('localStorage.getItem("kebrao_cuenta_invitado")'));
assert.ok(pagina.includes('classList.add("mostrar-bienvenida")'));
assert.ok(pagina.includes('document.querySelector("dialog[open]")'),
  "el espacio no arranca la radio con la bienvenida o el acceso abiertos");
assert.ok(guion.includes('$("aplicacion").inert = true'));
assert.ok(guion.includes("function mostrarBienvenida"));
assert.ok(guion.includes("function ocultarBienvenida"));
assert.ok(guion.includes("function entrarComoInvitado"));
assert.ok(guion.includes('localStorage.setItem(CLAVE_INVITADO, "1")'));
assert.ok(guion.includes('abrirAcceso("iniciar", "cambiar", evento.currentTarget)'));
assert.ok(guion.includes('abrirAcceso("iniciar", "invitado", evento.currentTarget)'));
assert.ok(guion.includes('acceder(modoAcceso === "crear")'));
assert.ok(!guion.includes("evento.submitter"));
assert.ok(guion.includes("validarFormularioAcceso"));
assert.ok(guion.includes("enlazarValidacionEnVivo"));
assert.ok(guion.includes("bloquearAcceso(true)"));
assert.ok(guion.includes('classList.add("cargando")'));
assert.ok(guion.includes("ArrowRight") && guion.includes("ArrowLeft"));
assert.ok(guion.includes('setAttribute("aria-invalid", "true")'));
assert.ok(estilosCuenta.includes("#060605") && estilosCuenta.includes("#F4F1E8") &&
  estilosCuenta.includes("#C8FF2E"), "sistema de diseño KEBRAO en cuenta-web.css");
assert.ok(estilosCuenta.includes(".bienvenida") && estilosCuenta.includes(".acceso-dialogo"));
assert.ok(estilosCuenta.includes(".mostrar-bienvenida .bienvenida"));
assert.ok((estilosCuenta.match(/text-overflow:ellipsis/g) || []).length <= 1,
  "elipsis solo en el mini reproductor, como en la app");
assert.ok(estilosCuenta.includes("@media(max-width:380px)"));
assert.ok(estilosCuenta.includes(":focus-visible"));
assert.ok(estilosCuenta.includes("prefers-reduced-motion"));
assert.ok(estilosCuenta.includes("overflow-wrap:anywhere"));


assert.equal(logica.inicialPerfil("Javier Garrido", "javier@ejemplo.es"), "J");
assert.equal(logica.inicialPerfil("", "lucia@ejemplo.es"), "L");
assert.equal(logica.inicialPerfil("  ñandú", ""), "Ñ");
assert.equal(logica.inicialPerfil("", ""), "K");
const estadoRacha = {
  canciones: [], borradas: [], ajustes: {},
  estadisticas: [
    { dia: "2026-12-27", segundosEscucha: 60, identificaciones: 0, aciertos: 0 },
    { dia: "2026-12-28", segundosEscucha: 60, identificaciones: 0, aciertos: 0 },
    { dia: "2026-12-29", segundosEscucha: 0, identificaciones: 0, aciertos: 0 },
    { dia: "2026-12-30", segundosEscucha: 60, identificaciones: 0, aciertos: 0 }
  ]
};
assert.equal(logica.rachaEscucha(estadoRacha, "2026-12-30"), 1);
assert.equal(logica.rachaEscucha(estadoRacha, "2026-12-31"), 1);
assert.equal(logica.rachaEscucha(estadoRacha, "2027-01-02"), 0);
assert.equal(logica.rachaEscucha({
  estadisticas: [
    { dia: "2026-12-29", segundosEscucha: 10 },
    { dia: "2026-12-30", segundosEscucha: 10 }
  ]
}, "2026-12-30"), 2);
assert.equal(logica.rachaEscucha(null, "2026-12-30"), 0);

const cancionesBusqueda = [
  { artista: "Ed Solo", titulo: "When I Was a Yout", momento: 1000, actualizadoEn: 1000, favorito: true, veces: 5, album: "Breakbeat Kaos", genero: "Breakbeat" },
  { artista: "Colombo", titulo: "Your Dream Will Go", momento: 3000, actualizadoEn: 3000, favorito: false, veces: 2, genero: "Breakbeat" },
  { artista: "Álvaro", titulo: "Canción del sur", momento: 2000, actualizadoEn: 2000, favorito: false, veces: 9 }
];
assert.equal(logica.buscarCanciones(cancionesBusqueda, "", "todos", "recientes")[0].artista, "Colombo");
assert.equal(logica.buscarCanciones(cancionesBusqueda, "", "todos", "repetidas")[0].artista, "Álvaro");
assert.equal(logica.buscarCanciones(cancionesBusqueda, "", "todos", "alfabetico")[0].artista, "Álvaro");
assert.deepEqual(logica.buscarCanciones(cancionesBusqueda, "cancion", "todos", "recientes")
  .map(cancion => cancion.artista), ["Álvaro"]);
assert.deepEqual(logica.buscarCanciones(cancionesBusqueda, "kaos", "megusta", "recientes")
  .map(cancion => cancion.titulo), ["When I Was a Yout"]);
assert.equal(logica.buscarCanciones(cancionesBusqueda, "", "historial", "recientes").length, 2);
assert.equal(logica.buscarCanciones(cancionesBusqueda, "nada de esto", "todos", "recientes").length, 0);
assert.equal(logica.buscarCanciones(null, "", "todos", "recientes").length, 0);

const inicioPrueba = logica.cancionesInicio(cancionesBusqueda, 2);
assert.equal(inicioPrueba.total, 3);
assert.equal(inicioPrueba.totalFavoritos, 1);
assert.equal(inicioPrueba.totalHistorial, 2);
assert.equal(inicioPrueba.favoritos[0].artista, "Ed Solo");
assert.deepEqual(inicioPrueba.recientes.map(cancion => cancion.artista), ["Colombo", "Álvaro"]);
assert.equal(logica.cancionesInicio([], 4).total, 0);

for (const id of ["navegacionPrincipal", "vistaInicio", "inicioTitulo", "inicioFavoritosLista",
  "inicioRecientesLista", "inicioVerFavoritos", "inicioVerRecientes", "accesoAudioResumen",
  "accesoApagadoEstado", "accesoEstadisticasResumen", "vistaBiblioteca", "bibliotecaTitulo",
  "bibliotecaBuscar", "buscarResumen", "bibliotecaLista", "cuentaAjustes",
  "rankingAjusteSesion", "rankingAjusteSinSesion", "ajustesSeguridad", "cuentaSalir",
  "vistaCuenta", "perfilAvatar", "perfilRacha", "perfilEscucha", "perfilDias", "perfilMeGusta",
  "perfilNombreFormulario", "perfilNombre", "perfilNombreGuardar", "perfilNombreError",
  "invitadoRacha", "invitadoEscucha", "invitadoCanciones",
  "invitadoMeGusta", "vistaAudio", "audioTitulo", "vistaApagado", "apagadoTitulo",
  "vistaEstadisticas", "estadisticasTitulo", "vistaPrivacidad", "privacidadTitulo",
  "miniReproductor", "miniIrInicio", "miniPlay", "miniIco", "miniEstado", "miniApagado",
  "avisoGlobal"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #" + id + " en la fase 2 web");
}
for (const vista of ["inicio", "biblioteca", "cuenta", "audio", "apagado",
  "estadisticas", "privacidad"]) {
  assert.ok(pagina.includes('data-vista="' + vista + '"'), "falta la vista " + vista);
}
for (const enlace of ["inicio", "biblioteca", "ranking", "cuenta"]) {
  assert.ok(pagina.includes('href="#' + enlace + '" data-navegacion="' + enlace + '"'),
    "falta el enlace de navegación " + enlace);
}
assert.match(pagina, />Inicio</);
assert.match(pagina, />Biblioteca</);
assert.match(pagina, />Ranking</);
assert.match(pagina, />Cuenta</);
assert.ok(!pagina.includes('data-navegacion="buscar"') &&
  !pagina.includes('data-vista="buscar"') && !pagina.includes('id="vistaBuscar"'),
  "Buscar ya no es una vista ni un destino de navegación");
assert.ok(pagina.includes("La identificación de canciones la hace la app."),
  "Biblioteca no finge identificación en la web");
assert.ok(pagina.includes('data-buscar-filtro="todos"') &&
  pagina.includes('data-buscar-filtro="historial"') &&
  pagina.includes('data-buscar-filtro="megusta"') &&
  pagina.includes('data-buscar-orden="recientes"') &&
  pagina.includes('data-buscar-orden="repetidas"') &&
  pagina.includes('data-buscar-orden="alfabetico"'),
  "buscador, filtros y orden viven en Biblioteca");
assert.ok(guion.includes('nombre === "buscar"') &&
  guion.includes('buscarFiltro = "todos"'),
  "la ruta antigua #buscar redirige a Biblioteca con Todo");
assert.ok(!pagina.includes("inicio-acceso") &&
  pagina.indexOf('id="accesoAudioResumen"') > pagina.indexOf('id="cuentaAjustes"') &&
  pagina.indexOf('id="accesoApagadoEstado"') > pagina.indexOf('id="cuentaAjustes"') &&
  pagina.indexOf('id="accesoEstadisticasResumen"') > pagina.indexOf('id="cuentaAjustes"'),
  "audio, apagado y estadísticas se abren desde Cuenta, en Ajustes");
assert.ok(pagina.includes('<details class="ajustes" id="cuentaAjustes">') &&
  pagina.includes("<strong>Ajustes</strong>"), "apartado Ajustes colapsable y accesible");
for (const idAjustes of ["rankingVisible", "avisoFavoritoInterruptor", "copiaExportar"]) {
  assert.ok(pagina.indexOf('id="' + idAjustes + '"') > pagina.indexOf('id="cuentaAjustes"'),
    "#" + idAjustes + " dentro de Ajustes");
}
assert.ok(pagina.indexOf('data-ir-vista="privacidad"') > pagina.indexOf('id="cuentaAjustes"'),
  "privacidad dentro de Ajustes");
assert.ok(pagina.indexOf('id="cuentaSalir"') < pagina.indexOf('id="cuentaAjustes"') &&
  pagina.indexOf('id="perfilFotoElegir"') < pagina.indexOf('id="cuentaAjustes"'),
  "perfil, foto y cerrar sesión quedan a la vista, fuera de Ajustes");
assert.ok(guion.includes('$("cuentaAjustes").open = true'),
  "el cambio obligatorio de contraseña abre Ajustes");
assert.ok((pagina.match(/data-volver/g) || []).length >= 4,
  "vuelta clara en Audio, Apagado, Estadísticas y Privacidad");
assert.ok(pagina.includes("Ecualizador y audio") && pagina.includes("Apagado automático"));
assert.ok(pagina.includes("Favoritos") && pagina.includes("Recientes"));
assert.ok(pagina.includes("Invitado local") && pagina.includes("Solo en este navegador"));
assert.ok(guion.includes("function mostrarVista") && guion.includes("function irVista"));
assert.ok(guion.includes('addEventListener("hashchange"'));
assert.ok(guion.includes("ultimaVistaPrincipal"));
assert.ok(guion.includes('peticion("/perfil", {') && guion.includes('metodo: "PATCH"'),
  "el nombre visible se guarda con PATCH /perfil");
assert.ok(guion.includes("function pintarInicio") && guion.includes("function pintarBiblioteca") &&
  !guion.includes("function pintarBuscar"));
assert.ok(guion.includes("function crearFilaCancion"));
assert.ok(guion.includes("logica.cancionesInicio(estado.canciones, 3)"),
  "Inicio usa datos reales de la biblioteca");
assert.ok(guion.includes("logica.buscarCanciones("));
assert.ok(guion.includes("logica.rachaEscucha(estado)"));
assert.ok(guion.includes("logica.inicialPerfil(perfil.nombre, perfil.correo)"));
assert.ok(guion.includes('$("miniReproductor").classList.toggle("hidden", !miniVisible)'));
assert.ok(pagina.includes('$("miniPlay").addEventListener("click", () => $("play").click())'),
  "el mini reproductor usa el mismo reproductor");
assert.ok(pagina.includes('$("miniEstado").textContent = txt'));
assert.ok(pagina.includes("function pintarApagado"));
assert.ok(estilosCuenta.includes(".navegacion-principal") &&
  estilosCuenta.includes(".mini-reproductor") && estilosCuenta.includes(".perfil-avatar") &&
  estilosCuenta.includes(".ajustes-resumen") && estilosCuenta.includes(".ajustes[open]") &&
  estilosCuenta.includes(".biblioteca-filtros"));
assert.match(estilosCuenta, /@media\(max-width:879px\)[\s\S]*?\.navegacion-principal\{[^}]*position:fixed/,
  "barra inferior fija en móvil");
assert.ok(estilosCuenta.includes("body.con-mini"), "hueco para el mini reproductor");
assert.ok(estilosCuenta.includes("@media(max-width:380px)"), "sin truncados en pantallas estrechas");

const destacada = logica.cancionDestacada([
  { artista: "Ed Solo", titulo: "When I Was a Yout", momento: 1000, veces: 2 },
  { artista: "Colombo", titulo: "Your Dream Will Go", momento: 3000, veces: 1 },
  { artista: "", titulo: "", momento: 9000, veces: 1 }
]);
assert.equal(destacada.titulo, "Your Dream Will Go");
assert.equal(logica.cancionDestacada([]), null);
assert.equal(logica.cancionDestacada(null), null);
assert.ok(pagina.includes('data-vista="cancion"'), "vista de canción");
assert.ok(pagina.includes('id="miniTitulo"'), "mini reproductor con la canción");
assert.ok(guion.includes("function pintarCancion") && guion.includes("function abrirCancion"));
assert.ok(estilosCuenta.includes(".vista-entrando"), "transición entre vistas");
assert.ok(estilosCuenta.includes("prefers-reduced-motion"), "movimiento reducido");

assert.equal(logica.estadoCuenta(null), "sinSesion");
assert.equal(logica.estadoCuenta({ bloqueado: true, debeCambiarContrasena: true }), "bloqueada");
assert.equal(logica.estadoCuenta({ bloqueado: false, debeCambiarContrasena: true }), "debeCambiar");
assert.equal(logica.estadoCuenta({ bloqueado: false, debeCambiarContrasena: false }), "normal");
assert.equal(logica.esCuentaBloqueada({ codigoApi: "cuenta_bloqueada" }), true);
assert.equal(logica.esCuentaBloqueada({ codigoApi: "cambio_contrasena_requerido" }), false);
assert.equal(logica.requiereCambioContrasena({ codigoApi: "cambio_contrasena_requerido" }), true);
assert.equal(
  logica.mensajeErrorAcceso(false, 403, "otro", "cuenta_bloqueada"),
  "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO.");
assert.match(logica.MENSAJE_CAMBIO_OBLIGATORIO, /biblioteca de este navegador no se pierde/);
for (const id of ["cuentaCambioObligatorio", "cuentaCambioObligatorioIr"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #" + id + " en cambio obligatorio");
  assert.ok(guion.includes('$("' + id + '")'), "falta el enlace de #" + id);
}
assert.ok(pagina.includes("Cambia tu contraseña para seguir"));
assert.ok(guion.includes('fallo.codigoApi = String(datos.codigo || "")'));
assert.ok(guion.includes("function manejarFalloCuenta"));
assert.ok(guion.includes("function mostrarCambioObligatorio"));
assert.ok(guion.includes("function debeCambiarContrasena()"));
assert.ok(guion.includes("perfil.debeCambiarContrasena = false"));
assert.match(pagina, /registro de actividad con tu dirección IP, el dispositivo/);
assert.match(pagina, /eventos de tu cuenta y de administración/);
assert.match(pagina, /se borra solo a los 90 días y solo pueden verlo los administradores/);
assert.match(pagina, /nunca se guardan contraseñas, tokens ni huellas/);
assert.ok(estilosCuenta.includes(".cuenta-cambio-obligatorio"));

const ahoraAviso = Date.UTC(2026, 11, 31, 12, 0, 0);
const estadoPrevioAviso = {
  canciones: [
    { artista: "Colombo", titulo: "Your Dream Will Go", momento: ahoraAviso - 86400000,
      actualizadoEn: ahoraAviso - 86400000, favorito: true, veces: 2 },
    { artista: "Ed Solo", titulo: "When I Was a Yout", momento: ahoraAviso - 86400000,
      actualizadoEn: ahoraAviso - 86400000, favorito: false, veces: 1 }
  ],
  borradas: [], estadisticas: [], ajustes: {}
};
const estadoNuevoAviso = {
  canciones: [
    { artista: "Colombo", titulo: "Your Dream Will Go", momento: ahoraAviso - 120000,
      actualizadoEn: ahoraAviso - 120000, favorito: true, veces: 3 },
    { artista: "Ed Solo", titulo: "When I Was a Yout", momento: ahoraAviso - 60000,
      actualizadoEn: ahoraAviso - 60000, favorito: false, veces: 2 }
  ],
  borradas: [], estadisticas: [], ajustes: {}
};
const avisos = logica.favoritosParaAvisar(
  estadoPrevioAviso, estadoNuevoAviso, ahoraAviso, {});
assert.equal(avisos.length, 1, "solo avisa del favorito ya guardado y actualizado");
assert.equal(avisos[0].titulo, "Your Dream Will Go");
assert.equal(logica.favoritosParaAvisar(
  estadoPrevioAviso, estadoPrevioAviso, ahoraAviso, {}).length, 0,
  "sin actualización reciente no hay aviso");
const meGustaManual = {
  canciones: [
    { artista: "Colombo", titulo: "Your Dream Will Go", momento: ahoraAviso - 86400000,
      actualizadoEn: ahoraAviso, favorito: true, veces: 2 },
    { artista: "Ed Solo", titulo: "When I Was a Yout", momento: ahoraAviso - 60000,
      actualizadoEn: ahoraAviso, favorito: true, veces: 2 }
  ],
  borradas: [], estadisticas: [], ajustes: {}
};
assert.equal(logica.favoritosParaAvisar(
  estadoPrevioAviso, meGustaManual, ahoraAviso, {}).length, 0,
  "dar me gusta a mano no avisa");
const registroAviso = {};
registroAviso[logica.claveCancion(avisos[0])] = {
  momento: avisos[0].momento, avisadoEn: ahoraAviso
};
assert.equal(logica.favoritosParaAvisar(
  estadoPrevioAviso, estadoNuevoAviso, ahoraAviso, registroAviso).length, 0,
  "el mismo tema no se repite");
const estadoBloque = { canciones: [], borradas: [], estadisticas: [], ajustes: {} };
const estadoBloqueNuevo = { canciones: [], borradas: [], estadisticas: [], ajustes: {} };
for (let indice = 0; indice < 3; indice++) {
  estadoBloque.canciones.push({
    artista: "Artista " + indice, titulo: "Tema " + indice,
    momento: ahoraAviso - 86400000, actualizadoEn: ahoraAviso - 86400000,
    favorito: true, veces: 1
  });
  estadoBloqueNuevo.canciones.push({
    artista: "Artista " + indice, titulo: "Tema " + indice,
    momento: ahoraAviso - 60000, actualizadoEn: ahoraAviso - 60000,
    favorito: true, veces: 2
  });
}
assert.equal(logica.favoritosParaAvisar(
  estadoBloque, estadoBloqueNuevo, ahoraAviso, {}).length, 0,
  "una actualización en bloque no avisa");
assert.equal(logica.favoritosParaAvisar(estadoPrevioAviso, {
  canciones: [{ artista: "Colombo", titulo: "Your Dream Will Go",
    momento: ahoraAviso - 3600000, actualizadoEn: ahoraAviso - 3600000,
    favorito: true, veces: 3 }],
  borradas: [], estadisticas: [], ajustes: {}
}, ahoraAviso, {}).length, 0, "una identificación antigua no avisa");
for (const id of ["avisoFavorito", "avisoFavoritoTitulo", "avisoFavoritoArtista",
  "avisoFavoritoVer", "avisoFavoritoCerrar", "avisoFavoritoInterruptor",
  "copiaExportar", "copiaImportar", "copiaArchivo", "copiaMensaje"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #" + id + " en la fase 1");
  assert.ok(guion.includes('$("' + id + '")'), "falta el enlace de #" + id);
}
assert.ok(pagina.includes("Avisos de favoritos") && pagina.includes("Copia de seguridad"));
assert.ok(pagina.includes("Sin permisos de notificación"));
assert.ok(!guion.includes("Notification"), "sin Notification API");
assert.ok(guion.includes('addEventListener("storage"'), "actualización local entre pestañas");
assert.ok(guion.includes("detectarAvisoFavorito(previo, estado)"),
  "aviso ligado a la sincronización");
assert.ok(guion.includes('modo !== "soloCuenta"'), "sin aviso al cargar solo la cuenta");
assert.ok(estilosCuenta.includes(".aviso-favorito{"));
assert.match(estilosCuenta, /\.aviso-favorito\{[^}]*width:min\(440px,calc\(100vw - 24px\)\)/);
assert.match(estilosCuenta, /@media\(max-width:480px\)\{\s*\.aviso-favorito-ver\{flex:1 1 auto\}/);
assert.ok(estilosCuenta.includes(".interruptor-cuenta"));

const copia = logica.crearCopiaSeguridad({
  canciones: [
    { artista: "Colombo", titulo: "Your Dream Will Go", momento: 3000,
      actualizadoEn: 3000, favorito: true, veces: 2 },
    { artista: "Ed Solo", titulo: "When I Was a Yout", momento: 1000,
      actualizadoEn: 1000, favorito: false, veces: 1 }
  ],
  borradas: [{ artista: "Tema", titulo: "Borrado", borradoEn: 4000 }],
  estadisticas: [{ dia: "2026-12-30", segundosEscucha: 120, identificaciones: 3, aciertos: 2 }],
  ajustes: {
    sonido_eq: { valor: "1", actualizadoEn: 2000 },
    aviso_favorito: { valor: "0", actualizadoEn: 2500 },
    automatico: { valor: "true", actualizadoEn: 2600 },
    intervalo_min: { valor: "3", actualizadoEn: 2600 },
    estadisticas_detalle: {
      valor: JSON.stringify({
        inicio: 500, escuchaPorHora: { 9: 60000, 18: 120000 },
        meGustaPorDia: { "2026-12-30": 1, "2026-12-29": 2 },
        intentos: 7, correctas: 5
      }),
      actualizadoEn: 2700
    },
    token_sesion: { valor: "no-debe-salir", actualizadoEn: 2000 }
  }
}, { creadoEn: Date.UTC(2026, 11, 31, 10, 0, 0), volumenWeb: 65 });
assert.deepEqual(Object.keys(copia),
  ["aplicacion", "versionCopia", "creadoEn", "origen", "canciones", "borradas",
    "estadisticas", "ajustes"], "raíz exacta del formato v1");
assert.equal(copia.aplicacion, "KEBRAO");
assert.equal(copia.versionCopia, 1);
assert.equal(copia.creadoEn, "2026-12-31T10:00:00.000Z");
assert.equal(copia.origen, "web");
assert.equal(copia.canciones.length, 2);
assert.deepEqual(Object.keys(copia.canciones[0]),
  ["artista", "titulo", "momento", "actualizadoEn", "favorito", "caratula",
    "veces", "genero", "album", "sello", "lanzamiento", "letra"]);
assert.equal(copia.borradas.length, 1);
assert.deepEqual(Object.keys(copia.estadisticas),
  ["inicio", "dias", "escuchaPorHoraMs", "intentos", "correctas"]);
assert.equal(copia.estadisticas.inicio, 500);
assert.equal(copia.estadisticas.intentos, 7);
assert.equal(copia.estadisticas.correctas, 5);
assert.equal(copia.estadisticas.escuchaPorHoraMs.length, 24);
assert.equal(copia.estadisticas.escuchaPorHoraMs[9], 60000);
assert.equal(copia.estadisticas.escuchaPorHoraMs[18], 120000);
assert.deepEqual(copia.estadisticas.dias, [
  { dia: "2026-12-29", milisegundosEscucha: 0, identificaciones: 0,
    aciertos: 0, meGusta: 2 },
  { dia: "2026-12-30", milisegundosEscucha: 120000, identificaciones: 3,
    aciertos: 2, meGusta: 1 }
]);
assert.equal(copia.ajustes.aviso_favorito.valor, "false",
  "el aviso se exporta en su valor canónico");
assert.equal(copia.ajustes.volumen_web.valor, "65");
assert.equal(copia.ajustes.volumen_web.actualizadoEn, Date.UTC(2026, 11, 31, 10, 0, 0));
assert.equal(copia.ajustes.estadisticas_detalle, undefined,
  "el detalle vive en estadisticas, no en ajustes");
assert.equal(copia.ajustes.token_sesion, undefined, "la copia nunca lleva credenciales");
const ahoraCopia = Date.UTC(2027, 0, 1, 10, 0, 0);
const copiaValidada = logica.validarCopiaSeguridad(
  JSON.parse(JSON.stringify(copia)), { ahora: ahoraCopia });
assert.equal(copiaValidada.canciones.length, 2);
assert.equal(logica.volumenDeCopia(copiaValidada), 65);
const fusionCopia = logica.fusionarCopiaSeguridad({
  canciones: [
    { artista: "colombo", titulo: "your dream will go", momento: 2000,
      actualizadoEn: 2000, favorito: false, veces: 1 },
    { artista: "Tema", titulo: "Borrado", momento: 1500,
      actualizadoEn: 1500, favorito: false, veces: 1 }
  ],
  borradas: [],
  estadisticas: [{ dia: "2026-12-30", segundosEscucha: 60, identificaciones: 1, aciertos: 1 }],
  ajustes: { sonido_eq: { valor: "0", actualizadoEn: 500 } }
}, copiaValidada);
assert.equal(fusionCopia.estado.canciones.length, 2, "fusión sin duplicados");
assert.equal(fusionCopia.resumen.cancionesNuevas, 1);
assert.equal(fusionCopia.resumen.cancionesEliminadas, 1, "la tumba de la copia se respeta");
assert.equal(fusionCopia.resumen.favoritosDespues, 1);
assert.equal(fusionCopia.estado.ajustes.sonido_eq.valor, "1");
assert.equal(fusionCopia.estado.ajustes.aviso_favorito.valor, "false");
assert.equal(fusionCopia.estado.ajustes.automatico.valor, "true",
  "los ajustes solo de la app se conservan en la web");
assert.equal(fusionCopia.estado.ajustes.volumen_web, undefined,
  "el volumen web no entra en los ajustes sincronizados");
assert.equal(fusionCopia.estado.estadisticas
  .find(dia => dia.dia === "2026-12-30").segundosEscucha, 120);
const detalleFusionado = JSON.parse(
  fusionCopia.estado.ajustes.estadisticas_detalle.valor);
assert.equal(detalleFusionado.inicio, 500);
assert.equal(detalleFusionado.escuchaPorHora["18"], 120000);
assert.equal(detalleFusionado.meGustaPorDia["2026-12-29"], 2);
assert.equal(detalleFusionado.intentos, 7);
assert.equal(detalleFusionado.correctas, 5);
const recopia = logica.crearCopiaSeguridad(fusionCopia.estado,
  { creadoEn: ahoraCopia, volumenWeb: 65 });
assert.equal(recopia.estadisticas.dias
  .find(dia => dia.dia === "2026-12-30").meGusta, 1,
  "ida y vuelta web conserva Me gusta por día");
assert.equal(recopia.estadisticas.escuchaPorHoraMs[18], 120000,
  "ida y vuelta web conserva la escucha por hora");
const ejemploCopia = JSON.parse(readFileSync(
  new URL("./ejemplo-copia-v1.json", import.meta.url), "utf8"));
const ejemploValidado = logica.validarCopiaSeguridad(ejemploCopia, { ahora: ahoraCopia });
assert.equal(ejemploValidado.origen, "web");
assert.equal(ejemploValidado.estadisticas.dias.length, 2);
const copiaDesdeApp = logica.validarCopiaSeguridad({
  aplicacion: "KEBRAO", versionCopia: 1, creadoEn: "2026-12-31T11:00:00.000Z",
  origen: "app",
  canciones: [{
    artista: "Colombo", titulo: "Your Dream Will Go", momento: 3000,
    actualizadoEn: 3000, favorito: true, caratula: "", veces: 2, genero: "",
    album: "", sello: "", lanzamiento: "", letra: ""
  }],
  borradas: [],
  estadisticas: {
    inicio: 400,
    dias: [{ dia: "2026-12-30", milisegundosEscucha: 90500,
      identificaciones: 2, aciertos: 2, meGusta: 1 }],
    escuchaPorHoraMs: Array.from({ length: 24 }, (_, hora) => hora === 18 ? 90500 : 0),
    intentos: 4, correctas: 2
  },
  ajustes: {
    aviso_favorito: { valor: "1", actualizadoEn: 3000 },
    volumen_web: { valor: "40", actualizadoEn: 3000 }
  }
}, { ahora: ahoraCopia });
assert.equal(copiaDesdeApp.ajustes.aviso_favorito.valor, "true",
  "el alias antiguo del aviso se normaliza al importar");
const fusionDesdeApp = logica.fusionarCopiaSeguridad(
  { canciones: [], borradas: [], estadisticas: [], ajustes: {} }, copiaDesdeApp);
assert.equal(fusionDesdeApp.estado.estadisticas[0].segundosEscucha, 90);
assert.equal(JSON.parse(fusionDesdeApp.estado.ajustes.estadisticas_detalle.valor)
  .escuchaPorHora["18"], 90500);
const cancionValidaCopia = copia.canciones[0];
for (const [datos, patron] of [
  [null, /no contiene una copia/],
  [{ aplicacion: "OTRA", versionCopia: 1, creadoEn: copia.creadoEn, origen: "web",
    canciones: [], borradas: [],
    estadisticas: copia.estadisticas, ajustes: {} }, /no es una copia/],
  [{ ...copia, versionCopia: 2 }, /versión más nueva/],
  [{ ...copia, creadoEn: "ayer" }, /fecha de creación/],
  [{ ...copia, creadoEn: "2027-01-03T10:00:00.000Z" }, /fecha de creación/],
  [{ ...copia, origen: "otro" }, /origen/],
  [{ ...copia, token: "x" }, /campo que no forma parte/],
  [{ ...copia, borradas: undefined }, /borradas/],
  [{ ...copia, canciones: [{ ...cancionValidaCopia, titulo: "" }] }, /título válido/],
  [{ ...copia, canciones: [{ ...cancionValidaCopia, momento: "1" }] },
    /fecha de identificación/],
  [{ ...copia, canciones: [{ ...cancionValidaCopia, favorito: 1 }] },
    /Me gusta/],
  [{ ...copia, canciones: [{ ...cancionValidaCopia, extra: 1 }] },
    /campo desconocido/],
  [{ ...copia, canciones: [cancionValidaCopia,
    { ...cancionValidaCopia, artista: "colombo" }] }, /duplicada/],
  [{ ...copia, estadisticas: { ...copia.estadisticas, dias: [
    { dia: "2026-02-30", milisegundosEscucha: 1, identificaciones: 0,
      aciertos: 0, meGusta: 0 }] } }, /fecha válida/],
  [{ ...copia, estadisticas: { ...copia.estadisticas,
    escuchaPorHoraMs: [0, 0, 0] } }, /escucha por hora/],
  [{ ...copia, ajustes: { contrasena: { valor: "x", actualizadoEn: 1 } } },
    /parece una credencial/],
  [{ ...copia, ajustes: { estadisticas_detalle: { valor: "{}", actualizadoEn: 1 } } },
    /no reconocido/],
  [{ ...copia, ajustes: { sonido_eq: { valor: 1, actualizadoEn: 1 } } },
    /no es válido/],
  [{ ...copia, ajustes: { sonido_eq: { valor: "9", actualizadoEn: 1 } } },
    /no es válido/]
]) {
  assert.throws(() => logica.validarCopiaSeguridad(datos, { ahora: ahoraCopia }), patron);
}
assert.ok(guion.includes("kebrao-copia-"), "nombre del archivo de copia");
assert.ok(guion.includes("CLAVE_SUPRIMIR_AVISO"), "importar no dispara el aviso");

const fotoEjemplo = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
assert.equal(logica.fotoSegura(fotoEjemplo), fotoEjemplo);
assert.equal(logica.fotoSegura("data:image/png;base64,iVBORw0KGgo="), "");
assert.equal(logica.fotoSegura("https://ejemplo.test/foto.jpg"), "");
assert.equal(logica.fotoSegura("data:image/jpeg;base64," + "a".repeat(140001)), "");
assert.equal(logica.fotoSegura(null), "");
const rankingConFoto = logica.limpiarRanking({
  periodo: "7dias",
  categorias: { meGusta: [
    { nombre: "Con Foto", valor: 5, foto: fotoEjemplo },
    { nombre: "Foto Mala", valor: 4, foto: "javascript:alert(1)" },
    { nombre: "Sin Foto", valor: 3 }
  ] }
});
assert.equal(rankingConFoto.categorias.meGusta[0].foto, fotoEjemplo);
assert.equal(rankingConFoto.categorias.meGusta[1].foto, null);
assert.equal(rankingConFoto.categorias.meGusta[2].foto, null);
assert.equal(logica.esperaReconexionMs(0), 2000);
assert.equal(logica.esperaReconexionMs(1), 4000);
assert.equal(logica.esperaReconexionMs(3), 16000);
assert.equal(logica.esperaReconexionMs(20), 120000);
assert.equal(logica.esperaReconexionMs(20, true), 240000);
const colaNueva = logica.crearColaPendiente(null, "Persona@Ejemplo.es", 1000);
assert.deepEqual(colaNueva, { propietario: "persona@ejemplo.es", desde: 1000, intentos: 0 });
const colaSeguida = logica.crearColaPendiente(
  { propietario: "persona@ejemplo.es", desde: 500, intentos: 2 },
  "persona@ejemplo.es", 2000);
assert.equal(colaSeguida.desde, 500, "la cola conserva cuándo empezaron los cambios");
assert.equal(colaSeguida.intentos, 2);
assert.equal(logica.crearColaPendiente(colaSeguida, "otra@ejemplo.es", 3000).desde, 3000,
  "la cola de otra cuenta no se hereda");
assert.ok(logica.colaVigente(colaSeguida, "PERSONA@ejemplo.es"));
assert.ok(!logica.colaVigente(colaSeguida, "otra@ejemplo.es"));
assert.ok(!logica.colaVigente(null, "persona@ejemplo.es"));
assert.match(logica.textoConexion("sinConexion", true, true), /se sincronizarán solos/);
assert.match(logica.textoConexion("sinConexion", false, false), /siguen en este navegador/);
assert.match(logica.textoConexion("reconectando", true, true), /Sincronizando tus cambios/);
assert.match(logica.textoConexion("sincronizado", true, false), /sincronizados/);
assert.equal(logica.textoConexion("enLinea", true, false), "");
for (const id of ["avisoConexion", "perfilAvatar", "perfilFotoElegir", "perfilFotoQuitar",
  "perfilFotoArchivo", "invitadoAvatar", "invitadoFotoElegir", "invitadoFotoQuitar",
  "invitadoFotoArchivo", "fotoDialogo", "fotoLienzo", "fotoZoom", "fotoConfirmar",
  "fotoCancelar"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #" + id + " en la página");
  assert.ok(guion.includes('$("' + id + '")'), "falta el enlace de #" + id);
}
assert.ok(guion.includes('"/perfil/foto"') && guion.includes('metodo: "PUT"') &&
  guion.includes('metodo: "DELETE"'), "la web sube y quita la foto por la API");
assert.ok(guion.includes("CLAVE_COLA_SINCRONIZACION") &&
  guion.includes("CLAVE_COLA_FOTO") && guion.includes("CLAVE_FOTO_INVITADO") &&
  guion.includes("CLAVE_RANKING_GUARDADO"), "cola persistente y foto de invitado locales");
assert.ok(guion.includes('addEventListener("offline"') &&
  guion.includes('addEventListener("online"') &&
  guion.includes("visibilitychange") &&
  guion.includes("esperaReconexionMs"), "reconexión automática con espera creciente");
assert.ok(guion.includes("canvas") || guion.includes("fotoLienzo"));
assert.ok(guion.includes("image/jpeg") && guion.includes("60 * 1024"),
  "la foto se comprime en el navegador antes de subir");
assert.ok(pagina.includes('addEventListener("online"') &&
  pagina.includes("SIN CONEXIÓN"), "la radio reintenta sola al volver la conexión");
assert.match(pagina, /Foto de perfil:/);
assert.match(pagina, /no tu foto original/);
assert.match(pagina, /cola local de sincronización/);
assert.ok(estilosCuenta.includes(".aviso-conexion") &&
  estilosCuenta.includes(".ranking-avatar") &&
  estilosCuenta.includes(".foto-dialogo"), "estilos de conexión, avatar y recorte");


const estadoResumen = {
  canciones: [
    { artista: "Ed Solo", titulo: "When I Was a Yout", momento: 3000,
      actualizadoEn: 3000, favorito: true, veces: 12 },
    { artista: "Colombo", titulo: "Your Dream Will Go", momento: 2000,
      actualizadoEn: 2000, favorito: true, veces: 5 },
    { artista: "Deekline", titulo: "I Don't Smoke", momento: 1000,
      actualizadoEn: 1000, favorito: false, veces: 3 }
  ],
  borradas: [],
  estadisticas: [
    { dia: "2026-12-20", segundosEscucha: 7200, identificaciones: 10, aciertos: 9 },
    { dia: "2026-12-29", segundosEscucha: 3600, identificaciones: 4, aciertos: 3 },
    { dia: "2026-12-30", segundosEscucha: 5400, identificaciones: 5, aciertos: 5 },
    { dia: "2026-12-31", segundosEscucha: 1800, identificaciones: 2, aciertos: 2 }
  ],
  ajustes: {
    estadisticas_detalle: {
      valor: JSON.stringify({
        intentos: 25, correctas: 20,
        meGustaPorDia: { "2026-12-20": 5, "2026-12-29": 1, "2026-12-31": 1 }
      }),
      actualizadoEn: 4000
    }
  }
};
const resumenSemana = logica.resumenCompartible(estadoResumen, {
  periodo: "7dias", hoy: "2026-12-31",
  nombre: "Javier", foto: fotoEjemplo
});
assert.equal(resumenSemana.desde, "2026-12-25");
assert.equal(resumenSemana.hasta, "2026-12-31");
assert.equal(resumenSemana.segundosEscucha, 10800, "la semana suma solo sus días");
assert.equal(resumenSemana.escuchaTexto, "3 h");
assert.equal(resumenSemana.identificaciones, 10);
assert.equal(resumenSemana.diasConEscucha, 3);
assert.equal(resumenSemana.racha, 3);
assert.equal(resumenSemana.meGusta, 2, "Me gusta semanal desde el detalle por día");
assert.equal(resumenSemana.meGustaAlcance, "periodo");
assert.equal(resumenSemana.artista.nombre, "Ed Solo");
assert.equal(resumenSemana.artista.alcance, "total",
  "el artista semanal se etiqueta como total");
assert.equal(resumenSemana.tema.titulo, "When I Was a Yout");
assert.match(resumenSemana.aviso, /constan solo en total/);
assert.equal(resumenSemana.nombre, null, "el nombre no entra sin activar su interruptor");
assert.equal(resumenSemana.foto, null, "la foto no entra sin activar su interruptor");
assert.equal(resumenSemana.hayDatos, true);
const resumenConIdentidad = logica.resumenCompartible(estadoResumen, {
  periodo: "7dias", hoy: "2026-12-31", incluirNombre: true, nombre: "Javier",
  incluirFoto: true, foto: fotoEjemplo, incluirArtista: false, incluirTema: false
});
assert.equal(resumenConIdentidad.nombre, "Javier");
assert.equal(resumenConIdentidad.foto, fotoEjemplo);
assert.equal(resumenConIdentidad.artista, null);
assert.equal(resumenConIdentidad.tema, null);
assert.equal(logica.resumenCompartible(estadoResumen, {
  hoy: "2026-12-31", incluirNombre: true, nombre: "javier@ejemplo.es"
}).nombre, null, "un correo nunca puede colarse como nombre");
assert.equal(logica.resumenCompartible(estadoResumen, {
  hoy: "2026-12-31", incluirFoto: true, foto: "https://ejemplo.test/foto.jpg"
}).foto, null, "solo entra la foto de perfil guardada");
const resumenTotal = logica.resumenCompartible(estadoResumen, {
  periodo: "total", hoy: "2026-12-31"
});
assert.equal(resumenTotal.segundosEscucha, 18000);
assert.equal(resumenTotal.identificaciones, 20);
assert.equal(resumenTotal.diasConEscucha, 4);
assert.equal(resumenTotal.meGusta, 2);
assert.equal(resumenTotal.meGustaAlcance, "total");
assert.equal(resumenTotal.aviso, "");
const resumenSinDetalle = logica.resumenCompartible(
  { ...estadoResumen, ajustes: {} }, { periodo: "7dias", hoy: "2026-12-31" });
assert.equal(resumenSinDetalle.meGusta, 2,
  "sin Me gusta por día se usa el total de la biblioteca");
assert.equal(resumenSinDetalle.meGustaAlcance, "total");
assert.match(resumenSinDetalle.aviso, /no constan por día/);
const resumenVacio = logica.resumenCompartible(null, { hoy: "2026-12-31" });
assert.equal(resumenVacio.hayDatos, false);
assert.match(resumenVacio.aviso, /poco que contar/);
assert.equal(logica.formatoEscuchaResumen(0), "0 s");
assert.equal(logica.formatoEscuchaResumen(45), "45 s");
assert.equal(logica.formatoEscuchaResumen(2700), "45 min");
assert.equal(logica.formatoEscuchaResumen(4500), "1 h 15 min");
assert.equal(logica.formatoEscuchaResumen(36000), "10 h");
assert.match(logica.textoCompartirResumen(resumenSemana),
  /últimos 7 días: 3 h de escucha y una racha de 3 días/);
assert.match(logica.textoCompartirResumen(resumenVacio), /Estoy empezando en KEBRAO/);
assert.equal(logica.nombreArchivoResumen(resumenSemana),
  "kebrao-resumen-7dias-2026-12-31.png");
assert.equal(logica.nombreArchivoResumen(resumenTotal),
  "kebrao-resumen-total-2026-12-31.png");
assert.equal(logica.ANCHO_TARJETA_RESUMEN, 1080);
assert.equal(logica.ALTO_TARJETA_RESUMEN, 1350);

function contextoFalsoResumen() {
  const textos = [];
  const contexto = {
    textos,
    fillStyle: "", strokeStyle: "", lineWidth: 1, globalAlpha: 1,
    font: "10px sans-serif", textAlign: "left", textBaseline: "alphabetic",
    letterSpacing: "0px",
    createRadialGradient: () => ({ addColorStop: () => {} }),
    measureText: texto => {
      const tamano = Number(/(\d+(?:\.\d+)?)px/.exec(contexto.font)?.[1] || 10);
      return { width: String(texto).length * tamano * 0.56 };
    },
    fillRect: () => {}, save: () => {}, restore: () => {},
    beginPath: () => {}, closePath: () => {}, moveTo: () => {},
    lineTo: () => {}, arcTo: () => {}, arc: () => {}, clip: () => {},
    fill: () => {}, stroke: () => {}, drawImage: () => {},
    fillText: (texto, x, y) => textos.push({ texto: String(texto), x, y })
  };
  return contexto;
}
const contextoTarjeta = contextoFalsoResumen();
const tarjeta = logica.dibujarTarjetaResumen(contextoTarjeta,
  { ...resumenConIdentidad, incluirArtista: true, incluirTema: true,
    artista: resumenSemana.artista, tema: resumenSemana.tema },
  { ancho: 96, alto: 96 });
assert.equal(tarjeta.ancho, 1080);
assert.equal(tarjeta.alto, 1350);
assert.ok(tarjeta.finY <= 1180, "la tarjeta no pisa su pie");
const textosTarjeta = contextoTarjeta.textos.map(entrada => entrada.texto);
for (const esperado of ["KEBRAO", "El breakbeat no para. Tú tampoco.",
  "Javier", "ÚLTIMOS 7 DÍAS · 25/12/2026 – 31/12/2026", "3 h",
  "RACHA DE ESCUCHA", "TEMAS IDENTIFICADOS", "ME GUSTA",
  "ARTISTA MÁS OÍDO · EN TOTAL", "Ed Solo",
  "TEMA MÁS OÍDO · EN TOTAL", "When I Was a Yout", "31/12/2026"]) {
  assert.ok(textosTarjeta.includes(esperado), "falta en la tarjeta: " + esperado);
}
assert.ok(!textosTarjeta.some(texto => texto.includes("@")),
  "la tarjeta nunca lleva un correo");
assert.ok(contextoTarjeta.textos.every(entrada => entrada.y <= 1350),
  "ningún texto se sale de la tarjeta");
const contextoVacio = contextoFalsoResumen();
logica.dibujarTarjetaResumen(contextoVacio, resumenVacio, null);
assert.ok(contextoVacio.textos.some(entrada =>
  entrada.texto === "Tu historia en KEBRAO empieza ahora"),
  "la tarjeta vacía lo dice con honestidad");

for (const id of ["resumenPeriodoSemana", "resumenPeriodoTotal",
  "resumenIncluirNombre", "resumenIncluirFoto", "resumenIncluirArtista",
  "resumenIncluirTema", "resumenAyuda", "resumenLienzo", "resumenAviso",
  "resumenCompartir", "resumenDescargar", "resumenMensaje"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta # " + id + " en la página");
  assert.ok(guion.includes('$("' + id + '")'), "falta el enlace de #" + id);
}
assert.match(pagina, /id="resumenIncluirNombre" type="checkbox">/,
  "el nombre viene desactivado por defecto");
assert.match(pagina, /id="resumenIncluirFoto" type="checkbox">/,
  "la foto viene desactivada por defecto");
assert.match(pagina, /id="resumenIncluirArtista" type="checkbox" checked>/);
assert.match(pagina, /id="resumenIncluirTema" type="checkbox" checked>/);
assert.match(pagina, /id="resumenLienzo" width="1080" height="1350"/);
assert.match(pagina, /tu correo nunca aparece en la tarjeta/);
assert.match(pagina, /Resumen compartible:<\/b> la tarjeta de tus estadísticas se dibuja en tu dispositivo/);
assert.ok(guion.includes("navigator.share") && guion.includes("navigator.canShare") &&
  guion.includes('toBlob(resolver, "image/png")') &&
  guion.includes("nombreArchivoResumen"),
  "compartir con archivo y descarga PNG de reserva");
assert.ok(estilosCuenta.includes(".resumen-lienzo") &&
  estilosCuenta.includes("aspect-ratio:4/5") &&
  estilosCuenta.includes(".resumen-interruptores{grid-template-columns:minmax(0,1fr)}"),
  "la tarjeta y sus controles caben en pantallas estrechas");


console.log("Cuenta web y gestión: pruebas locales en verde");
