import assert from "node:assert/strict";
import { createRequire } from "node:module";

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

console.log("Cuenta web: pruebas locales en verde");
