(() => {
  "use strict";

  const logica = (() => {
    function normalizarClave(texto) {
      return String(texto || "").normalize("NFD").replace(/\p{M}/gu, "")
        .toLowerCase().trim().replace(/\s+/g, " ");
    }

    function claveCancion(cancion) {
      return normalizarClave(cancion.artista) + "\n" + normalizarClave(cancion.titulo);
    }

    function numeroSeguro(valor, defecto = 0) {
      const numero = Number(valor);
      return Number.isFinite(numero) ? numero : defecto;
    }

    function limpiarCancion(cancion) {
      if (!cancion || typeof cancion !== "object") return null;
      const artista = String(cancion.artista || "").trim();
      const titulo = String(cancion.titulo || "").trim();
      if (!artista || !titulo) return null;
      const momento = Math.max(0, Math.floor(numeroSeguro(cancion.momento)));
      return {
        artista,
        titulo,
        momento,
        actualizadoEn: Math.max(0, Math.floor(numeroSeguro(cancion.actualizadoEn, momento))),
        favorito: cancion.favorito === true || cancion.favorito === 1,
        caratula: String(cancion.caratula || ""),
        veces: Math.max(1, Math.floor(numeroSeguro(cancion.veces, 1))),
        genero: String(cancion.genero || ""),
        album: String(cancion.album || ""),
        sello: String(cancion.sello || ""),
        lanzamiento: String(cancion.lanzamiento || ""),
        letra: String(cancion.letra || "")
      };
    }

    function limpiarBorrada(borrada) {
      if (!borrada || typeof borrada !== "object") return null;
      const artista = String(borrada.artista || "").trim();
      const titulo = String(borrada.titulo || "").trim();
      if (!artista || !titulo) return null;
      return {
        artista,
        titulo,
        borradoEn: Math.max(0, Math.floor(numeroSeguro(borrada.borradoEn)))
      };
    }

    function fusionarCancion(existente, entrante) {
      const resultado = { ...existente };
      const entranteMasReciente = entrante.actualizadoEn > existente.actualizadoEn;
      if (entrante.actualizadoEn === existente.actualizadoEn) {
        resultado.favorito = existente.favorito || entrante.favorito;
      } else if (entranteMasReciente) {
        resultado.favorito = entrante.favorito;
        resultado.artista = entrante.artista;
        resultado.titulo = entrante.titulo;
      }
      for (const campo of ["caratula", "genero", "album", "sello", "lanzamiento", "letra"]) {
        if (entrante[campo] && (!resultado[campo] || entranteMasReciente)) {
          resultado[campo] = entrante[campo];
        }
      }
      resultado.momento = Math.max(existente.momento, entrante.momento);
      resultado.actualizadoEn = Math.max(existente.actualizadoEn, entrante.actualizadoEn);
      resultado.veces = Math.max(existente.veces, entrante.veces);
      return resultado;
    }

    function estadoVacio() {
      return { canciones: [], borradas: [], estadisticas: [], ajustes: {} };
    }

    function limpiarEstado(estado) {
      const base = estado && typeof estado === "object" ? estado : {};
      const canciones = new Map();
      for (const elemento of Array.isArray(base.canciones) ? base.canciones : []) {
        const cancion = limpiarCancion(elemento);
        if (!cancion) continue;
        const clave = claveCancion(cancion);
        canciones.set(clave, canciones.has(clave)
          ? fusionarCancion(canciones.get(clave), cancion) : cancion);
      }
      const borradas = new Map();
      for (const elemento of Array.isArray(base.borradas) ? base.borradas : []) {
        const borrada = limpiarBorrada(elemento);
        if (!borrada) continue;
        const clave = claveCancion(borrada);
        if (!borradas.has(clave) || borrada.borradoEn > borradas.get(clave).borradoEn) {
          borradas.set(clave, borrada);
        }
      }
      for (const [clave, borrada] of [...borradas]) {
        const cancion = canciones.get(clave);
        if (!cancion) continue;
        if (borrada.borradoEn >= Math.max(cancion.actualizadoEn, cancion.momento)) {
          canciones.delete(clave);
        } else {
          borradas.delete(clave);
        }
      }
      const estadisticas = new Map();
      for (const elemento of Array.isArray(base.estadisticas) ? base.estadisticas : []) {
        if (!elemento || !/^\d{4}-\d{2}-\d{2}$/.test(String(elemento.dia || ""))) continue;
        const dia = String(elemento.dia);
        const previa = estadisticas.get(dia) || {
          dia, segundosEscucha: 0, identificaciones: 0, aciertos: 0
        };
        previa.segundosEscucha = Math.max(previa.segundosEscucha,
          Math.max(0, Math.floor(numeroSeguro(elemento.segundosEscucha))));
        previa.identificaciones = Math.max(previa.identificaciones,
          Math.max(0, Math.floor(numeroSeguro(elemento.identificaciones))));
        previa.aciertos = Math.max(previa.aciertos,
          Math.max(0, Math.floor(numeroSeguro(elemento.aciertos))));
        estadisticas.set(dia, previa);
      }
      const ajustes = {};
      if (base.ajustes && typeof base.ajustes === "object" && !Array.isArray(base.ajustes)) {
        for (const [clave, ajuste] of Object.entries(base.ajustes)) {
          if (!ajuste || typeof ajuste !== "object" || typeof ajuste.valor !== "string") continue;
          ajustes[clave] = {
            valor: ajuste.valor,
            actualizadoEn: Math.max(0, Math.floor(numeroSeguro(ajuste.actualizadoEn)))
          };
        }
      }
      return {
        canciones: [...canciones.values()].sort((a, b) =>
          b.momento - a.momento || a.artista.localeCompare(b.artista, "es") ||
          a.titulo.localeCompare(b.titulo, "es")),
        borradas: [...borradas.values()].sort((a, b) => b.borradoEn - a.borradoEn),
        estadisticas: [...estadisticas.values()].sort((a, b) => a.dia.localeCompare(b.dia)),
        ajustes
      };
    }

    function fusionarEstados(primero, segundo) {
      const a = limpiarEstado(primero);
      const b = limpiarEstado(segundo);
      return limpiarEstado({
        canciones: [...a.canciones, ...b.canciones],
        borradas: [...a.borradas, ...b.borradas],
        estadisticas: [...a.estadisticas, ...b.estadisticas],
        ajustes: Object.fromEntries(
          [...new Set([...Object.keys(a.ajustes), ...Object.keys(b.ajustes)])].map(clave => {
            const ajusteA = a.ajustes[clave];
            const ajusteB = b.ajustes[clave];
            if (!ajusteA) return [clave, ajusteB];
            if (!ajusteB) return [clave, ajusteA];
            if (clave === "estadisticas_detalle") {
              try {
                const detalleA = JSON.parse(ajusteA.valor);
                const detalleB = JSON.parse(ajusteB.valor);
                const fusionado = fusionarDetalle(detalleA, detalleB);
                return [clave, {
                  valor: JSON.stringify(fusionado),
                  actualizadoEn: Math.max(ajusteA.actualizadoEn, ajusteB.actualizadoEn)
                }];
              } catch {
                return [clave, ajusteB.actualizadoEn > ajusteA.actualizadoEn ? ajusteB : ajusteA];
              }
            }
            return [clave, ajusteB.actualizadoEn > ajusteA.actualizadoEn ? ajusteB : ajusteA];
          })
        )
      });
    }

    function fusionarDetalle(a, b) {
      if (typeof a === "number" && typeof b === "number") return Math.max(a, b);
      if (a && b && typeof a === "object" && typeof b === "object" &&
          !Array.isArray(a) && !Array.isArray(b)) {
        const resultado = {};
        for (const clave of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (!(clave in a)) resultado[clave] = b[clave];
          else if (!(clave in b)) resultado[clave] = a[clave];
          else if (clave === "inicio") {
            resultado[clave] = a[clave] > 0 && b[clave] > 0
              ? Math.min(a[clave], b[clave]) : Math.max(a[clave], b[clave]);
          } else {
            resultado[clave] = fusionarDetalle(a[clave], b[clave]);
          }
        }
        return resultado;
      }
      return b === undefined ? a : b;
    }

    function resumenEstadisticas(estadoCrudo) {
      const estado = limpiarEstado(estadoCrudo);
      let segundos = 0;
      let identificaciones = 0;
      let aciertos = 0;
      for (const dia of estado.estadisticas) {
        segundos += dia.segundosEscucha;
        identificaciones += dia.identificaciones;
        aciertos += dia.aciertos;
      }
      let detalle = {};
      try {
        detalle = JSON.parse(estado.ajustes.estadisticas_detalle?.valor || "{}");
      } catch {
        detalle = {};
      }
      const intentos = Math.max(identificaciones, Math.floor(numeroSeguro(detalle.intentos)));
      const correctas = Math.max(aciertos, Math.floor(numeroSeguro(detalle.correctas)));
      const artistas = new Map();
      for (const cancion of estado.canciones) {
        artistas.set(cancion.artista, (artistas.get(cancion.artista) || 0) + cancion.veces);
      }
      return {
        segundos,
        identificaciones: correctas,
        intentos,
        aciertos: correctas,
        porcentaje: intentos > 0 ? Math.min(100, Math.round(correctas * 100 / intentos)) : null,
        diasConEscucha: estado.estadisticas.filter(dia => dia.segundosEscucha > 0).length,
        artistas: [...artistas].map(([artista, veces]) => ({ artista, veces }))
          .sort((a, b) => b.veces - a.veces || a.artista.localeCompare(b.artista, "es")).slice(0, 5),
        canciones: [...estado.canciones].sort((a, b) => b.veces - a.veces ||
          b.momento - a.momento).slice(0, 5)
      };
    }

    function portadaSegura(valor) {
      try {
        const url = new URL(String(valor || ""));
        return url.protocol === "https:" ? url.href : "";
      } catch {
        return "";
      }
    }

    function esAdministrador(perfil) {
      return Boolean(perfil && perfil.rol === "administrador");
    }

    function puedeGestionarUsuario(perfil, usuario) {
      return esAdministrador(perfil) && Boolean(usuario && usuario.identificador) &&
        usuario.identificador !== perfil.identificador;
    }

    function tokenRecuperacionDesdeUrl(urlTexto) {
      try {
        const token = new URL(String(urlTexto || "")).searchParams.get("recuperacion") || "";
        return /^[a-f0-9]{64}$/i.test(token) ? token.toLowerCase() : "";
      } catch {
        return "";
      }
    }

    function cambiosDuranteSincronizacion(enviadoCrudo, actualCrudo) {
      const enviado = limpiarEstado(enviadoCrudo);
      const actual = limpiarEstado(actualCrudo);
      const cancionesEnviadas = new Map(enviado.canciones.map(cancion =>
        [claveCancion(cancion), JSON.stringify(cancion)]));
      const borradasEnviadas = new Map(enviado.borradas.map(borrada =>
        [claveCancion(borrada), borrada.borradoEn]));
      const estadisticasEnviadas = new Map(enviado.estadisticas.map(dia =>
        [dia.dia, JSON.stringify(dia)]));
      const ajustes = {};
      for (const [clave, ajuste] of Object.entries(actual.ajustes)) {
        const previo = enviado.ajustes[clave];
        if (!previo || previo.valor !== ajuste.valor ||
            previo.actualizadoEn !== ajuste.actualizadoEn) {
          ajustes[clave] = ajuste;
        }
      }
      return limpiarEstado({
        canciones: actual.canciones.filter(cancion =>
          cancionesEnviadas.get(claveCancion(cancion)) !== JSON.stringify(cancion)),
        borradas: actual.borradas.filter(borrada =>
          (borradasEnviadas.get(claveCancion(borrada)) ?? -1) < borrada.borradoEn),
        estadisticas: actual.estadisticas.filter(dia =>
          estadisticasEnviadas.get(dia.dia) !== JSON.stringify(dia)),
        ajustes
      });
    }

    function hayCambiosSincronizacion(cambios) {
      return Boolean(cambios && (cambios.canciones.length || cambios.borradas.length ||
        cambios.estadisticas.length || Object.keys(cambios.ajustes).length));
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

    function textoEstadoEnvioRecuperacion(activado) {
      if (activado === true) {
        return "Si ese correo tiene una cuenta, te llegará un enlace que caduca en 30 minutos " +
          "y solo sirve una vez. Revisa también la carpeta de spam.";
      }
      if (activado === false) {
        return "El envío por correo aún no está activado: de momento no podemos mandarte el enlace. " +
          "El flujo está preparado y, en cuanto el correo se active, el enlace caducará en 30 minutos " +
          "y servirá una sola vez.";
      }
      if (activado === "desconocido") {
        return "No hemos podido comprobar si el envío por correo está activado. " +
          "Inténtalo de nuevo en unos minutos.";
      }
      return "Comprobando si el envío por correo está activado…";
    }

    return {
      normalizarClave, claveCancion, limpiarCancion, limpiarEstado,
      fusionarEstados, resumenEstadisticas, portadaSegura, estadoVacio,
      esAdministrador, puedeGestionarUsuario, tokenRecuperacionDesdeUrl,
      textoEstadoEnvioRecuperacion, cambiosDuranteSincronizacion,
      hayCambiosSincronizacion, fechaTexto
    };
  })();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = logica;
    return;
  }
  if (typeof document === "undefined") return;

  const BASE_API = "https://kebrao-stream.pages.dev/api";
  const CLAVE_BIBLIOTECA = "kebrao_cuenta_biblioteca";
  const CLAVE_INVITADO = "kebrao_cuenta_invitado";
  const CLAVE_PROPIETARIO = "kebrao_cuenta_propietario";
  const CLAVE_ULTIMA_SINCRONIZACION = "kebrao_cuenta_ultima_sincronizacion";
  const CLAVE_TOKEN = "kebrao_token_sesion";
  const CLAVE_PERFIL = "kebrao_perfil_sesion";
  const MODOS = ["natural", "clarity", "bass", "voice"];
  const $ = id => document.getElementById(id);

  let estado = leerBiblioteca();
  let perfil = leerPerfil();
  let vistaMeGusta = false;
  let sincronizacionEnEspera = false;
  let sincronizando = false;
  let temporizadorSincronizacion = 0;
  let aplicandoAjustesRemotos = false;
  let tokenRecuperacion = "";
  let correoRecuperacionActivado = null;
  let usuariosAdminCargados = false;
  let cargandoUsuariosAdmin = false;
  let accediendo = false;

  function leerJson(almacen, clave, defecto) {
    try {
      const valor = almacen.getItem(clave);
      return valor === null ? defecto : JSON.parse(valor);
    } catch {
      return defecto;
    }
  }

  function guardarJson(almacen, clave, valor) {
    try {
      almacen.setItem(clave, JSON.stringify(valor));
    } catch {}
  }

  function leerBiblioteca() {
    return logica.limpiarEstado(leerJson(localStorage, CLAVE_BIBLIOTECA, logica.estadoVacio()));
  }

  function guardarBiblioteca() {
    estado = logica.limpiarEstado(estado);
    guardarJson(localStorage, CLAVE_BIBLIOTECA, estado);
  }

  function leerPerfil() {
    const guardado = leerJson(sessionStorage, CLAVE_PERFIL, null);
    return guardado && typeof guardado === "object" ? guardado : null;
  }

  function tokenActual() {
    try {
      return sessionStorage.getItem(CLAVE_TOKEN) || "";
    } catch {
      return "";
    }
  }

  function haySesion() {
    return Boolean(tokenActual() && perfil);
  }

  function esInvitado() {
    try {
      return localStorage.getItem(CLAVE_INVITADO) === "1";
    } catch {
      return false;
    }
  }

  function mensaje(texto, tipo = "") {
    const elemento = $("cuentaMensaje");
    elemento.textContent = texto || "";
    elemento.className = "cuenta-mensaje" + (tipo ? " " + tipo : "");
  }

  function mensajeAdmin(texto, tipo = "") {
    const elemento = $("adminMensaje");
    if (!elemento) return;
    elemento.textContent = texto || "";
    elemento.className = "cuenta-mensaje" + (tipo ? " " + tipo : "");
  }

  function manejarSesionCaducada(fallo) {
    if (!fallo || fallo.codigo !== 401) return false;
    limpiarSesion();
    pintarTodo();
    mensaje("Tu sesión ha caducado. Inicia sesión de nuevo; tu biblioteca sigue en este navegador.", "error");
    return true;
  }

  function ocupados(valor) {
    document.querySelectorAll("[data-cuenta-ocupable]").forEach(boton => {
      boton.disabled = valor;
    });
  }

  async function peticion(ruta, opciones = {}) {
    const cabeceras = { "Content-Type": "application/json" };
    if (opciones.autenticada) cabeceras.Authorization = "Bearer " + tokenActual();
    let respuesta;
    try {
      respuesta = await fetch(BASE_API + ruta, {
        method: opciones.metodo || "GET",
        headers: cabeceras,
        body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
        cache: "no-store"
      });
    } catch {
      throw new Error("No se ha podido conectar con tu cuenta. La radio sigue funcionando.");
    }
    let datos = {};
    try {
      datos = await respuesta.json();
    } catch {}
    if (!respuesta.ok) {
      const fallo = new Error(datos.error || "La cuenta no ha podido completar la operación.");
      fallo.codigo = respuesta.status;
      throw fallo;
    }
    return datos;
  }

  function guardarSesion(datos) {
    const token = datos.sesion?.token || datos.token || "";
    if (!token || !datos.usuario) throw new Error("El servidor no ha devuelto una sesión válida.");
    perfil = datos.usuario;
    usuariosAdminCargados = false;
    try {
      sessionStorage.setItem(CLAVE_TOKEN, token);
      sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfil));
      localStorage.removeItem(CLAVE_INVITADO);
    } catch {}
  }

  function limpiarSesion() {
    perfil = null;
    sincronizacionEnEspera = false;
    usuariosAdminCargados = false;
    try {
      sessionStorage.removeItem(CLAVE_TOKEN);
      sessionStorage.removeItem(CLAVE_PERFIL);
    } catch {}
  }

  function ajustesWebActuales() {
    const ganancia = Math.max(0, Math.min(15,
      Math.round(Number(leerJson(localStorage, "kebrao_gain", 9)) || 0)));
    const modoGuardado = leerJson(localStorage, "kebrao_mode", "natural");
    const modo = Math.max(0, MODOS.indexOf(modoGuardado));
    return { ganancia, modo };
  }

  function prepararAjustesParaSincronizar() {
    const actuales = ajustesWebActuales();
    const previos = estado.ajustes || {};
    const valores = {
      sonido_eq: String(actuales.modo),
      ganancia_db: String(actuales.ganancia)
    };
    for (const [clave, valor] of Object.entries(valores)) {
      if (!previos[clave]) {
        estado.ajustes[clave] = { valor, actualizadoEn: 0 };
      }
    }
  }

  function aplicarAjustesRemotos() {
    const sonido = estado.ajustes.sonido_eq;
    const ganancia = estado.ajustes.ganancia_db;
    const ajustes = {};
    if (sonido && /^\d+$/.test(sonido.valor)) {
      const indice = Number(sonido.valor);
      if (indice >= 0 && indice < MODOS.length) ajustes.modo = MODOS[indice];
    }
    if (ganancia && /^\d+$/.test(ganancia.valor)) {
      ajustes.ganancia = Math.max(0, Math.min(15, Number(ganancia.valor)));
    }
    if (Object.keys(ajustes).length && typeof window.aplicarAjustesCuenta === "function") {
      aplicandoAjustesRemotos = true;
      try {
        window.aplicarAjustesCuenta(ajustes);
      } finally {
        aplicandoAjustesRemotos = false;
      }
    }
  }

  function propietarioLocal() {
    try {
      return localStorage.getItem(CLAVE_PROPIETARIO) || "";
    } catch {
      return "";
    }
  }

  function marcarPropietario() {
    if (!perfil?.correo) return;
    try {
      localStorage.setItem(CLAVE_PROPIETARIO, perfil.correo.toLowerCase());
    } catch {}
  }

  function hayBibliotecaLocal() {
    return estado.canciones.length > 0 || estado.borradas.length > 0;
  }

  async function sincronizar(modo = "fusionar", avisar = true) {
    if (!haySesion() || sincronizando) return false;
    if (sincronizacionEnEspera && modo === "fusionar") return false;
    sincronizando = true;
    ocupados(true);
    if (avisar) mensaje("Sincronizando tu biblioteca…");
    let necesitaResincronizar = false;
    try {
      prepararAjustesParaSincronizar();
      const enviado = logica.limpiarEstado(estado);
      const datos = modo === "soloCuenta"
        ? await peticion("/sincronizacion", { autenticada: true })
        : await peticion("/sincronizacion", {
            metodo: "POST",
            autenticada: true,
            cuerpo: {
              canciones: enviado.canciones,
              borradas: enviado.borradas,
              estadisticas: enviado.estadisticas,
              ajustes: enviado.ajustes,
              sincronizadoEn: Date.now()
            }
          });
      const cambios = logica.cambiosDuranteSincronizacion(enviado, estado);
      necesitaResincronizar = logica.hayCambiosSincronizacion(cambios);
      estado = logica.fusionarEstados(datos, cambios);
      guardarBiblioteca();
      marcarPropietario();
      aplicarAjustesRemotos();
      sincronizacionEnEspera = false;
      try {
        localStorage.setItem(CLAVE_ULTIMA_SINCRONIZACION, String(Date.now()));
      } catch {}
      pintarTodo();
      if (avisar) mensaje("Biblioteca sincronizada con tu cuenta.", "bien");
      return true;
    } catch (fallo) {
      if (manejarSesionCaducada(fallo)) {
      } else if (avisar) {
        mensaje(fallo.message, "error");
      }
      return false;
    } finally {
      sincronizando = false;
      ocupados(false);
      if (necesitaResincronizar) programarSincronizacion();
    }
  }

  function programarSincronizacion() {
    if (!haySesion() || sincronizacionEnEspera) return;
    clearTimeout(temporizadorSincronizacion);
    temporizadorSincronizacion = setTimeout(() => sincronizar("fusionar", false), 900);
  }

  async function trasAcceso(cuentaNueva) {
    pintarTodo();
    const propietario = propietarioLocal();
    const correo = String(perfil.correo || "").toLowerCase();
    if (hayBibliotecaLocal() && propietario !== correo) {
      sincronizacionEnEspera = true;
      $("cuentaEleccion").classList.remove("hidden");
      $("cuentaEleccionTexto").textContent = cuentaNueva
        ? "Tu cuenta está creada. En este navegador ya hay una biblioteca local. ¿La pasamos a tu cuenta o empiezas solo con la cuenta?"
        : "Sesión iniciada. En este navegador hay una biblioteca local que no consta como de esta cuenta. ¿La pasamos a tu cuenta o cargas solo la cuenta?";
      mensaje(cuentaNueva ? "Cuenta creada." : "Sesión iniciada.", "bien");
      return;
    }
    $("cuentaEleccion").classList.add("hidden");
    await sincronizar("fusionar");
  }

  async function acceder(crear) {
    if (accediendo) return;
    accediendo = true;
    try {
      await accederInterno(crear);
    } finally {
      accediendo = false;
    }
  }

  async function accederInterno(crear) {
    const correo = $("cuentaCorreo").value.trim();
    const contrasena = $("cuentaContrasena").value;
    const nombre = $("cuentaNombre").value.trim();
    if (!correo || !contrasena) {
      mensaje("Escribe tu correo y tu contraseña.", "error");
      return;
    }
    if (crear && contrasena.length < 10) {
      mensaje("La contraseña debe tener al menos 10 caracteres.", "error");
      return;
    }
    ocupados(true);
    mensaje(crear ? "Creando tu cuenta…" : "Iniciando sesión…");
    try {
      const datos = await peticion(crear ? "/registro" : "/acceso", {
        metodo: "POST",
        cuerpo: { correo, contrasena, nombre: crear ? nombre : "", dispositivo: "Web" }
      });
      guardarSesion(datos);
      $("cuentaContrasena").value = "";
      await trasAcceso(crear);
    } catch (fallo) {
      mensaje(fallo.message, "error");
    } finally {
      ocupados(false);
      pintarCuenta();
    }
  }

  function entrarComoInvitado() {
    try {
      localStorage.setItem(CLAVE_INVITADO, "1");
    } catch {}
    pintarTodo();
    mensaje("Estás como invitado. Tu biblioteca quedará solo en este navegador.", "bien");
    $("biblioteca").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function cerrarSesion() {
    ocupados(true);
    try {
      if (tokenActual()) await peticion("/salir", { metodo: "POST", autenticada: true, cuerpo: {} });
    } catch {}
    limpiarSesion();
    ocupados(false);
    pintarTodo();
    mensaje("Sesión cerrada. Tu biblioteca sigue guardada en este navegador.", "bien");
  }

  async function cambiarContrasena() {
    const actual = $("cuentaContrasenaActual").value;
    const nueva = $("cuentaContrasenaNueva").value;
    if (!actual || nueva.length < 10) {
      mensaje("Escribe tu contraseña actual y una nueva de al menos 10 caracteres.", "error");
      return;
    }
    ocupados(true);
    try {
      await peticion("/cambiar-contrasena", {
        metodo: "POST", autenticada: true, cuerpo: { actual, nueva }
      });
      $("cuentaContrasenaActual").value = "";
      $("cuentaContrasenaNueva").value = "";
      mensaje("Contraseña cambiada. Las demás sesiones se han cerrado.", "bien");
    } catch (fallo) {
      if (!manejarSesionCaducada(fallo)) mensaje(fallo.message, "error");
    } finally {
      ocupados(false);
    }
  }

  async function borrarCuenta() {
    const contrasena = $("cuentaContrasenaBorrar").value;
    if (!contrasena) {
      mensaje("Escribe tu contraseña para borrar la cuenta.", "error");
      return;
    }
    if (!confirm("Se borrará tu cuenta y los datos sincronizados en el servidor. La biblioteca de este navegador se conservará. Esto no se puede deshacer.")) return;
    ocupados(true);
    try {
      await peticion("/cuenta", {
        metodo: "DELETE", autenticada: true, cuerpo: { contrasena }
      });
      $("cuentaContrasenaBorrar").value = "";
      limpiarSesion();
      try {
        localStorage.setItem(CLAVE_INVITADO, "1");
        localStorage.removeItem(CLAVE_PROPIETARIO);
      } catch {}
      pintarTodo();
      mensaje("Cuenta borrada. Tu biblioteca sigue guardada en este navegador.", "bien");
    } catch (fallo) {
      if (!manejarSesionCaducada(fallo)) mensaje(fallo.message, "error");
    } finally {
      ocupados(false);
    }
  }


  function pintarEstadoEnvioRecuperacion() {
    $("recuperacionEstadoEnvio").textContent =
      logica.textoEstadoEnvioRecuperacion(correoRecuperacionActivado);
  }

  async function consultarCorreoRecuperacion() {
    try {
      const datos = await peticion("/salud");
      correoRecuperacionActivado = datos.correoRecuperacion === true;
    } catch {
      correoRecuperacionActivado = "desconocido";
    }
    pintarEstadoEnvioRecuperacion();
  }

  async function pedirRecuperacion() {
    const correo = $("recuperacionCorreo").value.trim();
    if (!correo || !correo.includes("@")) {
      mensaje("Escribe el correo de tu cuenta.", "error");
      return;
    }
    ocupados(true);
    mensaje("Pidiendo el enlace de recuperación…");
    try {
      const datos = await peticion("/recuperacion", { metodo: "POST", cuerpo: { correo } });
      correoRecuperacionActivado = datos.envioActivado === true;
      pintarEstadoEnvioRecuperacion();
      if (correoRecuperacionActivado) {
        mensaje("Si ese correo tiene una cuenta, el enlace de recuperación llegará a esa dirección. " +
          "Caduca en 30 minutos.", "bien");
      } else {
        mensaje("Petición registrada, pero el envío por correo aún no está activado, así que todavía " +
          "no podemos mandarte el enlace. No se ha enviado ningún correo.", "error");
      }
    } catch (fallo) {
      mensaje(fallo.message, "error");
    } finally {
      ocupados(false);
    }
  }

  async function confirmarRecuperacion() {
    const nueva = $("recuperacionContrasenaNueva").value;
    const repetida = $("recuperacionContrasenaRepetida").value;
    if (!tokenRecuperacion) {
      mensaje("Este enlace de recuperación ya no está disponible. Pide uno nuevo.", "error");
      return;
    }
    if (nueva.length < 10) {
      mensaje("La contraseña nueva debe tener al menos 10 caracteres.", "error");
      return;
    }
    if (nueva !== repetida) {
      mensaje("Las dos contraseñas no coinciden.", "error");
      return;
    }
    ocupados(true);
    mensaje("Guardando tu contraseña nueva…");
    try {
      await peticion("/recuperacion/confirmar", {
        metodo: "POST", cuerpo: { token: tokenRecuperacion, contrasenaNueva: nueva }
      });
      tokenRecuperacion = "";
      $("recuperacionContrasenaNueva").value = "";
      $("recuperacionContrasenaRepetida").value = "";
      $("recuperacionConfirmarPanel").classList.add("hidden");
      try { localStorage.removeItem(CLAVE_INVITADO); } catch {}
      limpiarSesion();
      pintarTodo();
      mensaje("Contraseña cambiada. Inicia sesión con la nueva; las sesiones anteriores se han cerrado.", "bien");
      $("cuentaCorreo").focus();
    } catch (fallo) {
      mensaje(fallo.message, "error");
    } finally {
      ocupados(false);
    }
  }

  function detectarTokenRecuperacion() {
    tokenRecuperacion = logica.tokenRecuperacionDesdeUrl(location.href);
    if (!tokenRecuperacion) return;
    try {
      const url = new URL(location.href);
      url.searchParams.delete("recuperacion");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {}
    $("recuperacionConfirmarPanel").classList.remove("hidden");
    $("cuenta").scrollIntoView({ behavior: "smooth", block: "start" });
    $("recuperacionContrasenaNueva").focus();
  }

  async function cargarUsuariosAdmin(forzar = false) {
    if (!haySesion() || !logica.esAdministrador(perfil) || cargandoUsuariosAdmin) return;
    if (usuariosAdminCargados && !forzar) return;
    cargandoUsuariosAdmin = true;
    mensajeAdmin("Cargando usuarios…");
    try {
      const datos = await peticion("/admin/usuarios", { autenticada: true });
      usuariosAdminCargados = true;
      pintarUsuariosAdmin(Array.isArray(datos.usuarios) ? datos.usuarios : []);
      mensajeAdmin("");
    } catch (fallo) {
      if (fallo.codigo === 403) {
        perfil = { ...perfil, rol: "usuario" };
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
        pintarTodo();
        mensaje("Tu cuenta ya no tiene permisos de administrador.", "error");
      } else if (!manejarSesionCaducada(fallo)) {
        mensajeAdmin(fallo.message, "error");
      }
    } finally {
      cargandoUsuariosAdmin = false;
    }
  }

  function pintarUsuariosAdmin(usuarios) {
    const lista = $("adminLista");
    lista.replaceChildren();
    if (!usuarios.length) {
      lista.append(textoElemento("div", "biblioteca-vacia", "Todavía no hay usuarios registrados."));
      return;
    }
    for (const usuario of usuarios) {
      const fila = document.createElement("article");
      fila.className = "admin-usuario";
      const datos = document.createElement("div");
      datos.append(textoElemento("div", "admin-nombre", usuario.nombre || "Sin nombre"));
      datos.append(textoElemento("div", "admin-correo", usuario.correo || ""));
      const estado = document.createElement("div");
      estado.className = "cuenta-estado";
      estado.append(textoElemento("span",
        "cuenta-insignia" + (usuario.rol === "administrador" ? " fuerte" : ""),
        usuario.rol === "administrador" ? "Administrador" : "Usuario"));
      if (usuario.identificador === perfil.identificador) {
        estado.append(textoElemento("span", "cuenta-insignia fuerte", "Tu cuenta"));
      }
      datos.append(estado);
      datos.append(textoElemento("div", "admin-meta",
        "Alta: " + (fechaTexto(usuario.creadoEn) || "sin fecha") +
        " · Último acceso: " + (fechaTexto(usuario.ultimoAccesoEn) || "sin acceso registrado")));
      fila.append(datos);
      const acciones = document.createElement("div");
      acciones.className = "admin-acciones";
      const gestionable = logica.puedeGestionarUsuario(perfil, usuario);
      const rolBoton = textoElemento("button", "cuenta-boton",
        usuario.rol === "administrador" ? "Quitar administrador" : "Hacer administrador");
      rolBoton.type = "button";
      rolBoton.disabled = !gestionable;
      if (!gestionable) rolBoton.title = "Tu propia cuenta está protegida en el panel.";
      rolBoton.addEventListener("click", () => cambiarRolUsuario(usuario));
      const borrarBoton = textoElemento("button", "cuenta-boton peligro", "Borrar usuario");
      borrarBoton.type = "button";
      borrarBoton.disabled = !gestionable;
      if (!gestionable) borrarBoton.title = "Tu propia cuenta está protegida en el panel.";
      borrarBoton.addEventListener("click", () => borrarUsuarioAdmin(usuario));
      acciones.append(rolBoton, borrarBoton);
      fila.append(acciones);
      lista.append(fila);
    }
  }

  async function cambiarRolUsuario(usuario) {
    if (!logica.puedeGestionarUsuario(perfil, usuario)) return;
    const rolNuevo = usuario.rol === "administrador" ? "usuario" : "administrador";
    const texto = rolNuevo === "administrador"
      ? "¿Hacer administrador a " + usuario.correo + "? Podrá gestionar usuarios."
      : "¿Quitar el rol de administrador a " + usuario.correo + "?";
    if (!confirm(texto)) return;
    ocupados(true);
    document.querySelectorAll(".admin-acciones button").forEach(boton => { boton.disabled = true; });
    try {
      await peticion("/admin/usuarios/" + encodeURIComponent(usuario.identificador), {
        metodo: "PATCH", autenticada: true, cuerpo: { rol: rolNuevo }
      });
      usuariosAdminCargados = false;
      await cargarUsuariosAdmin(true);
      mensajeAdmin(rolNuevo === "administrador"
        ? usuario.correo + " ahora es administrador."
        : usuario.correo + " ya no es administrador.", "bien");
    } catch (fallo) {
      if (!manejarSesionCaducada(fallo)) mensajeAdmin(fallo.message, "error");
    } finally {
      ocupados(false);
    }
  }

  async function borrarUsuarioAdmin(usuario) {
    if (!logica.puedeGestionarUsuario(perfil, usuario)) return;
    if (!confirm("Se borrará la cuenta de " + usuario.correo + " y todos sus datos sincronizados " +
      "(biblioteca, estadísticas, ajustes y sesiones). Esto no se puede deshacer. ¿Continuar?")) return;
    ocupados(true);
    document.querySelectorAll(".admin-acciones button").forEach(boton => { boton.disabled = true; });
    try {
      await peticion("/admin/usuarios/" + encodeURIComponent(usuario.identificador), {
        metodo: "DELETE", autenticada: true
      });
      usuariosAdminCargados = false;
      await cargarUsuariosAdmin(true);
      mensajeAdmin("Usuario " + usuario.correo + " borrado con sus datos.", "bien");
    } catch (fallo) {
      if (!manejarSesionCaducada(fallo)) mensajeAdmin(fallo.message, "error");
    } finally {
      ocupados(false);
    }
  }

  function textoElemento(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    elemento.textContent = texto;
    return elemento;
  }

  const fechaTexto = logica.fechaTexto;

  function duracionTexto(segundos) {
    if (segundos < 60) return segundos + " s";
    const minutos = Math.floor(segundos / 60);
    if (minutos < 60) return minutos + " min";
    const horas = Math.floor(minutos / 60);
    const resto = minutos % 60;
    return horas + " h" + (resto ? " " + resto + " min" : "");
  }

  function pintarCuenta() {
    const sesion = haySesion();
    const invitado = !sesion && esInvitado();
    $("cuentaAcceso").textContent = sesion
      ? (perfil.nombre || perfil.correo || "Cuenta")
      : invitado ? "Invitado" : "Cuenta";
    $("cuentaSinSesion").classList.toggle("hidden", sesion || invitado);
    $("cuentaInvitado").classList.toggle("hidden", !invitado);
    $("cuentaConSesion").classList.toggle("hidden", !sesion);
    if (!sesion) $("cuentaEleccion").classList.add("hidden");
    const administrador = sesion && logica.esAdministrador(perfil);
    $("panelAdmin").classList.toggle("hidden", !administrador);
    if (administrador) cargarUsuariosAdmin();
    if (sesion) {
      $("cuentaNombreVisible").textContent = perfil.nombre || "Tu cuenta KEBRAO";
      $("cuentaCorreoVisible").textContent = perfil.correo || "";
      $("cuentaRol").textContent = perfil.rol === "administrador" ? "Administrador" : "Usuario";
      const ultima = Number(localStorage.getItem(CLAVE_ULTIMA_SINCRONIZACION) || 0);
      $("cuentaUltimaSincronizacion").textContent = sincronizacionEnEspera
        ? "Sincronización en espera"
        : ultima ? "Sincronizado " + fechaTexto(ultima) : "Sin sincronizar todavía";
    }
  }

  function cancionesVisibles() {
    const busqueda = logica.normalizarClave($("bibliotecaBuscar").value);
    return estado.canciones.filter(cancion =>
      cancion.favorito === vistaMeGusta &&
      (!busqueda || logica.normalizarClave(cancion.artista + " " + cancion.titulo).includes(busqueda))
    );
  }

  function pintarBiblioteca() {
    $("bibliotecaHistorial").setAttribute("aria-selected", String(!vistaMeGusta));
    $("bibliotecaMeGusta").setAttribute("aria-selected", String(vistaMeGusta));
    const totalHistorial = estado.canciones.filter(cancion => !cancion.favorito).length;
    const totalMeGusta = estado.canciones.filter(cancion => cancion.favorito).length;
    $("bibliotecaResumen").textContent = totalHistorial + " en historial · " +
      totalMeGusta + " en Me gusta" + (haySesion() ? " · sincronizado con tu cuenta" : " · solo en este navegador");
    $("bibliotecaBorrar").textContent = vistaMeGusta ? "Borrar Me gusta" : "Borrar historial";
    const lista = $("bibliotecaLista");
    lista.replaceChildren();
    const visibles = cancionesVisibles();
    if (!visibles.length) {
      const vacia = textoElemento("div", "biblioteca-vacia", $("bibliotecaBuscar").value.trim()
        ? "Ninguna canción coincide con esa búsqueda."
        : vistaMeGusta
          ? "Todavía no tienes canciones en Me gusta. Toca el corazón de una canción del historial para guardarla aquí."
          : haySesion()
            ? "Tu historial está vacío. Las canciones que identifiques en la app aparecerán aquí al sincronizar."
            : "Tu historial local está vacío. Inicia sesión para ver el de tu cuenta o sigue como invitado.");
      lista.append(vacia);
      return;
    }
    for (const cancion of visibles) {
      const fila = document.createElement("article");
      fila.className = "cancion";
      const portadaUrl = logica.portadaSegura(cancion.caratula);
      if (portadaUrl) {
        const imagen = document.createElement("img");
        imagen.className = "cancion-portada";
        imagen.src = portadaUrl;
        imagen.alt = "";
        imagen.loading = "lazy";
        imagen.referrerPolicy = "no-referrer";
        fila.append(imagen);
      } else {
        fila.append(textoElemento("div", "cancion-portada", "K"));
      }
      const centro = document.createElement("div");
      centro.append(textoElemento("div", "cancion-titulo", cancion.titulo));
      centro.append(textoElemento("div", "cancion-artista", cancion.artista));
      const datos = [fechaTexto(cancion.momento), "×" + cancion.veces,
        cancion.genero, cancion.album, cancion.sello, cancion.lanzamiento].filter(Boolean);
      centro.append(textoElemento("div", "cancion-meta", datos.join(" · ")));
      const enlaces = document.createElement("div");
      enlaces.className = "cancion-enlaces";
      const consulta = encodeURIComponent(cancion.artista + " " + cancion.titulo);
      for (const [nombre, url] of [
        ["YouTube Music", "https://music.youtube.com/search?q=" + consulta],
        ["SoundCloud", "https://soundcloud.com/search?q=" + consulta]
      ]) {
        const enlace = textoElemento("a", "", nombre);
        enlace.href = url;
        enlace.target = "_blank";
        enlace.rel = "noopener noreferrer";
        enlaces.append(enlace);
      }
      centro.append(enlaces);
      fila.append(centro);
      const acciones = document.createElement("div");
      acciones.className = "cancion-acciones";
      const corazon = textoElemento("button", "cancion-accion" + (cancion.favorito ? " activa" : ""),
        cancion.favorito ? "♥" : "♡");
      corazon.type = "button";
      corazon.title = cancion.favorito ? "Quitar de Me gusta" : "Añadir a Me gusta";
      corazon.setAttribute("aria-label", corazon.title + ": " + cancion.artista + " - " + cancion.titulo);
      corazon.addEventListener("click", () => alternarMeGusta(cancion));
      const borrar = textoElemento("button", "cancion-accion", "×");
      borrar.type = "button";
      borrar.title = "Borrar canción";
      borrar.setAttribute("aria-label", "Borrar " + cancion.artista + " - " + cancion.titulo);
      borrar.addEventListener("click", () => borrarCancion(cancion));
      acciones.append(corazon, borrar);
      fila.append(acciones);
      lista.append(fila);
    }
  }

  function pintarEstadisticas() {
    const resumen = logica.resumenEstadisticas(estado);
    $("estadisticaEscucha").textContent = duracionTexto(resumen.segundos);
    $("estadisticaIdentificadas").textContent = String(resumen.identificaciones);
    $("estadisticaAcierto").textContent = resumen.porcentaje === null ? "—" : resumen.porcentaje + "%";
    $("estadisticaDias").textContent = String(resumen.diasConEscucha);
    const artistas = $("estadisticaArtistas");
    artistas.replaceChildren();
    if (!resumen.artistas.length) {
      artistas.append(textoElemento("li", "", "Aún no hay canciones identificadas."));
    } else {
      for (const elemento of resumen.artistas) {
        const fila = document.createElement("li");
        fila.append(textoElemento("b", "", elemento.artista));
        fila.append(document.createTextNode(" · ×" + elemento.veces));
        artistas.append(fila);
      }
    }
    const canciones = $("estadisticaCanciones");
    canciones.replaceChildren();
    if (!resumen.canciones.length) {
      canciones.append(textoElemento("li", "", "Aún no hay canciones identificadas."));
    } else {
      for (const cancion of resumen.canciones) {
        const fila = document.createElement("li");
        fila.append(textoElemento("b", "", cancion.titulo));
        fila.append(document.createTextNode(" · " + cancion.artista + " · ×" + cancion.veces));
        canciones.append(fila);
      }
    }
  }

  function pintarTodo() {
    pintarCuenta();
    pintarBiblioteca();
    pintarEstadisticas();
  }

  function alternarMeGusta(objetivo) {
    const clave = logica.claveCancion(objetivo);
    const cancion = estado.canciones.find(elemento => logica.claveCancion(elemento) === clave);
    if (!cancion) return;
    cancion.favorito = !cancion.favorito;
    cancion.actualizadoEn = Date.now();
    guardarBiblioteca();
    pintarTodo();
    mensaje(cancion.favorito ? "Añadida a Me gusta." : "Eliminada de Me gusta.", "bien");
    programarSincronizacion();
  }

  function borrarCancion(objetivo) {
    if (!confirm("¿Borrar «" + objetivo.artista + " - " + objetivo.titulo + "» de tu biblioteca?")) return;
    const clave = logica.claveCancion(objetivo);
    estado.canciones = estado.canciones.filter(cancion => logica.claveCancion(cancion) !== clave);
    estado.borradas = estado.borradas.filter(borrada => logica.claveCancion(borrada) !== clave);
    estado.borradas.push({
      artista: objetivo.artista, titulo: objetivo.titulo, borradoEn: Date.now()
    });
    guardarBiblioteca();
    pintarTodo();
    mensaje("Canción borrada.", "bien");
    programarSincronizacion();
  }

  function borrarVista() {
    const objetivos = estado.canciones.filter(cancion => cancion.favorito === vistaMeGusta);
    if (!objetivos.length) {
      mensaje(vistaMeGusta ? "Me gusta ya está vacío." : "El historial ya está vacío.");
      return;
    }
    const nombre = vistaMeGusta ? "Me gusta" : "el historial";
    if (!confirm("Se borrarán " + objetivos.length + " canciones de " + nombre + ". ¿Continuar?")) return;
    const ahora = Date.now();
    for (const cancion of objetivos) {
      estado.borradas.push({ artista: cancion.artista, titulo: cancion.titulo, borradoEn: ahora });
    }
    estado.canciones = estado.canciones.filter(cancion => cancion.favorito !== vistaMeGusta);
    guardarBiblioteca();
    pintarTodo();
    mensaje(vistaMeGusta ? "Me gusta borrado." : "Historial borrado.", "bien");
    programarSincronizacion();
  }

  function exportarVista() {
    const visibles = cancionesVisibles();
    if (!visibles.length) {
      mensaje("No hay canciones para exportar en esta vista.", "error");
      return;
    }
    const titulo = vistaMeGusta ? "Me gusta · KEBRAO" : "Historial · KEBRAO";
    const lineas = visibles.map(cancion =>
      fechaTexto(cancion.momento) + " · " + cancion.artista + " - " + cancion.titulo +
      " · ×" + cancion.veces + (cancion.favorito ? " · ♥" : ""));
    const blob = new Blob([[titulo, ...lineas].join("\n")], { type: "text/plain;charset=utf-8" });
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blob);
    enlace.download = vistaMeGusta ? "kebrao-me-gusta.txt" : "kebrao-historial.txt";
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  }

  function enlazarEventos() {
    $("cuentaAcceso").addEventListener("click", () => {
      $("cuenta").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("cuentaInvitadoBoton").addEventListener("click", entrarComoInvitado);
    $("cuentaInvitadoAcceder").addEventListener("click", () => {
      try { localStorage.removeItem(CLAVE_INVITADO); } catch {}
      pintarTodo();
      $("cuentaCorreo").focus();
    });
    $("cuentaFormulario").addEventListener("submit", evento => {
      evento.preventDefault();
      acceder(evento.submitter?.id === "cuentaCrear");
    });
    $("cuentaPasarLocal").addEventListener("click", async () => {
      $("cuentaEleccion").classList.add("hidden");
      sincronizacionEnEspera = false;
      await sincronizar("fusionar");
    });
    $("cuentaSoloCuenta").addEventListener("click", async () => {
      if (!confirm("Se descartará la biblioteca local de este navegador y se cargará solo la de tu cuenta. ¿Continuar?")) return;
      $("cuentaEleccion").classList.add("hidden");
      sincronizacionEnEspera = false;
      await sincronizar("soloCuenta");
    });
    $("cuentaAhoraNo").addEventListener("click", () => {
      $("cuentaEleccion").classList.add("hidden");
      pintarCuenta();
      mensaje("Sincronización en espera. Pulsa Sincronizar ahora cuando quieras decidir.");
    });
    $("cuentaSincronizar").addEventListener("click", async () => {
      if (sincronizacionEnEspera) {
        $("cuentaEleccion").classList.remove("hidden");
        $("cuentaEleccion").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      await sincronizar("fusionar");
    });
    $("cuentaSalir").addEventListener("click", cerrarSesion);
    $("cuentaCambiarContrasena").addEventListener("click", cambiarContrasena);
    $("cuentaBorrar").addEventListener("click", borrarCuenta);
    $("recuperacionAbrir").addEventListener("click", () => {
      const panel = $("recuperacionPanel");
      const abrir = panel.classList.contains("hidden");
      panel.classList.toggle("hidden", !abrir);
      $("recuperacionAbrir").setAttribute("aria-expanded", String(abrir));
      if (abrir) {
        if (!$("recuperacionCorreo").value) $("recuperacionCorreo").value = $("cuentaCorreo").value;
        pintarEstadoEnvioRecuperacion();
        consultarCorreoRecuperacion();
        $("recuperacionCorreo").focus();
      }
    });
    $("recuperacionPedir").addEventListener("click", pedirRecuperacion);
    $("recuperacionConfirmar").addEventListener("click", confirmarRecuperacion);
    $("recuperacionCancelar").addEventListener("click", () => {
      tokenRecuperacion = "";
      $("recuperacionContrasenaNueva").value = "";
      $("recuperacionContrasenaRepetida").value = "";
      $("recuperacionConfirmarPanel").classList.add("hidden");
      mensaje("Recuperación cancelada. Tu contraseña sigue igual.");
    });
    $("adminActualizar").addEventListener("click", () => cargarUsuariosAdmin(true));
    $("bibliotecaHistorial").addEventListener("click", () => {
      vistaMeGusta = false;
      pintarBiblioteca();
    });
    $("bibliotecaMeGusta").addEventListener("click", () => {
      vistaMeGusta = true;
      pintarBiblioteca();
    });
    $("bibliotecaBuscar").addEventListener("input", pintarBiblioteca);
    $("bibliotecaExportar").addEventListener("click", exportarVista);
    $("bibliotecaBorrar").addEventListener("click", borrarVista);
    addEventListener("kebrao-ajustes", evento => {
      if (aplicandoAjustesRemotos || evento.detail?.desdeCuenta) return;
      const ahora = Date.now();
      estado.ajustes.sonido_eq = {
        valor: String(Math.max(0, MODOS.indexOf(evento.detail.modo))), actualizadoEn: ahora
      };
      estado.ajustes.ganancia_db = {
        valor: String(evento.detail.ganancia), actualizadoEn: ahora
      };
      guardarBiblioteca();
      programarSincronizacion();
    });
  }

  async function iniciar() {
    enlazarEventos();
    pintarTodo();
    detectarTokenRecuperacion();
    if (!haySesion()) return;
    try {
      const datos = await peticion("/perfil", { autenticada: true });
      if (datos.usuario) {
        perfil = datos.usuario;
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      }
      pintarTodo();
      const propietario = propietarioLocal();
      if (hayBibliotecaLocal() && propietario &&
          propietario !== String(perfil.correo || "").toLowerCase()) {
        sincronizacionEnEspera = true;
        $("cuentaEleccion").classList.remove("hidden");
        $("cuentaEleccionTexto").textContent =
          "La biblioteca local de este navegador no consta como de esta cuenta. ¿La pasamos a tu cuenta o cargas solo la cuenta?";
        pintarCuenta();
        return;
      }
      await sincronizar("fusionar", false);
    } catch (fallo) {
      manejarSesionCaducada(fallo);
    }
  }

  iniciar();
})();
