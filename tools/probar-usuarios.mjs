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
    async run() { bd.prepare(sql).run(...valores); return { success: true }; }
  };
}
const base = { prepare: preparar };

async function llamar(ruta, metodo, datos, token) {
  const cabeceras = { "Content-Type": "application/json", Origin: "https://javigt97.github.io" };
  if (token) cabeceras.Authorization = "Bearer " + token;
  const respuesta = await onRequest({
    request: new Request("https://kebrao-stream.pages.dev" + ruta, {
      method: metodo, headers: cabeceras,
      body: datos === undefined ? undefined : JSON.stringify(datos)
    }),
    env: { BASE_USUARIOS: base }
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

r = await llamar("/api/cuenta", "DELETE", { contrasena: "contrasena-nueva-segura" }, token2);
comprobar(r.estado === 200, "borrado de cuenta");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM usuarios").get().n === 0, "usuario borrado de la base");
comprobar(bd.prepare("SELECT COUNT(*) AS n FROM sesiones").get().n === 0, "sesiones borradas con la cuenta");

console.log("Todas las pruebas locales han pasado.");
