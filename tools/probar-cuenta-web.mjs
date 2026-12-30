import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const logica = require("../assets/cuenta-web.js");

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
assert.equal(logica.puedeGestionarUsuario(perfilAdmin, { identificador: "b".repeat(32) }), true);
assert.equal(logica.puedeGestionarUsuario(perfilAdmin, { identificador: "a".repeat(32) }), false);
assert.equal(logica.puedeGestionarUsuario({ identificador: "a".repeat(32), rol: "usuario" },
  { identificador: "b".repeat(32) }), false);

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
  "panelAdmin", "adminLista", "adminActualizar", "privacidad"]) {
  assert.ok(pagina.includes('id="' + id + '"'), "falta #" + id + " en la página");
  assert.ok(guion.includes('$("' + id + '")') || id === "privacidad", "falta el enlace de #" + id);
}
assert.ok(pagina.includes("¿Olvidaste tu contraseña?"));
assert.ok(pagina.includes("garridoterronjavier@gmail.com"));
assert.match(pagina, /Sin venta ni seguimiento publicitario/);
assert.match(pagina, /Como invitado/);
assert.ok(guion.includes('"/recuperacion"') && guion.includes('"/recuperacion/confirmar"'));
assert.ok(guion.includes('"/admin/usuarios"') && guion.includes('"/admin/usuarios/"'));
assert.ok(!new RegExp(["funk" + "tasty", "duck" + "dns"].join("|"), "i").test(pagina + guion),
  "sin referencias prohibidas en la web");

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
assert.match(logica.fechaTexto("2026-12-30T10:00:00.000Z"), /30\/12\/2026/);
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

assert.match(pagina, /assets\/cuenta-web\.css\?v=[^"]+/);
assert.match(pagina, /assets\/cuenta-web\.js\?v=[^"]+/);
assert.match(pagina, /id="cuentaCrear" type="submit"/);
assert.ok(!guion.includes('$("cuentaIniciar").addEventListener("click"'));
assert.ok(!guion.includes('$("cuentaCrear").addEventListener("click"'));
assert.ok(guion.includes("evento.submitter"));
assert.ok(guion.includes("accediendo"));
assert.ok(pagina.includes("Number.isInteger(oyentes)"));
assert.ok(pagina.includes("enteroSaneado"));
assert.ok(guion.includes('correoRecuperacionActivado = "desconocido"'));

console.log("Cuenta web: pruebas locales en verde");
