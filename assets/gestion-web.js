(() => {
  "use strict";

  const logica = (() => {
    function normalizarClave(texto) {
      return String(texto || "").normalize("NFD").replace(/\p{M}/gu, "")
        .toLowerCase().trim().replace(/\s+/g, " ");
    }

    function esAdministrador(perfil) {
      return Boolean(perfil && perfil.rol === "administrador");
    }

    function puedeGestionar(perfil, usuario) {
      return esAdministrador(perfil) && Boolean(usuario && usuario.identificador) &&
        usuario.identificador !== perfil.identificador;
    }

    function fechaTexto(momento) {
      if (momento === null || momento === undefined || momento === "" || momento === 0) return "";
      const fecha = new Date(momento);
      if (Number.isNaN(fecha.getTime())) return "";
      try {
        return new Intl.DateTimeFormat("es-ES", {
          day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
        }).format(fecha);
      } catch {
        return "";
      }
    }

    function limpiarUsuario(usuario) {
      if (!usuario || typeof usuario !== "object") return null;
      const identificador = String(usuario.identificador || "");
      const correo = String(usuario.correo || "");
      if (!identificador || !correo) return null;
      return {
        identificador,
        nombre: String(usuario.nombre || ""),
        correo,
        rol: usuario.rol === "administrador" ? "administrador" : "usuario",
        creadoEn: usuario.creadoEn ?? null,
        ultimoAccesoEn: usuario.ultimoAccesoEn ?? null
      };
    }

    function limpiarUsuarios(usuarios) {
      return (Array.isArray(usuarios) ? usuarios : []).map(limpiarUsuario).filter(Boolean);
    }

    function filtrarUsuarios(usuarios, busqueda, rol) {
      const clave = normalizarClave(busqueda);
      return limpiarUsuarios(usuarios).filter(usuario =>
        (rol !== "administrador" && rol !== "usuario" || usuario.rol === rol) &&
        (!clave || normalizarClave(usuario.nombre + " " + usuario.correo).includes(clave)));
    }

    function resumenUsuarios(usuarios) {
      const limpios = limpiarUsuarios(usuarios);
      return {
        total: limpios.length,
        administradores: limpios.filter(usuario => usuario.rol === "administrador").length
      };
    }

    return {
      normalizarClave, esAdministrador, puedeGestionar, puedeGestionarUsuario: puedeGestionar,
      fechaTexto, limpiarUsuario, limpiarUsuarios, filtrarUsuarios, resumenUsuarios
    };
  })();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = logica;
    return;
  }
  if (typeof document === "undefined") return;

  const BASE_API = "https://kebrao-stream.pages.dev/api";
  const CLAVE_TOKEN = "kebrao_gestion_token_sesion";
  const CLAVE_PERFIL = "kebrao_gestion_perfil_sesion";
  const $ = id => document.getElementById(id);

  let perfil = null;
  let usuarios = [];
  let ocupado = false;

  function tokenActual() {
    try {
      return sessionStorage.getItem(CLAVE_TOKEN) || "";
    } catch {
      return "";
    }
  }

  function perfilGuardado() {
    try {
      const guardado = JSON.parse(sessionStorage.getItem(CLAVE_PERFIL) || "null");
      return guardado && typeof guardado === "object" ? guardado : null;
    } catch {
      return null;
    }
  }

  function guardarSesion(token, perfilNuevo) {
    perfil = perfilNuevo;
    try {
      sessionStorage.setItem(CLAVE_TOKEN, token);
      sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfilNuevo));
    } catch {}
  }

  function limpiarSesion() {
    perfil = null;
    usuarios = [];
    try {
      sessionStorage.removeItem(CLAVE_TOKEN);
      sessionStorage.removeItem(CLAVE_PERFIL);
    } catch {}
  }

  function mensajeAcceso(texto, tipo = "") {
    const elemento = $("gestionMensajeAcceso");
    elemento.textContent = texto || "";
    elemento.className = "gestion-mensaje" + (tipo ? " " + tipo : "");
  }

  function mensajePanel(texto, tipo = "") {
    const elemento = $("gestionMensaje");
    elemento.textContent = texto || "";
    elemento.className = "gestion-mensaje" + (tipo ? " " + tipo : "");
  }

  function mostrarAcceso(texto, tipo = "") {
    $("gestionPanel").classList.add("hidden");
    $("gestionAcceso").classList.remove("hidden");
    $("gestionLista").replaceChildren();
    $("gestionTotal").textContent = "0";
    $("gestionAdministradores").textContent = "0";
    $("gestionVisibles").textContent = "";
    $("gestionContrasena").value = "";
    mensajePanel("");
    mensajeAcceso(texto, tipo);
  }

  function mostrarPanel() {
    $("gestionAcceso").classList.add("hidden");
    $("gestionPanel").classList.remove("hidden");
    $("gestionPerfilNombre").textContent = perfil?.nombre || "Administrador";
    $("gestionPerfilCorreo").textContent = perfil?.correo || "";
    mensajeAcceso("");
  }

  function marcarOcupado(valor) {
    ocupado = valor;
    document.querySelectorAll("[data-gestion-ocupable], .gestion-acciones button, #gestionEntrar")
      .forEach(boton => { boton.disabled = valor; });
  }

  async function peticion(ruta, opciones = {}) {
    const cabeceras = { "Content-Type": "application/json" };
    const token = opciones.token !== undefined ? opciones.token : tokenActual();
    if (opciones.autenticada && token) cabeceras.Authorization = "Bearer " + token;
    let respuesta;
    try {
      respuesta = await fetch(BASE_API + ruta, {
        method: opciones.metodo || "GET",
        headers: cabeceras,
        body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
        cache: "no-store"
      });
    } catch {
      throw new Error("No se ha podido conectar con el servidor de cuentas. Inténtalo de nuevo.");
    }
    let datos = {};
    try {
      datos = await respuesta.json();
    } catch {}
    if (!respuesta.ok) {
      const fallo = new Error(datos.error || "La operación no se ha podido completar.");
      fallo.codigo = respuesta.status;
      throw fallo;
    }
    return datos;
  }

  async function cerrarSesionRemota(token) {
    if (!token) return;
    try {
      await peticion("/salir", { metodo: "POST", autenticada: true, token, cuerpo: {} });
    } catch {}
  }

  function sesionCaducada() {
    limpiarSesion();
    mostrarAcceso("Tu sesión de gestión ha caducado. Inicia sesión de nuevo para continuar.", "error");
  }

  function sinPermisos() {
    limpiarSesion();
    mostrarAcceso("Esta cuenta no tiene rol de administrador, así que no puede entrar en gestión. " +
      "Se ha cerrado la sesión de gestión y no se ha mostrado ningún dato.", "error");
  }

  function manejarFalloAutenticado(fallo) {
    if (fallo?.codigo === 401) {
      sesionCaducada();
      return true;
    }
    if (fallo?.codigo === 403) {
      const token = tokenActual();
      sinPermisos();
      cerrarSesionRemota(token);
      return true;
    }
    return false;
  }

  function textoElemento(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    elemento.textContent = texto;
    return elemento;
  }

  function pintarUsuarios() {
    const resumen = logica.resumenUsuarios(usuarios);
    $("gestionTotal").textContent = String(resumen.total);
    $("gestionAdministradores").textContent = String(resumen.administradores);
    const visibles = logica.filtrarUsuarios(
      usuarios, $("gestionBuscar").value, $("gestionFiltro").value);
    $("gestionVisibles").textContent = visibles.length === resumen.total
      ? "Mostrando " + visibles.length + " de " + resumen.total + " usuarios"
      : "Mostrando " + visibles.length + " de " + resumen.total + " usuarios con ese filtro";
    const lista = $("gestionLista");
    lista.replaceChildren();
    if (!visibles.length) {
      lista.append(textoElemento("div", "gestion-vacia", usuarios.length
        ? "Ningún usuario coincide con esa búsqueda o ese rol."
        : "Todavía no hay usuarios registrados."));
      return;
    }
    for (const usuario of visibles) {
      const fila = document.createElement("article");
      fila.className = "gestion-usuario";
      const datos = document.createElement("div");
      datos.className = "gestion-usuario-datos";
      datos.append(textoElemento("div", "gestion-nombre", usuario.nombre || "Sin nombre"));
      datos.append(textoElemento("div", "gestion-correo", usuario.correo));
      const insignias = document.createElement("div");
      insignias.className = "gestion-insignias";
      insignias.append(textoElemento("span",
        "gestion-insignia" + (usuario.rol === "administrador" ? " fuerte" : ""),
        usuario.rol === "administrador" ? "Administrador" : "Usuario"));
      if (usuario.identificador === perfil?.identificador) {
        insignias.append(textoElemento("span", "gestion-insignia fuerte", "Tu cuenta"));
      }
      datos.append(insignias);
      datos.append(textoElemento("div", "gestion-meta",
        "Alta: " + (logica.fechaTexto(usuario.creadoEn) || "sin fecha") +
        " · Último acceso: " + (logica.fechaTexto(usuario.ultimoAccesoEn) || "sin acceso registrado")));
      fila.append(datos);
      if (logica.puedeGestionar(perfil, usuario)) {
        const acciones = document.createElement("div");
        acciones.className = "gestion-acciones";
        const rolBoton = textoElemento("button", "gestion-boton",
          usuario.rol === "administrador" ? "Quitar administrador" : "Hacer administrador");
        rolBoton.type = "button";
        rolBoton.disabled = ocupado;
        rolBoton.setAttribute("aria-label", rolBoton.textContent + ": " + usuario.correo);
        rolBoton.addEventListener("click", () => cambiarRol(usuario));
        const borrarBoton = textoElemento("button", "gestion-boton peligro", "Borrar usuario");
        borrarBoton.type = "button";
        borrarBoton.disabled = ocupado;
        borrarBoton.setAttribute("aria-label", "Borrar usuario: " + usuario.correo);
        borrarBoton.addEventListener("click", () => borrarUsuario(usuario));
        acciones.append(rolBoton, borrarBoton);
        fila.append(acciones);
      } else {
        fila.append(textoElemento("p", "gestion-protegida",
          "Cuenta protegida: sin acciones sobre ti mismo desde este panel."));
      }
      lista.append(fila);
    }
  }

  async function cargarUsuarios(avisar = true) {
    if (avisar) mensajePanel("Cargando usuarios…");
    try {
      const datos = await peticion("/admin/usuarios", { autenticada: true });
      usuarios = logica.limpiarUsuarios(datos.usuarios);
      pintarUsuarios();
      if (avisar) mensajePanel("");
      return true;
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
      return false;
    }
  }

  async function verificarSesion(token) {
    const datos = await peticion("/perfil", { autenticada: true, token });
    return datos.usuario || null;
  }

  async function entrarConToken(token) {
    let perfilRemoto;
    try {
      perfilRemoto = await verificarSesion(token);
    } catch (fallo) {
      await cerrarSesionRemota(token);
      throw fallo;
    }
    if (!logica.esAdministrador(perfilRemoto)) {
      limpiarSesion();
      await cerrarSesionRemota(token);
      sinPermisos();
      return false;
    }
    guardarSesion(token, perfilRemoto);
    mostrarPanel();
    await cargarUsuarios();
    return true;
  }

  async function acceder(evento) {
    evento.preventDefault();
    if (ocupado) return;
    const correo = $("gestionCorreo").value.trim();
    const contrasena = $("gestionContrasena").value;
    if (!correo || !contrasena) {
      mensajeAcceso("Escribe tu correo y tu contraseña.", "error");
      return;
    }
    marcarOcupado(true);
    mensajeAcceso("Comprobando tu acceso de administrador…");
    try {
      const datos = await peticion("/acceso", {
        metodo: "POST",
        cuerpo: { correo, contrasena, nombre: "", dispositivo: "Web" }
      });
      const token = datos.sesion?.token || datos.token || "";
      if (!token) throw new Error("El servidor no ha devuelto una sesión válida.");
      $("gestionContrasena").value = "";
      await entrarConToken(token);
    } catch (fallo) {
      if (fallo?.codigo === 401) {
        limpiarSesion();
        mostrarAcceso("Correo o contraseña incorrectos, o la sesión no es válida. Inténtalo de nuevo.", "error");
      } else if (!manejarFalloAutenticado(fallo)) {
        mensajeAcceso(fallo.message, "error");
      }
    } finally {
      marcarOcupado(false);
    }
  }

  async function cambiarRol(usuario) {
    if (ocupado || !logica.puedeGestionar(perfil, usuario)) return;
    const rolNuevo = usuario.rol === "administrador" ? "usuario" : "administrador";
    const texto = rolNuevo === "administrador"
      ? "¿Hacer administrador a " + usuario.correo + "? Podrá gestionar usuarios."
      : "¿Quitar el rol de administrador a " + usuario.correo + "?";
    if (!confirm(texto)) return;
    marcarOcupado(true);
    mensajePanel("Guardando el cambio de rol…");
    try {
      await peticion("/admin/usuarios/" + encodeURIComponent(usuario.identificador), {
        metodo: "PATCH", autenticada: true, cuerpo: { rol: rolNuevo }
      });
      const cargado = await cargarUsuarios(false);
      if (cargado) {
        mensajePanel(rolNuevo === "administrador"
          ? usuario.correo + " ahora es administrador."
          : usuario.correo + " ya no es administrador.", "bien");
      }
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (perfil) pintarUsuarios();
    }
  }

  async function borrarUsuario(usuario) {
    if (ocupado || !logica.puedeGestionar(perfil, usuario)) return;
    if (!confirm("Se borrará la cuenta de " + usuario.correo + " y todos sus datos sincronizados " +
      "(biblioteca, estadísticas, ajustes y sesiones). Esto no se puede deshacer. ¿Continuar?")) return;
    marcarOcupado(true);
    mensajePanel("Borrando el usuario…");
    try {
      await peticion("/admin/usuarios/" + encodeURIComponent(usuario.identificador), {
        metodo: "DELETE", autenticada: true
      });
      const cargado = await cargarUsuarios(false);
      if (cargado) mensajePanel("Usuario " + usuario.correo + " borrado con sus datos.", "bien");
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (perfil) pintarUsuarios();
    }
  }

  async function cerrarSesion() {
    if (ocupado) return;
    marcarOcupado(true);
    const token = tokenActual();
    await cerrarSesionRemota(token);
    limpiarSesion();
    mostrarAcceso("Sesión de gestión cerrada.", "bien");
    marcarOcupado(false);
    $("gestionCorreo").focus();
  }

  async function actualizar() {
    if (ocupado || !perfil) return;
    marcarOcupado(true);
    try {
      const perfilRemoto = await verificarSesion(tokenActual());
      if (!logica.esAdministrador(perfilRemoto)) {
        const token = tokenActual();
        limpiarSesion();
        await cerrarSesionRemota(token);
        sinPermisos();
        return;
      }
      guardarSesion(tokenActual(), perfilRemoto);
      mostrarPanel();
      await cargarUsuarios();
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (perfil) pintarUsuarios();
    }
  }

  async function iniciar() {
    $("gestionFormulario").addEventListener("submit", acceder);
    $("gestionActualizar").addEventListener("click", actualizar);
    $("gestionSalir").addEventListener("click", cerrarSesion);
    $("gestionBuscar").addEventListener("input", pintarUsuarios);
    $("gestionFiltro").addEventListener("change", pintarUsuarios);
    const token = tokenActual();
    if (!token || !perfilGuardado()) {
      limpiarSesion();
      mostrarAcceso("");
      return;
    }
    marcarOcupado(true);
    mensajeAcceso("Comprobando tu sesión de gestión…");
    try {
      await entrarConToken(token);
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) {
        limpiarSesion();
        mostrarAcceso(fallo.message, "error");
      }
    } finally {
      marcarOcupado(false);
      if (perfil) pintarUsuarios();
    }
  }

  iniciar();
})();
