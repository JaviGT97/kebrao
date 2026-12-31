(() => {
  "use strict";

  const logica = (() => {
    const ETIQUETAS_EVENTO = {
      registro: "Registro de cuenta",
      acceso_correcto: "Acceso correcto",
      acceso_fallido: "Acceso fallido",
      acceso_bloqueado: "Acceso bloqueado",
      cierre_sesion: "Cierre de sesión",
      cierre_todas_sesiones: "Cierre de todas las sesiones",
      cambio_contrasena: "Cambio de contraseña",
      cambio_nombre: "Cambio de nombre",
      cambio_ranking: "Cambio de visibilidad en el ranking",
      cambio_foto: "Cambio de foto de perfil",
      sincronizacion: "Sincronización",
      recuperacion_solicitada: "Recuperación solicitada",
      recuperacion_completada: "Recuperación completada",
      cuenta_borrada: "Cuenta borrada",
      admin_usuario_creado: "Admin: usuario creado",
      admin_usuario_actualizado: "Admin: usuario actualizado",
      admin_usuario_bloqueado: "Admin: usuario bloqueado",
      admin_usuario_desbloqueado: "Admin: usuario desbloqueado",
      admin_usuario_borrado: "Admin: usuario borrado",
      admin_rol_cambiado: "Admin: rol cambiado",
      admin_nombre_cambiado: "Admin: nombre cambiado",
      admin_contrasena_restablecida: "Admin: contraseña restablecida",
      admin_enlace_recuperacion: "Admin: enlace de recuperación",
      admin_sesion_revocada: "Admin: sesión revocada",
      admin_sesiones_revocadas: "Admin: sesiones revocadas",
      admin_ranking_oculto: "Admin: oculto en el ranking",
      admin_ranking_visible: "Admin: visible en el ranking",
      admin_foto_retirada: "Admin: foto retirada",
      admin_nombre_neutral: "Admin: nombre neutral",
      admin_exportacion: "Admin: exportación de usuarios y actividad",
      admin_acceso: "Admin: acceso a gestión"
    };
    const ETIQUETAS_DETALLE = {
      rol: "rol", rolAnterior: "rol anterior", rolNuevo: "rol nuevo", modo: "modo",
      motivo: "motivo", motivoBloqueo: "motivo del bloqueo", nombre: "nombre",
      nombreAnterior: "nombre anterior", nombreNuevo: "nombre nuevo",
      bloqueado: "bloqueado", sesiones: "sesiones", sesionesRevocadas: "sesiones revocadas",
      canciones: "canciones", meGusta: "me gusta", dispositivo: "dispositivo",
      resultado: "resultado", debeCambiarContrasena: "debe cambiar la contraseña",
      visible: "visible en el ranking", accion: "acción", tipo: "tipo de imagen",
      bytes: "bytes", ancho: "ancho", alto: "alto",
      ocultarRanking: "ocultar del ranking", retirarFoto: "retirar foto",
      nombreNeutral: "nombre neutral", alcance: "alcance",
      incluirActual: "incluye la sesión actual", revocadas: "sesiones cerradas"
    };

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

    function numeroSeguro(valor) {
      const numero = Number(valor);
      return Number.isFinite(numero) && numero > 0 ? Math.floor(numero) : 0;
    }

    function numeroTexto(valor) {
      try {
        return new Intl.NumberFormat("es-ES").format(numeroSeguro(valor));
      } catch {
        return String(numeroSeguro(valor));
      }
    }

    function fechaValida(momento) {
      if (momento === null || momento === undefined || momento === "" || momento === 0) return null;
      const fecha = new Date(momento);
      return Number.isNaN(fecha.getTime()) ? null : fecha;
    }

    function fechaTexto(momento) {
      const fecha = fechaValida(momento);
      if (!fecha) return "";
      try {
        return new Intl.DateTimeFormat("es-ES", {
          day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
        }).format(fecha);
      } catch {
        return "";
      }
    }

    function diaTexto(dia) {
      const fecha = fechaValida(String(dia || "") + "T12:00:00");
      if (!fecha) return String(dia || "");
      try {
        return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short" }).format(fecha)
          .replace(".", "");
      } catch {
        return String(dia || "");
      }
    }

    function textoRelativo(momento, ahora) {
      const fecha = fechaValida(momento);
      if (!fecha) return "";
      const referencia = fechaValida(ahora) || new Date();
      const segundos = Math.round((referencia.getTime() - fecha.getTime()) / 1000);
      if (segundos < 45) return "ahora mismo";
      if (segundos < 3600) {
        const minutos = Math.max(1, Math.round(segundos / 60));
        return "hace " + minutos + (minutos === 1 ? " minuto" : " minutos");
      }
      if (segundos < 86400) {
        const horas = Math.round(segundos / 3600);
        return "hace " + horas + (horas === 1 ? " hora" : " horas");
      }
      const dias = Math.round(segundos / 86400);
      return "hace " + dias + (dias === 1 ? " día" : " días");
    }

    function inicialAvatar(nombre, correo) {
      const fuente = String(nombre || "").trim() || String(correo || "").trim();
      const letra = fuente.normalize("NFC").charAt(0).toUpperCase();
      return /[\p{L}\p{N}]/u.test(letra) ? letra : "K";
    }

    function limpiarUsuario(usuario) {
      if (!usuario || typeof usuario !== "object") return null;
      const identificador = String(usuario.identificador || "");
      const correo = String(usuario.correo || "");
      if (!identificador || !correo) return null;
      const ocultarRanking = usuario.ocultarRanking === true ||
        usuario.ocultoEnRanking === true || usuario.rankingOculto === true ||
        usuario.visibleEnRanking === false || usuario.visibleRanking === false ? true
        : usuario.ocultarRanking === false || usuario.ocultoEnRanking === false ||
          usuario.rankingOculto === false || usuario.visibleEnRanking === true ||
          usuario.visibleRanking === true ? false : null;
      const camposFoto = ["foto", "fotoPerfil", "fotoUrl", "avatar", "avatarUrl"];
      const tieneFoto = usuario.tieneFoto === true ||
        camposFoto.some(campo => Boolean(usuario[campo])) ? true
        : usuario.tieneFoto === false ||
          camposFoto.some(campo => campo in usuario) ? false : null;
      return {
        identificador,
        nombre: String(usuario.nombre || ""),
        correo,
        rol: usuario.rol === "administrador" ? "administrador" : "usuario",
        creadoEn: usuario.creadoEn ?? null,
        ultimoAccesoEn: usuario.ultimoAccesoEn ?? null,
        bloqueado: usuario.bloqueado === true,
        bloqueadoEn: usuario.bloqueadoEn ?? null,
        motivoBloqueo: String(usuario.motivoBloqueo || ""),
        debeCambiarContrasena: usuario.debeCambiarContrasena === true,
        sesionesActivas: numeroSeguro(usuario.sesionesActivas),
        canciones: numeroSeguro(usuario.canciones),
        meGusta: numeroSeguro(usuario.meGusta),
        ultimaActividadEn: usuario.ultimaActividadEn ?? null,
        esPrueba: usuario.esPrueba === true,
        ocultarRanking,
        tieneFoto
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

    function limpiarResumen(resumen) {
      const datos = resumen && typeof resumen === "object" ? resumen : {};
      return {
        usuarios: numeroSeguro(datos.usuarios),
        administradores: numeroSeguro(datos.administradores),
        bloqueados: numeroSeguro(datos.bloqueados),
        altas7Dias: numeroSeguro(datos.altas7Dias),
        altas30Dias: numeroSeguro(datos.altas30Dias),
        accesos24Horas: numeroSeguro(datos.accesos24Horas),
        accesos7Dias: numeroSeguro(datos.accesos7Dias),
        fallos24Horas: numeroSeguro(datos.fallos24Horas),
        sesionesActivas: numeroSeguro(datos.sesionesActivas),
        eventos24Horas: numeroSeguro(datos.eventos24Horas),
        fallosPrevios24Horas: numeroSeguro(datos.fallosPrevios24Horas),
        eventosPrevios24Horas: numeroSeguro(datos.eventosPrevios24Horas),
        accesosPrevios24Horas: numeroSeguro(datos.accesosPrevios24Horas),
        altasPrevias7Dias: numeroSeguro(datos.altasPrevias7Dias),
        sesionesInactivas: numeroSeguro(datos.sesionesInactivas),
        sesionesCaducadas: numeroSeguro(datos.sesionesCaducadas),
        cuentasPrueba: numeroSeguro(datos.cuentasPrueba)
      };
    }

    function tendenciaTexto(actual, previo, referencia) {
      const ahora = numeroSeguro(actual);
      const antes = numeroSeguro(previo);
      if (ahora === antes) return "Igual que " + referencia + " (" + numeroTexto(antes) + ")";
      const diferencia = ahora - antes;
      const flecha = diferencia > 0 ? "▲" : "▼";
      return flecha + " " + numeroTexto(Math.abs(diferencia)) + " " +
        (diferencia > 0 ? "más" : "menos") + " que " + referencia +
        " (" + numeroTexto(antes) + ")";
    }

    function nivelAviso(valor) {
      const clave = normalizarClave(valor);
      if (["error", "critico", "peligro", "grave", "caida"].includes(clave)) return "error";
      if (["aviso", "alerta", "advertencia", "warn", "warning"].includes(clave)) return "aviso";
      return "info";
    }

    function rangoNivel(nivel) {
      return nivel === "error" ? 2 : nivel === "aviso" ? 1 : 0;
    }

    function medidaAviso(aviso) {
      const datos = aviso && typeof aviso === "object" ? aviso : {};
      for (const campo of ["medida", "cantidad", "valor", "total", "veces"]) {
        const numero = Number(datos[campo]);
        if (Number.isFinite(numero) && numero > 0) return Math.round(numero);
      }
      const fuente = String(datos.titulo || "") + " " +
        String(datos.explicacion || datos.mensaje || datos.detalle || "");
      const numeros = fuente.match(/\d+(?:[.,]\d+)?/g) || [];
      return Math.min(1000000, numeros.reduce((suma, numero) =>
        suma + Math.round(Number(numero.replace(",", ".")) || 0), 0));
    }

    function huellaAviso(aviso, contexto) {
      const datos = aviso && typeof aviso === "object" ? aviso : {};
      const condicion = normalizarClave(String(datos.titulo || "")
        .replace(/\d+(?:[.,]\d+)?/g, "#"));
      const base = [String(contexto || ""), String(datos.seccion || ""),
        String(datos.usuario || ""), condicion].join("|");
      let huella = 5381;
      for (let indice = 0; indice < base.length; indice++) {
        huella = ((huella << 5) + huella + base.charCodeAt(indice)) >>> 0;
      }
      return "aviso-" + huella.toString(16);
    }

    function consejoAviso(aviso) {
      const datos = aviso && typeof aviso === "object" ? aviso : {};
      const fuente = normalizarClave(String(datos.titulo || "") + " " +
        String(datos.explicacion || datos.mensaje || ""));
      if (/fallo|acceso.*rechaz|intento|contrasena incorrecta/.test(fuente)) {
        return "Consejo: abre Actividad, filtra los accesos fallidos y mira si se repiten " +
          "la misma IP o el mismo correo; si es un ataque, bloquea esa cuenta.";
      }
      if (/sesion/.test(fuente)) {
        return "Consejo: entra en Control, revisa las sesiones en vivo y cierra las que " +
          "no reconozcas o lleven mucho sin usarse; tu sesión actual se conserva.";
      }
      if (/caid|no responde|sin respuesta|error|no disponible|emision|radio/.test(fuente)) {
        return "Consejo: comprueba si la radio suena, pulsa Actualizar control en unos " +
          "minutos y, si sigue igual, revisa el aviso de salud completo antes de tocar cuentas.";
      }
      if (/limite|cuota|cerca del maximo|capacidad/.test(fuente)) {
        return "Consejo: mira qué límite se está acercando en Salud y reduce ese uso " +
          "antes de que empiece a rechazar peticiones.";
      }
      if (/bloquead/.test(fuente)) {
        return "Consejo: abre la ficha de la cuenta en Usuarios y confirma si el bloqueo " +
          "sigue teniendo sentido o toca desbloquearla.";
      }
      if (/prueba|temporal/.test(fuente)) {
        return "Consejo: revisa esas cuentas en Usuarios y borra las de prueba que ya " +
          "no necesites para que no ensucien las cifras.";
      }
      if (/deteccion|patron|rotacion|tema/.test(fuente)) {
        return "Consejo: abre Patrón y compara esta semana con la anterior para ver si " +
          "es un cambio real de la emisión o solo falta de detecciones.";
      }
      if (/retencion|antigu|viejo|limpieza/.test(fuente)) {
        return "Consejo: valora si esos datos antiguos siguen haciendo falta; si no, " +
          "la limpieza de sesiones viejas del Resumen deja el panel más claro.";
      }
      if (/ranking|foto|nombre/.test(fuente)) {
        return "Consejo: abre la ficha del usuario en Usuarios y usa la moderación " +
          "para ocultar su ranking, retirar su foto o ponerle un nombre neutral.";
      }
      return "Consejo: abre la sección indicada, comprueba el dato en origen y descarta " +
        "este aviso solo cuando ya lo hayas revisado; si empeora, volverá a salir.";
    }

    function limpiarAlertas(alertas) {
      return (Array.isArray(alertas) ? alertas : [])
        .map(alerta => alerta && typeof alerta === "object" ? {
          nivel: nivelAviso(alerta.nivel),
          titulo: String(alerta.titulo || ""),
          explicacion: String(alerta.explicacion || alerta.mensaje || ""),
          seccion: ["resumen", "patron", "usuarios", "actividad", "control"]
            .includes(alerta.seccion) ? alerta.seccion : "resumen",
          usuario: /^[a-f0-9]{32}$/i.test(String(alerta.usuario || ""))
            ? String(alerta.usuario) : "",
          medida: medidaAviso(alerta),
          consejo: String(alerta.consejo || "") || consejoAviso(alerta)
        } : null)
        .filter(alerta => alerta && alerta.titulo)
        .slice(0, 12);
    }

    function lecturaResumen(resumen, alertas) {
      const datos = limpiarResumen(resumen);
      const avisos = limpiarAlertas(alertas).filter(alerta => alerta.nivel === "aviso").length;
      const partes = [
        numeroTexto(datos.usuarios) + (datos.usuarios === 1 ? " cuenta" : " cuentas"),
        numeroTexto(datos.sesionesActivas) +
          (datos.sesionesActivas === 1 ? " sesión activa" : " sesiones activas"),
        numeroTexto(datos.fallos24Horas) +
          (datos.fallos24Horas === 1 ? " fallo" : " fallos") + " en 24 horas"
      ];
      return partes.join(" · ") + ". " + (avisos
        ? "Hay " + avisos + (avisos === 1 ? " aviso" : " avisos") +
          " que conviene revisar abajo."
        : "Sin avisos urgentes: todo en calma.");
    }

    function limpiarSerie(serie) {
      return (Array.isArray(serie) ? serie : [])
        .filter(punto => punto && typeof punto === "object" && punto.dia)
        .map(punto => ({
          dia: String(punto.dia),
          altas: numeroSeguro(punto.altas),
          accesos: numeroSeguro(punto.accesos),
          fallos: numeroSeguro(punto.fallos)
        }))
        .sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)
        .slice(-14);
    }

    function maximoSerie(serie) {
      return limpiarSerie(serie).reduce((maximo, punto) =>
        Math.max(maximo, punto.altas, punto.accesos, punto.fallos), 0);
    }

    function alturaBarra(valor, maximo) {
      const cantidad = numeroSeguro(valor);
      const techo = numeroSeguro(maximo);
      if (!cantidad || !techo) return 0;
      return Math.max(4, Math.round(cantidad / techo * 100));
    }

    function etiquetaEvento(tipo) {
      const clave = String(tipo || "").trim();
      if (!clave) return "Evento";
      if (ETIQUETAS_EVENTO[clave]) return ETIQUETAS_EVENTO[clave];
      const resto = clave.startsWith("admin_") ? clave.slice(6) : clave;
      const texto = resto.replace(/_/g, " ").trim();
      const frase = texto.charAt(0).toUpperCase() + texto.slice(1);
      return clave.startsWith("admin_") ? "Admin: " + frase.charAt(0).toLowerCase() + frase.slice(1) : frase;
    }

    function tonoEvento(tipo, resultado) {
      const clave = String(tipo || "");
      const salida = String(resultado || "").toLowerCase();
      if (clave.startsWith("admin_")) return "admin";
      if (clave === "acceso_fallido" || clave === "acceso_bloqueado" || clave === "cuenta_borrada" ||
          salida === "error" || salida === "fallo" || salida === "rechazado" || salida === "bloqueado") {
        return "error";
      }
      if (clave === "recuperacion_solicitada" || salida === "aviso") return "aviso";
      if (clave === "acceso_correcto" || clave === "registro" ||
          clave === "recuperacion_completada" || salida === "correcto" || salida === "ok") {
        return "bien";
      }
      return "info";
    }

    function iconoEvento(tipo, resultado) {
      const tono = tonoEvento(tipo, resultado);
      if (tono === "admin") return "◆";
      if (tono === "error") return "✕";
      if (tono === "aviso") return "!";
      if (tono === "bien") return "✓";
      return "i";
    }

    function valorDetalleTexto(valor) {
      if (valor === true) return "sí";
      if (valor === false) return "no";
      if (valor === null || valor === undefined) return "";
      if (Array.isArray(valor)) return valor.map(valorDetalleTexto).filter(Boolean).join(", ");
      if (typeof valor === "object") {
        return Object.entries(valor)
          .map(([clave, interno]) => {
            const texto = valorDetalleTexto(interno);
            return texto ? (ETIQUETAS_DETALLE[clave] || clave) + ": " + texto : "";
          })
          .filter(Boolean).join("; ");
      }
      return String(valor);
    }

    function detalleTexto(detalle) {
      if (!detalle || typeof detalle !== "object" || Array.isArray(detalle)) return "";
      return Object.entries(detalle)
        .map(([clave, valor]) => {
          const texto = valorDetalleTexto(valor);
          return texto ? (ETIQUETAS_DETALLE[clave] || clave) + ": " + texto : "";
        })
        .filter(Boolean)
        .join(" · ");
    }

    function limpiarEvento(evento) {
      if (!evento || typeof evento !== "object") return null;
      return {
        identificador: String(evento.identificador || ""),
        creadoEn: evento.creadoEn ?? null,
        tipo: String(evento.tipo || ""),
        resultado: String(evento.resultado || ""),
        actor: String(evento.actor || ""),
        actorCorreo: String(evento.actorCorreo || ""),
        objetivo: String(evento.objetivo || ""),
        objetivoCorreo: String(evento.objetivoCorreo || ""),
        ip: String(evento.ip || ""),
        dispositivo: String(evento.dispositivo || ""),
        detalle: evento.detalle && typeof evento.detalle === "object" && !Array.isArray(evento.detalle)
          ? evento.detalle : {}
      };
    }

    function limpiarEventos(eventos) {
      return (Array.isArray(eventos) ? eventos : []).map(limpiarEvento).filter(Boolean);
    }

    function limpiarSesion(sesion) {
      if (!sesion || typeof sesion !== "object" || !sesion.identificador) return null;
      const usuarioCrudo = sesion.usuario && typeof sesion.usuario === "object"
        ? sesion.usuario : {};
      return {
        identificador: String(sesion.identificador),
        dispositivo: String(sesion.dispositivo || ""),
        ip: String(sesion.direccionIp || sesion.ip || ""),
        creadoEn: sesion.creadaEn ?? sesion.creadoEn ?? null,
        ultimoUsoEn: sesion.ultimoUsoEn ?? null,
        caducaEn: sesion.caducaEn ?? null,
        actual: sesion.actual === true,
        usuario: {
          identificador: String(usuarioCrudo.identificador ||
            (typeof sesion.usuario === "string" ? sesion.usuario : "") ||
            sesion.usuarioId || ""),
          correo: String(usuarioCrudo.correo || sesion.usuarioCorreo || sesion.correo || ""),
          nombre: String(usuarioCrudo.nombre || sesion.usuarioNombre || sesion.nombre || "")
        }
      };
    }

    function limpiarSesiones(sesiones) {
      return (Array.isArray(sesiones) ? sesiones : []).map(limpiarSesion).filter(Boolean);
    }

    function enlaceAbsoluto(valor, base) {
      const texto = String(valor || "").trim();
      if (!texto) return "";
      try {
        if (/^https?:\/\//i.test(texto)) return new URL(texto).href;
        const origen = new URL(String(base || "https://kebrao-stream.pages.dev/gestion.html"));
        if (texto.startsWith("/") || texto.includes("?") || texto.includes(".html") ||
            texto.includes("/")) {
          return new URL(texto, origen.href).href;
        }
        const destino = new URL("index.html", origen.href);
        destino.searchParams.set("recuperacion", texto);
        return destino.href;
      } catch {
        return "";
      }
    }

    function secretoDeRespuesta(datos, base) {
      if (!datos || typeof datos !== "object") return null;
      if (datos.contrasenaTemporal) {
        return { tipo: "temporal", valor: String(datos.contrasenaTemporal),
          caducaEn: datos.caducaEn ?? null };
      }
      if (datos.enlaceRecuperacion) {
        const enlace = enlaceAbsoluto(datos.enlaceRecuperacion, base);
        if (enlace) return { tipo: "enlace", valor: enlace, caducaEn: datos.caducaEn ?? null };
      }
      return null;
    }

    function correoValido(correo) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(correo || "").trim());
    }

    function validarCrearUsuario(datos) {
      const correo = String(datos?.correo || "").trim();
      const nombre = String(datos?.nombre || "").trim();
      if (!correo) return "Escribe el correo del nuevo usuario.";
      if (!correoValido(correo)) return "Revisa el correo: no parece una dirección válida.";
      if (nombre.length > 60) return "El nombre visible no puede pasar de 60 caracteres.";
      return "";
    }

    function consultaTexto(pares) {
      const partes = [];
      for (const [clave, valor] of Object.entries(pares || {})) {
        if (valor === "" || valor === null || valor === undefined) continue;
        partes.push(encodeURIComponent(clave) + "=" + encodeURIComponent(String(valor)));
      }
      return partes.length ? "?" + partes.join("&") : "";
    }

    function parametrosUsuarios(filtros) {
      const datos = filtros || {};
      return consultaTexto({
        busqueda: String(datos.busqueda || "").trim(),
        rol: datos.rol === "administrador" || datos.rol === "usuario" ? datos.rol : "",
        estado: ["activos", "bloqueados", "debe_cambiar"].includes(datos.estado) ? datos.estado : "todos",
        orden: ["recientes", "antiguos", "ultimo_acceso", "correo"].includes(datos.orden)
          ? datos.orden : "recientes",
        pagina: Math.max(1, numeroSeguro(datos.pagina) || 1),
        porPagina: [10, 20, 50].includes(Number(datos.porPagina)) ? Number(datos.porPagina) : 20
      });
    }

    function parametrosActividad(filtros) {
      const datos = filtros || {};
      return consultaTexto({
        tipo: String(datos.tipo || "").trim(),
        usuario: String(datos.usuario || "").trim(),
        busqueda: String(datos.busqueda || "").trim(),
        desde: String(datos.desde || "").trim(),
        hasta: String(datos.hasta || "").trim(),
        pagina: Math.max(1, numeroSeguro(datos.pagina) || 1),
        porPagina: [10, 20, 50].includes(Number(datos.porPagina)) ? Number(datos.porPagina) : 20
      });
    }

    function escaparCsv(valor) {
      let texto = String(valor ?? "");
      if (/^[=+\-@\t\r]/.test(texto)) texto = "'" + texto;
      return '"' + texto.replace(/"/g, '""') + '"';
    }

    function csvActividad(eventos) {
      const cabecera = ["Fecha", "Tipo", "Evento", "Resultado", "Actor", "Objetivo",
        "IP", "Dispositivo", "Detalle"];
      const filas = limpiarEventos(eventos).map(evento => [
        fechaTexto(evento.creadoEn), evento.tipo, etiquetaEvento(evento.tipo), evento.resultado,
        evento.actorCorreo || evento.actor, evento.objetivoCorreo || evento.objetivo,
        evento.ip, evento.dispositivo, detalleTexto(evento.detalle)
      ]);
      return "\uFEFF" + [cabecera, ...filas]
        .map(fila => fila.map(escaparCsv).join(";")).join("\r\n") + "\r\n";
    }

    function paginacionTexto(pagina, paginas, total, sustantivo) {
      const actual = Math.max(1, numeroSeguro(pagina) || 1);
      const totalPaginas = Math.max(1, numeroSeguro(paginas) || 1);
      return "Página " + actual + " de " + totalPaginas + " · " +
        numeroTexto(total) + " " + (sustantivo || "elementos");
    }

    function numeroDecimal(valor) {
      const numero = Number(valor);
      return Number.isFinite(numero) && numero > 0 ? Math.round(numero * 10) / 10 : 0;
    }

    function numeroONulo(valor) {
      const numero = Number(valor);
      return valor !== null && valor !== undefined && Number.isFinite(numero)
        ? Math.round(numero * 1000) / 1000 : null;
    }

    function parametrosPatron(filtros) {
      const datos = filtros || {};
      const usuario = datos.usuario === "yo" || /^[a-f0-9]{32}$/i.test(String(datos.usuario || ""))
        ? String(datos.usuario) : "todos";
      const dias = [7, 14, 30, 90].includes(Number(datos.dias)) ? Number(datos.dias) : 30;
      return consultaTexto({ usuario, dias });
    }

    function limpiarTemaPatron(tema) {
      if (!tema || typeof tema !== "object") return null;
      return {
        titulo: String(tema.titulo || ""),
        artista: String(tema.artista || ""),
        veces: numeroSeguro(tema.veces)
      };
    }

    function limpiarPatron(datosCrudos) {
      const datos = datosCrudos && typeof datosCrudos === "object" ? datosCrudos : {};
      const totales = datos.totales && typeof datos.totales === "object" ? datos.totales : {};
      const comparacion = datos.comparacion && typeof datos.comparacion === "object"
        ? datos.comparacion : {};
      const semana = valor => {
        const datosSemana = valor && typeof valor === "object" ? valor : {};
        return {
          detecciones: numeroSeguro(datosSemana.detecciones),
          cancionesDistintas: numeroSeguro(datosSemana.cancionesDistintas),
          artistasDistintos: numeroSeguro(datosSemana.artistasDistintos),
          usuarios: numeroSeguro(datosSemana.usuarios)
        };
      };
      const diasSemana = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
      const mapaCrudo = Array.isArray(datos.mapaCalor) ? datos.mapaCalor : [];
      return {
        generadoEn: datos.generadoEn ?? null,
        periodo: {
          dias: [7, 14, 30, 90].includes(Number(datos.periodo?.dias))
            ? Number(datos.periodo.dias) : 30,
          desde: datos.periodo?.desde ?? null,
          hasta: datos.periodo?.hasta ?? null
        },
        filtro: {
          usuario: String(datos.filtro?.usuario || "todos"),
          identificador: datos.filtro?.identificador ?? null,
          correo: String(datos.filtro?.correo || ""),
          nombre: String(datos.filtro?.nombre || "")
        },
        usuariosDisponibles: (Array.isArray(datos.usuariosDisponibles)
          ? datos.usuariosDisponibles : [])
          .filter(usuario => usuario && usuario.identificador)
          .map(usuario => ({
            identificador: String(usuario.identificador),
            correo: String(usuario.correo || ""),
            nombre: String(usuario.nombre || ""),
            detecciones: numeroSeguro(usuario.detecciones),
            esYo: usuario.esYo === true
          })),
        totales: {
          detecciones: numeroSeguro(totales.detecciones),
          cancionesDistintas: numeroSeguro(totales.cancionesDistintas),
          artistasDistintos: numeroSeguro(totales.artistasDistintos),
          usuarios: numeroSeguro(totales.usuarios),
          primera: totales.primera ?? null,
          ultima: totales.ultima ?? null
        },
        topCanciones: (Array.isArray(datos.topCanciones) ? datos.topCanciones : [])
          .map(cancion => cancion && typeof cancion === "object" ? {
            titulo: String(cancion.titulo || ""),
            artista: String(cancion.artista || ""),
            veces: numeroSeguro(cancion.veces),
            usuarios: numeroSeguro(cancion.usuarios),
            ultima: cancion.ultima ?? null,
            intervaloMedioMinutos: numeroONulo(cancion.intervaloMedioMinutos),
            horasPunta: (Array.isArray(cancion.horasPunta) ? cancion.horasPunta : [])
              .map(punta => ({
                hora: Math.min(23, numeroSeguro(punta?.hora)),
                veces: numeroSeguro(punta?.veces)
              }))
          } : null).filter(Boolean),
        topArtistas: (Array.isArray(datos.topArtistas) ? datos.topArtistas : [])
          .map(artista => artista && typeof artista === "object" ? {
            artista: String(artista.artista || ""),
            veces: numeroSeguro(artista.veces),
            canciones: numeroSeguro(artista.canciones),
            usuarios: numeroSeguro(artista.usuarios),
            ultima: artista.ultima ?? null
          } : null).filter(Boolean),
        mapaCalor: diasSemana.map((dia, indice) => ({
          dia,
          horas: Array.from({ length: 24 }, (_, hora) =>
            numeroSeguro(mapaCrudo[indice]?.horas?.[hora]))
        })),
        franjasFuertes: (Array.isArray(datos.franjasFuertes) ? datos.franjasFuertes : [])
          .map(franja => franja && typeof franja === "object" ? {
            dia: String(franja.dia || ""),
            hora: Math.min(23, numeroSeguro(franja.hora)),
            detecciones: numeroSeguro(franja.detecciones),
            porcentaje: numeroDecimal(franja.porcentaje)
          } : null).filter(Boolean),
        juntas: (Array.isArray(datos.juntas) ? datos.juntas : [])
          .map(par => par && typeof par === "object" ? {
            primera: limpiarTemaPatron(par.primera) || { titulo: "", artista: "", veces: 0 },
            segunda: limpiarTemaPatron(par.segunda) || { titulo: "", artista: "", veces: 0 },
            veces: numeroSeguro(par.veces),
            ultima: par.ultima ?? null
          } : null).filter(Boolean),
        comparacion: {
          actual7: semana(comparacion.actual7),
          anterior7: semana(comparacion.anterior7),
          textoValoracion: String(comparacion.textoValoracion || ""),
          temasNuevos: (Array.isArray(comparacion.temasNuevos)
            ? comparacion.temasNuevos : []).map(limpiarTemaPatron).filter(Boolean),
          temasDesaparecidos: (Array.isArray(comparacion.temasDesaparecidos)
            ? comparacion.temasDesaparecidos : []).map(limpiarTemaPatron).filter(Boolean),
          concentracionActual: numeroONulo(comparacion.concentracionActual),
          concentracionAnterior: numeroONulo(comparacion.concentracionAnterior),
          variedad: {
            actual: numeroONulo(comparacion.variedad?.actual),
            anterior: numeroONulo(comparacion.variedad?.anterior)
          }
        },
        avisos: (Array.isArray(datos.avisos) ? datos.avisos : [])
          .map(aviso => aviso && typeof aviso === "object" ? {
            nivel: aviso.nivel === "aviso" ? "aviso" : "info",
            titulo: String(aviso.titulo || ""),
            explicacion: String(aviso.explicacion || "")
          } : null).filter(aviso => aviso && aviso.titulo)
      };
    }

    function intensidadCalor(valor, maximo) {
      const cantidad = numeroSeguro(valor);
      const techo = numeroSeguro(maximo);
      if (!cantidad || !techo) return 0;
      return Math.round(Math.min(1, cantidad / techo) * 100) / 100;
    }

    function textoIntervalo(minutos) {
      if (minutos === null || minutos === undefined || !Number.isFinite(Number(minutos))) {
        return "sin intervalo todavía";
      }
      const total = Math.round(Number(minutos));
      if (total < 60) return "cada " + total + (total === 1 ? " minuto" : " minutos") + " de media";
      const horas = Math.floor(total / 60);
      const resto = total % 60;
      return "cada " + horas + (horas === 1 ? " hora" : " horas") +
        (resto ? " y " + resto + " min" : "") + " de media";
    }

    function textoHoraPatron(hora) {
      return String(Math.min(23, numeroSeguro(hora))).padStart(2, "0") + ":00";
    }

    const ETIQUETAS_CLAVE = {
      api: "API", baseDatos: "Base de datos", emision: "Emisión", oyentes: "Oyentes",
      limites: "Límites", retencionDias: "Retención", latenciaMs: "Latencia",
      comprobadoEn: "Comprobado", actualizadoEn: "Actualizado", generadoEn: "Generado",
      meGusta: "Me gusta", canciones: "Canciones", historial: "Historial",
      detecciones: "Detecciones", ajustes: "Ajustes", estadisticas: "Estadísticas",
      biblioteca: "Biblioteca", visibleEnRanking: "Visible en el ranking",
      ocultarRanking: "Oculto en el ranking", tieneFoto: "Tiene foto",
      temaOscuro: "Tema oscuro", calidad: "Calidad", volumen: "Volumen",
      notificaciones: "Notificaciones", idioma: "Idioma", zonaHoraria: "Zona horaria",
      ultimoAccesoEn: "Último acceso", creadoEn: "Alta", creadaEn: "Creada",
      ultimoUsoEn: "Último uso", caducaEn: "Caduca", direccionIp: "IP",
      sesionesActivas: "Sesiones activas", usuarios: "Usuarios", eventos: "Eventos"
    };

    function etiquetaClave(clave) {
      const texto = String(clave || "");
      if (ETIQUETAS_CLAVE[texto]) return ETIQUETAS_CLAVE[texto];
      const separado = texto.replace(/_/g, " ")
        .replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, "$1 $2").trim();
      return separado ? separado.charAt(0).toUpperCase() + separado.slice(1) : "Dato";
    }

    function valorTextoDefensivo(valor) {
      if (valor === true) return "Sí";
      if (valor === false) return "No";
      if (valor === null || valor === undefined || valor === "") return "";
      if (typeof valor === "number") {
        return Number.isFinite(valor) ? String(valor).replace(".", ",") : "";
      }
      if (Array.isArray(valor)) {
        if (!valor.length) return "0 elementos";
        const escalares = valor.filter(elemento =>
          elemento === null || ["string", "number", "boolean"].includes(typeof elemento));
        if (escalares.length === valor.length && valor.length <= 6) {
          return escalares.map(valorTextoDefensivo).filter(Boolean).join(", ");
        }
        return valor.length + (valor.length === 1 ? " elemento" : " elementos");
      }
      if (typeof valor === "object") {
        const pares = Object.entries(valor)
          .map(([clave, interno]) => {
            const texto = valorTextoDefensivo(interno);
            return texto ? etiquetaClave(clave) + ": " + texto : "";
          }).filter(Boolean);
        return pares.slice(0, 6).join(" · ");
      }
      const texto = String(valor);
      if (/^\d{4}-\d{2}-\d{2}T/.test(texto)) return fechaTexto(texto) || texto;
      return texto;
    }

    function tonoEstado(valor) {
      if (valor === true) return "bien";
      if (valor === false) return "error";
      const clave = normalizarClave(valorTextoDefensivo(valor));
      if (/error|caid|fallo|no disponible|sin respuesta|detenid|inactiv|rechaz/.test(clave)) {
        return "error";
      }
      if (/aviso|degrad|lent|cerca|parcial|warn|inestable/.test(clave)) return "aviso";
      if (/ok|correct|bien|activ|en linea|operativ|disponible|funcionando|saludable/.test(clave)) {
        return "bien";
      }
      return "info";
    }

    function limpiarComponenteSalud(etiqueta, valor) {
      if (valor === null || valor === undefined || valor === "") return null;
      if (typeof valor !== "object") {
        const estado = valor === true ? "Correcto"
          : valor === false ? "Con problemas" : valorTextoDefensivo(valor);
        return { etiqueta, estado, detalle: "", tono: tonoEstado(valor) };
      }
      const estadoCrudo = valor.estado ?? valor.situacion ?? valor.resultado ??
        (valor.ok !== undefined ? valor.ok : valor.disponible);
      const estado = estadoCrudo === undefined ? "Sin estado indicado"
        : valorTextoDefensivo(estadoCrudo);
      const partes = [];
      const detalle = valor.detalle || valor.mensaje || valor.descripcion || "";
      if (detalle) partes.push(String(detalle));
      for (const [clave, interno] of Object.entries(valor)) {
        if (["estado", "situacion", "resultado", "ok", "disponible", "detalle",
          "mensaje", "descripcion"].includes(clave)) continue;
        const texto = valorTextoDefensivo(interno);
        if (texto) {
          partes.push(etiquetaClave(clave) + ": " + texto +
            (clave === "latenciaMs" ? " ms" : ""));
        }
      }
      return {
        etiqueta, estado, detalle: partes.slice(0, 5).join(" · "),
        tono: tonoEstado(estadoCrudo === undefined ? estado : estadoCrudo)
      };
    }

    function limpiarAvisosSalud(avisos) {
      return (Array.isArray(avisos) ? avisos : [])
        .map(aviso => {
          if (typeof aviso === "string" && aviso.trim()) {
            const datos = { titulo: aviso.trim(), explicacion: "" };
            return { nivel: "aviso", titulo: datos.titulo, explicacion: "",
              medida: medidaAviso(datos), consejo: consejoAviso(datos) };
          }
          if (!aviso || typeof aviso !== "object") return null;
          const titulo = String(aviso.titulo || aviso.mensaje || aviso.detalle || "");
          if (!titulo) return null;
          const datos = { titulo,
            explicacion: String(aviso.titulo ? aviso.explicacion || aviso.mensaje || "" : "") };
          return {
            nivel: nivelAviso(aviso.nivel || aviso.severidad),
            titulo, explicacion: datos.explicacion,
            medida: medidaAviso({ ...aviso, ...datos }),
            consejo: String(aviso.consejo || "") || consejoAviso(datos)
          };
        }).filter(Boolean).slice(0, 12);
    }

    function limpiarLimitesSalud(limites) {
      if (Array.isArray(limites)) {
        return limites.map(limite => {
          if (typeof limite === "string") return { etiqueta: limite, valor: "" };
          if (!limite || typeof limite !== "object") return null;
          const etiqueta = String(limite.etiqueta || limite.nombre || limite.clave || "Límite");
          const partes = [];
          for (const campo of ["usado", "actual", "valor", "limite", "maximo", "restante"]) {
            if (limite[campo] !== undefined) {
              partes.push(etiquetaClave(campo) + ": " + valorTextoDefensivo(limite[campo]) +
                (limite.unidad ? " " + limite.unidad : ""));
            }
          }
          if (!partes.length) {
            const texto = valorTextoDefensivo(limite);
            if (texto) partes.push(texto);
          }
          return { etiqueta, valor: partes.join(" · ") };
        }).filter(Boolean).slice(0, 20);
      }
      if (limites && typeof limites === "object") {
        return Object.entries(limites).map(([clave, valor]) => ({
          etiqueta: etiquetaClave(clave), valor: valorTextoDefensivo(valor)
        })).filter(par => par.valor).slice(0, 20);
      }
      if (typeof limites === "string" && limites.trim()) {
        return [{ etiqueta: "Límites", valor: limites.trim() }];
      }
      return [];
    }

    function limpiarSalud(datosCrudos) {
      const datos = datosCrudos && typeof datosCrudos === "object" ? datosCrudos : {};
      const fuente = datos.salud && typeof datos.salud === "object" ? datos.salud
        : datos.estado && typeof datos.estado === "object" ? datos.estado : datos;
      const componentes = [];
      const conocidos = new Set(["avisos", "limites", "retencionDias", "retencion",
        "generadoEn", "comprobadoEn", "actualizadoEn"]);
      const definiciones = [
        ["API", ["api"]],
        ["Base de datos", ["baseDatos", "base_datos", "datos", "bd"]],
        ["Emisión", ["emision", "stream", "radio", "audio"]]
      ];
      for (const [etiqueta, claves] of definiciones) {
        for (const clave of claves) {
          conocidos.add(clave);
          const componente = limpiarComponenteSalud(etiqueta, fuente[clave]);
          if (componente) {
            componentes.push(componente);
            break;
          }
        }
      }
      conocidos.add("oyentes");
      if (fuente.oyentes !== null && fuente.oyentes !== undefined && fuente.oyentes !== "") {
        const oyentes = fuente.oyentes;
        if (typeof oyentes === "object") {
          const cantidad = oyentes.actuales ?? oyentes.ahora ?? oyentes.total ?? oyentes.cantidad;
          componentes.push({
            etiqueta: "Oyentes",
            estado: cantidad === undefined ? valorTextoDefensivo(oyentes)
              : numeroTexto(cantidad),
            detalle: cantidad === undefined ? "" : "Personas escuchando ahora",
            tono: "info"
          });
        } else {
          componentes.push({ etiqueta: "Oyentes", estado: numeroTexto(oyentes),
            detalle: "Personas escuchando ahora", tono: "info" });
        }
      }
      const retencionCruda = fuente.retencionDias ?? fuente.retencion;
      if (retencionCruda !== null && retencionCruda !== undefined && retencionCruda !== "") {
        const dias = typeof retencionCruda === "object"
          ? retencionCruda.dias ?? retencionCruda.actividadDias : retencionCruda;
        componentes.push({
          etiqueta: "Retención de actividad",
          estado: dias === undefined ? valorTextoDefensivo(retencionCruda)
            : numeroTexto(dias) + (Number(dias) === 1 ? " día" : " días"),
          detalle: typeof retencionCruda === "object"
            ? valorTextoDefensivo(retencionCruda) : "Tiempo que se guarda el registro",
          tono: "info"
        });
      }
      for (const [clave, valor] of Object.entries(fuente)) {
        if (conocidos.has(clave) || componentes.length >= 8) continue;
        const componente = limpiarComponenteSalud(etiquetaClave(clave), valor);
        if (componente) componentes.push(componente);
      }
      return {
        componentes,
        limites: limpiarLimitesSalud(fuente.limites),
        avisos: limpiarAvisosSalud(fuente.avisos),
        actualizadoEn: fuente.comprobadoEn ?? fuente.actualizadoEn ??
          fuente.generadoEn ?? datos.generadoEn ?? null
      };
    }

    function limpiarFichaFondo(datosCrudos) {
      const datos = datosCrudos && typeof datosCrudos === "object" ? datosCrudos : {};
      const fuente = datos.ficha && typeof datos.ficha === "object" ? datos.ficha : datos;
      return {
        usuario: limpiarUsuario(fuente.usuario),
        biblioteca: fuente.biblioteca ?? fuente.coleccion ?? null,
        detecciones: fuente.detecciones ?? fuente.identificaciones ?? null,
        estadisticas: fuente.estadisticas ?? fuente.stats ?? null,
        ajustes: fuente.ajustes ?? fuente.configuracion ?? fuente.preferencias ?? null
      };
    }

    function temasDeSeccion(valor) {
      let lista = [];
      if (Array.isArray(valor)) lista = valor;
      else if (valor && typeof valor === "object") {
        const claves = ["canciones", "temas", "meGusta", "favoritos", "historial",
          "recientes", "detecciones", "identificaciones", "lista", "elementos"]
          .filter(clave => Array.isArray(valor[clave]) && valor[clave].length);
        for (const clave of claves) {
          for (const elemento of valor[clave]) {
            lista.push(claves.length > 1 && elemento && typeof elemento === "object"
              ? { ...elemento, grupoFicha: etiquetaClave(clave) } : elemento);
          }
        }
      }
      return lista.map(elemento => {
        if (typeof elemento === "string") {
          return { titulo: elemento, artista: "", detalle: "" };
        }
        if (!elemento || typeof elemento !== "object") return null;
        const titulo = String(elemento.titulo || elemento.nombre ||
          elemento.cancion || elemento.tema || "");
        if (!titulo) return null;
        const partes = [];
        if (elemento.grupoFicha) partes.push(elemento.grupoFicha);
        if (elemento.veces !== undefined) {
          partes.push(numeroTexto(elemento.veces) +
            (Number(elemento.veces) === 1 ? " vez" : " veces"));
        }
        if (elemento.meGusta === true) partes.push("Me gusta");
        const fecha = elemento.detectadaEn ?? elemento.creadoEn ?? elemento.fecha ??
          elemento.ultimaVezEn ?? elemento.actualizadoEn;
        if (fecha) partes.push(fechaTexto(fecha) || String(fecha));
        return {
          titulo,
          artista: String(elemento.artista || elemento.autor || ""),
          detalle: partes.join(" · ")
        };
      }).filter(Boolean);
    }

    function paresDeSeccion(valor) {
      if (!valor || typeof valor !== "object" || Array.isArray(valor)) return [];
      const pares = [];
      for (const [clave, interno] of Object.entries(valor)) {
        if (interno && typeof interno === "object" && !Array.isArray(interno)) {
          const subpares = Object.entries(interno)
            .map(([subclave, subvalor]) => ({
              etiqueta: etiquetaClave(clave) + " · " + etiquetaClave(subclave),
              valor: valorTextoDefensivo(subvalor)
            })).filter(par => par.valor);
          if (subpares.length && subpares.length <= 8) pares.push(...subpares);
          else {
            const texto = valorTextoDefensivo(interno);
            if (texto) pares.push({ etiqueta: etiquetaClave(clave), valor: texto });
          }
        } else {
          const texto = valorTextoDefensivo(interno);
          if (texto) pares.push({ etiqueta: etiquetaClave(clave), valor: texto });
        }
        if (pares.length >= 40) break;
      }
      return pares.slice(0, 40);
    }

    return {
      normalizarClave, esAdministrador, puedeGestionar, puedeGestionarUsuario: puedeGestionar,
      numeroSeguro, numeroTexto, fechaTexto, diaTexto, textoRelativo, inicialAvatar,
      limpiarUsuario, limpiarUsuarios, filtrarUsuarios, resumenUsuarios,
      limpiarResumen, tendenciaTexto, limpiarAlertas, lecturaResumen,
      limpiarSerie, maximoSerie, alturaBarra,
      etiquetaEvento, tonoEvento, iconoEvento, detalleTexto,
      limpiarEvento, limpiarEventos, limpiarSesion, limpiarSesiones,
      enlaceAbsoluto, secretoDeRespuesta, correoValido, validarCrearUsuario,
      parametrosUsuarios, parametrosActividad, escaparCsv, csvActividad, paginacionTexto,
      parametrosPatron, limpiarPatron, intensidadCalor, textoIntervalo, textoHoraPatron,
      nivelAviso, rangoNivel, medidaAviso, huellaAviso, consejoAviso,
      etiquetaClave, valorTextoDefensivo, tonoEstado, limpiarSalud,
      limpiarFichaFondo, temasDeSeccion, paresDeSeccion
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
  let ocupado = false;
  let seccionActual = "resumen";
  let cargadas = { resumen: false, patron: false, usuarios: false, actividad: false, control: false };
  let patronEstado = { datos: null, usuario: "todos", dias: 30 };
  let usuariosEstado = { lista: [], total: 0, pagina: 1, paginas: 1, porPagina: 20 };
  let actividadEstado = { lista: [], total: 0, pagina: 1, paginas: 1, porPagina: 20 };
  let fichaEstado = { usuario: null, sesiones: [], actividad: [], fondo: null, fondoError: "" };
  let secuenciaCarga = { resumen: 0, patron: 0, usuarios: 0, actividad: 0, ficha: 0,
    salud: 0, sesionesVivas: 0 };
  let saludEstado = { datos: null, error: "" };
  let sesionesVivasEstado = { lista: [], error: "", cargado: false };
  let alertasResumenEstado = [];
  let mostrarDescartadosResumen = false;
  let mostrarDescartadosSalud = false;
  let temporizadorBusqueda = 0;
  let temporizadorActividad = 0;
  let temporizadorOyentes = 0;
  let resumenEstado = null;
  let resolverConfirmacion = null;
  let zonaSecretoFicha = null;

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
    perfil = logica.limpiarUsuario(perfilNuevo) || perfilNuevo;
    try {
      sessionStorage.setItem(CLAVE_TOKEN, token);
      sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfilNuevo));
    } catch {}
  }

  function limpiarDatosPanel() {
    usuariosEstado = { lista: [], total: 0, pagina: 1, paginas: 1, porPagina: 20 };
    actividadEstado = { lista: [], total: 0, pagina: 1, paginas: 1, porPagina: 20 };
    fichaEstado = { usuario: null, sesiones: [], actividad: [], fondo: null, fondoError: "" };
    cargadas = { resumen: false, patron: false, usuarios: false, actividad: false, control: false };
    saludEstado = { datos: null, error: "" };
    sesionesVivasEstado = { lista: [], error: "", cargado: false };
    alertasResumenEstado = [];
    patronEstado = { datos: null, usuario: "todos", dias: 30 };
    for (const id of ["gestionLista", "gestionActividadLista", "gestionEventosRecientes",
      "gestionGrafica", "gestionGraficaTabla", "gestionFichaContenido",
      "gestionPatronComparacion", "gestionPatronAvisos", "gestionPatronCifras",
      "gestionPatronCanciones", "gestionPatronArtistas", "gestionPatronCalor",
      "gestionPatronFranjas", "gestionPatronJuntas", "gestionPatronNovedades",
      "gestionAlertas", "gestionPatronAccesoAvisos", "gestionSaludAvisos",
      "gestionSaludRejilla", "gestionSaludLimites", "gestionSesionesVivas"]) {
      $(id).replaceChildren();
    }
    for (const id of ["gestionTotal", "gestionSesionesActivas",
      "gestionFallos24", "gestionEventos24"]) {
      $(id).textContent = "0";
    }
    $("gestionOyentes").textContent = "—";
    $("gestionLecturaResumen").textContent = "Cargando el estado de KEBRAO…";
    resumenEstado = null;
    detenerOyentes();
    $("gestionVisibles").textContent = "";
    $("gestionActividadVisibles").textContent = "";
    $("gestionPatronResumen").textContent = "";
    $("gestionSaludActualizado").textContent = "Comprobando el estado…";
    $("gestionSesionesVisibles").textContent = "";
    $("gestionBuscarSesion").value = "";
    actualizarInsigniaControl();
    $("gestionPatronValoracion").textContent = "";
    $("gestionPatronVacio").classList.add("hidden");
    const selectorPatron = $("gestionPatronUsuario");
    selectorPatron.replaceChildren();
    for (const [valor, texto] of [["todos", "Todas las cuentas"], ["yo", "Solo yo"]]) {
      const opcion = document.createElement("option");
      opcion.value = valor;
      opcion.textContent = texto;
      selectorPatron.append(opcion);
    }
    $("gestionPatronDias").value = "30";
    $("gestionCrearSecreto").value = "";
    $("gestionCrearResultado").classList.add("hidden");
    $("gestionCrearFormulario").classList.remove("hidden");
    for (const id of ["gestionCrearDialogo", "gestionFichaDialogo", "gestionConfirmarDialogo"]) {
      const dialogo = $(id);
      if (dialogo.open) dialogo.close();
    }
    if (resolverConfirmacion) {
      const resolver = resolverConfirmacion;
      resolverConfirmacion = null;
      resolver(null);
    }
  }

  function limpiarSesion() {
    perfil = null;
    try {
      sessionStorage.removeItem(CLAVE_TOKEN);
      sessionStorage.removeItem(CLAVE_PERFIL);
    } catch {}
  }

  function mensajeEn(id, texto, tipo = "") {
    const elemento = $(id);
    elemento.textContent = texto || "";
    elemento.className = "gestion-mensaje" + (tipo ? " " + tipo : "");
  }

  function mensajeAcceso(texto, tipo = "") {
    mensajeEn("gestionMensajeAcceso", texto, tipo);
  }

  function mensajePanel(texto, tipo = "") {
    mensajeEn("gestionMensaje", texto, tipo);
  }

  function mostrarAcceso(texto, tipo = "") {
    $("gestionPanel").classList.add("hidden");
    $("gestionAcceso").classList.remove("hidden");
    limpiarDatosPanel();
    $("gestionContrasena").value = "";
    mensajePanel("");
    mensajeAcceso(texto, tipo);
  }

  function mostrarPanel() {
    $("gestionAcceso").classList.add("hidden");
    $("gestionPanel").classList.remove("hidden");
    $("gestionPerfilNombre").textContent = perfil?.nombre || "Administrador";
    $("gestionPerfilCorreo").textContent = perfil?.correo || "";
    $("gestionPerfilAvatar").textContent =
      logica.inicialAvatar(perfil?.nombre, perfil?.correo);
    mensajeAcceso("");
  }

  function marcarOcupado(valor) {
    ocupado = valor;
    document.querySelectorAll("[data-gestion-ocupable], .gestion-accion-boton, #gestionEntrar")
      .forEach(boton => {
        boton.disabled = valor || boton.dataset.bloqueado === "si";
      });
    if (!valor) {
      refrescarPaginacion();
      refrescarBotonesControl();
    }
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

  function crear(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }

  function botonAccion(texto, clase, alPulsar, etiquetaAccesible) {
    const boton = crear("button", "gestion-boton gestion-accion-boton " + (clase || ""), texto);
    boton.type = "button";
    boton.disabled = ocupado;
    if (etiquetaAccesible) boton.setAttribute("aria-label", etiquetaAccesible);
    boton.addEventListener("click", alPulsar);
    return boton;
  }

  function insignia(texto, clase) {
    return crear("span", "gestion-insignia" + (clase ? " " + clase : ""), texto);
  }

  function insigniasUsuario(usuario) {
    const fila = crear("span", "gestion-insignias");
    fila.append(insignia(usuario.rol === "administrador" ? "Administrador" : "Usuario",
      usuario.rol === "administrador" ? "fuerte" : ""));
    if (usuario.identificador === perfil?.identificador) fila.append(insignia("Tu cuenta", "fuerte"));
    if (usuario.bloqueado) fila.append(insignia("Bloqueado", "peligro"));
    if (usuario.debeCambiarContrasena) fila.append(insignia("Debe cambiar contraseña", "aviso"));
    if (usuario.esPrueba) fila.append(insignia("Posible cuenta de prueba", "aviso"));
    if (usuario.ocultarRanking === true) fila.append(insignia("Oculto en el ranking", "aviso"));
    return fila;
  }

  function vacia(texto) {
    return crear("div", "gestion-vacia", texto);
  }

  async function copiarTexto(texto, alCopiar) {
    try {
      await navigator.clipboard.writeText(texto);
      alCopiar(true);
    } catch {
      alCopiar(false);
    }
  }

  function confirmar(opciones) {
    return new Promise(resolver => {
      resolverConfirmacion = resolver;
      $("gestionConfirmarTitulo").textContent = opciones.titulo || "¿Seguro?";
      $("gestionConfirmarTexto").textContent = opciones.texto || "";
      $("gestionConfirmarError").textContent = "";
      const envoltura = $("gestionConfirmarCampoEnvoltura");
      const campo = $("gestionConfirmarCampo");
      if (opciones.campoEtiqueta) {
        envoltura.classList.remove("hidden");
        $("gestionConfirmarCampoEtiqueta").textContent = opciones.campoEtiqueta;
        campo.value = opciones.campoValor || "";
        campo.placeholder = opciones.campoAyuda || "";
      } else {
        envoltura.classList.add("hidden");
        campo.value = "";
      }
      const aceptar = $("gestionConfirmarAceptar");
      aceptar.textContent = opciones.boton || "Confirmar";
      aceptar.className = "gestion-boton ancho-auto " +
        (opciones.peligro ? "peligro-fuerte" : "principal");
      aceptar.dataset.valorEsperado = opciones.valorEsperado || "";
      const dialogo = $("gestionConfirmarDialogo");
      if (!dialogo.open) dialogo.showModal();
      (opciones.campoEtiqueta ? campo : aceptar).focus();
    });
  }

  function cerrarConfirmacion(valor) {
    const resolver = resolverConfirmacion;
    resolverConfirmacion = null;
    const dialogo = $("gestionConfirmarDialogo");
    if (dialogo.open) dialogo.close();
    if (resolver) resolver(valor);
  }

  function aceptarConfirmacion() {
    const campo = $("gestionConfirmarCampo");
    const esperado = $("gestionConfirmarAceptar").dataset.valorEsperado || "";
    if (esperado && campo.value.trim() !== esperado) {
      $("gestionConfirmarError").textContent =
        "Escribe exactamente «" + esperado + "» para confirmar.";
      campo.focus();
      return;
    }
    cerrarConfirmacion({ campo: campo.value.trim() });
  }


  const CLAVE_AVISOS_DESCARTADOS = "kebrao_gestion_avisos_descartados_v1";

  function leerDescartados() {
    try {
      const guardados = JSON.parse(localStorage.getItem(CLAVE_AVISOS_DESCARTADOS) || "{}");
      return guardados && typeof guardados === "object" && !Array.isArray(guardados)
        ? guardados : {};
    } catch {
      return {};
    }
  }

  function guardarDescartados(descartados) {
    try {
      const entradas = Object.entries(descartados).slice(-100);
      localStorage.setItem(CLAVE_AVISOS_DESCARTADOS,
        JSON.stringify(Object.fromEntries(entradas)));
    } catch {}
  }

  function estadoAviso(aviso, contexto) {
    const huella = logica.huellaAviso(aviso, contexto);
    const descartado = leerDescartados()[huella];
    if (!descartado) return { huella, visible: true, empeorado: false };
    const empeorado = logica.rangoNivel(aviso.nivel) > logica.rangoNivel(descartado.nivel) ||
      (aviso.medida > 0 && aviso.medida > (Number(descartado.medida) || 0));
    return { huella, visible: empeorado, empeorado };
  }

  function descartarAviso(aviso, contexto, alCambiar) {
    const descartados = leerDescartados();
    descartados[logica.huellaAviso(aviso, contexto)] = {
      nivel: aviso.nivel, medida: aviso.medida || 0, descartadoEn: Date.now(),
      contexto: String(contexto || "")
    };
    guardarDescartados(descartados);
    alCambiar();
    mensajePanel("Aviso descartado. Solo volverá a salir si empeora.", "bien");
  }

  function restaurarAviso(huella, alCambiar) {
    const descartados = leerDescartados();
    delete descartados[huella];
    guardarDescartados(descartados);
    alCambiar();
  }

  function restaurarTodosDescartados(contexto, alCambiar) {
    const descartados = leerDescartados();
    for (const [huella, datos] of Object.entries(descartados)) {
      if (!datos.contexto || datos.contexto === contexto) delete descartados[huella];
    }
    guardarDescartados(descartados);
    alCambiar();
    mensajePanel("Avisos descartados restaurados.", "bien");
  }

  function botonDescartar(aviso, contexto, alCambiar) {
    return botonAccion("Descartar", "pequeno ancho-auto",
      () => descartarAviso(aviso, contexto, alCambiar),
      "Descartar el aviso «" + aviso.titulo + "»");
  }

  function bloqueDescartados(avisos, contexto, mostrar, alAlternar, alCambiar) {
    const descartados = leerDescartados();
    const huellas = Object.keys(descartados).filter(huella =>
      !descartados[huella].contexto || descartados[huella].contexto === contexto);
    if (!huellas.length) return null;
    const bloque = crear("div", "gestion-descartados");
    const cabecera = crear("div", "gestion-descartados-cabecera");
    const alternar = botonAccion(
      (mostrar ? "Ocultar descartados" : "Ver descartados") + " (" + huellas.length + ")",
      "pequeno ancho-auto", alAlternar);
    alternar.setAttribute("aria-expanded", mostrar ? "true" : "false");
    cabecera.append(alternar);
    cabecera.append(botonAccion("Restaurar todos", "pequeno ancho-auto",
      () => restaurarTodosDescartados(contexto, alCambiar),
      "Restaurar todos los avisos descartados"));
    bloque.append(cabecera);
    if (mostrar) {
      const lista = crear("div", "gestion-descartados-lista");
      for (const huella of huellas) {
        const actual = avisos.find(aviso =>
          logica.huellaAviso(aviso, contexto) === huella);
        const fila = crear("div", "gestion-descartado");
        const datos = descartados[huella] || {};
        const textoFila = actual ? actual.titulo
          : "Aviso descartado" + (datos.descartadoEn
              ? " el " + logica.fechaTexto(datos.descartadoEn) : "") +
            " · nivel " + (datos.nivel || "info");
        fila.append(crear("span", "gestion-descartado-texto", textoFila));
        fila.append(botonAccion("Restaurar", "pequeno ancho-auto",
          () => restaurarAviso(huella, alCambiar),
          "Restaurar el aviso «" + textoFila + "»"));
        lista.append(fila);
      }
      bloque.append(lista);
    }
    return bloque;
  }

  function pintarEvento(evento) {
    const tono = logica.tonoEvento(evento.tipo, evento.resultado);
    const fila = crear("article", "gestion-evento tono-" + tono);
    const icono = crear("span", "gestion-evento-icono", logica.iconoEvento(evento.tipo, evento.resultado));
    icono.setAttribute("aria-hidden", "true");
    fila.append(icono);
    const cuerpo = crear("div", "gestion-evento-cuerpo");
    const cabecera = crear("div", "gestion-evento-cabecera");
    cabecera.append(crear("strong", "gestion-evento-titulo", logica.etiquetaEvento(evento.tipo)));
    if (evento.resultado) cabecera.append(insignia(evento.resultado, tono === "error" ? "peligro" : tono === "bien" ? "fuerte" : ""));
    const fecha = logica.fechaTexto(evento.creadoEn);
    const relativo = logica.textoRelativo(evento.creadoEn);
    cabecera.append(crear("span", "gestion-evento-fecha",
      fecha ? fecha + (relativo ? " · " + relativo : "") : "Sin fecha"));
    cuerpo.append(cabecera);
    const personas = [];
    if (evento.actorCorreo || evento.actor) personas.push("Actor: " + (evento.actorCorreo || evento.actor));
    if (evento.objetivoCorreo || evento.objetivo) {
      personas.push("Objetivo: " + (evento.objetivoCorreo || evento.objetivo));
    }
    if (personas.length) cuerpo.append(crear("p", "gestion-evento-linea", personas.join("  →  ")));
    const tecnicos = [];
    if (evento.ip) tecnicos.push("IP " + evento.ip);
    if (evento.dispositivo) tecnicos.push(evento.dispositivo);
    if (tecnicos.length) cuerpo.append(crear("p", "gestion-evento-meta", tecnicos.join(" · ")));
    const detalle = logica.detalleTexto(evento.detalle);
    if (detalle) cuerpo.append(crear("p", "gestion-evento-detalle", detalle));
    fila.append(cuerpo);
    return fila;
  }

  function pintarEventosEn(id, eventos, textoVacio) {
    const lista = $(id);
    lista.replaceChildren();
    if (!eventos.length) {
      lista.append(vacia(textoVacio));
      return;
    }
    for (const evento of eventos) lista.append(pintarEvento(evento));
  }

  function pintarAlertas(alertas) {
    alertasResumenEstado = alertas;
    const zona = $("gestionAlertas");
    zona.replaceChildren();
    const visibles = alertas
      .map(alerta => ({ alerta, estado: estadoAviso(alerta, "resumen") }))
      .filter(elemento => elemento.estado.visible);
    if (!visibles.length) {
      zona.append(vacia(alertas.length
        ? "Sin avisos a la vista: los que había están descartados y no han empeorado."
        : "Sin alertas: fallos, sesiones y detecciones en calma."));
    }
    for (const { alerta, estado } of visibles) {
      const tarjeta = crear("article", "gestion-alerta nivel-" + alerta.nivel);
      const cuerpo = crear("div", "gestion-alerta-cuerpo");
      cuerpo.append(crear("strong", "", alerta.titulo));
      if (alerta.explicacion) cuerpo.append(crear("p", "", alerta.explicacion));
      if (estado.empeorado) {
        cuerpo.append(crear("p", "gestion-alerta-empeorado",
          "Ha empeorado desde que lo descartaste, por eso vuelve a salir."));
      }
      cuerpo.append(crear("p", "gestion-alerta-consejo", alerta.consejo));
      tarjeta.append(cuerpo);
      const botones = crear("div", "gestion-alerta-botones");
      const destino = { resumen: "Ir a limpieza", patron: "Ver patrón",
        usuarios: "Ver usuarios", actividad: "Ver actividad",
        control: "Ver control" }[alerta.seccion];
      botones.append(botonAccion(destino, "pequeno ancho-auto", () => {
        if (alerta.usuario) {
          mostrarSeccion("usuarios");
          abrirFicha(alerta.usuario);
        } else if (alerta.seccion === "resumen") {
          $("gestionLimpiarSesiones").scrollIntoView({ behavior: "smooth", block: "center" });
          $("gestionLimpiarSesiones").focus();
        } else {
          mostrarSeccion(alerta.seccion);
        }
      }));
      botones.append(botonDescartar(alerta, "resumen",
        () => pintarAlertas(alertasResumenEstado)));
      tarjeta.append(botones);
      zona.append(tarjeta);
    }
    const descartados = bloqueDescartados(alertas, "resumen", mostrarDescartadosResumen,
      () => {
        mostrarDescartadosResumen = !mostrarDescartadosResumen;
        pintarAlertas(alertasResumenEstado);
      },
      () => pintarAlertas(alertasResumenEstado));
    if (descartados) zona.append(descartados);
  }

  function pintarResumen(datos) {
    const resumen = logica.limpiarResumen(datos.resumen);
    resumenEstado = resumen;
    const alertas = logica.limpiarAlertas(datos.alertas);
    $("gestionLecturaResumen").textContent = logica.lecturaResumen(resumen, alertas);
    $("gestionTotal").textContent = logica.numeroTexto(resumen.usuarios);
    $("gestionTotalNota").textContent = resumen.altas7Dias + " altas en 7 días · " +
      resumen.administradores + (resumen.administradores === 1
        ? " administrador" : " administradores") +
      (resumen.bloqueados ? " · " + resumen.bloqueados + " bloqueados" : "");
    $("gestionSesionesActivas").textContent = logica.numeroTexto(resumen.sesionesActivas);
    $("gestionSesionesNota").textContent = resumen.sesionesInactivas
      ? resumen.sesionesInactivas + " sin uso desde hace 14 días o más"
      : "En todos los dispositivos, sin sesiones viejas";
    $("gestionFallos24").textContent = logica.numeroTexto(resumen.fallos24Horas);
    $("gestionFallosNota").textContent =
      logica.tendenciaTexto(resumen.fallos24Horas, resumen.fallosPrevios24Horas, "ayer");
    $("gestionEventos24").textContent = logica.numeroTexto(resumen.eventos24Horas);
    $("gestionEventosNota").textContent =
      logica.tendenciaTexto(resumen.eventos24Horas, resumen.eventosPrevios24Horas, "ayer") +
      " · " + resumen.accesos24Horas + " accesos";
    pintarAlertas(alertas);
    const patron = datos.patron && typeof datos.patron === "object" ? datos.patron : {};
    $("gestionPatronAccesoTexto").textContent = String(patron.valoracion ||
      "Todavía no hay valoración semanal del patrón.");
    $("gestionPatronAccesoCifras").textContent =
      logica.numeroTexto(patron.detecciones7Dias) + " detecciones esta semana · " +
      logica.numeroTexto(patron.deteccionesPrevias7Dias) + " la anterior";
    const avisosPatron = $("gestionPatronAccesoAvisos");
    avisosPatron.replaceChildren();
    for (const aviso of (Array.isArray(patron.avisos) ? patron.avisos : []).slice(0, 3)) {
      if (!aviso || !aviso.titulo) continue;
      avisosPatron.append(insignia(String(aviso.titulo),
        aviso.nivel === "aviso" ? "aviso" : ""));
    }
    const viejas = resumen.sesionesInactivas + resumen.sesionesCaducadas;
    $("gestionLimpiezaTexto").textContent = viejas
      ? resumen.sesionesInactivas + " sesiones llevan 14 días o más sin usarse y " +
        resumen.sesionesCaducadas + " ya caducaron. Tu sesión actual nunca se toca."
      : "No hay sesiones caducadas ni sin uso desde hace 14 días. Nada que limpiar.";
    $("gestionLimpiarSesiones").disabled = ocupado || !viejas;
    $("gestionPruebaTexto").textContent = resumen.cuentasPrueba
      ? resumen.cuentasPrueba + (resumen.cuentasPrueba === 1
          ? " cuenta con aspecto de prueba, marcada en Usuarios."
          : " cuentas con aspecto de prueba, marcadas en Usuarios.")
      : "";
    const serie = logica.limpiarSerie(datos.serie);
    const maximo = logica.maximoSerie(serie);
    const grafica = $("gestionGrafica");
    const tabla = $("gestionGraficaTabla");
    grafica.replaceChildren();
    tabla.replaceChildren();
    if (!serie.length) {
      grafica.append(vacia("Todavía no hay datos de los últimos 14 días."));
    }
    for (const punto of serie) {
      const grupo = crear("div", "gestion-grafica-grupo");
      grupo.tabIndex = 0;
      grupo.setAttribute("aria-label", logica.diaTexto(punto.dia) + ": " + punto.altas +
        " altas, " + punto.accesos + " accesos, " + punto.fallos + " fallos");
      const barras = crear("div", "gestion-grafica-barras");
      for (const [clave, clase] of [["altas", "altas"], ["accesos", "accesos"], ["fallos", "fallos"]]) {
        const carril = crear("span", "gestion-grafica-carril");
        const barra = crear("span", "gestion-grafica-barra " + clase);
        barra.style.height = logica.alturaBarra(punto[clave], maximo) + "%";
        if (punto[clave] > 0) {
          barra.append(crear("span", "gestion-grafica-valor", String(punto[clave])));
        }
        carril.append(barra);
        barras.append(carril);
      }
      grupo.append(barras, crear("span", "gestion-grafica-dia", logica.diaTexto(punto.dia)));
      grafica.append(grupo);
      const filaTabla = document.createElement("tr");
      for (const valor of [logica.diaTexto(punto.dia) + " (" + punto.dia + ")",
        punto.altas, punto.accesos, punto.fallos]) {
        filaTabla.append(crear("td", "", String(valor)));
      }
      tabla.append(filaTabla);
    }
    pintarEventosEn("gestionEventosRecientes", logica.limpiarEventos(datos.eventosRecientes),
      "Todavía no hay eventos registrados.");
  }

  async function actualizarOyentes() {
    if (!perfil || seccionActual !== "resumen" || document.hidden) return;
    try {
      const respuestaOyentes = await fetch("https://kebrao-stream.pages.dev/oyentes",
        { cache: "no-store" });
      if (!respuestaOyentes.ok) throw new Error("oyentes no disponibles");
      const datos = await respuestaOyentes.json();
      const oyentes = datos && typeof datos === "object" ? datos.oyentes : null;
      if (Number.isInteger(oyentes) && oyentes >= 0) {
        $("gestionOyentes").textContent = logica.numeroTexto(oyentes);
        $("gestionOyentesNota").textContent = oyentes === 1
          ? "Una persona escuchando ahora" : "Personas escuchando ahora";
      } else {
        $("gestionOyentes").textContent = "—";
        $("gestionOyentesNota").textContent = "Oyentes no disponibles ahora";
      }
    } catch {
      $("gestionOyentes").textContent = "—";
      $("gestionOyentesNota").textContent = "Oyentes no disponibles ahora";
    }
  }

  function iniciarOyentes() {
    detenerOyentes();
    actualizarOyentes();
    temporizadorOyentes = setInterval(actualizarOyentes, 30000);
  }

  function detenerOyentes() {
    if (temporizadorOyentes) clearInterval(temporizadorOyentes);
    temporizadorOyentes = 0;
  }

  async function limpiarSesionesViejas() {
    if (ocupado || !resumenEstado) return;
    const viejas = resumenEstado.sesionesInactivas + resumenEstado.sesionesCaducadas;
    if (!viejas) return;
    const confirmado = await confirmar({
      titulo: "Limpiar sesiones viejas",
      texto: "Se revocarán " + viejas + " sesiones: " +
        resumenEstado.sesionesInactivas + " sin uso desde hace 14 días o más y " +
        resumenEstado.sesionesCaducadas + " caducadas. Tu sesión actual se conserva " +
        "y nadie pierde su cuenta ni su biblioteca; solo tendrá que iniciar sesión " +
        "de nuevo en esos dispositivos.",
      boton: "Limpiar sesiones"
    });
    if (!confirmado) return;
    marcarOcupado(true);
    try {
      const datos = await peticion("/admin/limpieza-sesiones",
        { metodo: "POST", autenticada: true, cuerpo: {} });
      cargadas.usuarios = false;
      await cargarResumen(false);
      mensajePanel("Limpieza hecha: " + logica.numeroTexto(datos.revocadas) +
        " sesiones revocadas (" + logica.numeroTexto(datos.inactivas) + " inactivas y " +
        logica.numeroTexto(datos.caducadas) + " caducadas).", "bien");
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (resumenEstado) {
        $("gestionLimpiarSesiones").disabled =
          !(resumenEstado.sesionesInactivas + resumenEstado.sesionesCaducadas);
      }
    }
  }


  function actualizarInsigniaControl() {
    const insigniaControl = $("gestionControlInsignia");
    const pestana = $("gestionPestanaControl");
    if (!insigniaControl || !pestana) return;
    const avisos = saludEstado.datos ? saludEstado.datos.avisos : [];
    const visibles = avisos.filter(aviso => estadoAviso(aviso, "salud").visible).length;
    insigniaControl.textContent = visibles ? String(visibles) : "";
    insigniaControl.classList.toggle("hidden", !visibles);
    pestana.setAttribute("aria-label", visibles
      ? "Control, " + visibles + (visibles === 1 ? " aviso" : " avisos") + " de salud"
      : "Control");
  }

  function pintarSalud() {
    const avisosZona = $("gestionSaludAvisos");
    const rejilla = $("gestionSaludRejilla");
    const limitesZona = $("gestionSaludLimites");
    avisosZona.replaceChildren();
    rejilla.replaceChildren();
    limitesZona.replaceChildren();
    actualizarInsigniaControl();
    if (saludEstado.error) {
      $("gestionSaludActualizado").textContent =
        "No se ha podido leer la salud de KEBRAO.";
      avisosZona.append(vacia(saludEstado.error +
        " Pulsa Actualizar control para intentarlo de nuevo."));
      return;
    }
    if (!saludEstado.datos) {
      $("gestionSaludActualizado").textContent = "Comprobando el estado…";
      return;
    }
    const salud = saludEstado.datos;
    $("gestionSaludActualizado").textContent = salud.actualizadoEn
      ? "Comprobado el " + (logica.fechaTexto(salud.actualizadoEn) || "sin fecha") + "."
      : "Estado leído del servidor al abrir Control.";
    const visibles = salud.avisos
      .map(aviso => ({ aviso, estado: estadoAviso(aviso, "salud") }))
      .filter(elemento => elemento.estado.visible);
    for (const { aviso, estado } of visibles) {
      const tarjeta = crear("article", "gestion-alerta nivel-" + aviso.nivel);
      tarjeta.setAttribute("role", "alert");
      const cuerpo = crear("div", "gestion-alerta-cuerpo");
      cuerpo.append(crear("strong", "", aviso.titulo));
      if (aviso.explicacion) cuerpo.append(crear("p", "", aviso.explicacion));
      if (estado.empeorado) {
        cuerpo.append(crear("p", "gestion-alerta-empeorado",
          "Ha empeorado desde que lo descartaste, por eso vuelve a salir."));
      }
      cuerpo.append(crear("p", "gestion-alerta-consejo", aviso.consejo));
      tarjeta.append(cuerpo);
      const botones = crear("div", "gestion-alerta-botones");
      botones.append(botonAccion("Actualizar salud", "pequeno ancho-auto",
        () => cargarSalud(true)));
      botones.append(botonDescartar(aviso, "salud", pintarSalud));
      tarjeta.append(botones);
      avisosZona.append(tarjeta);
    }
    if (!visibles.length) {
      avisosZona.append(crear("p", "gestion-salud-calma", salud.avisos.length
        ? "Avisos de salud descartados y sin empeorar."
        : "Sin avisos de salud: todo en calma."));
    }
    const descartados = bloqueDescartados(salud.avisos, "salud", mostrarDescartadosSalud,
      () => {
        mostrarDescartadosSalud = !mostrarDescartadosSalud;
        pintarSalud();
      },
      pintarSalud);
    if (descartados) avisosZona.append(descartados);
    if (!salud.componentes.length) {
      rejilla.append(vacia("El servidor no ha devuelto datos de salud todavía."));
    }
    for (const componente of salud.componentes) {
      const tarjeta = crear("div", "gestion-salud-tarjeta tono-" + componente.tono);
      tarjeta.append(crear("span", "gestion-salud-etiqueta", componente.etiqueta));
      tarjeta.append(crear("strong", "gestion-salud-estado", componente.estado));
      if (componente.detalle) {
        tarjeta.append(crear("small", "gestion-salud-detalle", componente.detalle));
      }
      rejilla.append(tarjeta);
    }
    if (salud.limites.length) {
      limitesZona.append(crear("h4", "gestion-ficha-subtitulo", "Límites"));
      const lista = crear("div", "gestion-ficha-rejilla gestion-salud-limites-rejilla");
      for (const limite of salud.limites) {
        lista.append(filaDato(limite.etiqueta, limite.valor || "Sin dato"));
      }
      limitesZona.append(lista);
    }
  }

  async function cargarSalud(avisar = true, silencioso = false) {
    const secuencia = ++secuenciaCarga.salud;
    try {
      const datos = await peticion("/admin/salud", { autenticada: true });
      if (secuencia !== secuenciaCarga.salud || !perfil) return false;
      saludEstado = { datos: logica.limpiarSalud(datos), error: "" };
      pintarSalud();
      if (avisar && !silencioso) mensajePanel("");
      return true;
    } catch (fallo) {
      if (secuencia !== secuenciaCarga.salud) return false;
      if (!silencioso && manejarFalloAutenticado(fallo)) return false;
      saludEstado = { datos: null,
        error: fallo.codigo === 404
          ? "La lectura de salud todavía no está disponible en el servidor."
          : fallo.message };
      pintarSalud();
      if (avisar && !silencioso) mensajePanel(saludEstado.error, "error");
      return false;
    }
  }

  function refrescarBotonesControl() {
    const otras = sesionesVivasEstado.lista.filter(sesion => !sesion.actual).length;
    const hayActual = sesionesVivasEstado.lista.some(sesion => sesion.actual);
    const cerrarOtras = $("gestionCerrarTodasSesiones");
    const cerrarIncluida = $("gestionCerrarTodasIncluida");
    if (cerrarOtras) cerrarOtras.disabled = ocupado || !otras;
    if (cerrarIncluida) cerrarIncluida.disabled = ocupado || !hayActual;
  }

  function pintarSesionesVivas() {
    const zona = $("gestionSesionesVivas");
    zona.replaceChildren();
    refrescarBotonesControl();
    if (sesionesVivasEstado.error) {
      $("gestionSesionesVisibles").textContent = "";
      zona.append(vacia(sesionesVivasEstado.error +
        " Pulsa Actualizar control para intentarlo de nuevo."));
      return;
    }
    if (!sesionesVivasEstado.cargado) {
      $("gestionSesionesVisibles").textContent = "Cargando las sesiones en vivo…";
      return;
    }
    const clave = logica.normalizarClave($("gestionBuscarSesion").value);
    const ordenadas = [...sesionesVivasEstado.lista].sort((a, b) =>
      Number(b.actual) - Number(a.actual) ||
      String(b.ultimoUsoEn || "").localeCompare(String(a.ultimoUsoEn || "")));
    const visibles = ordenadas.filter(sesion => !clave ||
      logica.normalizarClave([sesion.usuario.nombre, sesion.usuario.correo,
        sesion.dispositivo, sesion.ip].join(" ")).includes(clave));
    const cuentas = new Set(sesionesVivasEstado.lista
      .map(sesion => sesion.usuario.identificador || sesion.usuario.correo)).size;
    $("gestionSesionesVisibles").textContent =
      logica.numeroTexto(sesionesVivasEstado.lista.length) +
      (sesionesVivasEstado.lista.length === 1 ? " sesión abierta" : " sesiones abiertas") +
      " · " + logica.numeroTexto(cuentas) +
      (cuentas === 1 ? " cuenta" : " cuentas") +
      (clave ? " · mostrando " + visibles.length + " con ese filtro" : "");
    if (!visibles.length) {
      zona.append(vacia(sesionesVivasEstado.lista.length
        ? "Ninguna sesión coincide con esa búsqueda."
        : "No hay sesiones abiertas ahora mismo."));
      return;
    }
    const porCuenta = new Map();
    for (const sesion of sesionesVivasEstado.lista) {
      const claveCuenta = sesion.usuario.identificador || sesion.usuario.correo;
      porCuenta.set(claveCuenta, (porCuenta.get(claveCuenta) || 0) + 1);
    }
    for (const sesion of visibles) {
      const fila = crear("article", "gestion-sesion gestion-sesion-viva");
      const cuerpo = crear("div", "gestion-sesion-cuerpo");
      const titulo = crear("div", "gestion-sesion-titulo");
      titulo.append(crear("strong", "",
        sesion.usuario.nombre || sesion.usuario.correo || "Cuenta sin nombre"));
      if (sesion.actual) titulo.append(insignia("Tu sesión actual", "fuerte"));
      if (sesion.usuario.identificador === perfil?.identificador && !sesion.actual) {
        titulo.append(insignia("Tu cuenta", "fuerte"));
      }
      cuerpo.append(titulo);
      if (sesion.usuario.correo) {
        cuerpo.append(crear("p", "gestion-correo", sesion.usuario.correo));
      }
      cuerpo.append(crear("p", "gestion-evento-meta",
        (sesion.dispositivo || "Dispositivo sin nombre") +
        (sesion.ip ? " · IP " + sesion.ip : "") +
        " · Creada: " + (logica.fechaTexto(sesion.creadoEn) || "sin fecha") +
        " · Último uso: " + (logica.fechaTexto(sesion.ultimoUsoEn) || "sin uso") +
        (logica.textoRelativo(sesion.ultimoUsoEn)
          ? " (" + logica.textoRelativo(sesion.ultimoUsoEn) + ")" : "") +
        " · Caduca: " + (logica.fechaTexto(sesion.caducaEn) || "sin fecha")));
      fila.append(cuerpo);
      const botones = crear("div", "gestion-sesion-botones");
      botones.append(botonAccion("Cerrar sesión", "peligro pequeno",
        () => cerrarSesionViva(sesion),
        "Cerrar la sesión de " + (sesion.usuario.correo || "esta cuenta") +
        " en " + (sesion.dispositivo || "este dispositivo")));
      const claveCuenta = sesion.usuario.identificador || sesion.usuario.correo;
      if (sesion.usuario.identificador && porCuenta.get(claveCuenta) > 1) {
        botones.append(botonAccion("Cerrar las de esta cuenta", "peligro pequeno",
          () => cerrarSesionesCuenta(sesion, porCuenta.get(claveCuenta)),
          "Cerrar todas las sesiones de " + sesion.usuario.correo +
          " conservando tu sesión actual"));
      }
      if (sesion.usuario.identificador) {
        botones.append(botonAccion("Ver ficha", "pequeno",
          () => abrirFicha(sesion.usuario.identificador),
          "Abrir la ficha de " + (sesion.usuario.correo || "esta cuenta")));
      }
      fila.append(botones);
      zona.append(fila);
    }
  }

  async function cargarSesionesVivas(avisar = true) {
    const secuencia = ++secuenciaCarga.sesionesVivas;
    try {
      const datos = await peticion("/admin/sesiones", { autenticada: true });
      if (secuencia !== secuenciaCarga.sesionesVivas || !perfil) return false;
      sesionesVivasEstado = {
        lista: logica.limpiarSesiones(datos.sesiones || datos.lista || datos),
        error: "", cargado: true
      };
      pintarSesionesVivas();
      if (avisar) mensajePanel("");
      return true;
    } catch (fallo) {
      if (secuencia !== secuenciaCarga.sesionesVivas) return false;
      if (manejarFalloAutenticado(fallo)) return false;
      sesionesVivasEstado = { lista: [], cargado: true,
        error: fallo.codigo === 404
          ? "El listado de sesiones en vivo todavía no está disponible en el servidor."
          : fallo.message };
      pintarSesionesVivas();
      if (avisar) mensajePanel(sesionesVivasEstado.error, "error");
      return false;
    }
  }

  async function cargarControl(avisar = true) {
    if (avisar) mensajePanel("Cargando salud y sesiones en vivo…");
    const resultados = await Promise.all([
      cargarSalud(false), cargarSesionesVivas(false)
    ]);
    cargadas.control = true;
    if (avisar && resultados.some(Boolean)) mensajePanel("");
    return resultados.some(Boolean);
  }

  async function revocarSesionesVivas(cuerpo, textoBien) {
    if (ocupado) return;
    marcarOcupado(true);
    try {
      const datos = await peticion("/admin/sesiones/revocar",
        { metodo: "POST", autenticada: true, cuerpo });
      cargadas.resumen = false;
      cargadas.usuarios = false;
      if (cuerpo.incluirActual) {
        limpiarSesion();
        mostrarAcceso("Has cerrado también tu sesión actual de gestión. " +
          "Inicia sesión de nuevo para seguir.", "bien");
        return;
      }
      await cargarSesionesVivas(false);
      const cerradas = datos.revocadas ?? datos.cerradas ?? datos.total;
      mensajePanel(textoBien + (cerradas !== undefined
        ? " Sesiones cerradas: " + logica.numeroTexto(cerradas) + "." : ""), "bien");
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (perfil) pintarSesionesVivas();
    }
  }

  async function cerrarSesionViva(sesion) {
    const quien = sesion.usuario.correo || "esta cuenta";
    const respuesta = await confirmar(sesion.actual ? {
      titulo: "Cerrar tu sesión actual",
      texto: "Es la sesión con la que estás en gestión ahora mismo. Al cerrarla " +
        "saldrás del panel y tendrás que iniciar sesión de nuevo.",
      boton: "Cerrar mi sesión", peligro: true,
      campoEtiqueta: "Escribe CERRAR para confirmar que cierras la tuya",
      campoAyuda: "CERRAR", valorEsperado: "CERRAR"
    } : {
      titulo: "Cerrar sesión",
      texto: "Se cerrará la sesión de " + quien + " en " +
        (sesion.dispositivo || "ese dispositivo") +
        (sesion.ip ? " (IP " + sesion.ip + ")" : "") +
        ". Tendrá que iniciar sesión de nuevo en ese dispositivo.",
      boton: "Cerrar sesión", peligro: true
    });
    if (!respuesta) return;
    await revocarSesionesVivas({
      alcance: "una", sesion: sesion.identificador,
      usuario: sesion.usuario.identificador || undefined,
      incluirActual: sesion.actual
    }, "Sesión de " + quien + " cerrada.");
  }

  async function cerrarSesionesCuenta(sesion, cantidad) {
    const quien = sesion.usuario.correo || "esta cuenta";
    const esPropia = sesion.usuario.identificador === perfil?.identificador;
    const respuesta = await confirmar({
      titulo: "Cerrar las sesiones de una cuenta",
      texto: "Se cerrarán las " + cantidad + " sesiones abiertas de " + quien +
        " en todos sus dispositivos." +
        (esPropia ? " Tu sesión actual se conserva, así que seguirás dentro del panel." : "") +
        " Tendrá que iniciar sesión de nuevo donde las usara.",
      boton: "Cerrar las de esta cuenta", peligro: true
    });
    if (!respuesta) return;
    await revocarSesionesVivas({
      alcance: "cuenta", usuario: sesion.usuario.identificador,
      incluirActual: false
    }, "Sesiones de " + quien + " cerradas.");
  }

  async function cerrarTodasSesionesVivas(incluirActual) {
    const total = sesionesVivasEstado.lista.length;
    const otras = sesionesVivasEstado.lista.filter(sesion => !sesion.actual).length;
    if (incluirActual ? !total : !otras) return;
    const respuesta = await confirmar(incluirActual ? {
      titulo: "Cerrar todas, incluida la tuya",
      texto: "Se cerrarán las " + total + " sesiones abiertas, incluida la tuya " +
        "de gestión. Todo el mundo tendrá que iniciar sesión de nuevo y tú saldrás " +
        "del panel en cuanto se confirme.",
      boton: "Cerrar todas y salir", peligro: true,
      campoEtiqueta: "Escribe CERRAR para confirmar que también cierras la tuya",
      campoAyuda: "CERRAR", valorEsperado: "CERRAR"
    } : {
      titulo: "Cerrar todas las demás sesiones",
      texto: "Se cerrarán " + otras + " sesiones abiertas de todas las cuentas. " +
        "Tu sesión actual se conserva y seguirás dentro del panel. Cada persona " +
        "tendrá que iniciar sesión de nuevo en sus dispositivos.",
      boton: "Cerrar todas las demás", peligro: true
    });
    if (!respuesta) return;
    await revocarSesionesVivas(
      { alcance: "todas_menos_actual", incluirActual },
      incluirActual
        ? "Todas las sesiones han sido cerradas."
        : "Todas las demás sesiones han sido cerradas.");
  }

  async function exportarUsuariosActividad() {
    if (ocupado) return;
    const respuesta = await confirmar({
      titulo: "Exportar usuarios y actividad",
      texto: "Se descargará un archivo JSON con las cuentas y su actividad registrada. " +
        "Contiene datos personales, así que guárdalo en un sitio seguro y no lo " +
        "compartas fuera de tu control.",
      boton: "Descargar exportación"
    });
    if (!respuesta) return;
    marcarOcupado(true);
    mensajePanel("Preparando la exportación…");
    try {
      const respuestaServidor = await fetch(BASE_API + "/admin/exportacion", {
        headers: { Authorization: "Bearer " + tokenActual() }, cache: "no-store"
      });
      if (!respuestaServidor.ok) {
        let detalle = "";
        try {
          detalle = (await respuestaServidor.json()).error || "";
        } catch {}
        const fallo = new Error(detalle || (respuestaServidor.status === 404
          ? "La exportación todavía no está disponible en el servidor."
          : "No se ha podido preparar la exportación."));
        fallo.codigo = respuestaServidor.status;
        throw fallo;
      }
      const contenido = await respuestaServidor.blob();
      const disposicion = respuestaServidor.headers.get("Content-Disposition") || "";
      const coincidencia = disposicion.match(/filename="?([^";]+)"?/i);
      const ahora = new Date();
      const marca = ahora.getFullYear() + String(ahora.getMonth() + 1).padStart(2, "0") +
        String(ahora.getDate()).padStart(2, "0") + "-" +
        String(ahora.getHours()).padStart(2, "0") +
        String(ahora.getMinutes()).padStart(2, "0");
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(contenido);
      enlace.download = coincidencia ? coincidencia[1]
        : "kebrao-usuarios-actividad-" + marca + ".json";
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 4000);
      mensajePanel("Exportación descargada. Guárdala en un sitio seguro.", "bien");
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
    } finally {
      marcarOcupado(false);
    }
  }

  async function cargarResumen(avisar = true) {
    const secuencia = ++secuenciaCarga.resumen;
    if (avisar) mensajePanel("Cargando el resumen…");
    try {
      const datos = await peticion("/admin/resumen", { autenticada: true });
      if (secuencia !== secuenciaCarga.resumen || !perfil) return false;
      pintarResumen(datos);
      cargadas.resumen = true;
      if (avisar) mensajePanel("");
      return true;
    } catch (fallo) {
      if (secuencia !== secuenciaCarga.resumen) return false;
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
      return false;
    }
  }

  function filtrosUsuarios() {
    return {
      busqueda: $("gestionBuscar").value,
      rol: $("gestionFiltro").value,
      estado: $("gestionEstado").value,
      orden: $("gestionOrden").value,
      pagina: usuariosEstado.pagina,
      porPagina: $("gestionPorPagina").value
    };
  }

  function datoColumna(etiqueta, valor) {
    const celda = crear("span", "gestion-columna-dato");
    celda.append(crear("span", "gestion-columna-etiqueta", etiqueta));
    celda.append(crear("span", "gestion-columna-valor", valor));
    return celda;
  }

  function pintarUsuarios() {
    const lista = $("gestionLista");
    lista.replaceChildren();
    $("gestionVisibles").textContent = logica.paginacionTexto(
      usuariosEstado.pagina, usuariosEstado.paginas, usuariosEstado.total, "usuarios") +
      " · mostrando " + usuariosEstado.lista.length + " en esta página";
    if (!usuariosEstado.lista.length) {
      lista.append(vacia("Ningún usuario coincide con esos filtros."));
    }
    for (const usuario of usuariosEstado.lista) {
      const fila = crear("button", "gestion-usuario" + (usuario.bloqueado ? " bloqueado" : ""));
      fila.type = "button";
      fila.disabled = ocupado;
      fila.setAttribute("aria-label", "Abrir la ficha de " +
        (usuario.nombre || usuario.correo) + ", " + usuario.correo);
      const identidad = crear("span", "gestion-usuario-identidad");
      const avatar = crear("span", "gestion-avatar", logica.inicialAvatar(usuario.nombre, usuario.correo));
      avatar.setAttribute("aria-hidden", "true");
      const datos = crear("span", "gestion-usuario-datos");
      datos.append(crear("span", "gestion-nombre", usuario.nombre || "Sin nombre"));
      datos.append(crear("span", "gestion-correo", usuario.correo));
      datos.append(insigniasUsuario(usuario));
      identidad.append(avatar, datos);
      fila.append(identidad);
      fila.append(datoColumna("Sesiones", logica.numeroTexto(usuario.sesionesActivas)));
      fila.append(datoColumna("Canciones", logica.numeroTexto(usuario.canciones)));
      fila.append(datoColumna("Me gusta", logica.numeroTexto(usuario.meGusta)));
      fila.append(datoColumna("Alta", logica.fechaTexto(usuario.creadoEn) || "Sin fecha"));
      fila.append(datoColumna("Último acceso",
        logica.fechaTexto(usuario.ultimoAccesoEn) || "Sin acceso registrado"));
      fila.append(datoColumna("Última actividad",
        logica.fechaTexto(usuario.ultimaActividadEn) || "Sin actividad"));
      const flecha = crear("span", "gestion-usuario-flecha", "›");
      flecha.setAttribute("aria-hidden", "true");
      fila.append(flecha);
      fila.addEventListener("click", () => abrirFicha(usuario.identificador));
      lista.append(fila);
    }
    refrescarPaginacion();
  }

  function refrescarPaginacion() {
    $("gestionPaginaInfo").textContent = logica.paginacionTexto(
      usuariosEstado.pagina, usuariosEstado.paginas, usuariosEstado.total, "usuarios");
    $("gestionPaginaAnterior").disabled = ocupado || usuariosEstado.pagina <= 1;
    $("gestionPaginaSiguiente").disabled =
      ocupado || usuariosEstado.pagina >= usuariosEstado.paginas;
    $("gestionActividadPaginaInfo").textContent = logica.paginacionTexto(
      actividadEstado.pagina, actividadEstado.paginas, actividadEstado.total, "eventos");
    $("gestionActividadAnterior").disabled = ocupado || actividadEstado.pagina <= 1;
    $("gestionActividadSiguiente").disabled =
      ocupado || actividadEstado.pagina >= actividadEstado.paginas;
  }

  async function cargarUsuarios(avisar = true) {
    const secuencia = ++secuenciaCarga.usuarios;
    if (avisar) mensajePanel("Cargando usuarios…");
    $("gestionLista").setAttribute("aria-busy", "true");
    try {
      const datos = await peticion("/admin/usuarios" + logica.parametrosUsuarios(filtrosUsuarios()),
        { autenticada: true });
      if (secuencia !== secuenciaCarga.usuarios || !perfil) return false;
      usuariosEstado = {
        lista: logica.limpiarUsuarios(datos.usuarios),
        total: logica.numeroSeguro(datos.total),
        pagina: Math.max(1, logica.numeroSeguro(datos.pagina) || 1),
        paginas: Math.max(1, logica.numeroSeguro(datos.paginas) || 1),
        porPagina: logica.numeroSeguro(datos.porPagina) || 20
      };
      pintarUsuarios();
      cargadas.usuarios = true;
      if (avisar) mensajePanel("");
      return true;
    } catch (fallo) {
      if (secuencia !== secuenciaCarga.usuarios) return false;
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
      return false;
    } finally {
      $("gestionLista").removeAttribute("aria-busy");
    }
  }

  function reiniciarUsuarios() {
    usuariosEstado.pagina = 1;
    cargarUsuarios(false);
  }

  function abrirCrear() {
    if (ocupado) return;
    $("gestionCrearFormulario").reset();
    $("gestionCrearFormulario").classList.remove("hidden");
    $("gestionCrearResultado").classList.add("hidden");
    $("gestionCrearSecreto").value = "";
    mensajeEn("gestionCrearMensaje", "");
    const dialogo = $("gestionCrearDialogo");
    if (!dialogo.open) dialogo.showModal();
    $("gestionCrearCorreo").focus();
  }

  function cerrarCrear() {
    $("gestionCrearSecreto").value = "";
    $("gestionCrearResultado").classList.add("hidden");
    $("gestionCrearFormulario").classList.remove("hidden");
    const dialogo = $("gestionCrearDialogo");
    if (dialogo.open) dialogo.close();
  }

  async function crearUsuario(evento) {
    evento.preventDefault();
    if (ocupado) return;
    const correo = $("gestionCrearCorreo").value.trim();
    const nombre = $("gestionCrearNombre").value.trim();
    const error = logica.validarCrearUsuario({ correo, nombre });
    if (error) {
      mensajeEn("gestionCrearMensaje", error, "error");
      return;
    }
    const modo = document.querySelector("input[name='gestionCrearModo']:checked")?.value || "temporal";
    marcarOcupado(true);
    mensajeEn("gestionCrearMensaje", "Creando el usuario…");
    try {
      const datos = await peticion("/admin/usuarios", {
        metodo: "POST", autenticada: true,
        cuerpo: { correo, nombre, rol: $("gestionCrearRol").value, modo }
      });
      const creado = logica.limpiarUsuario(datos.usuario);
      const secreto = logica.secretoDeRespuesta(datos, location.href);
      cargadas.resumen = false;
      await cargarUsuarios(false);
      if (secreto) {
        $("gestionCrearFormulario").classList.add("hidden");
        $("gestionCrearResultado").classList.remove("hidden");
        $("gestionCrearResultadoTitulo").textContent =
          "Usuario creado: " + (creado?.correo || correo);
        $("gestionCrearSecretoEtiqueta").textContent = secreto.tipo === "temporal"
          ? "Contraseña temporal" : "Enlace de recuperación";
        $("gestionCrearResultadoTexto").textContent = (secreto.tipo === "temporal"
          ? "Deberá cambiar esta contraseña en su primer acceso."
          : "Con este enlace podrá crear su contraseña.") +
          (secreto.caducaEn ? " Caduca el " + logica.fechaTexto(secreto.caducaEn) + "." : "");
        $("gestionCrearSecreto").value = secreto.valor;
        mensajeEn("gestionCrearMensaje", "");
        $("gestionCrearCopiar").focus();
      } else {
        cerrarCrear();
        mensajePanel("Usuario " + (creado?.correo || correo) + " creado.", "bien");
      }
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajeEn("gestionCrearMensaje", fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (perfil && cargadas.usuarios) pintarUsuarios();
    }
  }

  async function copiarSecretoCrear() {
    const campo = $("gestionCrearSecreto");
    if (!campo.value) return;
    await copiarTexto(campo.value, bien => {
      if (bien) {
        mensajeEn("gestionCrearMensaje", "Copiado. Entrégalo por un canal seguro.", "bien");
      } else {
        campo.focus();
        campo.select();
        mensajeEn("gestionCrearMensaje", "No se ha podido copiar solo: queda seleccionado para copiarlo a mano.", "error");
      }
    });
  }

  function bloqueFicha(titulo) {
    const bloque = crear("section", "gestion-ficha-bloque");
    bloque.append(crear("h3", "gestion-ficha-subtitulo", titulo));
    return bloque;
  }

  function filaDato(etiqueta, valor) {
    const fila = crear("div", "gestion-ficha-dato");
    fila.append(crear("span", "gestion-ficha-etiqueta", etiqueta));
    fila.append(crear("span", "gestion-ficha-valor", valor || "—"));
    return fila;
  }

  function pintarFicha() {
    const usuario = fichaEstado.usuario;
    const contenido = $("gestionFichaContenido");
    contenido.replaceChildren();
    if (!usuario) return;
    $("gestionFichaTitulo").textContent = usuario.nombre || usuario.correo;
    const propio = usuario.identificador === perfil?.identificador;
    const cabecera = crear("div", "gestion-ficha-cabecera");
    const avatar = crear("span", "gestion-avatar grande",
      logica.inicialAvatar(usuario.nombre, usuario.correo));
    avatar.setAttribute("aria-hidden", "true");
    const identidad = crear("div", "gestion-ficha-identidad");
    identidad.append(crear("div", "gestion-nombre grande", usuario.nombre || "Sin nombre"));
    identidad.append(crear("div", "gestion-correo", usuario.correo));
    identidad.append(insigniasUsuario(usuario));
    cabecera.append(avatar, identidad);
    contenido.append(cabecera);

    const datos = bloqueFicha("Datos de la cuenta");
    const rejilla = crear("div", "gestion-ficha-rejilla");
    rejilla.append(filaDato("Identificador", usuario.identificador));
    rejilla.append(filaDato("Alta", logica.fechaTexto(usuario.creadoEn) || "Sin fecha"));
    rejilla.append(filaDato("Último acceso",
      logica.fechaTexto(usuario.ultimoAccesoEn) || "Sin acceso registrado"));
    rejilla.append(filaDato("Última actividad",
      logica.fechaTexto(usuario.ultimaActividadEn) || "Sin actividad"));
    rejilla.append(filaDato("Sesiones activas", logica.numeroTexto(fichaEstado.sesiones.length)));
    rejilla.append(filaDato("Canciones", logica.numeroTexto(usuario.canciones)));
    rejilla.append(filaDato("Me gusta", logica.numeroTexto(usuario.meGusta)));
    rejilla.append(filaDato("Ranking", usuario.ocultarRanking === true
      ? "Oculto" : usuario.ocultarRanking === false
        ? "Visible" : "Sin dato del servidor"));
    rejilla.append(filaDato("Foto de perfil", usuario.tieneFoto === true
      ? "Tiene foto" : usuario.tieneFoto === false
        ? "Sin foto" : "Sin dato del servidor"));
    if (usuario.bloqueado) {
      rejilla.append(filaDato("Bloqueado desde",
        logica.fechaTexto(usuario.bloqueadoEn) || "Sin fecha"));
      rejilla.append(filaDato("Motivo del bloqueo", usuario.motivoBloqueo || "Sin motivo"));
    }
    datos.append(rejilla);
    contenido.append(datos);

    zonaSecretoFicha = crear("div", "gestion-secreto hidden");
    contenido.append(zonaSecretoFicha);

    contenido.append(bloqueFondoFicha());

    if (propio) {
      contenido.append(crear("p", "gestion-protegida",
        "Es tu propia cuenta: está protegida y no tiene acciones peligrosas en este panel. " +
        "Para cambiar tu nombre o tu contraseña usa tu cuenta en la radio."));
    } else {
      contenido.append(bloqueAccionesFicha(usuario));
    }

    const sesiones = bloqueFicha("Sesiones activas (" + fichaEstado.sesiones.length + ")");
    if (!fichaEstado.sesiones.length) {
      sesiones.append(vacia("Este usuario no tiene sesiones activas."));
    }
    for (const sesion of fichaEstado.sesiones) {
      const fila = crear("article", "gestion-sesion");
      const cuerpo = crear("div", "gestion-sesion-cuerpo");
      const titulo = crear("div", "gestion-sesion-titulo");
      titulo.append(crear("strong", "", sesion.dispositivo || "Dispositivo sin nombre"));
      if (sesion.actual) titulo.append(insignia("Sesión actual", "fuerte"));
      cuerpo.append(titulo);
      cuerpo.append(crear("p", "gestion-evento-meta",
        (sesion.ip ? "IP " + sesion.ip + " · " : "") +
        "Creada: " + (logica.fechaTexto(sesion.creadoEn) || "sin fecha") +
        " · Último uso: " + (logica.fechaTexto(sesion.ultimoUsoEn) || "sin uso") +
        " · Caduca: " + (logica.fechaTexto(sesion.caducaEn) || "sin fecha")));
      fila.append(cuerpo);
      if (!propio) {
        fila.append(botonAccion("Revocar", "peligro pequeno",
          () => revocarSesion(usuario, sesion),
          "Revocar la sesión de " + (sesion.dispositivo || "dispositivo") + " de " + usuario.correo));
      }
      sesiones.append(fila);
    }
    if (!propio && fichaEstado.sesiones.length) {
      const acciones = crear("div", "gestion-botones gestion-ficha-acciones");
      acciones.append(botonAccion("Revocar todas las sesiones", "peligro ancho-auto",
        () => revocarTodasSesiones(usuario)));
      sesiones.append(acciones);
    }
    contenido.append(sesiones);

    const actividad = bloqueFicha("Actividad reciente del usuario");
    const lista = crear("div", "gestion-eventos");
    if (!fichaEstado.actividad.length) {
      lista.append(vacia("Sin actividad registrada para este usuario."));
    }
    for (const evento of fichaEstado.actividad) lista.append(pintarEvento(evento));
    actividad.append(lista);
    const verActividad = crear("div", "gestion-botones gestion-ficha-acciones");
    verActividad.append(botonAccion("Ver en Actividad con filtro", "ancho-auto", () => {
      cerrarFicha();
      $("gestionActividadUsuario").value = usuario.identificador;
      actividadEstado.pagina = 1;
      mostrarSeccion("actividad", false);
      cargarActividad();
    }));
    actividad.append(verActividad);
    contenido.append(actividad);
  }


  function bloqueSeccionFondo(titulo, valor, textoVacio, conTemas) {
    const bloque = bloqueFicha(titulo);
    if (valor === null || valor === undefined) {
      bloque.append(vacia(textoVacio));
      return bloque;
    }
    const pares = logica.paresDeSeccion(valor);
    if (pares.length) {
      const rejilla = crear("div", "gestion-ficha-rejilla");
      for (const par of pares) rejilla.append(filaDato(par.etiqueta, par.valor));
      bloque.append(rejilla);
    }
    if (conTemas) {
      const temas = logica.temasDeSeccion(valor);
      if (temas.length) {
        const lista = crear("div", "gestion-ficha-temas");
        for (const tema of temas.slice(0, 30)) {
          const fila = crear("article", "gestion-ficha-tema");
          const nombres = crear("span", "gestion-patron-nombres");
          nombres.append(crear("span", "gestion-patron-titulo", tema.titulo));
          if (tema.artista) {
            nombres.append(crear("span", "gestion-patron-artista", tema.artista));
          }
          fila.append(nombres);
          if (tema.detalle) {
            fila.append(crear("span", "gestion-ficha-tema-detalle", tema.detalle));
          }
          lista.append(fila);
        }
        bloque.append(lista);
        if (temas.length > 30) {
          bloque.append(crear("p", "gestion-texto gestion-texto-corto",
            "Mostrando 30 de " + logica.numeroTexto(temas.length) +
            " temas. La exportación de Control trae el detalle completo."));
        }
      } else if (!pares.length) {
        bloque.append(vacia(textoVacio));
      }
    } else if (!pares.length) {
      const textoValor = logica.valorTextoDefensivo(valor);
      bloque.append(textoValor
        ? crear("p", "gestion-texto gestion-texto-corto", textoValor)
        : vacia(textoVacio));
    }
    return bloque;
  }

  function bloqueFondoFicha() {
    const zona = crear("div", "gestion-ficha-fondo");
    zona.append(crear("p", "gestion-texto gestion-texto-corto",
      "Ficha a fondo, solo lectura: lo que la cuenta tiene guardado y cómo lo usa."));
    if (fichaEstado.fondoError) {
      zona.append(vacia(fichaEstado.fondoError));
      return zona;
    }
    if (!fichaEstado.fondo) {
      zona.append(vacia("El servidor no ha devuelto la ficha a fondo de esta cuenta."));
      return zona;
    }
    zona.append(bloqueSeccionFondo("Biblioteca", fichaEstado.fondo.biblioteca,
      "Sin biblioteca guardada todavía.", true));
    zona.append(bloqueSeccionFondo("Detecciones", fichaEstado.fondo.detecciones,
      "Sin detecciones registradas todavía.", true));
    zona.append(bloqueSeccionFondo("Estadísticas", fichaEstado.fondo.estadisticas,
      "Sin estadísticas todavía.", false));
    zona.append(bloqueSeccionFondo("Ajustes", fichaEstado.fondo.ajustes,
      "Sin ajustes guardados todavía.", false));
    return zona;
  }

  function bloqueAccionesFicha(usuario) {
    const bloque = bloqueFicha("Acciones");
    const formularioNombre = crear("form", "gestion-ficha-formulario");
    const campoNombre = crear("label", "gestion-campo", "Nombre visible");
    const entradaNombre = document.createElement("input");
    entradaNombre.type = "text";
    entradaNombre.maxLength = 60;
    entradaNombre.value = usuario.nombre;
    entradaNombre.autocomplete = "off";
    campoNombre.append(entradaNombre);
    const guardarNombre = botonAccion("Guardar nombre", "ancho-auto", () => {});
    guardarNombre.type = "submit";
    formularioNombre.append(campoNombre, guardarNombre);
    formularioNombre.addEventListener("submit", evento => {
      evento.preventDefault();
      guardarNombreFicha(usuario, entradaNombre.value.trim());
    });
    bloque.append(formularioNombre);

    const formularioRol = crear("form", "gestion-ficha-formulario");
    const campoRol = crear("label", "gestion-campo", "Rol");
    const selectorRol = document.createElement("select");
    for (const [valor, texto] of [["usuario", "Usuario"], ["administrador", "Administrador"]]) {
      const opcion = crear("option", "", texto);
      opcion.value = valor;
      opcion.selected = usuario.rol === valor;
      selectorRol.append(opcion);
    }
    campoRol.append(selectorRol);
    const guardarRol = botonAccion("Aplicar rol", "ancho-auto", () => {});
    guardarRol.type = "submit";
    formularioRol.append(campoRol, guardarRol);
    formularioRol.addEventListener("submit", evento => {
      evento.preventDefault();
      cambiarRolFicha(usuario, selectorRol.value);
    });
    bloque.append(formularioRol);

    const botones = crear("div", "gestion-botones gestion-ficha-acciones");
    if (usuario.bloqueado) {
      botones.append(botonAccion("Desbloquear cuenta", "ancho-auto",
        () => cambiarBloqueoFicha(usuario, false)));
    } else {
      botones.append(botonAccion("Bloquear cuenta", "peligro ancho-auto",
        () => cambiarBloqueoFicha(usuario, true)));
    }
    botones.append(botonAccion("Restablecer con contraseña temporal", "ancho-auto",
      () => restablecerFicha(usuario, "temporal")));
    botones.append(botonAccion("Restablecer con enlace", "ancho-auto",
      () => restablecerFicha(usuario, "enlace")));
    botones.append(botonAccion("Borrar usuario", "peligro ancho-auto",
      () => borrarUsuarioFicha(usuario)));
    bloque.append(botones);
    bloque.append(crear("p", "gestion-texto gestion-texto-corto",
      "Al restablecer, la contraseña temporal o el enlace se muestran una sola vez en esta ficha."));

    bloque.append(crear("h4", "gestion-ficha-subtitulo gestion-moderacion-titulo",
      "Moderación"));
    bloque.append(crear("p", "gestion-texto gestion-texto-corto",
      "Ranking: " + (usuario.ocultarRanking === true ? "oculto ahora mismo."
        : usuario.ocultarRanking === false ? "visible ahora mismo."
          : "el servidor no indica si está visible.") +
      " Foto: " + (usuario.tieneFoto === true ? "tiene foto de perfil."
        : usuario.tieneFoto === false ? "sin foto de perfil."
          : "el servidor no indica si tiene foto.")));
    const botonesModeracion = crear("div", "gestion-botones gestion-ficha-acciones");
    botonesModeracion.append(botonAccion(
      usuario.ocultarRanking === true ? "Mostrar en el ranking" : "Ocultar del ranking",
      "ancho-auto", () => moderarRankingFicha(usuario)));
    const retirarFoto = botonAccion("Retirar foto de perfil", "peligro ancho-auto",
      () => moderarFotoFicha(usuario));
    if (usuario.tieneFoto === false) {
      retirarFoto.disabled = true;
      retirarFoto.dataset.bloqueado = "si";
      retirarFoto.setAttribute("aria-label",
        "Retirar foto de perfil, no disponible porque no tiene foto");
    }
    botonesModeracion.append(retirarFoto);
    botonesModeracion.append(botonAccion("Poner nombre neutral", "ancho-auto",
      () => moderarNombreFicha(usuario)));
    bloque.append(botonesModeracion);
    return bloque;
  }

  function mostrarSecretoFicha(secreto, usuario) {
    const zona = zonaSecretoFicha;
    if (!zona) return;
    zona.replaceChildren();
    zona.classList.remove("hidden");
    zona.append(crear("h3", "gestion-secreto-titulo",
      secreto.tipo === "temporal" ? "Contraseña temporal nueva" : "Enlace de recuperación nuevo"));
    zona.append(crear("p", "gestion-texto",
      "Para " + usuario.correo + ". " + (secreto.tipo === "temporal"
        ? "Deberá cambiarla en su primer acceso."
        : "Con este enlace podrá crear su contraseña.") +
      (secreto.caducaEn ? " Caduca el " + logica.fechaTexto(secreto.caducaEn) + "." : "")));
    const campoEnvoltura = crear("label", "gestion-campo",
      secreto.tipo === "temporal" ? "Contraseña temporal" : "Enlace de recuperación");
    const campo = document.createElement("input");
    campo.type = "text";
    campo.readOnly = true;
    campo.autocomplete = "off";
    campo.value = secreto.valor;
    campoEnvoltura.append(campo);
    zona.append(campoEnvoltura);
    const botones = crear("div", "gestion-botones");
    const copiar = crear("button", "gestion-boton principal ancho-auto", "Copiar");
    copiar.type = "button";
    copiar.addEventListener("click", () => copiarTexto(campo.value, bien => {
      if (bien) {
        mensajeEn("gestionFichaMensaje", "Copiado. Entrégalo por un canal seguro.", "bien");
      } else {
        campo.focus();
        campo.select();
        mensajeEn("gestionFichaMensaje",
          "No se ha podido copiar solo: queda seleccionado para copiarlo a mano.", "error");
      }
    }));
    const ocultar = crear("button", "gestion-boton ancho-auto", "Ocultar");
    ocultar.type = "button";
    ocultar.addEventListener("click", () => {
      campo.value = "";
      zona.replaceChildren();
      zona.classList.add("hidden");
    });
    botones.append(copiar, ocultar);
    zona.append(botones);
    zona.append(crear("p", "gestion-aviso-secreto",
      "Se muestra una sola vez y no queda guardado en este navegador. " +
      "Entrégaselo a la persona por un canal seguro, fuera de banda."));
    copiar.focus();
  }

  async function cargarFicha(identificador, avisar = true) {
    const secuencia = ++secuenciaCarga.ficha;
    if (avisar) mensajeEn("gestionFichaMensaje", "Cargando la ficha…");
    const resultados = await Promise.allSettled([
      peticion("/admin/usuarios/" + encodeURIComponent(identificador),
        { autenticada: true }),
      peticion("/admin/usuarios/" + encodeURIComponent(identificador) + "/ficha",
        { autenticada: true })
    ]);
    if (secuencia !== secuenciaCarga.ficha || !perfil) return false;
    const [principal, fondo] = resultados;
    if (principal.status === "rejected") {
      if (!manejarFalloAutenticado(principal.reason)) {
        mensajeEn("gestionFichaMensaje", principal.reason.message, "error");
      }
      return false;
    }
    const datos = principal.value;
    let fondoLimpio = null;
    let fondoError = "";
    if (fondo.status === "fulfilled") {
      fondoLimpio = logica.limpiarFichaFondo(fondo.value);
    } else if (fondo.reason?.codigo === 401 || fondo.reason?.codigo === 403) {
      manejarFalloAutenticado(fondo.reason);
      return false;
    } else {
      fondoError = fondo.reason?.codigo === 404
        ? "La ficha a fondo todavía no está disponible en el servidor; " +
          "el resto de la ficha sí es real."
        : "No se ha podido leer la ficha a fondo: " +
          (fondo.reason?.message || "fallo sin detalle") +
          " El resto de la ficha sí es real.";
    }
    fichaEstado = {
      usuario: logica.limpiarUsuario(datos.usuario) || fondoLimpio?.usuario || null,
      sesiones: logica.limpiarSesiones(datos.sesiones),
      actividad: logica.limpiarEventos(datos.actividad),
      fondo: fondoLimpio,
      fondoError
    };
    pintarFicha();
    if (avisar) mensajeEn("gestionFichaMensaje", "");
    return true;
  }

  async function abrirFicha(identificador) {
    if (ocupado || !identificador) return;
    fichaEstado = { usuario: null, sesiones: [], actividad: [], fondo: null, fondoError: "" };
    $("gestionFichaTitulo").textContent = "Usuario";
    $("gestionFichaContenido").replaceChildren(vacia("Cargando la ficha…"));
    const dialogo = $("gestionFichaDialogo");
    if (!dialogo.open) dialogo.showModal();
    $("gestionFichaCerrar").focus();
    await cargarFicha(identificador);
  }

  function cerrarFicha() {
    zonaSecretoFicha = null;
    secuenciaCarga.ficha++;
    fichaEstado = { usuario: null, sesiones: [], actividad: [], fondo: null, fondoError: "" };
    $("gestionFichaContenido").replaceChildren();
    mensajeEn("gestionFichaMensaje", "");
    const dialogo = $("gestionFichaDialogo");
    if (dialogo.open) dialogo.close();
  }

  async function accionFicha(usuario, trabajo, textoBien) {
    if (ocupado || !logica.puedeGestionar(perfil, usuario)) return null;
    marcarOcupado(true);
    mensajeEn("gestionFichaMensaje", "Guardando…");
    try {
      const datos = await trabajo();
      cargadas.resumen = false;
      if (fichaEstado.usuario?.identificador === usuario.identificador && datos?.usuario) {
        fichaEstado.usuario = logica.limpiarUsuario(datos.usuario) || fichaEstado.usuario;
      }
      await cargarFicha(usuario.identificador, false);
      await cargarUsuarios(false);
      if (textoBien) mensajeEn("gestionFichaMensaje", textoBien, "bien");
      return datos;
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajeEn("gestionFichaMensaje", fallo.message, "error");
      return null;
    } finally {
      marcarOcupado(false);
      if (perfil && fichaEstado.usuario) pintarFichaBotones();
    }
  }

  function pintarFichaBotones() {
    document.querySelectorAll("#gestionFichaContenido .gestion-accion-boton")
      .forEach(boton => {
        boton.disabled = ocupado || boton.dataset.bloqueado === "si";
      });
  }

  function parcheUsuario(usuario, cuerpo) {
    return peticion("/admin/usuarios/" + encodeURIComponent(usuario.identificador), {
      metodo: "PATCH", autenticada: true, cuerpo
    });
  }

  async function guardarNombreFicha(usuario, nombre) {
    if (nombre.length > 60) {
      mensajeEn("gestionFichaMensaje", "El nombre visible no puede pasar de 60 caracteres.", "error");
      return;
    }
    await accionFicha(usuario, () => parcheUsuario(usuario, { nombre }),
      "Nombre guardado para " + usuario.correo + ".");
  }

  async function cambiarRolFicha(usuario, rol) {
    if (rol === usuario.rol) {
      mensajeEn("gestionFichaMensaje", "Ese ya es su rol actual.", "error");
      return;
    }
    const respuesta = await confirmar({
      titulo: rol === "administrador" ? "Hacer administrador" : "Quitar administrador",
      texto: rol === "administrador"
        ? usuario.correo + " podrá entrar en esta consola y gestionar usuarios. ¿Continuar?"
        : usuario.correo + " dejará de poder entrar en esta consola. ¿Continuar?",
      boton: rol === "administrador" ? "Hacer administrador" : "Quitar rol"
    });
    if (!respuesta) return;
    await accionFicha(usuario, () => parcheUsuario(usuario, { rol }),
      rol === "administrador"
        ? usuario.correo + " ahora es administrador."
        : usuario.correo + " ya no es administrador.");
  }

  async function cambiarBloqueoFicha(usuario, bloquear) {
    const respuesta = await confirmar(bloquear ? {
      titulo: "Bloquear cuenta",
      texto: usuario.correo + " no podrá iniciar sesión hasta que la desbloquees. " +
        "Puedes dejar un motivo interno.",
      boton: "Bloquear cuenta", peligro: true,
      campoEtiqueta: "Motivo del bloqueo (opcional)", campoAyuda: "Por ejemplo: abuso o cuenta comprometida"
    } : {
      titulo: "Desbloquear cuenta",
      texto: usuario.correo + " podrá volver a iniciar sesión. ¿Continuar?",
      boton: "Desbloquear cuenta"
    });
    if (!respuesta) return;
    await accionFicha(usuario, () => parcheUsuario(usuario, bloquear
      ? { bloqueado: true, motivoBloqueo: respuesta.campo }
      : { bloqueado: false }),
    bloquear ? "Cuenta de " + usuario.correo + " bloqueada."
      : "Cuenta de " + usuario.correo + " desbloqueada.");
  }

  async function restablecerFicha(usuario, modo) {
    const respuesta = await confirmar({
      titulo: modo === "temporal" ? "Contraseña temporal nueva" : "Enlace de recuperación nuevo",
      texto: modo === "temporal"
        ? "Se generará una contraseña temporal para " + usuario.correo +
          " y deberá cambiarla al entrar. Se muestra una sola vez."
        : "Se generará un enlace de un solo uso para que " + usuario.correo +
          " cree su contraseña. Se muestra una sola vez.",
      boton: "Generar"
    });
    if (!respuesta) return;
    const datos = await accionFicha(usuario,
      () => parcheUsuario(usuario, { restablecer: modo }), "");
    if (!datos) return;
    const secreto = logica.secretoDeRespuesta(datos, location.href);
    if (secreto) {
      mostrarSecretoFicha(secreto, usuario);
      mensajeEn("gestionFichaMensaje", "Acceso restablecido para " + usuario.correo + ".", "bien");
    } else {
      mensajeEn("gestionFichaMensaje",
        "Acceso restablecido, pero el servidor no ha devuelto ningún secreto que mostrar.", "error");
    }
  }

  async function borrarUsuarioFicha(usuario) {
    const respuesta = await confirmar({
      titulo: "Borrar usuario",
      texto: "Se borrará la cuenta de " + usuario.correo + " y todos sus datos sincronizados " +
        "(biblioteca, estadísticas, ajustes y sesiones). Esto no se puede deshacer.",
      boton: "Borrar usuario", peligro: true,
      campoEtiqueta: "Escribe su correo para confirmar",
      campoAyuda: usuario.correo, valorEsperado: usuario.correo
    });
    if (!respuesta || ocupado || !logica.puedeGestionar(perfil, usuario)) return;
    marcarOcupado(true);
    try {
      await peticion("/admin/usuarios/" + encodeURIComponent(usuario.identificador),
        { metodo: "DELETE", autenticada: true });
      cargadas.resumen = false;
      cerrarFicha();
      await cargarUsuarios(false);
      mensajePanel("Usuario " + usuario.correo + " borrado con sus datos.", "bien");
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajeEn("gestionFichaMensaje", fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (perfil && cargadas.usuarios) pintarUsuarios();
    }
  }


  async function moderarRankingFicha(usuario) {
    const ocultar = usuario.ocultarRanking !== true;
    const respuesta = await confirmar({
      titulo: ocultar ? "Ocultar del ranking" : "Mostrar en el ranking",
      texto: ocultar
        ? usuario.correo + " dejará de aparecer en el ranking para el resto. " +
          "Su cuenta, su biblioteca y sus sesiones no cambian."
        : usuario.correo + " volverá a aparecer en el ranking para el resto.",
      boton: ocultar ? "Ocultar del ranking" : "Mostrar en el ranking"
    });
    if (!respuesta) return;
    await accionFicha(usuario, () => parcheUsuario(usuario, { ocultarRanking: ocultar }),
      ocultar ? usuario.correo + " ya no aparece en el ranking."
        : usuario.correo + " vuelve a aparecer en el ranking.");
  }

  async function moderarFotoFicha(usuario) {
    const respuesta = await confirmar({
      titulo: "Retirar foto de perfil",
      texto: "Se quitará la foto de perfil de " + usuario.correo +
        " y se verá su inicial en su lugar. Podrá subir otra cuando quiera.",
      boton: "Retirar foto", peligro: true
    });
    if (!respuesta) return;
    await accionFicha(usuario, () => parcheUsuario(usuario, { retirarFoto: true }),
      "Foto de perfil de " + usuario.correo + " retirada.");
  }

  async function moderarNombreFicha(usuario) {
    const respuesta = await confirmar({
      titulo: "Poner nombre neutral",
      texto: "El nombre visible de " + usuario.correo +
        " se cambiará por uno neutral elegido por el servidor. Su correo no cambia " +
        "y podrá ponerse otro nombre desde su cuenta.",
      boton: "Poner nombre neutral"
    });
    if (!respuesta) return;
    await accionFicha(usuario, () => parcheUsuario(usuario, { nombreNeutral: true }),
      "Nombre neutral aplicado a " + usuario.correo + ".");
  }

  async function revocarSesion(usuario, sesion) {
    const respuesta = await confirmar({
      titulo: "Revocar sesión",
      texto: "Se cerrará la sesión de " + usuario.correo + " en " +
        (sesion.dispositivo || "ese dispositivo") +
        (sesion.ip ? " (IP " + sesion.ip + ")" : "") + ". Tendrá que iniciar sesión de nuevo.",
      boton: "Revocar sesión", peligro: true
    });
    if (!respuesta) return;
    await accionFicha(usuario, () => peticion(
      "/admin/usuarios/" + encodeURIComponent(usuario.identificador) +
      "/sesiones/" + encodeURIComponent(sesion.identificador),
      { metodo: "DELETE", autenticada: true }),
    "Sesión revocada para " + usuario.correo + ".");
  }

  async function revocarTodasSesiones(usuario) {
    const respuesta = await confirmar({
      titulo: "Revocar todas las sesiones",
      texto: "Se cerrarán las " + fichaEstado.sesiones.length + " sesiones activas de " +
        usuario.correo + " en todos sus dispositivos. Tendrá que iniciar sesión de nuevo.",
      boton: "Revocar todas", peligro: true
    });
    if (!respuesta) return;
    await accionFicha(usuario, () => peticion(
      "/admin/usuarios/" + encodeURIComponent(usuario.identificador) + "/sesiones",
      { metodo: "DELETE", autenticada: true }),
    "Todas las sesiones de " + usuario.correo + " han sido revocadas.");
  }

  function filtrosActividad() {
    return {
      tipo: $("gestionActividadTipo").value,
      usuario: $("gestionActividadUsuario").value,
      busqueda: $("gestionActividadBuscar").value,
      desde: $("gestionActividadDesde").value,
      hasta: $("gestionActividadHasta").value,
      pagina: actividadEstado.pagina,
      porPagina: $("gestionActividadPorPagina").value
    };
  }

  function pintarTiposActividad(tipos) {
    const selector = $("gestionActividadTipo");
    const elegido = selector.value;
    const limpios = [...new Set((Array.isArray(tipos) ? tipos : [])
      .map(tipo => String(tipo || "").trim()).filter(Boolean))];
    if (elegido && !limpios.includes(elegido)) limpios.push(elegido);
    selector.replaceChildren();
    const todos = crear("option", "", "Todos los tipos");
    todos.value = "";
    selector.append(todos);
    for (const tipo of limpios.sort()) {
      const opcion = crear("option", "", logica.etiquetaEvento(tipo));
      opcion.value = tipo;
      selector.append(opcion);
    }
    selector.value = elegido;
  }

  function pintarActividad() {
    $("gestionActividadVisibles").textContent = logica.paginacionTexto(
      actividadEstado.pagina, actividadEstado.paginas, actividadEstado.total, "eventos") +
      " · mostrando " + actividadEstado.lista.length + " en esta página";
    pintarEventosEn("gestionActividadLista", actividadEstado.lista,
      "Ningún evento coincide con esos filtros.");
    refrescarPaginacion();
  }

  async function cargarActividad(avisar = true) {
    const secuencia = ++secuenciaCarga.actividad;
    if (avisar) mensajePanel("Cargando la actividad…");
    $("gestionActividadLista").setAttribute("aria-busy", "true");
    try {
      const datos = await peticion(
        "/admin/actividad" + logica.parametrosActividad(filtrosActividad()),
        { autenticada: true });
      if (secuencia !== secuenciaCarga.actividad || !perfil) return false;
      actividadEstado = {
        lista: logica.limpiarEventos(datos.eventos),
        total: logica.numeroSeguro(datos.total),
        pagina: Math.max(1, logica.numeroSeguro(datos.pagina) || 1),
        paginas: Math.max(1, logica.numeroSeguro(datos.paginas) || 1),
        porPagina: logica.numeroSeguro(datos.porPagina) || 20
      };
      pintarTiposActividad(datos.tipos);
      pintarActividad();
      cargadas.actividad = true;
      if (avisar) mensajePanel("");
      return true;
    } catch (fallo) {
      if (secuencia !== secuenciaCarga.actividad) return false;
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
      return false;
    } finally {
      $("gestionActividadLista").removeAttribute("aria-busy");
    }
  }

  function reiniciarActividad() {
    actividadEstado.pagina = 1;
    cargarActividad(false);
  }

  function limpiarFiltrosActividad() {
    $("gestionActividadTipo").value = "";
    $("gestionActividadBuscar").value = "";
    $("gestionActividadUsuario").value = "";
    $("gestionActividadDesde").value = "";
    $("gestionActividadHasta").value = "";
    reiniciarActividad();
  }

  function exportarCsv() {
    if (!actividadEstado.lista.length) {
      mensajePanel("No hay eventos en esta página para exportar.", "error");
      return;
    }
    const ahora = new Date();
    const marca = ahora.getFullYear() + String(ahora.getMonth() + 1).padStart(2, "0") +
      String(ahora.getDate()).padStart(2, "0") + "-" +
      String(ahora.getHours()).padStart(2, "0") + String(ahora.getMinutes()).padStart(2, "0");
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob([logica.csvActividad(actividadEstado.lista)],
      { type: "text/csv;charset=utf-8" }));
    enlace.download = "kebrao-actividad-" + marca + ".csv";
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 4000);
    mensajePanel("CSV exportado con " + actividadEstado.lista.length +
      " eventos de la página actual.", "bien");
  }

  function filaPatron(posicion, titulo, subtitulo, veces, maximo, detalle) {
    const fila = crear("article", "gestion-patron-fila" + (posicion === 1 ? " primera" : ""));
    const cabecera = crear("div", "gestion-patron-fila-cabecera");
    cabecera.append(crear("span", "gestion-patron-posicion", String(posicion)));
    const nombres = crear("span", "gestion-patron-nombres");
    nombres.append(crear("span", "gestion-patron-titulo", titulo));
    if (subtitulo) nombres.append(crear("span", "gestion-patron-artista", subtitulo));
    cabecera.append(nombres);
    const cifra = crear("span", "gestion-patron-veces");
    cifra.append(crear("strong", "", logica.numeroTexto(veces)));
    cifra.append(crear("span", "", veces === 1 ? "detección" : "detecciones"));
    cabecera.append(cifra);
    fila.append(cabecera);
    const barra = crear("div", "gestion-patron-barra");
    const relleno = crear("i");
    relleno.style.width = logica.alturaBarra(veces, maximo) + "%";
    barra.append(relleno);
    fila.append(barra);
    if (detalle) fila.append(crear("p", "gestion-patron-detalle", detalle));
    return fila;
  }

  function pintarPatron() {
    const datos = patronEstado.datos;
    if (!datos) return;
    const selector = $("gestionPatronUsuario");
    const elegido = patronEstado.usuario;
    selector.replaceChildren();
    for (const [valor, texto] of [["todos", "Todas las cuentas"], ["yo", "Solo yo"]]) {
      const opcion = crear("option", "", texto);
      opcion.value = valor;
      selector.append(opcion);
    }
    for (const usuario of datos.usuariosDisponibles) {
      if (usuario.esYo) continue;
      const opcion = crear("option", "",
        (usuario.nombre || usuario.correo) + " · " + usuario.detecciones +
        (usuario.detecciones === 1 ? " detección" : " detecciones"));
      opcion.value = usuario.identificador;
      selector.append(opcion);
    }
    selector.value = [...selector.options].some(opcion => opcion.value === elegido)
      ? elegido : "todos";
    patronEstado.usuario = selector.value;
    $("gestionPatronDias").value = String(datos.periodo.dias);
    const quien = datos.filtro.usuario === "todos" ? "todas las cuentas"
      : datos.filtro.usuario === "yo" ? "solo tú"
      : (datos.filtro.nombre || datos.filtro.correo || "una cuenta");
    $("gestionPatronResumen").textContent = "Últimos " + datos.periodo.dias +
      " días · " + quien + " · actualizado " + logica.fechaTexto(datos.generadoEn) +
      " · horas de Madrid";
    const vacio = datos.totales.detecciones === 0;
    $("gestionPatronVacio").classList.toggle("hidden", !vacio);
    $("gestionPatronContenido").classList.toggle("hidden", vacio);
    if (vacio) return;
    const comparacion = datos.comparacion;
    $("gestionPatronValoracion").textContent = comparacion.textoValoracion;
    const comparacionZona = $("gestionPatronComparacion");
    comparacionZona.replaceChildren();
    const porcentaje = valor => valor === null ? "—" : String(valor).replace(".", ",") + " %";
    for (const [valor, etiqueta] of [
      [logica.numeroTexto(comparacion.actual7.detecciones), "Detecciones en 7 días"],
      [logica.numeroTexto(comparacion.anterior7.detecciones), "En los 7 días anteriores"],
      [logica.numeroTexto(comparacion.actual7.cancionesDistintas) + " / " +
        logica.numeroTexto(comparacion.anterior7.cancionesDistintas),
        "Temas distintos, ahora / antes"],
      [porcentaje(comparacion.concentracionActual) + " / " +
        porcentaje(comparacion.concentracionAnterior),
        "Peso de los 5 temas más detectados, ahora / antes"]
    ]) {
      const cifra = crear("div", "gestion-patron-cifra");
      cifra.append(crear("strong", "", valor));
      cifra.append(crear("span", "", etiqueta));
      comparacionZona.append(cifra);
    }
    const avisosZona = $("gestionPatronAvisos");
    avisosZona.replaceChildren();
    for (const aviso of datos.avisos) {
      const tarjeta = crear("article",
        "gestion-patron-aviso" + (aviso.nivel === "info" ? " info" : ""));
      tarjeta.append(crear("strong", "", aviso.titulo));
      if (aviso.explicacion) tarjeta.append(crear("p", "", aviso.explicacion));
      avisosZona.append(tarjeta);
    }
    const cifras = $("gestionPatronCifras");
    cifras.replaceChildren();
    for (const [valor, etiqueta, nota, destacada] of [
      [datos.totales.detecciones, "Detecciones", "En el periodo elegido", true],
      [datos.totales.cancionesDistintas, "Canciones distintas", "Temas diferentes detectados", false],
      [datos.totales.artistasDistintos, "Artistas distintos", "Artistas diferentes detectados", false],
      [datos.totales.usuarios, "Cuentas que detectan", "Con al menos una detección", false]
    ]) {
      const tarjeta = crear("div", "gestion-dato" + (destacada ? " destacada" : ""));
      tarjeta.append(crear("strong", "", logica.numeroTexto(valor)));
      tarjeta.append(crear("span", "", etiqueta));
      tarjeta.append(crear("small", "", nota));
      cifras.append(tarjeta);
    }
    const ultima = crear("div", "gestion-dato");
    ultima.append(crear("strong", "", logica.fechaTexto(datos.totales.ultima) || "—"));
    ultima.append(crear("span", "", "Última detección"));
    ultima.append(crear("small", "",
      "Primera del periodo: " + (logica.fechaTexto(datos.totales.primera) || "—")));
    cifras.append(ultima);
    const cancionesZona = $("gestionPatronCanciones");
    cancionesZona.replaceChildren();
    const maximoCanciones = datos.topCanciones[0]?.veces || 0;
    datos.topCanciones.forEach((cancion, indice) => {
      const puntas = cancion.horasPunta.length
        ? " · horas punta: " + cancion.horasPunta
          .map(punta => logica.textoHoraPatron(punta.hora) + " (" + punta.veces + ")").join(", ")
        : "";
      cancionesZona.append(filaPatron(indice + 1, cancion.titulo, cancion.artista,
        cancion.veces, maximoCanciones,
        cancion.usuarios + (cancion.usuarios === 1 ? " cuenta" : " cuentas") +
        " · " + logica.textoIntervalo(cancion.intervaloMedioMinutos) +
        " · última vez " + logica.fechaTexto(cancion.ultima) + puntas));
    });
    if (!datos.topCanciones.length) {
      cancionesZona.append(vacia("Aún no hay temas detectados en este periodo."));
    }
    const artistasZona = $("gestionPatronArtistas");
    artistasZona.replaceChildren();
    const maximoArtistas = datos.topArtistas[0]?.veces || 0;
    datos.topArtistas.forEach((artista, indice) => {
      artistasZona.append(filaPatron(indice + 1, artista.artista, "",
        artista.veces, maximoArtistas,
        artista.canciones + (artista.canciones === 1 ? " tema distinto" : " temas distintos") +
        " · " + artista.usuarios + (artista.usuarios === 1 ? " cuenta" : " cuentas") +
        " · última vez " + logica.fechaTexto(artista.ultima)));
    });
    if (!datos.topArtistas.length) {
      artistasZona.append(vacia("Aún no hay artistas detectados en este periodo."));
    }
    const calor = $("gestionPatronCalor");
    calor.replaceChildren();
    const maximoCalor = Math.max(0,
      ...datos.mapaCalor.flatMap(filaDia => filaDia.horas));
    const cabeceraHoras = crear("div", "gestion-patron-calor-horas");
    cabeceraHoras.append(crear("span", "gestion-patron-calor-hora", ""));
    for (let hora = 0; hora < 24; hora++) {
      cabeceraHoras.append(crear("span", "gestion-patron-calor-hora",
        hora % 3 === 0 ? String(hora) : ""));
    }
    calor.append(cabeceraHoras);
    for (const filaDia of datos.mapaCalor) {
      const fila = crear("div", "gestion-patron-calor-fila");
      fila.append(crear("span", "gestion-patron-calor-dia",
        filaDia.dia.slice(0, 3).toUpperCase()));
      filaDia.horas.forEach((veces, hora) => {
        const celda = crear("span", "gestion-patron-calor-celda",
          veces > 0 ? String(veces) : "");
        const intensidad = logica.intensidadCalor(veces, maximoCalor);
        celda.style.background = "rgba(200,255,46," + (0.05 + intensidad * 0.95) + ")";
        celda.style.color = intensidad > 0.45 ? "#070707" : "#a8a79d";
        celda.title = filaDia.dia + " " + logica.textoHoraPatron(hora) + ": " +
          veces + (veces === 1 ? " detección" : " detecciones");
        fila.append(celda);
      });
      calor.append(fila);
    }
    const franjas = $("gestionPatronFranjas");
    franjas.replaceChildren();
    for (const franja of datos.franjasFuertes) {
      franjas.append(crear("span", "gestion-patron-franja",
        franja.dia + " " + logica.textoHoraPatron(franja.hora) + " · " +
        franja.detecciones + (franja.detecciones === 1 ? " detección" : " detecciones") +
        " (" + String(franja.porcentaje).replace(".", ",") + " %)"));
    }
    const juntasZona = $("gestionPatronJuntas");
    juntasZona.replaceChildren();
    const maximoJuntas = datos.juntas[0]?.veces || 0;
    datos.juntas.forEach((par, indice) => {
      juntasZona.append(filaPatron(indice + 1,
        par.primera.titulo + " → " + par.segunda.titulo,
        par.primera.artista + " → " + par.segunda.artista,
        par.veces, maximoJuntas,
        "Última vez seguidos: " + logica.fechaTexto(par.ultima)));
    });
    if (!datos.juntas.length) {
      juntasZona.append(vacia("Todavía no hay parejas de temas que se repitan seguidos. " +
        "Hacen falta más detecciones para verlo."));
    }
    const novedades = $("gestionPatronNovedades");
    novedades.replaceChildren();
    const grupoNovedades = (titulo, temas, textoVacio) => {
      novedades.append(crear("h4", "gestion-ficha-subtitulo", titulo));
      if (!temas.length) {
        novedades.append(vacia(textoVacio));
        return;
      }
      for (const tema of temas) {
        const fila = crear("article", "gestion-patron-fila");
        const cabecera = crear("div", "gestion-patron-fila-cabecera");
        const nombres = crear("span", "gestion-patron-nombres");
        nombres.append(crear("span", "gestion-patron-titulo", tema.titulo));
        nombres.append(crear("span", "gestion-patron-artista", tema.artista));
        cabecera.append(nombres);
        const cifra = crear("span", "gestion-patron-veces");
        cifra.append(crear("strong", "", logica.numeroTexto(tema.veces)));
        cifra.append(crear("span", "", tema.veces === 1 ? "detección" : "detecciones"));
        cabecera.append(cifra);
        fila.append(cabecera);
        novedades.append(fila);
      }
    };
    grupoNovedades("Nuevos esta semana", comparacion.temasNuevos,
      "Ningún tema nuevo esta semana, o aún no hay semana anterior con la que comparar.");
    grupoNovedades("Han dejado de detectarse", comparacion.temasDesaparecidos,
      "Ningún tema ha desaparecido esta semana, o aún no hay semana anterior con la que comparar.");
  }

  async function cargarPatron(avisar = true) {
    const secuencia = ++secuenciaCarga.patron;
    if (avisar) mensajePanel("Cargando el patrón de emisión…");
    $("gestionPatronContenido").setAttribute("aria-busy", "true");
    try {
      const datos = await peticion("/admin/patron" + logica.parametrosPatron({
        usuario: patronEstado.usuario, dias: patronEstado.dias
      }), { autenticada: true });
      if (secuencia !== secuenciaCarga.patron || !perfil) return false;
      patronEstado.datos = logica.limpiarPatron(datos);
      patronEstado.dias = patronEstado.datos.periodo.dias;
      pintarPatron();
      cargadas.patron = true;
      if (avisar) mensajePanel("");
      return true;
    } catch (fallo) {
      if (secuencia !== secuenciaCarga.patron) return false;
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
      return false;
    } finally {
      $("gestionPatronContenido").removeAttribute("aria-busy");
    }
  }

  function mostrarSeccion(nombre, cargar = true) {
    seccionActual = nombre;
    for (const pestana of document.querySelectorAll(".gestion-pestana")) {
      const activa = pestana.dataset.seccion === nombre;
      pestana.classList.toggle("activa", activa);
      pestana.setAttribute("aria-selected", activa ? "true" : "false");
      pestana.tabIndex = activa ? 0 : -1;
    }
    $("gestionSeccionResumen").classList.toggle("hidden", nombre !== "resumen");
    $("gestionSeccionPatron").classList.toggle("hidden", nombre !== "patron");
    $("gestionSeccionUsuarios").classList.toggle("hidden", nombre !== "usuarios");
    $("gestionSeccionActividad").classList.toggle("hidden", nombre !== "actividad");
    $("gestionSeccionControl").classList.toggle("hidden", nombre !== "control");
    if (nombre === "resumen" && perfil) iniciarOyentes();
    else detenerOyentes();
    if (!cargar || !perfil) return;
    if (nombre === "resumen") cargarResumen(!cargadas.resumen);
    if (nombre === "patron") cargarPatron(!cargadas.patron);
    if (nombre === "usuarios") cargarUsuarios(!cargadas.usuarios);
    if (nombre === "actividad") cargarActividad(!cargadas.actividad);
    if (nombre === "control") cargarControl(!cargadas.control);
  }

  function cargarSeccionActual() {
    if (seccionActual === "resumen") return cargarResumen();
    if (seccionActual === "patron") return cargarPatron();
    if (seccionActual === "usuarios") return cargarUsuarios();
    if (seccionActual === "control") return cargarControl();
    return cargarActividad();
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
    mostrarSeccion("resumen");
    cargarSalud(false, true);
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
        cuerpo: { correo, contrasena, nombre: "", dispositivo: "Gestión web" }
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
      await cargarSeccionActual();
    } catch (fallo) {
      if (!manejarFalloAutenticado(fallo)) mensajePanel(fallo.message, "error");
    } finally {
      marcarOcupado(false);
      if (perfil && cargadas.usuarios) pintarUsuarios();
      if (perfil && cargadas.actividad) pintarActividad();
    }
  }

  function enlazarEventos() {
    $("gestionFormulario").addEventListener("submit", acceder);
    $("gestionActualizar").addEventListener("click", actualizar);
    $("gestionSalir").addEventListener("click", cerrarSesion);
    $("gestionVerActividad").addEventListener("click", () => mostrarSeccion("actividad"));
    $("gestionVerPatron").addEventListener("click", () => mostrarSeccion("patron"));
    $("gestionLimpiarSesiones").addEventListener("click", limpiarSesionesViejas);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && perfil && seccionActual === "resumen") actualizarOyentes();
    });
    $("gestionPatronUsuario").addEventListener("change", evento => {
      patronEstado.usuario = evento.target.value;
      cargarPatron(false);
    });
    $("gestionPatronDias").addEventListener("change", evento => {
      patronEstado.dias = Number(evento.target.value) || 30;
      cargarPatron(false);
    });
    $("gestionPatronActualizar").addEventListener("click", () => cargarPatron());
    for (const pestana of document.querySelectorAll(".gestion-pestana")) {
      pestana.addEventListener("click", () => mostrarSeccion(pestana.dataset.seccion));
      pestana.addEventListener("keydown", evento => {
        if (evento.key !== "ArrowRight" && evento.key !== "ArrowLeft") return;
        evento.preventDefault();
        const pestanas = [...document.querySelectorAll(".gestion-pestana")];
        const indice = pestanas.indexOf(pestana);
        const siguiente = pestanas[(indice + (evento.key === "ArrowRight" ? 1 : -1) +
          pestanas.length) % pestanas.length];
        mostrarSeccion(siguiente.dataset.seccion);
        siguiente.focus();
      });
    }
    $("gestionBuscar").addEventListener("input", () => {
      clearTimeout(temporizadorBusqueda);
      temporizadorBusqueda = setTimeout(reiniciarUsuarios, 350);
    });
    for (const id of ["gestionFiltro", "gestionEstado", "gestionOrden", "gestionPorPagina"]) {
      $(id).addEventListener("change", reiniciarUsuarios);
    }
    $("gestionPaginaAnterior").addEventListener("click", () => {
      if (usuariosEstado.pagina > 1) {
        usuariosEstado.pagina--;
        cargarUsuarios(false);
      }
    });
    $("gestionPaginaSiguiente").addEventListener("click", () => {
      if (usuariosEstado.pagina < usuariosEstado.paginas) {
        usuariosEstado.pagina++;
        cargarUsuarios(false);
      }
    });
    $("gestionCrearAbrir").addEventListener("click", abrirCrear);
    $("gestionCrearCerrar").addEventListener("click", cerrarCrear);
    $("gestionCrearTerminar").addEventListener("click", cerrarCrear);
    $("gestionCrearCopiar").addEventListener("click", copiarSecretoCrear);
    $("gestionCrearFormulario").addEventListener("submit", crearUsuario);
    $("gestionCrearDialogo").addEventListener("close", () => {
      $("gestionCrearSecreto").value = "";
    });
    $("gestionFichaCerrar").addEventListener("click", cerrarFicha);
    $("gestionFichaDialogo").addEventListener("close", () => {
      secuenciaCarga.ficha++;
      fichaEstado = { usuario: null, sesiones: [], actividad: [], fondo: null, fondoError: "" };
      $("gestionFichaContenido").replaceChildren();
    });
    $("gestionConfirmarCancelar").addEventListener("click", () => cerrarConfirmacion(null));
    $("gestionConfirmarAceptar").addEventListener("click", aceptarConfirmacion);
    $("gestionConfirmarDialogo").addEventListener("close", () => {
      if (resolverConfirmacion) {
        const resolver = resolverConfirmacion;
        resolverConfirmacion = null;
        resolver(null);
      }
    });
    $("gestionConfirmarCampo").addEventListener("keydown", evento => {
      if (evento.key === "Enter") {
        evento.preventDefault();
        aceptarConfirmacion();
      }
    });
    $("gestionActividadBuscar").addEventListener("input", () => {
      clearTimeout(temporizadorActividad);
      temporizadorActividad = setTimeout(reiniciarActividad, 350);
    });
    for (const id of ["gestionActividadTipo", "gestionActividadPorPagina",
      "gestionActividadDesde", "gestionActividadHasta"]) {
      $(id).addEventListener("change", reiniciarActividad);
    }
    $("gestionActividadUsuario").addEventListener("keydown", evento => {
      if (evento.key === "Enter") reiniciarActividad();
    });
    $("gestionActividadAplicar").addEventListener("click", reiniciarActividad);
    $("gestionActividadLimpiar").addEventListener("click", limpiarFiltrosActividad);
    $("gestionExportarCsv").addEventListener("click", exportarCsv);
    $("gestionControlActualizar").addEventListener("click", () => cargarControl());
    $("gestionExportarTodo").addEventListener("click", exportarUsuariosActividad);
    $("gestionCerrarTodasSesiones").addEventListener("click",
      () => cerrarTodasSesionesVivas(false));
    $("gestionCerrarTodasIncluida").addEventListener("click",
      () => cerrarTodasSesionesVivas(true));
    $("gestionBuscarSesion").addEventListener("input", pintarSesionesVivas);
    $("gestionActividadAnterior").addEventListener("click", () => {
      if (actividadEstado.pagina > 1) {
        actividadEstado.pagina--;
        cargarActividad(false);
      }
    });
    $("gestionActividadSiguiente").addEventListener("click", () => {
      if (actividadEstado.pagina < actividadEstado.paginas) {
        actividadEstado.pagina++;
        cargarActividad(false);
      }
    });
  }

  async function iniciar() {
    enlazarEventos();
    refrescarPaginacion();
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
    }
  }

  iniciar();
})();
