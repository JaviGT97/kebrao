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

    const VENTANA_RECIENTE_AVISO_MS = 20 * 60 * 1000;
    const MARGEN_FUTURO_AVISO_MS = 5 * 60 * 1000;
    const ESPERA_ENTRE_AVISOS_MS = 2 * 60 * 60 * 1000;
    const MAXIMO_AVISOS_SIMULTANEOS = 2;

    function favoritosParaAvisar(previoCrudo, nuevoCrudo, ahoraCrudo, registroCrudo) {
      const ahora = numeroSeguro(ahoraCrudo, Date.now());
      const previo = limpiarEstado(previoCrudo);
      const nuevo = limpiarEstado(nuevoCrudo);
      const registro = registroCrudo && typeof registroCrudo === "object" &&
        !Array.isArray(registroCrudo) ? registroCrudo : {};
      const previas = new Map(previo.canciones.map(cancion =>
        [claveCancion(cancion), cancion]));
      const candidatas = [];
      for (const cancion of nuevo.canciones) {
        if (!cancion.favorito) continue;
        const antes = previas.get(claveCancion(cancion));
        if (!antes || !antes.favorito) continue;
        if (cancion.momento <= antes.momento) continue;
        if (cancion.momento < ahora - VENTANA_RECIENTE_AVISO_MS) continue;
        if (cancion.momento > ahora + MARGEN_FUTURO_AVISO_MS) continue;
        const avisoPrevio = registro[claveCancion(cancion)];
        if (avisoPrevio && typeof avisoPrevio === "object") {
          if (numeroSeguro(avisoPrevio.momento) >= cancion.momento) continue;
          if (ahora - numeroSeguro(avisoPrevio.avisadoEn) < ESPERA_ENTRE_AVISOS_MS) continue;
        }
        candidatas.push(cancion);
      }
      if (candidatas.length > MAXIMO_AVISOS_SIMULTANEOS) return [];
      return candidatas.sort((a, b) => b.momento - a.momento);
    }

    const VERSION_COPIA = 1;
    const TOLERANCIA_FUTURO_COPIA_MS = 24 * 60 * 60 * 1000;
    const MOMENTO_MINIMO_CREADO_COPIA = Date.UTC(2000, 0, 1);
    const CLAVES_COPIA = ["aplicacion", "versionCopia", "creadoEn", "origen",
      "canciones", "borradas", "estadisticas", "ajustes"];
    const CAMPOS_CANCION_COPIA = ["artista", "titulo", "momento", "actualizadoEn",
      "favorito", "caratula", "veces", "genero", "album", "sello", "lanzamiento", "letra"];
    const CAMPOS_BORRADA_COPIA = ["artista", "titulo", "borradoEn"];
    const CAMPOS_ESTADISTICAS_COPIA = ["inicio", "dias", "escuchaPorHoraMs",
      "intentos", "correctas"];
    const CAMPOS_DIA_COPIA = ["dia", "milisegundosEscucha", "identificaciones",
      "aciertos", "meGusta"];
    const CLAVES_AJUSTES_COPIA = ["sonido_eq", "ganancia_db", "automatico",
      "intervalo_min", "aviso_favorito", "volumen_web"];

    function esObjetoPlano(valor) {
      return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor);
    }

    function claveAjusteSensible(clave) {
      return /contrasena|password|token|secreto|secret|sesion|session|credencial/i
        .test(String(clave || ""));
    }

    function valorAjusteCanonico(clave, valor) {
      if (typeof valor !== "string") return null;
      switch (clave) {
        case "sonido_eq": return /^[0-3]$/.test(valor) ? valor : null;
        case "ganancia_db": return /^(1[0-5]|[0-9])$/.test(valor) ? valor : null;
        case "automatico": return valor === "true" || valor === "false" ? valor : null;
        case "aviso_favorito":
          if (valor === "true" || valor === "1") return "true";
          if (valor === "false" || valor === "0") return "false";
          return null;
        case "intervalo_min": return /^[1235]$/.test(valor) ? valor : null;
        case "volumen_web": return /^(100|[0-9]{1,2})$/.test(valor) ? valor : null;
        default: return null;
      }
    }

    function caratulaCopiaValida(caratula) {
      return caratula === "" || (typeof caratula === "string" &&
        caratula.length <= 2000 &&
        (caratula.startsWith("https://") || caratula.startsWith("http://")) &&
        !/[\s\u0000-\u001f\u007f]/.test(caratula));
    }

    function textoParaExportarCopia(texto, maximo) {
      return String(texto || "").trim()
        .replace(/[\u0000-\u001f\u007f]/g, "").slice(0, maximo).trim();
    }

    function momentoParaExportarCopia(momento, creadoEnMs) {
      const numero = Math.floor(numeroSeguro(momento));
      return Math.max(0, Math.min(numero, creadoEnMs + TOLERANCIA_FUTURO_COPIA_MS));
    }

    function enteroParaExportarCopia(valor, minimo, maximo) {
      return Math.max(minimo, Math.min(maximo, Math.floor(numeroSeguro(valor, minimo))));
    }

    function detalleEstadisticasDeEstado(estado) {
      let detalle = {};
      try {
        detalle = JSON.parse(estado.ajustes.estadisticas_detalle?.valor || "{}");
      } catch {
        detalle = {};
      }
      if (!esObjetoPlano(detalle)) detalle = {};
      const escuchaPorHoraMs = Array.from({ length: 24 }, (_, hora) => {
        const crudo = Array.isArray(detalle.escuchaPorHora)
          ? detalle.escuchaPorHora[hora]
          : esObjetoPlano(detalle.escuchaPorHora)
            ? detalle.escuchaPorHora[String(hora)] : 0;
        return enteroParaExportarCopia(crudo, 0, 34560000000);
      });
      const meGustaPorDia = {};
      if (esObjetoPlano(detalle.meGustaPorDia)) {
        for (const [dia, valor] of Object.entries(detalle.meGustaPorDia)) {
          if (diaCopiaValido(dia)) {
            meGustaPorDia[dia] = enteroParaExportarCopia(valor, 0, 1000000);
          }
        }
      }
      return {
        inicio: Math.max(0, Math.floor(numeroSeguro(detalle.inicio))),
        escuchaPorHoraMs,
        meGustaPorDia,
        intentos: enteroParaExportarCopia(detalle.intentos, 0, 10000000),
        correctas: enteroParaExportarCopia(detalle.correctas, 0, 10000000)
      };
    }

    function diaCopiaValido(dia) {
      const partes = typeof dia === "string"
        ? dia.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
      if (!partes) return false;
      const fecha = new Date(Date.UTC(
        Number(partes[1]), Number(partes[2]) - 1, Number(partes[3])));
      return fecha.getUTCFullYear() === Number(partes[1]) &&
        fecha.getUTCMonth() === Number(partes[2]) - 1 &&
        fecha.getUTCDate() === Number(partes[3]) &&
        fecha.getUTCFullYear() >= 2000 && fecha.getUTCFullYear() <= 2100;
    }

    function crearCopiaSeguridad(estadoCrudo, opciones = {}) {
      const estado = limpiarEstado(estadoCrudo);
      const creadoEnMs = Math.floor(numeroSeguro(opciones.creadoEn, Date.now()));
      const canciones = estado.canciones.map(cancion => ({
        artista: textoParaExportarCopia(cancion.artista, 300),
        titulo: textoParaExportarCopia(cancion.titulo, 300),
        momento: momentoParaExportarCopia(cancion.momento, creadoEnMs),
        actualizadoEn: momentoParaExportarCopia(cancion.actualizadoEn, creadoEnMs),
        favorito: cancion.favorito === true,
        caratula: caratulaCopiaValida(String(cancion.caratula || "").trim())
          ? String(cancion.caratula || "").trim() : "",
        veces: enteroParaExportarCopia(cancion.veces, 1, 1000000),
        genero: textoParaExportarCopia(cancion.genero, 300),
        album: textoParaExportarCopia(cancion.album, 300),
        sello: textoParaExportarCopia(cancion.sello, 300),
        lanzamiento: textoParaExportarCopia(cancion.lanzamiento, 300),
        letra: String(cancion.letra || "").slice(0, 30000)
      })).filter(cancion => cancion.artista && cancion.titulo)
        .filter((cancion, indice, lista) =>
          lista.findIndex(otra => claveCancion(otra) === claveCancion(cancion)) === indice)
        .slice(0, 20000);
      const borradas = estado.borradas.map(borrada => ({
        artista: textoParaExportarCopia(borrada.artista, 300),
        titulo: textoParaExportarCopia(borrada.titulo, 300),
        borradoEn: momentoParaExportarCopia(borrada.borradoEn, creadoEnMs)
      })).filter(borrada => borrada.artista && borrada.titulo)
        .filter((borrada, indice, lista) =>
          lista.findIndex(otra => claveCancion(otra) === claveCancion(borrada)) === indice)
        .slice(0, 20000);
      const detalle = detalleEstadisticasDeEstado(estado);
      const diasPorFecha = new Map();
      for (const dia of estado.estadisticas) {
        if (!diaCopiaValido(dia.dia)) continue;
        diasPorFecha.set(dia.dia, {
          dia: dia.dia,
          milisegundosEscucha: enteroParaExportarCopia(
            dia.segundosEscucha * 1000, 0, 172800000),
          identificaciones: enteroParaExportarCopia(dia.identificaciones, 0, 1000000),
          aciertos: enteroParaExportarCopia(dia.aciertos, 0, 1000000),
          meGusta: 0
        });
      }
      for (const [dia, meGusta] of Object.entries(detalle.meGustaPorDia)) {
        const entrada = diasPorFecha.get(dia) || {
          dia, milisegundosEscucha: 0, identificaciones: 0, aciertos: 0, meGusta: 0
        };
        entrada.meGusta = Math.max(entrada.meGusta, meGusta);
        diasPorFecha.set(dia, entrada);
      }
      const dias = [...diasPorFecha.values()]
        .filter(dia => dia.milisegundosEscucha > 0 || dia.identificaciones > 0 ||
          dia.aciertos > 0 || dia.meGusta > 0)
        .sort((a, b) => a.dia.localeCompare(b.dia))
        .slice(-5000);
      const ajustes = {};
      for (const clave of CLAVES_AJUSTES_COPIA) {
        const ajuste = estado.ajustes[clave];
        if (!ajuste) continue;
        const valor = valorAjusteCanonico(clave, ajuste.valor);
        if (valor === null) continue;
        ajustes[clave] = {
          valor,
          actualizadoEn: momentoParaExportarCopia(ajuste.actualizadoEn, creadoEnMs)
        };
      }
      if (Number.isFinite(opciones.volumenWeb)) {
        ajustes.volumen_web = {
          valor: String(Math.max(0, Math.min(100, Math.round(opciones.volumenWeb)))),
          actualizadoEn: creadoEnMs
        };
      }
      return {
        aplicacion: "KEBRAO",
        versionCopia: VERSION_COPIA,
        creadoEn: new Date(creadoEnMs).toISOString(),
        origen: "web",
        canciones,
        borradas,
        estadisticas: {
          inicio: momentoParaExportarCopia(detalle.inicio, creadoEnMs),
          dias,
          escuchaPorHoraMs: detalle.escuchaPorHoraMs,
          intentos: detalle.intentos,
          correctas: detalle.correctas
        },
        ajustes
      };
    }

    function falloCopia(mensaje) {
      throw new Error(mensaje + " No se ha importado nada.");
    }

    function clavesExactasCopia(objeto, esperadas) {
      const claves = Object.keys(objeto);
      return claves.length === esperadas.length &&
        esperadas.every(clave => Object.hasOwn(objeto, clave));
    }

    function textoCopiaValido(valor, maximo) {
      return typeof valor === "string" && valor.trim().length > 0 &&
        valor.length <= maximo && !/[\u0000-\u001f\u007f]/.test(valor);
    }

    function momentoCopiaValido(valor, ahoraMs) {
      return typeof valor === "number" && Number.isInteger(valor) &&
        valor >= 0 && valor <= ahoraMs + TOLERANCIA_FUTURO_COPIA_MS;
    }

    function enteroCopiaValido(valor, minimo, maximo) {
      return typeof valor === "number" && Number.isInteger(valor) &&
        valor >= minimo && valor <= maximo;
    }

    function validarCancionCopia(cancion, indice, ahoraMs) {
      const donde = "La canción " + (indice + 1) + " de la copia";
      if (!esObjetoPlano(cancion)) falloCopia(donde + " no es válida.");
      for (const clave of Object.keys(cancion)) {
        if (!CAMPOS_CANCION_COPIA.includes(clave)) {
          falloCopia(donde + " contiene un campo desconocido («" + clave + "»).");
        }
      }
      if (!clavesExactasCopia(cancion, CAMPOS_CANCION_COPIA)) {
        falloCopia(donde + " está incompleta.");
      }
      if (!textoCopiaValido(cancion.artista, 300)) {
        falloCopia(donde + " no tiene un artista válido.");
      }
      if (!textoCopiaValido(cancion.titulo, 300)) {
        falloCopia(donde + " no tiene un título válido.");
      }
      if (!momentoCopiaValido(cancion.momento, ahoraMs)) {
        falloCopia(donde + " no tiene una fecha de identificación válida.");
      }
      if (!momentoCopiaValido(cancion.actualizadoEn, ahoraMs)) {
        falloCopia(donde + " no tiene una fecha de actualización válida.");
      }
      if (typeof cancion.favorito !== "boolean") {
        falloCopia(donde + " no indica bien si está en Me gusta.");
      }
      if (!enteroCopiaValido(cancion.veces, 1, 1000000)) {
        falloCopia(donde + " no tiene un número de veces válido.");
      }
      if (!caratulaCopiaValida(cancion.caratula)) {
        falloCopia(donde + " tiene una carátula no válida.");
      }
      for (const campo of ["genero", "album", "sello", "lanzamiento"]) {
        if (typeof cancion[campo] !== "string" || cancion[campo].length > 300 ||
            /[\u0000-\u001f\u007f]/.test(cancion[campo])) {
          falloCopia(donde + " tiene un campo «" + campo + "» no válido.");
        }
      }
      if (typeof cancion.letra !== "string" || cancion.letra.length > 30000) {
        falloCopia(donde + " tiene una letra no válida.");
      }
      return {
        artista: cancion.artista.trim(),
        titulo: cancion.titulo.trim(),
        momento: cancion.momento,
        actualizadoEn: cancion.actualizadoEn,
        favorito: cancion.favorito,
        caratula: cancion.caratula.trim(),
        veces: cancion.veces,
        genero: cancion.genero.trim(),
        album: cancion.album.trim(),
        sello: cancion.sello.trim(),
        lanzamiento: cancion.lanzamiento.trim(),
        letra: cancion.letra
      };
    }

    function validarBorradaCopia(borrada, indice, ahoraMs) {
      const donde = "El registro de borrado " + (indice + 1) + " de la copia";
      if (!esObjetoPlano(borrada)) falloCopia(donde + " no es válido.");
      for (const clave of Object.keys(borrada)) {
        if (!CAMPOS_BORRADA_COPIA.includes(clave)) {
          falloCopia(donde + " contiene un campo desconocido («" + clave + "»).");
        }
      }
      if (!clavesExactasCopia(borrada, CAMPOS_BORRADA_COPIA) ||
          !textoCopiaValido(borrada.artista, 300) ||
          !textoCopiaValido(borrada.titulo, 300) ||
          !momentoCopiaValido(borrada.borradoEn, ahoraMs)) {
        falloCopia(donde + " está incompleto o no es válido.");
      }
      return {
        artista: borrada.artista.trim(),
        titulo: borrada.titulo.trim(),
        borradoEn: borrada.borradoEn
      };
    }

    function validarEstadisticasCopia(estadisticas, ahoraMs) {
      const donde = "Las estadísticas de la copia";
      if (!esObjetoPlano(estadisticas) ||
          !clavesExactasCopia(estadisticas, CAMPOS_ESTADISTICAS_COPIA)) {
        falloCopia(donde + " no son válidas.");
      }
      if (!momentoCopiaValido(estadisticas.inicio, ahoraMs)) {
        falloCopia(donde + " no tienen una fecha de inicio válida.");
      }
      if (!Array.isArray(estadisticas.dias) || estadisticas.dias.length > 5000) {
        falloCopia(donde + " ocupan demasiados días o no son válidas.");
      }
      const diasVistos = new Set();
      const dias = estadisticas.dias.map((dia, indice) => {
        const dondeDia = "El día de estadísticas " + (indice + 1) + " de la copia";
        if (!esObjetoPlano(dia)) falloCopia(dondeDia + " no es válido.");
        for (const clave of Object.keys(dia)) {
          if (!CAMPOS_DIA_COPIA.includes(clave)) {
            falloCopia(dondeDia + " contiene un campo desconocido («" + clave + "»).");
          }
        }
        if (!clavesExactasCopia(dia, CAMPOS_DIA_COPIA)) {
          falloCopia(dondeDia + " está incompleto.");
        }
        if (!diaCopiaValido(dia.dia)) {
          falloCopia(dondeDia + " no tiene una fecha válida.");
        }
        if (diasVistos.has(dia.dia)) {
          falloCopia(dondeDia + " está duplicado.");
        }
        diasVistos.add(dia.dia);
        if (!enteroCopiaValido(dia.milisegundosEscucha, 0, 172800000) ||
            !enteroCopiaValido(dia.identificaciones, 0, 1000000) ||
            !enteroCopiaValido(dia.aciertos, 0, 1000000) ||
            !enteroCopiaValido(dia.meGusta, 0, 1000000)) {
          falloCopia(dondeDia + " tiene cifras no válidas.");
        }
        return {
          dia: dia.dia,
          milisegundosEscucha: dia.milisegundosEscucha,
          identificaciones: dia.identificaciones,
          aciertos: dia.aciertos,
          meGusta: dia.meGusta
        };
      });
      if (!Array.isArray(estadisticas.escuchaPorHoraMs) ||
          estadisticas.escuchaPorHoraMs.length !== 24 ||
          estadisticas.escuchaPorHoraMs.some(valor =>
            !enteroCopiaValido(valor, 0, 34560000000))) {
        falloCopia(donde + " no tienen una escucha por hora válida.");
      }
      if (!enteroCopiaValido(estadisticas.intentos, 0, 10000000) ||
          !enteroCopiaValido(estadisticas.correctas, 0, 10000000)) {
        falloCopia(donde + " no tienen unas identificaciones válidas.");
      }
      return {
        inicio: estadisticas.inicio,
        dias,
        escuchaPorHoraMs: [...estadisticas.escuchaPorHoraMs],
        intentos: estadisticas.intentos,
        correctas: estadisticas.correctas
      };
    }

    function validarCopiaSeguridad(datos, opciones = {}) {
      const ahoraMs = Math.floor(numeroSeguro(opciones.ahora, Date.now()));
      if (!esObjetoPlano(datos)) {
        falloCopia("El archivo no contiene una copia de seguridad válida de KEBRAO.");
      }
      for (const clave of Object.keys(datos)) {
        if (!CLAVES_COPIA.includes(clave)) {
          falloCopia("El archivo contiene un campo que no forma parte de una copia " +
            "de KEBRAO («" + clave + "»).");
        }
      }
      if (!clavesExactasCopia(datos, CLAVES_COPIA)) {
        falloCopia("La copia está incompleta.");
      }
      if (datos.aplicacion !== "KEBRAO") {
        falloCopia("Este archivo no es una copia de seguridad de KEBRAO.");
      }
      if (typeof datos.versionCopia === "number" && datos.versionCopia > VERSION_COPIA) {
        falloCopia("Esta copia es de una versión más nueva (v" + datos.versionCopia +
          ") y esta web todavía no puede leerla. Actualiza KEBRAO e inténtalo de nuevo.");
      }
      if (datos.versionCopia !== VERSION_COPIA) {
        falloCopia("La versión de la copia no es válida.");
      }
      const creadoEn = typeof datos.creadoEn === "string" &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(datos.creadoEn)
        ? Date.parse(datos.creadoEn) : NaN;
      if (!Number.isFinite(creadoEn) || creadoEn < MOMENTO_MINIMO_CREADO_COPIA ||
          creadoEn > ahoraMs + TOLERANCIA_FUTURO_COPIA_MS) {
        falloCopia("La copia no tiene una fecha de creación válida.");
      }
      if (datos.origen !== "app" && datos.origen !== "web") {
        falloCopia("El origen de la copia no es válido.");
      }
      if (!Array.isArray(datos.canciones) || datos.canciones.length > 20000) {
        falloCopia("La lista de canciones de la copia no es válida.");
      }
      if (!Array.isArray(datos.borradas) || datos.borradas.length > 20000) {
        falloCopia("La lista de canciones borradas de la copia no es válida.");
      }
      if (!esObjetoPlano(datos.ajustes) ||
          Object.keys(datos.ajustes).length > CLAVES_AJUSTES_COPIA.length) {
        falloCopia("Los ajustes de la copia no son válidos.");
      }
      const canciones = datos.canciones.map((cancion, indice) =>
        validarCancionCopia(cancion, indice, ahoraMs));
      const clavesCanciones = new Set();
      for (const cancion of canciones) {
        const clave = claveCancion(cancion);
        if (clavesCanciones.has(clave)) {
          falloCopia("La copia contiene una canción duplicada («" +
            cancion.titulo + "»).");
        }
        clavesCanciones.add(clave);
      }
      const borradas = datos.borradas.map((borrada, indice) =>
        validarBorradaCopia(borrada, indice, ahoraMs));
      const clavesBorradas = new Set();
      for (const borrada of borradas) {
        const clave = claveCancion(borrada);
        if (clavesBorradas.has(clave)) {
          falloCopia("La copia contiene un registro de borrado duplicado («" +
            borrada.titulo + "»).");
        }
        clavesBorradas.add(clave);
      }
      const estadisticas = validarEstadisticasCopia(datos.estadisticas, ahoraMs);
      const ajustes = {};
      for (const [clave, ajuste] of Object.entries(datos.ajustes)) {
        if (claveAjusteSensible(clave)) {
          falloCopia("La copia contiene un ajuste que parece una credencial («" +
            clave + "») y por seguridad no se importa.");
        }
        if (!CLAVES_AJUSTES_COPIA.includes(clave)) {
          falloCopia("La copia contiene un ajuste no reconocido («" + clave + "»).");
        }
        if (!esObjetoPlano(ajuste) ||
            !clavesExactasCopia(ajuste, ["valor", "actualizadoEn"]) ||
            !momentoCopiaValido(ajuste.actualizadoEn, ahoraMs)) {
          falloCopia("El ajuste «" + clave + "» de la copia no es válido.");
        }
        const valor = valorAjusteCanonico(clave, ajuste.valor);
        if (valor === null) {
          falloCopia("El ajuste «" + clave + "» de la copia no es válido.");
        }
        ajustes[clave] = { valor, actualizadoEn: ajuste.actualizadoEn };
      }
      return {
        aplicacion: "KEBRAO",
        versionCopia: VERSION_COPIA,
        creadoEn: new Date(creadoEn).toISOString(),
        origen: datos.origen,
        canciones,
        borradas,
        estadisticas,
        ajustes
      };
    }

    function volumenDeCopia(copia) {
      const valor = copia && esObjetoPlano(copia.ajustes)
        ? copia.ajustes.volumen_web?.valor : undefined;
      if (typeof valor !== "string" || !/^(100|[0-9]{1,2})$/.test(valor)) return null;
      return Number(valor);
    }

    function fusionarCopiaSeguridad(estadoActualCrudo, copia) {
      const antes = limpiarEstado(estadoActualCrudo);
      const ajustesCopia = { ...(copia.ajustes || {}) };
      delete ajustesCopia.volumen_web;
      const estadisticasCopia = copia.estadisticas || {};
      const diasCopia = Array.isArray(estadisticasCopia.dias)
        ? estadisticasCopia.dias : [];
      const escuchaPorHora = {};
      (Array.isArray(estadisticasCopia.escuchaPorHoraMs)
        ? estadisticasCopia.escuchaPorHoraMs : []).forEach((valor, hora) => {
        if (valor > 0) escuchaPorHora[String(hora)] = valor;
      });
      const meGustaPorDia = {};
      for (const dia of diasCopia) {
        if (dia.meGusta > 0) meGustaPorDia[dia.dia] = dia.meGusta;
      }
      ajustesCopia.estadisticas_detalle = {
        valor: JSON.stringify({
          inicio: Math.max(0, Math.floor(numeroSeguro(estadisticasCopia.inicio))),
          escuchaPorHora,
          meGustaPorDia,
          intentos: enteroParaExportarCopia(estadisticasCopia.intentos, 0, 10000000),
          correctas: enteroParaExportarCopia(estadisticasCopia.correctas, 0, 10000000)
        }),
        actualizadoEn: Math.max(0, Math.floor(numeroSeguro(Date.parse(copia.creadoEn))))
      };
      const despues = fusionarEstados(antes, {
        canciones: copia.canciones,
        borradas: copia.borradas || [],
        estadisticas: diasCopia.map(dia => ({
          dia: dia.dia,
          segundosEscucha: Math.floor(dia.milisegundosEscucha / 1000),
          identificaciones: dia.identificaciones,
          aciertos: dia.aciertos
        })),
        ajustes: ajustesCopia
      });
      const clavesAntes = new Set(antes.canciones.map(claveCancion));
      const clavesDespues = new Set(despues.canciones.map(claveCancion));
      return {
        estado: despues,
        resumen: {
          cancionesAntes: antes.canciones.length,
          cancionesDespues: despues.canciones.length,
          cancionesNuevas: despues.canciones
            .filter(cancion => !clavesAntes.has(claveCancion(cancion))).length,
          cancionesEliminadas: antes.canciones
            .filter(cancion => !clavesDespues.has(claveCancion(cancion))).length,
          favoritosAntes: antes.canciones.filter(cancion => cancion.favorito).length,
          favoritosDespues: despues.canciones.filter(cancion => cancion.favorito).length,
          borradasDespues: despues.borradas.length,
          diasEstadisticasAntes: antes.estadisticas.length,
          diasEstadisticasDespues: despues.estadisticas.length,
          ajustesEnCopia: Object.keys(copia.ajustes || {}).length
        }
      };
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

    function correoValido(correo) {
      const limpio = String(correo || "").trim();
      return limpio.length >= 5 && limpio.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(limpio);
    }

    function errorCorreo(correo) {
      const limpio = String(correo || "").trim();
      if (!limpio) return "Escribe tu correo electrónico.";
      if (!correoValido(limpio)) {
        return "Revisa el correo: parece que le falta algo, como la arroba o el dominio.";
      }
      return "";
    }

    function errorContrasena(contrasena, crear) {
      const valor = String(contrasena || "");
      if (!valor) return "Escribe tu contraseña.";
      if (valor.length > 200) return "Esa contraseña es demasiado larga. Usa como máximo 200 caracteres.";
      if (crear && valor.length < 10) {
        return "Te faltan " + (10 - valor.length) + (10 - valor.length === 1 ? " carácter" : " caracteres") +
          " para llegar al mínimo de 10.";
      }
      return "";
    }

    function errorNombre(nombre) {
      return String(nombre || "").trim().length > 60
        ? "El nombre puede tener como máximo 60 caracteres." : "";
    }

    function fortalezaContrasena(contrasena) {
      const valor = String(contrasena || "");
      if (!valor) return { nivel: 0, texto: "Mínimo 10 caracteres." };
      let puntos = 0;
      if (valor.length >= 10) puntos++;
      if (valor.length >= 16) puntos++;
      if (/[a-záéíóúñ]/i.test(valor) && /\d/.test(valor)) puntos++;
      if (/[^a-záéíóúñ0-9]/i.test(valor) || (/[a-záéíóúñ]/.test(valor) && /[A-ZÁÉÍÓÚÑ]/.test(valor))) puntos++;
      const nivel = Math.max(1, Math.min(4, puntos));
      const textos = [
        "Mínimo 10 caracteres.",
        valor.length < 10 ? "Todavía es corta: llega al menos a 10 caracteres."
          : "Cumple el mínimo. Añade números o símbolos para reforzarla.",
        "Vale, pero puede ser mejor: hazla más larga o mezcla letras, números y símbolos.",
        "Buena contraseña.",
        "Contraseña fuerte. Guárdala en un sitio seguro."
      ];
      return { nivel, texto: textos[nivel] };
    }

    const MENSAJE_CUENTA_BLOQUEADA =
      "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO.";
    const MENSAJE_CAMBIO_OBLIGATORIO =
      "Debes cambiar tu contraseña antes de seguir usando tu cuenta. " +
      "Tu biblioteca de este navegador no se pierde.";

    function esCuentaBloqueada(fallo) {
      return Boolean(fallo && fallo.codigoApi === "cuenta_bloqueada");
    }

    function requiereCambioContrasena(fallo) {
      return Boolean(fallo && fallo.codigoApi === "cambio_contrasena_requerido");
    }

    function estadoCuenta(perfil) {
      if (!perfil || typeof perfil !== "object") return "sinSesion";
      if (perfil.bloqueado === true) return "bloqueada";
      if (perfil.debeCambiarContrasena === true) return "debeCambiar";
      return "normal";
    }

    function mensajeErrorAcceso(crear, codigo, mensajeServidor, codigoApi) {
      if (codigoApi === "cuenta_bloqueada") return MENSAJE_CUENTA_BLOQUEADA;
      if (codigo === 409) {
        return "No hemos podido crear la cuenta con esos datos. Revisa la información e inténtalo de nuevo.";
      }
      if (codigo === 401) {
        return "Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.";
      }
      if (codigo === 429) {
        return "Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.";
      }
      const limpio = String(mensajeServidor || "").trim();
      if (limpio) return limpio;
      return crear
        ? "No hemos podido crear la cuenta. Inténtalo de nuevo en unos minutos."
        : "No hemos podido iniciar sesión. Inténtalo de nuevo en unos minutos.";
    }

    function inicialPerfil(nombre, correo) {
      const base = String(nombre || "").trim() || String(correo || "").trim();
      const letra = base.match(/[\p{L}\p{N}]/u);
      return letra ? letra[0].toLocaleUpperCase("es-ES") : "K";
    }

    function fotoSegura(valor) {
      const foto = typeof valor === "string" ? valor : "";
      if (!foto || foto.length > 140000) return "";
      return /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) ? foto : "";
    }

    function esperaReconexionMs(intentos, ahorroDatos = false) {
      const cantidad = Math.max(0, Math.min(10, Math.floor(numeroSeguro(intentos))));
      const espera = Math.min(120000, 2000 * Math.pow(2, cantidad));
      return ahorroDatos ? Math.min(240000, espera * 2) : espera;
    }

    function crearColaPendiente(previa, propietario, ahora) {
      const correo = String(propietario || "").trim().toLowerCase();
      const momento = Math.floor(numeroSeguro(ahora, Date.now()));
      if (previa && typeof previa === "object" &&
          String(previa.propietario || "").trim().toLowerCase() === correo && correo) {
        return {
          propietario: correo,
          desde: Math.floor(numeroSeguro(previa.desde, momento)) || momento,
          intentos: Math.max(0, Math.floor(numeroSeguro(previa.intentos)))
        };
      }
      return { propietario: correo, desde: momento, intentos: 0 };
    }

    function colaVigente(cola, propietario) {
      const correo = String(propietario || "").trim().toLowerCase();
      return Boolean(cola && typeof cola === "object" && correo &&
        String(cola.propietario || "").trim().toLowerCase() === correo);
    }

    function textoConexion(estadoConexion, haySesionActiva, hayPendientes) {
      if (estadoConexion === "sinConexion") {
        return haySesionActiva
          ? "Sin conexión. Tu biblioteca y tus estadísticas siguen aquí; " +
            "los cambios se guardan en este navegador y se sincronizarán solos " +
            "cuando vuelva la conexión."
          : "Sin conexión. Tu biblioteca y tus estadísticas siguen en este " +
            "navegador; la radio volverá sola cuando haya red.";
      }
      if (estadoConexion === "reconectando") {
        return hayPendientes
          ? "Conexión recuperada. Sincronizando tus cambios guardados…"
          : "Conexión recuperada. Volviendo a conectar…";
      }
      if (estadoConexion === "sincronizado") {
        return "Ya estás conectado. Tus cambios están sincronizados.";
      }
      return "";
    }

    function rachaEscucha(estadoCrudo, hoy) {
      const dias = new Set(limpiarEstado(estadoCrudo).estadisticas
        .filter(dia => dia.segundosEscucha > 0).map(dia => dia.dia));
      let cursor;
      if (typeof hoy === "string" && /^\d{4}-\d{2}-\d{2}$/.test(hoy)) {
        cursor = new Date(hoy + "T12:00:00");
      } else if (hoy instanceof Date && !Number.isNaN(hoy.getTime())) {
        cursor = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 12);
      } else {
        const ahora = new Date();
        cursor = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 12);
      }
      const texto = fecha => fecha.getFullYear() + "-" +
        String(fecha.getMonth() + 1).padStart(2, "0") + "-" +
        String(fecha.getDate()).padStart(2, "0");
      if (!dias.has(texto(cursor))) cursor.setDate(cursor.getDate() - 1);
      let racha = 0;
      while (dias.has(texto(cursor))) {
        racha++;
        cursor.setDate(cursor.getDate() - 1);
      }
      return racha;
    }

    function buscarCanciones(canciones, consulta, filtro, orden) {
      const texto = normalizarClave(consulta);
      const lista = (Array.isArray(canciones) ? canciones : [])
        .map(limpiarCancion).filter(Boolean)
        .filter(cancion => filtro === "megusta" ? cancion.favorito
          : filtro === "historial" ? !cancion.favorito : true)
        .filter(cancion => !texto || normalizarClave(
          [cancion.artista, cancion.titulo, cancion.album, cancion.genero, cancion.sello]
            .join(" ")).includes(texto));
      if (orden === "repetidas") {
        lista.sort((a, b) => b.veces - a.veces || b.momento - a.momento);
      } else if (orden === "alfabetico") {
        lista.sort((a, b) => a.artista.localeCompare(b.artista, "es") ||
          a.titulo.localeCompare(b.titulo, "es"));
      } else {
        lista.sort((a, b) => b.momento - a.momento ||
          a.artista.localeCompare(b.artista, "es"));
      }
      return lista;
    }

    function cancionesInicio(canciones, limite = 4) {
      const limpias = (Array.isArray(canciones) ? canciones : [])
        .map(limpiarCancion).filter(Boolean);
      const recientes = [...limpias].sort((a, b) => b.momento - a.momento ||
        a.artista.localeCompare(b.artista, "es"));
      const favoritos = recientes.filter(cancion => cancion.favorito);
      const tope = Math.max(0, Math.floor(numeroSeguro(limite, 4)));
      return {
        favoritos: favoritos.slice(0, tope),
        recientes: recientes.slice(0, tope),
        totalFavoritos: favoritos.length,
        totalHistorial: limpias.filter(cancion => !cancion.favorito).length,
        total: limpias.length
      };
    }

    function cancionDestacada(canciones) {
      const limpias = (Array.isArray(canciones) ? canciones : [])
        .map(limpiarCancion).filter(Boolean);
      if (!limpias.length) return null;
      return [...limpias].sort((a, b) => b.momento - a.momento ||
        a.artista.localeCompare(b.artista, "es"))[0];
    }

    function debeMostrarBienvenida(estadoAcceso) {
      const datos = estadoAcceso && typeof estadoAcceso === "object" ? estadoAcceso : {};
      return !datos.sesion && !datos.invitado && !datos.recuperacion && !datos.destino;
    }

    function parametrosRanking(periodo) {
      return "?periodo=" + (periodo === "total" ? "total" : "7dias");
    }

    function limpiarRanking(datosCrudos) {
      const datos = datosCrudos && typeof datosCrudos === "object" ? datosCrudos : {};
      const categoriasCrudas = datos.categorias && typeof datos.categorias === "object"
        ? datos.categorias : {};
      const categorias = {};
      for (const clave of ["identificaciones", "horasEscuchadas", "meGusta",
        "cancionesDistintas"]) {
        categorias[clave] = (Array.isArray(categoriasCrudas[clave])
          ? categoriasCrudas[clave] : [])
          .map(entrada => entrada && typeof entrada === "object" ? {
            nombre: String(entrada.nombre || "").trim() || "Oyente KEBRAO",
            foto: fotoSegura(entrada.foto) || null,
            valor: numeroSeguro(entrada.valor)
          } : null)
          .filter(entrada => entrada && entrada.valor > 0)
          .slice(0, 10)
          .map((entrada, indice) => ({ posicion: indice + 1, ...entrada }));
      }
      return {
        periodo: datos.periodo === "total" ? "total" : "7dias",
        generadoEn: datos.generadoEn ?? null,
        categorias
      };
    }

    function formatoValorRanking(categoria, valor) {
      const cantidad = numeroSeguro(valor);
      let numero;
      try {
        numero = new Intl.NumberFormat("es-ES").format(cantidad);
      } catch {
        numero = String(cantidad);
      }
      if (categoria === "horasEscuchadas") {
        if (cantidad < 60) return cantidad + " s";
        const minutos = Math.round(cantidad / 60);
        if (minutos < 60) return minutos + " min";
        const horas = Math.floor(minutos / 60);
        const resto = minutos % 60;
        return horas + " h" + (resto ? " " + resto + " min" : "");
      }
      if (categoria === "identificaciones") {
        return numero + (cantidad === 1 ? " tema" : " temas");
      }
      if (categoria === "cancionesDistintas") {
        return numero + (cantidad === 1 ? " canción" : " canciones");
      }
      if (categoria === "meGusta") {
        return numero + (cantidad === 1 ? " favorito" : " favoritos");
      }
      return numero;
    }


    const ANCHO_TARJETA_RESUMEN = 1080;
    const ALTO_TARJETA_RESUMEN = 1350;

    function textoDiaResumen(fecha) {
      return fecha.getFullYear() + "-" +
        String(fecha.getMonth() + 1).padStart(2, "0") + "-" +
        String(fecha.getDate()).padStart(2, "0");
    }

    function fechaDeDiaResumen(dia) {
      const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dia || ""));
      if (!partes) return null;
      const fecha = new Date(Number(partes[1]), Number(partes[2]) - 1,
        Number(partes[3]), 12);
      return textoDiaResumen(fecha) === dia ? fecha : null;
    }

    function resolverHoyResumen(hoy) {
      if (typeof hoy === "string") {
        const fecha = fechaDeDiaResumen(hoy);
        if (fecha) return fecha;
      }
      if (hoy instanceof Date && !Number.isNaN(hoy.getTime())) {
        return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 12);
      }
      if (typeof hoy === "number" && Number.isFinite(hoy) && hoy > 0) {
        const fecha = new Date(hoy);
        if (!Number.isNaN(fecha.getTime())) {
          return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), 12);
        }
      }
      const ahora = new Date();
      return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 12);
    }

    function fechaCortaResumen(fecha) {
      return String(fecha.getDate()).padStart(2, "0") + "/" +
        String(fecha.getMonth() + 1).padStart(2, "0") + "/" + fecha.getFullYear();
    }

    function numeroResumen(valor) {
      const cantidad = Math.max(0, Math.floor(numeroSeguro(valor)));
      try {
        return new Intl.NumberFormat("es-ES").format(cantidad);
      } catch {
        return String(cantidad);
      }
    }

    function formatoEscuchaResumen(segundosCrudos) {
      const segundos = Math.max(0, Math.floor(numeroSeguro(segundosCrudos)));
      if (segundos < 60) return segundos + " s";
      const minutosTotales = Math.round(segundos / 60);
      if (minutosTotales < 60) return minutosTotales + " min";
      const horas = Math.floor(minutosTotales / 60);
      const minutos = minutosTotales % 60;
      return numeroResumen(horas) + " h" + (minutos ? " " + minutos + " min" : "");
    }

    function resumenCompartible(estadoCrudo, opcionesCrudas) {
      const estado = limpiarEstado(estadoCrudo);
      const opciones = opcionesCrudas && typeof opcionesCrudas === "object"
        ? opcionesCrudas : {};
      const periodo = opciones.periodo === "total" ? "total" : "7dias";
      const hoy = resolverHoyResumen(opciones.hoy);
      const diaHoy = textoDiaResumen(hoy);
      const desde = new Date(hoy);
      desde.setDate(desde.getDate() - 6);
      const diaDesde = textoDiaResumen(desde);
      const total = resumenEstadisticas(estado);
      const favoritos = estado.canciones.filter(cancion => cancion.favorito).length;
      let detalle = {};
      try {
        detalle = JSON.parse(estado.ajustes.estadisticas_detalle?.valor || "{}");
      } catch {
        detalle = {};
      }
      const meGustaPorDia = detalle && typeof detalle === "object" &&
        detalle.meGustaPorDia && typeof detalle.meGustaPorDia === "object" &&
        !Array.isArray(detalle.meGustaPorDia) ? detalle.meGustaPorDia : {};
      const diasMeGusta = Object.keys(meGustaPorDia)
        .filter(dia => fechaDeDiaResumen(dia));
      let segundosEscucha = total.segundos;
      let identificaciones = total.identificaciones;
      let diasConEscucha = total.diasConEscucha;
      let meGusta = favoritos;
      let meGustaAlcance = "total";
      if (periodo === "7dias") {
        segundosEscucha = 0;
        identificaciones = 0;
        diasConEscucha = 0;
        for (const dia of estado.estadisticas) {
          if (dia.dia < diaDesde || dia.dia > diaHoy) continue;
          segundosEscucha += dia.segundosEscucha;
          identificaciones += dia.aciertos;
          if (dia.segundosEscucha > 0) diasConEscucha++;
        }
        if (diasMeGusta.length) {
          meGusta = 0;
          meGustaAlcance = "periodo";
          for (const dia of diasMeGusta) {
            if (dia < diaDesde || dia > diaHoy) continue;
            meGusta += Math.max(0, Math.floor(numeroSeguro(meGustaPorDia[dia])));
          }
        }
      }
      const incluirArtista = opciones.incluirArtista !== false;
      const incluirTema = opciones.incluirTema !== false;
      const artistaDestacado = total.artistas[0] || null;
      const temaDestacado = total.canciones[0] || null;
      const artista = incluirArtista && artistaDestacado ? {
        nombre: artistaDestacado.artista,
        veces: artistaDestacado.veces,
        alcance: "total"
      } : null;
      const tema = incluirTema && temaDestacado ? {
        titulo: temaDestacado.titulo,
        artista: temaDestacado.artista,
        veces: temaDestacado.veces,
        alcance: "total"
      } : null;
      const nombreCrudo = String(opciones.nombre || "").trim().replace(/\s+/g, " ");
      const nombre = opciones.incluirNombre === true && nombreCrudo &&
        nombreCrudo.length <= 60 && !nombreCrudo.includes("@") &&
        !nombreCrudo.includes("://") ? nombreCrudo : null;
      const foto = opciones.incluirFoto === true
        ? fotoSegura(opciones.foto) || null : null;
      const hayDatos = segundosEscucha > 0 || identificaciones > 0 ||
        meGusta > 0 || estado.canciones.length > 0;
      const avisos = [];
      if (!hayDatos) {
        avisos.push("Todavía hay poco que contar: escucha un rato, identifica " +
          "algún tema y tu tarjeta tendrá mucho más que decir.");
      } else if (periodo === "7dias" && segundosEscucha === 0 &&
          identificaciones === 0 && total.segundos > 0) {
        avisos.push("Esta semana no consta escucha en tus datos por día.");
      }
      if (periodo === "7dias" && (artista || tema)) {
        avisos.push("El artista y el tema más oídos constan solo en total; " +
          "en la tarjeta van etiquetados como «en total».");
      }
      if (periodo === "7dias" && meGustaAlcance === "total" && favoritos > 0) {
        avisos.push("Tus Me gusta no constan por día, así que en la tarjeta " +
          "figuran en total.");
      }
      return {
        periodo,
        etiquetaPeriodo: periodo === "total" ? "Total" : "Últimos 7 días",
        desde: periodo === "7dias" ? diaDesde : null,
        hasta: diaHoy,
        desdeTexto: periodo === "7dias" ? fechaCortaResumen(desde) : null,
        hastaTexto: fechaCortaResumen(hoy),
        fechaTexto: fechaCortaResumen(hoy),
        segundosEscucha,
        escuchaTexto: formatoEscuchaResumen(segundosEscucha),
        racha: rachaEscucha(estado, diaHoy),
        diasConEscucha,
        identificaciones,
        meGusta,
        meGustaAlcance,
        incluirArtista,
        incluirTema,
        artista,
        tema,
        nombre,
        foto,
        hayDatos,
        aviso: avisos.join(" ")
      };
    }

    function textoCompartirResumen(resumen) {
      const datos = resumen && typeof resumen === "object" ? resumen : {};
      if (!datos.hayDatos) {
        return "Estoy empezando en KEBRAO. El breakbeat no para. Tú tampoco.";
      }
      const periodo = datos.periodo === "total" ? "en total" : "en los últimos 7 días";
      const racha = Math.max(0, Math.floor(numeroSeguro(datos.racha)));
      return "Mi resumen KEBRAO " + periodo + ": " +
        formatoEscuchaResumen(datos.segundosEscucha) + " de escucha" +
        (racha > 0 ? " y una racha de " + racha + (racha === 1 ? " día" : " días") : "") +
        ". El breakbeat no para. Tú tampoco.";
    }

    function nombreArchivoResumen(resumen) {
      const datos = resumen && typeof resumen === "object" ? resumen : {};
      const periodo = datos.periodo === "total" ? "total" : "7dias";
      const dia = fechaDeDiaResumen(datos.hasta) ? datos.hasta
        : textoDiaResumen(resolverHoyResumen(null));
      return "kebrao-resumen-" + periodo + "-" + dia + ".png";
    }

    function rectanguloResumen(contexto, x, y, ancho, alto, radio) {
      const r = Math.min(radio, ancho / 2, alto / 2);
      contexto.beginPath();
      contexto.moveTo(x + r, y);
      contexto.lineTo(x + ancho - r, y);
      contexto.arcTo(x + ancho, y, x + ancho, y + r, r);
      contexto.lineTo(x + ancho, y + alto - r);
      contexto.arcTo(x + ancho, y + alto, x + ancho - r, y + alto, r);
      contexto.lineTo(x + r, y + alto);
      contexto.arcTo(x, y + alto, x, y + alto - r, r);
      contexto.lineTo(x, y + r);
      contexto.arcTo(x, y, x + r, y, r);
      contexto.closePath();
    }

    function partirTextoResumen(contexto, texto, anchoMaximo, maximoLineas) {
      const palabras = String(texto || "").trim().split(/\s+/).filter(Boolean);
      if (!palabras.length) return [];
      const lineas = [];
      let actual = "";
      for (const palabra of palabras) {
        const propuesta = actual ? actual + " " + palabra : palabra;
        if (contexto.measureText(propuesta).width <= anchoMaximo || !actual) {
          actual = propuesta;
        } else {
          lineas.push(actual);
          actual = palabra;
          if (lineas.length === maximoLineas) break;
        }
      }
      if (lineas.length < maximoLineas && actual &&
          lineas[lineas.length - 1] !== actual) {
        lineas.push(actual);
      }
      const sobra = lineas.join(" ").length < palabras.join(" ").length;
      if (sobra && lineas.length) {
        let ultima = lineas[lineas.length - 1];
        while (ultima.length > 1 &&
            contexto.measureText(ultima + "…").width > anchoMaximo) {
          ultima = ultima.slice(0, -1).trimEnd();
        }
        lineas[lineas.length - 1] = ultima + "…";
      }
      return lineas.slice(0, maximoLineas);
    }

    function ajustarFuenteResumen(contexto, texto, peso, tamano, anchoMaximo) {
      let actual = tamano;
      contexto.font = peso + " " + actual + "px system-ui, sans-serif";
      while (actual > 28 &&
          contexto.measureText(String(texto || "")).width > anchoMaximo) {
        actual -= 4;
        contexto.font = peso + " " + actual + "px system-ui, sans-serif";
      }
      return actual;
    }

    function dibujarBarrasResumen(contexto, x, y, ancho, alto) {
      const alturas = [0.42, 0.72, 0.55, 0.95, 0.64, 0.86, 0.5, 1, 0.68, 0.8,
        0.46, 0.9, 0.6, 0.76, 0.52, 0.98, 0.66, 0.84, 0.48, 0.7];
      const hueco = 10;
      const anchoBarra = (ancho - hueco * (alturas.length - 1)) / alturas.length;
      alturas.forEach((proporcion, indice) => {
        const desplazamiento = indice % 5 === 2 ? alto * 0.18 : 0;
        const altoBarra = Math.max(10, alto * proporcion - desplazamiento);
        contexto.fillStyle = indice % 3 === 1 ? "#C8FF2E" : "#F4F1E8";
        contexto.globalAlpha = indice % 3 === 1 ? 0.95 : 0.55;
        rectanguloResumen(contexto, x + indice * (anchoBarra + hueco),
          y + alto - altoBarra + desplazamiento, anchoBarra, altoBarra,
          anchoBarra / 2);
        contexto.fill();
        if (desplazamiento) {
          contexto.fillStyle = "#C8FF2E";
          contexto.globalAlpha = 0.95;
          rectanguloResumen(contexto, x + indice * (anchoBarra + hueco),
            y + alto - altoBarra - 14, anchoBarra, 8, 4);
          contexto.fill();
        }
      });
      contexto.globalAlpha = 1;
    }

    function dibujarTarjetaResumen(contexto, resumenCrudo, imagenFoto) {
      const resumen = resumenCrudo && typeof resumenCrudo === "object"
        ? resumenCrudo : resumenCompartible(null, {});
      const negro = "#070707";
      const hueso = "#F4F1E8";
      const lima = "#C8FF2E";
      const atenuado = "#A9A79E";
      const margen = 84;
      const anchoUtil = ANCHO_TARJETA_RESUMEN - margen * 2;
      contexto.fillStyle = negro;
      contexto.fillRect(0, 0, ANCHO_TARJETA_RESUMEN, ALTO_TARJETA_RESUMEN);
      const resplandor = contexto.createRadialGradient(950, 40, 40, 950, 40, 720);
      resplandor.addColorStop(0, "rgba(200,255,46,0.30)");
      resplandor.addColorStop(1, "rgba(200,255,46,0)");
      contexto.fillStyle = resplandor;
      contexto.fillRect(0, 0, ANCHO_TARJETA_RESUMEN, ALTO_TARJETA_RESUMEN);
      contexto.save();
      contexto.strokeStyle = "rgba(244,241,232,0.05)";
      contexto.lineWidth = 2;
      for (let desplazamiento = -500; desplazamiento < 1300; desplazamiento += 92) {
        contexto.beginPath();
        contexto.moveTo(desplazamiento, ALTO_TARJETA_RESUMEN);
        contexto.lineTo(desplazamiento + 560, 0);
        contexto.stroke();
      }
      contexto.restore();
      let y = 64;
      contexto.fillStyle = negro;
      rectanguloResumen(contexto, margen, y, 84, 84, 20);
      contexto.fill();
      contexto.strokeStyle = "rgba(244,241,232,0.28)";
      contexto.lineWidth = 2;
      contexto.stroke();
      const escala = 84 / 108;
      const marca = (puntos, color) => {
        contexto.fillStyle = color;
        contexto.beginPath();
        puntos.forEach(([px, py], indice) => {
          const dx = margen + px * escala;
          const dy = y + py * escala;
          if (indice === 0) contexto.moveTo(dx, dy);
          else contexto.lineTo(dx, dy);
        });
        contexto.closePath();
        contexto.fill();
      };
      marca([[30, 22], [41, 22], [41, 60], [30, 60]], hueso);
      marca([[41, 41], [66, 60], [79, 60], [54, 41]], hueso);
      marca([[41, 41], [66, 22], [79, 22], [54, 41]], lima);
      marca([[30, 72], [46, 72], [46, 78], [30, 78]], hueso);
      marca([[61, 72], [74, 72], [74, 78], [61, 78]], hueso);
      marca([[49, 76], [58, 76], [58, 82], [49, 82]], lima);
      marca([[77, 68], [84, 68], [84, 74], [77, 74]], lima);
      contexto.fillStyle = hueso;
      contexto.textAlign = "left";
      contexto.textBaseline = "alphabetic";
      try { contexto.letterSpacing = "10px"; } catch {}
      contexto.font = "900 52px system-ui, sans-serif";
      contexto.fillText("KEBRAO", margen + 112, y + 60);
      try { contexto.letterSpacing = "0px"; } catch {}
      contexto.font = "700 25px ui-monospace, monospace";
      contexto.fillStyle = atenuado;
      contexto.textAlign = "right";
      contexto.fillText("BREAKBEAT 24/7", margen + anchoUtil, y + 58);
      contexto.textAlign = "left";
      const ritmoX = margen + anchoUtil - 132;
      const ritmoY = y + 74;
      [[0, 0, 42, hueso], [50, 7, 24, lima], [82, 0, 29, hueso],
        [119, 4, 13, lima]].forEach(([dx, dy, anchoSegmento, color]) => {
        contexto.fillStyle = color;
        contexto.fillRect(ritmoX + dx, ritmoY + dy, anchoSegmento, 6);
      });
      y += 116;
      contexto.fillStyle = hueso;
      contexto.font = "800 38px system-ui, sans-serif";
      contexto.fillText("El breakbeat no para. Tú tampoco.", margen, y);
      y += 26;
      if (resumen.nombre || resumen.foto) {
        const centroFoto = y + 52;
        contexto.save();
        contexto.beginPath();
        contexto.arc(margen + 52, centroFoto, 52, 0, Math.PI * 2);
        contexto.closePath();
        if (imagenFoto) {
          contexto.clip();
          contexto.drawImage(imagenFoto, margen, y, 104, 104);
        } else {
          contexto.fillStyle = lima;
          contexto.fill();
          contexto.fillStyle = negro;
          contexto.font = "950 52px system-ui, sans-serif";
          contexto.textAlign = "center";
          contexto.fillText(inicialPerfil(resumen.nombre, ""), margen + 52,
            centroFoto + 19);
          contexto.textAlign = "left";
        }
        contexto.restore();
        contexto.strokeStyle = lima;
        contexto.lineWidth = 4;
        contexto.beginPath();
        contexto.arc(margen + 52, centroFoto, 52, 0, Math.PI * 2);
        contexto.stroke();
        contexto.fillStyle = hueso;
        ajustarFuenteResumen(contexto, resumen.nombre || "Oyente KEBRAO",
          "900", 46, anchoUtil - 140);
        contexto.fillText(resumen.nombre || "Oyente KEBRAO", margen + 136,
          centroFoto + 2);
        contexto.fillStyle = atenuado;
        contexto.font = "700 25px ui-monospace, monospace";
        contexto.fillText("OYENTE KEBRAO", margen + 136, centroFoto + 42);
        y += 124;
      } else {
        dibujarBarrasResumen(contexto, margen, y + 4, anchoUtil, 52);
        y += 82;
      }
      contexto.fillStyle = lima;
      contexto.font = "800 27px ui-monospace, monospace";
      const textoPeriodo = resumen.periodo === "total"
        ? "TOTAL · HASTA EL " + resumen.hastaTexto
        : "ÚLTIMOS 7 DÍAS · " + resumen.desdeTexto + " – " + resumen.hastaTexto;
      contexto.fillText(textoPeriodo, margen, y + 30);
      y += 48;
      contexto.fillStyle = lima;
      ajustarFuenteResumen(contexto, resumen.escuchaTexto, "950", 132, anchoUtil);
      contexto.fillText(resumen.escuchaTexto, margen, y + 112);
      y += 140;
      contexto.fillStyle = hueso;
      contexto.font = "800 32px system-ui, sans-serif";
      contexto.fillText(resumen.hayDatos
        ? "de escucha en KEBRAO"
        : "Tu historia en KEBRAO empieza ahora", margen, y + 18);
      y += 48;
      const racha = Math.max(0, Math.floor(numeroSeguro(resumen.racha)));
      const celdas = [
        [racha + (racha === 1 ? " día" : " días"), "RACHA DE ESCUCHA"],
        [numeroResumen(resumen.identificaciones), "TEMAS IDENTIFICADOS"],
        [numeroResumen(resumen.meGusta), resumen.periodo === "7dias" &&
          resumen.meGustaAlcance === "total" ? "ME GUSTA · EN TOTAL" : "ME GUSTA"],
        [numeroResumen(resumen.diasConEscucha), "DÍAS CON ESCUCHA"]
      ];
      const anchoCelda = (anchoUtil - 24) / 2;
      celdas.forEach(([valor, etiqueta], indice) => {
        const cx = margen + (indice % 2) * (anchoCelda + 24);
        const cy = y + Math.floor(indice / 2) * 142;
        contexto.fillStyle = "#121212";
        rectanguloResumen(contexto, cx, cy, anchoCelda, 124, 28);
        contexto.fill();
        contexto.strokeStyle = "#262626";
        contexto.lineWidth = 2;
        contexto.stroke();
        contexto.fillStyle = hueso;
        ajustarFuenteResumen(contexto, valor, "900", 54, anchoCelda - 56);
        contexto.fillText(valor, cx + 28, cy + 62);
        contexto.fillStyle = atenuado;
        contexto.font = "800 23px ui-monospace, monospace";
        contexto.fillText(etiqueta, cx + 28, cy + 100);
      });
      y += 282;
      const bloques = [];
      if (resumen.incluirArtista) {
        bloques.push({
          etiqueta: resumen.periodo === "7dias"
            ? "ARTISTA MÁS OÍDO · EN TOTAL" : "ARTISTA MÁS OÍDO",
          valor: resumen.artista ? resumen.artista.nombre : "Aún por descubrir",
          detalle: resumen.artista
            ? "×" + numeroResumen(resumen.artista.veces) +
              (resumen.artista.veces === 1 ? " vez en tu biblioteca"
                : " veces en tu biblioteca")
            : "Identifica temas desde la app y aquí aparecerá tu artista."
        });
      }
      if (resumen.incluirTema) {
        bloques.push({
          etiqueta: resumen.periodo === "7dias"
            ? "TEMA MÁS OÍDO · EN TOTAL" : "TEMA MÁS OÍDO",
          valor: resumen.tema ? resumen.tema.titulo : "Aún por descubrir",
          detalle: resumen.tema
            ? resumen.tema.artista + " · ×" + numeroResumen(resumen.tema.veces)
            : "Tu tema más repetido ocupará este sitio."
        });
      }
      if (!bloques.length) {
        dibujarBarrasResumen(contexto, margen, y + 12, anchoUtil, 150);
        y += 196;
      } else {
        for (const bloque of bloques) {
          contexto.fillStyle = "#121212";
          rectanguloResumen(contexto, margen, y, anchoUtil, 138, 28);
          contexto.fill();
          contexto.strokeStyle = "#262626";
          contexto.lineWidth = 2;
          contexto.stroke();
          contexto.fillStyle = lima;
          rectanguloResumen(contexto, margen, y, 14, 138, 7);
          contexto.fill();
          contexto.font = "800 24px ui-monospace, monospace";
          contexto.fillText(bloque.etiqueta, margen + 44, y + 40);
          contexto.fillStyle = hueso;
          contexto.font = "900 42px system-ui, sans-serif";
          const lineas = partirTextoResumen(contexto, bloque.valor,
            anchoUtil - 88, 1);
          contexto.fillText(lineas[0] || "", margen + 44, y + 90);
          contexto.fillStyle = atenuado;
          contexto.font = "600 26px system-ui, sans-serif";
          const detalles = partirTextoResumen(contexto, bloque.detalle,
            anchoUtil - 88, 1);
          contexto.fillText(detalles[0] || "", margen + 44, y + 124);
          y += 154;
        }
      }
      const pieY = ALTO_TARJETA_RESUMEN - 84;
      dibujarBarrasResumen(contexto, margen, pieY - 64, 300, 44);
      contexto.fillStyle = atenuado;
      contexto.font = "700 25px ui-monospace, monospace";
      contexto.textAlign = "right";
      contexto.fillText(resumen.fechaTexto, margen + anchoUtil, pieY);
      contexto.textAlign = "left";
      contexto.fillStyle = hueso;
      contexto.font = "900 27px system-ui, sans-serif";
      contexto.fillText("KEBRAO", margen + 336, pieY);
      return { ancho: ANCHO_TARJETA_RESUMEN, alto: ALTO_TARJETA_RESUMEN, finY: y };
    }


    return {
      normalizarClave, claveCancion, limpiarCancion, limpiarEstado,
      fusionarEstados, resumenEstadisticas, portadaSegura, estadoVacio,
      esAdministrador, tokenRecuperacionDesdeUrl,
      textoEstadoEnvioRecuperacion, cambiosDuranteSincronizacion,
      hayCambiosSincronizacion, favoritosParaAvisar, crearCopiaSeguridad,
      validarCopiaSeguridad, fusionarCopiaSeguridad, volumenDeCopia,
      fechaTexto, correoValido, errorCorreo,
      errorContrasena, errorNombre, fortalezaContrasena, mensajeErrorAcceso,
      debeMostrarBienvenida, inicialPerfil, fotoSegura, esperaReconexionMs,
      crearColaPendiente, colaVigente, textoConexion, rachaEscucha, buscarCanciones,
      cancionesInicio, cancionDestacada, esCuentaBloqueada,
      parametrosRanking, limpiarRanking, formatoValorRanking,
      resumenCompartible, formatoEscuchaResumen, textoCompartirResumen,
      nombreArchivoResumen, dibujarTarjetaResumen,
      ANCHO_TARJETA_RESUMEN, ALTO_TARJETA_RESUMEN,
      requiereCambioContrasena, estadoCuenta,
      MENSAJE_CUENTA_BLOQUEADA, MENSAJE_CAMBIO_OBLIGATORIO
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
  const CLAVE_AVISOS_FAVORITO = "kebrao_avisos_favorito";
  const CLAVE_SUPRIMIR_AVISO = "kebrao_suprimir_aviso_hasta";
  const CLAVE_COLA_SINCRONIZACION = "kebrao_cuenta_cola_sincronizacion";
  const CLAVE_COLA_FOTO = "kebrao_cuenta_cola_foto";
  const CLAVE_FOTO_INVITADO = "kebrao_foto_invitado";
  const CLAVE_RANKING_GUARDADO = "kebrao_ranking_guardado";
  const MODOS = ["natural", "clarity", "bass", "voice"];
  const $ = id => document.getElementById(id);

  let estado = leerBiblioteca();
  let perfil = leerPerfil();
  let buscarFiltro = "historial";
  let buscarOrden = "recientes";
  let vistaActual = "inicio";
  let cancionSeleccionadaClave = "";
  let periodoResumen = "7dias";
  let resumenActual = null;
  let secuenciaResumen = 0;
  let fotoResumenGuardada = { clave: "", imagen: null };
  let archivoResumenGuardado = null;
  let ultimaVistaPrincipal = "inicio";
  let temporizadorAviso = 0;
  let temporizadorAvisoFavorito = 0;
  let cancionAvisoFavorito = null;
  const VISTAS_PRINCIPALES = ["inicio", "biblioteca", "ranking", "cuenta"];
  const VISTAS = [...VISTAS_PRINCIPALES, "audio", "apagado", "estadisticas", "privacidad", "cancion"];
  const TITULOS_VISTA = {
    inicio: "Kebrao · Breakbeat 24/7",
    biblioteca: "Biblioteca · Kebrao",
    ranking: "Ranking · Kebrao",
    cuenta: "Cuenta · Kebrao",
    audio: "Ecualizador y audio · Kebrao",
    apagado: "Apagado automático · Kebrao",
    estadisticas: "Estadísticas · Kebrao",
    privacidad: "Privacidad · Kebrao",
    cancion: "Canción · Kebrao"
  };
  let sincronizacionEnEspera = false;
  let sincronizando = false;
  let temporizadorSincronizacion = 0;
  let estadoConexion = typeof navigator !== "undefined" && navigator.onLine === false
    ? "sinConexion" : "enLinea";
  let intentosReconexion = 0;
  let temporizadorReconexion = 0;
  let temporizadorConexion = 0;
  let procesandoColaFoto = false;
  let aplicandoAjustesRemotos = false;
  let tokenRecuperacion = "";
  let correoRecuperacionActivado = null;
  let accediendo = false;
  let modoAcceso = "iniciar";
  let origenAcceso = "bienvenida";
  let accesoIntentado = false;
  let ultimoEnfoqueAcceso = null;
  let bienvenidaVisible = logica.debeMostrarBienvenida({
    sesion: haySesion(),
    invitado: esInvitado(),
    recuperacion: Boolean(logica.tokenRecuperacionDesdeUrl(location.href)),
    destino: ["#privacidad", "#cuenta", "#biblioteca", "#buscar", "#estadisticas", "#ranking"].includes(location.hash)
  });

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

  function mensaje(texto, tipo = "", destino = "") {
    const elegido = destino || ($("accesoDialogo").open ? "acceso"
      : bienvenidaVisible ? "bienvenida" : "cuenta");
    const identificadores = {
      cuenta: "cuentaMensaje",
      acceso: "accesoMensaje",
      bienvenida: "bienvenidaMensaje"
    };
    const elemento = $(identificadores[elegido] || "cuentaMensaje");
    elemento.textContent = texto || "";
    elemento.className = "cuenta-mensaje" + (tipo ? " " + tipo : "");
    if (texto && elegido === "cuenta" && !bienvenidaVisible &&
        !$("accesoDialogo").open && vistaActual !== "cuenta") {
      mostrarAviso(texto);
    }
  }

  function comportamientoDesplazamiento() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  }

  function mostrarAviso(texto) {
    const aviso = $("avisoGlobal");
    aviso.textContent = texto;
    aviso.classList.remove("hidden");
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => aviso.classList.add("hidden"), 3600);
  }

  function avisoFavoritoActivado() {
    const valorAviso = estado.ajustes.aviso_favorito?.valor;
    return valorAviso !== "0" && valorAviso !== "false";
  }

  function leerRegistroAvisos() {
    const registro = leerJson(localStorage, CLAVE_AVISOS_FAVORITO, {});
    return registro && typeof registro === "object" && !Array.isArray(registro)
      ? registro : {};
  }

  function registrarAvisos(canciones) {
    const registro = leerRegistroAvisos();
    const ahora = Date.now();
    for (const cancion of canciones) {
      registro[logica.claveCancion(cancion)] = {
        momento: cancion.momento, avisadoEn: ahora
      };
    }
    for (const [clave, aviso] of Object.entries(registro)) {
      if (!aviso || ahora - Number(aviso.avisadoEn || 0) > 7 * 24 * 60 * 60 * 1000) {
        delete registro[clave];
      }
    }
    guardarJson(localStorage, CLAVE_AVISOS_FAVORITO, registro);
  }

  function ocultarAvisoFavorito() {
    clearTimeout(temporizadorAvisoFavorito);
    cancionAvisoFavorito = null;
    $("avisoFavorito").classList.add("hidden");
  }

  function mostrarAvisoFavorito(cancion) {
    cancionAvisoFavorito = cancion;
    $("avisoFavoritoTitulo").textContent = cancion.titulo;
    $("avisoFavoritoArtista").textContent = cancion.artista;
    $("avisoFavoritoVer").setAttribute("aria-label",
      "Ver canción: " + cancion.titulo + ", de " + cancion.artista);
    $("avisoFavorito").classList.remove("hidden");
    clearTimeout(temporizadorAvisoFavorito);
    temporizadorAvisoFavorito = setTimeout(ocultarAvisoFavorito, 14000);
  }

  function detectarAvisoFavorito(previo, nuevo) {
    if (!avisoFavoritoActivado() || bienvenidaVisible) return;
    try {
      if (Number(localStorage.getItem(CLAVE_SUPRIMIR_AVISO) || 0) > Date.now()) return;
    } catch {}
    const candidatas = logica.favoritosParaAvisar(
      previo, nuevo, Date.now(), leerRegistroAvisos());
    if (!candidatas.length) return;
    registrarAvisos(candidatas);
    mostrarAvisoFavorito(candidatas[0]);
  }

  function vistaDesdeHash() {
    const nombre = location.hash.replace(/^#/, "");
    if (nombre === "buscar") {
      buscarFiltro = "todos";
      return "biblioteca";
    }
    return VISTAS.includes(nombre) ? nombre : "inicio";
  }

  function mostrarVista(nombre, opciones = {}) {
    if (nombre === "buscar") {
      buscarFiltro = "todos";
      nombre = "biblioteca";
      pintarBiblioteca();
    }
    const destino = VISTAS.includes(nombre) ? nombre : "inicio";
    if (VISTAS_PRINCIPALES.includes(destino)) ultimaVistaPrincipal = destino;
    vistaActual = destino;
    document.querySelectorAll("[data-vista]").forEach(seccion => {
      seccion.hidden = seccion.dataset.vista !== destino;
      if (seccion.dataset.vista === destino) {
        seccion.classList.remove("vista-entrando");
        void seccion.offsetWidth;
        seccion.classList.add("vista-entrando");
      }
    });
    const principal = VISTAS_PRINCIPALES.includes(destino) ? destino : ultimaVistaPrincipal;
    document.querySelectorAll("[data-navegacion]").forEach(enlace => {
      if (enlace.dataset.navegacion === principal) {
        enlace.setAttribute("aria-current", "page");
      } else {
        enlace.removeAttribute("aria-current");
      }
    });
    const miniVisible = destino !== "inicio";
    $("miniReproductor").classList.toggle("hidden", !miniVisible);
    document.body.classList.toggle("con-mini", miniVisible);
    document.title = TITULOS_VISTA[destino];
    if (location.hash !== "#" + destino) {
      try { history.replaceState(null, "", "#" + destino); } catch {}
    }
    if (destino === "cuenta") pintarPreferencias();
    if (destino === "inicio") dispatchEvent(new Event("resize"));
    if (destino === "ranking") cargarRanking();
    if (destino === "estadisticas") pintarResumenCompartible();
    if (opciones.desplazar !== false) {
      window.scrollTo({ top: 0, behavior: comportamientoDesplazamiento() });
    }
    if (opciones.enfocar) {
      const titulo = [...document.querySelectorAll(
        '[data-vista="' + destino + '"] [tabindex="-1"]')]
        .find(elemento => !elemento.closest(".hidden"));
      if (titulo) titulo.focus({ preventScroll: true });
    }
  }

  function irVista(nombre) {
    if (location.hash === "#" + nombre) mostrarVista(nombre, { enfocar: true });
    else location.hash = nombre;
  }

  function marcarErrorCampo(identificadorEntrada, identificadorError, textoError) {
    const entrada = $(identificadorEntrada);
    const error = $(identificadorError);
    if (error) error.textContent = textoError || "";
    if (textoError) entrada.setAttribute("aria-invalid", "true");
    else entrada.removeAttribute("aria-invalid");
    return textoError ? entrada : null;
  }

  function mostrarBienvenida(enfocar = true) {
    bienvenidaVisible = true;
    document.documentElement.classList.add("mostrar-bienvenida");
    $("bienvenida").hidden = false;
    $("bienvenida").removeAttribute("aria-hidden");
    $("aplicacion").inert = true;
    $("aplicacion").setAttribute("aria-hidden", "true");
    if (enfocar) $("bienvenidaTitulo").focus({ preventScroll: true });
  }

  function ocultarBienvenida() {
    bienvenidaVisible = false;
    document.documentElement.classList.remove("mostrar-bienvenida");
    $("bienvenida").hidden = true;
    $("bienvenida").setAttribute("aria-hidden", "true");
    $("aplicacion").inert = false;
    $("aplicacion").removeAttribute("aria-hidden");
  }

  function entrarAplicacion() {
    ultimoEnfoqueAcceso = null;
    cerrarAcceso(false);
    ocultarBienvenida();
    mostrarVista("inicio");
    $("play").focus({ preventScroll: true });
  }

  function irPrivacidad(evento) {
    evento.preventDefault();
    ultimoEnfoqueAcceso = null;
    cerrarAcceso(false);
    ocultarBienvenida();
    mostrarVista("privacidad", { enfocar: true });
  }

  function debeCambiarContrasena() {
    return haySesion() && logica.estadoCuenta(perfil) === "debeCambiar";
  }

  function mostrarCambioObligatorio(enfocar = true) {
    pintarTodo();
    ultimoEnfoqueAcceso = null;
    cerrarAcceso(false);
    ocultarBienvenida();
    mostrarVista("cuenta", { desplazar: false });
    $("cuentaAjustes").open = true;
    const aviso = $("cuentaCambioObligatorio");
    aviso.scrollIntoView({ behavior: comportamientoDesplazamiento(), block: "center" });
    if (enfocar) $("cuentaContrasenaActual").focus({ preventScroll: true });
  }

  function manejarFalloCuenta(fallo) {
    if (logica.esCuentaBloqueada(fallo)) {
      limpiarSesion();
      $("cuentaContrasena").value = "";
      $("cuentaContrasenaActual").value = "";
      $("cuentaContrasenaNueva").value = "";
      $("cuentaContrasenaBorrar").value = "";
      pintarTodo();
      ultimoEnfoqueAcceso = null;
      cerrarAcceso(false);
      mostrarVista("inicio", { desplazar: false });
      mostrarBienvenida();
      mensaje(logica.MENSAJE_CUENTA_BLOQUEADA +
        " Tu biblioteca sigue en este navegador.", "error", "bienvenida");
      return true;
    }
    if (logica.requiereCambioContrasena(fallo) && haySesion()) {
      perfil.debeCambiarContrasena = true;
      guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      mostrarCambioObligatorio();
      mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
      return true;
    }
    if (!fallo || fallo.codigo !== 401) return false;
    limpiarSesion();
    pintarTodo();
    ultimoEnfoqueAcceso = null;
    cerrarAcceso(false);
    mostrarVista("inicio", { desplazar: false });
    mostrarBienvenida();
    mensaje("Tu sesión ha caducado. Inicia sesión de nuevo o entra como invitado; " +
      "tu biblioteca sigue en este navegador.", "error", "bienvenida");
    return true;
  }

  function ocupados(valor, elementoCargando = null) {
    document.querySelectorAll("[data-cuenta-ocupable]").forEach(boton => {
      boton.disabled = valor;
      if (!valor) boton.classList.remove("cargando");
    });
    if (valor && elementoCargando) elementoCargando.classList.add("cargando");
    if (!valor) aplicarRestriccionesCambioObligatorio();
    $("accesoDialogo").setAttribute("aria-busy", String(Boolean(valor && accediendo)));
  }

  function bloquearAcceso(valor) {
    document.querySelectorAll(
      "#accesoDialogo input, #accesoDialogo .acceso-pestana, #accesoCerrar, #recuperacionAbrir"
    ).forEach(elemento => { elemento.disabled = valor; });
    $("cuentaFormulario").setAttribute("aria-busy", String(valor));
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
      marcarSinConexion();
      const falloRed = new Error(
        "No se ha podido conectar con tu cuenta. La radio sigue funcionando.");
      falloRed.sinConexion = true;
      throw falloRed;
    }
    registrarRespuestaRed();
    let datos = {};
    try {
      datos = await respuesta.json();
    } catch {}
    if (!respuesta.ok) {
      const fallo = new Error(datos.error || "La cuenta no ha podido completar la operación.");
      fallo.codigo = respuesta.status;
      fallo.codigoApi = String(datos.codigo || "");
      throw fallo;
    }
    return datos;
  }

  function correoSesion() {
    return String(perfil?.correo || "").trim().toLowerCase();
  }

  function leerColaSincronizacion() {
    const cola = leerJson(localStorage, CLAVE_COLA_SINCRONIZACION, null);
    return logica.colaVigente(cola, correoSesion()) ? cola : null;
  }

  function leerColaFoto() {
    const cola = leerJson(localStorage, CLAVE_COLA_FOTO, null);
    return logica.colaVigente(cola, correoSesion()) ? cola : null;
  }

  function hayCambiosPendientes() {
    return Boolean(leerColaSincronizacion() || leerColaFoto());
  }

  function encolarSincronizacion() {
    if (!haySesion()) return;
    const cola = logica.crearColaPendiente(
      leerJson(localStorage, CLAVE_COLA_SINCRONIZACION, null), correoSesion(), Date.now());
    guardarJson(localStorage, CLAVE_COLA_SINCRONIZACION, cola);
    pintarConexion();
  }

  function limpiarColaSincronizacion() {
    try {
      localStorage.removeItem(CLAVE_COLA_SINCRONIZACION);
    } catch {}
  }

  function pintarConexion() {
    const aviso = $("avisoConexion");
    if (!aviso) return;
    const textoAviso = logica.textoConexion(
      estadoConexion, haySesion(), hayCambiosPendientes());
    aviso.textContent = textoAviso;
    aviso.classList.toggle("hidden", !textoAviso);
    aviso.dataset.estado = estadoConexion;
    const insignia = $("cuentaUltimaSincronizacion");
    if (insignia && haySesion() && !debeCambiarContrasena()) {
      if (estadoConexion === "sinConexion") {
        insignia.textContent = hayCambiosPendientes()
          ? "Sin conexión · cambios guardados" : "Sin conexión";
      } else if (estadoConexion === "reconectando" || sincronizando) {
        insignia.textContent = "Reconectando y sincronizando…";
      }
    }
  }

  function marcarSinConexion() {
    if (estadoConexion !== "sinConexion") {
      estadoConexion = "sinConexion";
    }
    pintarConexion();
  }

  function registrarRespuestaRed() {
    if (estadoConexion === "sinConexion" || estadoConexion === "reconectando") {
      estadoConexion = hayCambiosPendientes() ? "reconectando" : "enLinea";
      pintarConexion();
    }
  }

  function marcarSincronizado() {
    const veniaSinConexion = estadoConexion === "sinConexion" ||
      estadoConexion === "reconectando" || intentosReconexion > 0;
    intentosReconexion = 0;
    clearTimeout(temporizadorReconexion);
    if (!veniaSinConexion) {
      estadoConexion = "enLinea";
      pintarConexion();
      return;
    }
    estadoConexion = "sincronizado";
    pintarConexion();
    clearTimeout(temporizadorConexion);
    temporizadorConexion = setTimeout(() => {
      if (estadoConexion === "sincronizado") {
        estadoConexion = "enLinea";
        pintarConexion();
      }
    }, 4500);
  }

  function programarReintentoConexion() {
    clearTimeout(temporizadorReconexion);
    if (!haySesion() || sincronizacionEnEspera || debeCambiarContrasena() ||
        !hayCambiosPendientes()) return;
    const ahorroDatos = Boolean(navigator.connection && navigator.connection.saveData);
    const espera = logica.esperaReconexionMs(intentosReconexion, ahorroDatos) +
      Math.floor(Math.random() * 1000);
    intentosReconexion++;
    temporizadorReconexion = setTimeout(() => {
      if (document.visibilityState === "hidden") return;
      if (navigator.onLine === false) {
        marcarSinConexion();
        programarReintentoConexion();
        return;
      }
      estadoConexion = "reconectando";
      pintarConexion();
      procesarPendientesConexion();
    }, espera);
  }

  async function procesarPendientesConexion() {
    if (!haySesion() || sincronizacionEnEspera || debeCambiarContrasena()) return false;
    const fotoHecha = await procesarColaFoto();
    if (leerColaSincronizacion()) {
      const sincronizado = await sincronizar("fusionar", false);
      if (!sincronizado && hayCambiosPendientes()) programarReintentoConexion();
      return sincronizado;
    }
    if (fotoHecha && !hayCambiosPendientes()) marcarSincronizado();
    return fotoHecha;
  }

  function aplicarColaFotoAlPerfil() {
    const cola = leerColaFoto();
    if (!cola || !perfil) return;
    perfil.foto = cola.foto || null;
    perfil.tieneFoto = Boolean(cola.foto);
  }

  function guardarSesion(datos) {
    const token = datos.sesion?.token || datos.token || "";
    if (!token || !datos.usuario) throw new Error("El servidor no ha devuelto una sesión válida.");
    perfil = datos.usuario;
    aplicarColaFotoAlPerfil();
    try {
      sessionStorage.setItem(CLAVE_TOKEN, token);
      sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfil));
      localStorage.removeItem(CLAVE_INVITADO);
    } catch {}
  }

  function limpiarSesion() {
    perfil = null;
    sincronizacionEnEspera = false;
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

  async function sincronizar(modo = "fusionar", avisar = true, elementoCargando = null) {
    if (!haySesion() || sincronizando) return false;
    if (debeCambiarContrasena()) {
      if (avisar) {
        mostrarCambioObligatorio();
        mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
      }
      return false;
    }
    if (sincronizacionEnEspera && modo === "fusionar") return false;
    if (navigator.onLine === false) {
      if (modo === "fusionar") encolarSincronizacion();
      marcarSinConexion();
      if (avisar) {
        mensaje("Sin conexión. Tus cambios quedan guardados en este navegador " +
          "y se sincronizarán solos al volver la conexión.", "", "cuenta");
      }
      programarReintentoConexion();
      return false;
    }
    sincronizando = true;
    pintarConexion();
    ocupados(Boolean(avisar || elementoCargando), elementoCargando);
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
      const previo = estado;
      estado = logica.fusionarEstados(datos, cambios);
      guardarBiblioteca();
      marcarPropietario();
      aplicarAjustesRemotos();
      sincronizacionEnEspera = false;
      if (!necesitaResincronizar) limpiarColaSincronizacion();
      try {
        localStorage.setItem(CLAVE_ULTIMA_SINCRONIZACION, String(Date.now()));
      } catch {}
      pintarTodo();
      if (modo !== "soloCuenta") detectarAvisoFavorito(previo, estado);
      if (!hayCambiosPendientes()) marcarSincronizado();
      else pintarConexion();
      if (avisar) mensaje("Biblioteca sincronizada con tu cuenta.", "bien");
      return true;
    } catch (fallo) {
      if (fallo && fallo.sinConexion) {
        if (modo === "fusionar") encolarSincronizacion();
        marcarSinConexion();
        programarReintentoConexion();
        if (avisar) {
          mensaje("Sin conexión. Tus cambios quedan guardados en este navegador " +
            "y se sincronizarán solos al volver la conexión.", "", "cuenta");
        }
      } else if (manejarFalloCuenta(fallo)) {
      } else if (avisar) {
        mensaje(fallo.message, "error");
      }
      return false;
    } finally {
      sincronizando = false;
      ocupados(false);
      pintarConexion();
      if (necesitaResincronizar) programarSincronizacion();
    }
  }

  function programarSincronizacion() {
    if (!haySesion() || sincronizacionEnEspera || debeCambiarContrasena()) return;
    encolarSincronizacion();
    if (navigator.onLine === false || estadoConexion === "sinConexion") {
      marcarSinConexion();
      programarReintentoConexion();
      return;
    }
    clearTimeout(temporizadorSincronizacion);
    temporizadorSincronizacion = setTimeout(() => sincronizar("fusionar", false), 900);
  }

  function pintarAvatar(elemento, foto, inicial) {
    const fotoValida = logica.fotoSegura(foto);
    elemento.replaceChildren();
    if (!fotoValida) {
      elemento.textContent = inicial;
      return;
    }
    const imagen = document.createElement("img");
    imagen.src = fotoValida;
    imagen.alt = "";
    imagen.decoding = "async";
    elemento.append(imagen);
  }

  function fotoInvitado() {
    try {
      return logica.fotoSegura(localStorage.getItem(CLAVE_FOTO_INVITADO) || "");
    } catch {
      return "";
    }
  }

  async function procesarColaFoto() {
    const cola = leerColaFoto();
    if (!cola || procesandoColaFoto || !haySesion()) return false;
    if (navigator.onLine === false) {
      marcarSinConexion();
      programarReintentoConexion();
      return false;
    }
    procesandoColaFoto = true;
    try {
      const datos = cola.foto
        ? await peticion("/perfil/foto", {
            metodo: "PUT", autenticada: true, cuerpo: { foto: cola.foto }
          })
        : await peticion("/perfil/foto", { metodo: "DELETE", autenticada: true });
      try {
        localStorage.removeItem(CLAVE_COLA_FOTO);
      } catch {}
      if (datos.usuario) {
        perfil = datos.usuario;
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      }
      rankingCargadoEn = 0;
      pintarCuenta();
      return true;
    } catch (fallo) {
      if (fallo && fallo.sinConexion) {
        marcarSinConexion();
        programarReintentoConexion();
        return false;
      }
      try {
        localStorage.removeItem(CLAVE_COLA_FOTO);
      } catch {}
      if (!manejarFalloCuenta(fallo)) {
        mensaje(fallo.message || "No se ha podido guardar la foto.", "error", "cuenta");
        try {
          const datos = await peticion("/perfil", { autenticada: true });
          if (datos.usuario) {
            perfil = datos.usuario;
            guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
          }
        } catch {}
        pintarCuenta();
      }
      return false;
    } finally {
      procesandoColaFoto = false;
    }
  }

  async function aplicarFotoCuenta(foto) {
    if (!haySesion()) return;
    if (debeCambiarContrasena()) {
      mostrarCambioObligatorio();
      mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
      return;
    }
    perfil.foto = foto || null;
    perfil.tieneFoto = Boolean(foto);
    guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
    guardarJson(localStorage, CLAVE_COLA_FOTO, {
      propietario: correoSesion(), foto: foto || null, desde: Date.now()
    });
    pintarCuenta();
    const hecha = await procesarColaFoto();
    if (hecha) {
      mensaje(foto ? "Foto de perfil guardada." : "Foto de perfil quitada. " +
        "Vuelves a aparecer con tu inicial.", "bien", "cuenta");
      if (!hayCambiosPendientes()) marcarSincronizado();
    } else if (leerColaFoto()) {
      mensaje(foto
        ? "Foto guardada en este navegador. Se subirá a tu cuenta cuando vuelva la conexión."
        : "Foto quitada en este navegador. Se quitará de tu cuenta cuando vuelva la conexión.",
        "", "cuenta");
    }
  }

  function aplicarFotoInvitado(foto) {
    try {
      if (foto) localStorage.setItem(CLAVE_FOTO_INVITADO, foto);
      else localStorage.removeItem(CLAVE_FOTO_INVITADO);
    } catch {}
    pintarCuenta();
    mensaje(foto
      ? "Foto guardada solo en este navegador, como invitado."
      : "Foto de invitado quitada.", "bien", "cuenta");
  }

  let destinoFoto = "cuenta";
  let imagenRecorte = null;
  let urlRecorte = "";
  let zoomRecorte = 1;
  let desplazamientoRecorte = { x: 0, y: 0 };
  let arrastreRecorte = null;

  function medidasRecorte() {
    const anchoOriginal = imagenRecorte.naturalWidth || imagenRecorte.width;
    const altoOriginal = imagenRecorte.naturalHeight || imagenRecorte.height;
    const escala = Math.max(256 / anchoOriginal, 256 / altoOriginal) * zoomRecorte;
    return {
      anchoOriginal, altoOriginal,
      ancho: anchoOriginal * escala, alto: altoOriginal * escala
    };
  }

  function dibujarRecorte() {
    if (!imagenRecorte) return;
    const lienzo = $("fotoLienzo");
    const medidas = medidasRecorte();
    desplazamientoRecorte.x = Math.min(0,
      Math.max(256 - medidas.ancho, desplazamientoRecorte.x));
    desplazamientoRecorte.y = Math.min(0,
      Math.max(256 - medidas.alto, desplazamientoRecorte.y));
    const contexto = lienzo.getContext("2d");
    contexto.clearRect(0, 0, 256, 256);
    contexto.imageSmoothingEnabled = true;
    contexto.imageSmoothingQuality = "high";
    contexto.drawImage(imagenRecorte, desplazamientoRecorte.x,
      desplazamientoRecorte.y, medidas.ancho, medidas.alto);
  }

  function cerrarRecorte() {
    const dialogo = $("fotoDialogo");
    if (dialogo.open) {
      if (typeof dialogo.close === "function") dialogo.close();
      else dialogo.removeAttribute("open");
    }
    if (urlRecorte) URL.revokeObjectURL(urlRecorte);
    urlRecorte = "";
    imagenRecorte = null;
    arrastreRecorte = null;
  }

  async function abrirRecorte(archivo, destino) {
    if (!archivo) return;
    if (!String(archivo.type || "").startsWith("image/")) {
      mensaje("Elige un archivo de imagen para tu foto de perfil.", "error", "cuenta");
      return;
    }
    if (archivo.size > 15 * 1024 * 1024) {
      mensaje("Esa imagen es demasiado grande. Elige una de menos de 15 MB.",
        "error", "cuenta");
      return;
    }
    destinoFoto = destino;
    cerrarRecorte();
    urlRecorte = URL.createObjectURL(archivo);
    const imagen = new Image();
    try {
      await new Promise((resolver, rechazar) => {
        imagen.onload = resolver;
        imagen.onerror = rechazar;
        imagen.src = urlRecorte;
      });
    } catch {
      cerrarRecorte();
      mensaje("No hemos podido leer esa imagen en este navegador. Prueba con una foto JPG o PNG.",
        "error", "cuenta");
      return;
    }
    imagenRecorte = imagen;
    zoomRecorte = 1;
    $("fotoZoom").value = "100";
    const medidas = medidasRecorte();
    desplazamientoRecorte = {
      x: (256 - medidas.ancho) / 2, y: (256 - medidas.alto) / 2
    };
    dibujarRecorte();
    const dialogo = $("fotoDialogo");
    if (typeof dialogo.showModal === "function") dialogo.showModal();
    else dialogo.setAttribute("open", "");
    $("fotoZoom").focus({ preventScroll: true });
  }

  function lienzoABlob(lienzo, calidad) {
    return new Promise(resolver => lienzo.toBlob(resolver, "image/jpeg", calidad));
  }

  async function confirmarRecorte() {
    if (!imagenRecorte) return;
    const boton = $("fotoConfirmar");
    boton.disabled = true;
    try {
      dibujarRecorte();
      let blob = null;
      for (const calidad of [0.86, 0.76, 0.66, 0.54, 0.42]) {
        blob = await lienzoABlob($("fotoLienzo"), calidad);
        if (blob && blob.size <= 60 * 1024) break;
      }
      if (!blob) throw new Error("sin blob");
      const foto = await new Promise((resolver, rechazar) => {
        const lector = new FileReader();
        lector.onload = () => resolver(String(lector.result || ""));
        lector.onerror = rechazar;
        lector.readAsDataURL(blob);
      });
      if (!logica.fotoSegura(foto)) throw new Error("foto no válida");
      const destino = destinoFoto;
      cerrarRecorte();
      if (destino === "invitado") aplicarFotoInvitado(foto);
      else await aplicarFotoCuenta(foto);
    } catch {
      mensaje("No se ha podido preparar la foto. Prueba con otra imagen.",
        "error", "cuenta");
    } finally {
      boton.disabled = false;
    }
  }

  function pintarFortaleza() {
    const fortaleza = logica.fortalezaContrasena($("cuentaContrasena").value);
    const medidor = $("cuentaFortalezaMedidor");
    medidor.dataset.nivel = String(fortaleza.nivel);
    medidor.setAttribute("aria-valuenow", String(fortaleza.nivel));
    medidor.setAttribute("aria-valuetext", fortaleza.texto);
    $("cuentaFortalezaRelleno").style.width = (fortaleza.nivel * 25) + "%";
    $("cuentaFortalezaTexto").textContent = fortaleza.texto;
  }

  function pintarModoAcceso() {
    const crear = modoAcceso === "crear";
    const cambiarCuenta = origenAcceso === "cambiar" && haySesion();
    $("cuentaIniciar").setAttribute("aria-selected", String(!crear));
    $("cuentaCrear").setAttribute("aria-selected", String(crear));
    $("cuentaIniciar").tabIndex = crear ? -1 : 0;
    $("cuentaCrear").tabIndex = crear ? 0 : -1;
    $("cuentaNombreCampo").hidden = !crear;
    $("cuentaNombre").disabled = !crear || accediendo;
    $("cuentaContrasena").autocomplete = crear ? "new-password" : "current-password";
    $("cuentaContrasenaAyuda").textContent = crear
      ? "Elige una contraseña de al menos 10 caracteres."
      : "Tu contraseña de KEBRAO.";
    $("cuentaFortaleza").hidden = !crear;
    $("recuperacionAbrir").classList.toggle("hidden", crear);
    if (crear) {
      $("recuperacionPanel").classList.add("hidden");
      $("recuperacionAbrir").setAttribute("aria-expanded", "false");
    }
    $("accesoTitulo").textContent = cambiarCuenta
      ? (crear ? "Crea otra cuenta" : "Cambiar de cuenta")
      : crear ? "Crea tu cuenta" : "Bienvenido de nuevo";
    $("accesoTexto").textContent = cambiarCuenta
      ? "Entra con otra cuenta. Si cancelas, seguirás con la cuenta actual."
      : crear
        ? "Guarda tu Historial, tus Me gusta y tus estadísticas en web y app."
        : "Inicia sesión para llevar tu biblioteca contigo.";
    if (!accediendo) {
      $("cuentaEnviarTexto").textContent = crear ? "Crear cuenta" : "Iniciar sesión";
    }
    const botonInvitado = $("cuentaInvitadoBoton");
    botonInvitado.lastChild.textContent = haySesion() ? "Seguir con mi cuenta" : "Entrar como invitado";
    pintarFortaleza();
  }

  function cambiarModoAcceso(modo, enfocarPestana = false) {
    modoAcceso = modo === "crear" ? "crear" : "iniciar";
    accesoIntentado = false;
    marcarErrorCampo("cuentaCorreo", "cuentaCorreoError", "");
    marcarErrorCampo("cuentaContrasena", "cuentaContrasenaError", "");
    marcarErrorCampo("cuentaNombre", "cuentaNombreError", "");
    mensaje("", "", "acceso");
    pintarModoAcceso();
    if (enfocarPestana) $(modoAcceso === "crear" ? "cuentaCrear" : "cuentaIniciar").focus();
  }

  function abrirAcceso(modo, origen, elementoOrigen = null) {
    origenAcceso = origen || (bienvenidaVisible ? "bienvenida" : "cuenta");
    ultimoEnfoqueAcceso = elementoOrigen || document.activeElement;
    cambiarModoAcceso(modo);
    const dialogo = $("accesoDialogo");
    if (!dialogo.open) {
      if (typeof dialogo.showModal === "function") dialogo.showModal();
      else dialogo.setAttribute("open", "");
    }
    const destino = $("cuentaCorreo").value.trim() ? $("cuentaContrasena") : $("cuentaCorreo");
    destino.focus({ preventScroll: true });
  }

  function cerrarAcceso(restaurarEnfoque = true) {
    const dialogo = $("accesoDialogo");
    if (dialogo.open) {
      if (typeof dialogo.close === "function") dialogo.close();
      else dialogo.removeAttribute("open");
    }
    if (restaurarEnfoque && ultimoEnfoqueAcceso && document.contains(ultimoEnfoqueAcceso) &&
        typeof ultimoEnfoqueAcceso.focus === "function") {
      ultimoEnfoqueAcceso.focus({ preventScroll: true });
    }
    ultimoEnfoqueAcceso = null;
  }

  function validarCampoAcceso(campo) {
    if (campo === "correo") {
      return marcarErrorCampo("cuentaCorreo", "cuentaCorreoError",
        logica.errorCorreo($("cuentaCorreo").value));
    }
    if (campo === "nombre") {
      return marcarErrorCampo("cuentaNombre", "cuentaNombreError",
        modoAcceso === "crear" ? logica.errorNombre($("cuentaNombre").value) : "");
    }
    return marcarErrorCampo("cuentaContrasena", "cuentaContrasenaError",
      logica.errorContrasena($("cuentaContrasena").value, modoAcceso === "crear"));
  }

  function validarFormularioAcceso() {
    const invalidos = [
      validarCampoAcceso("nombre"),
      validarCampoAcceso("correo"),
      validarCampoAcceso("contrasena")
    ].filter(Boolean);
    return invalidos[0] || null;
  }

  async function trasAcceso(cuentaNueva) {
    pintarTodo();
    if (debeCambiarContrasena()) return "debeCambiar";
    const propietario = propietarioLocal();
    const correo = String(perfil.correo || "").toLowerCase();
    if (hayBibliotecaLocal() && propietario !== correo) {
      sincronizacionEnEspera = true;
      $("cuentaEleccion").classList.remove("hidden");
      $("cuentaEleccionTexto").textContent = cuentaNueva
        ? "Tu cuenta está creada. En este navegador ya hay una biblioteca local. ¿La pasamos a tu cuenta o empiezas solo con la cuenta?"
        : "Sesión iniciada. En este navegador hay una biblioteca local que no consta como de esta cuenta. ¿La pasamos a tu cuenta o cargas solo la cuenta?";
      return "eleccion";
    }
    $("cuentaEleccion").classList.add("hidden");
    await procesarColaFoto();
    const sincronizado = await sincronizar("fusionar", false);
    return sincronizado ? "bien" : "sinSincronizar";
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
    modoAcceso = crear ? "crear" : "iniciar";
    pintarModoAcceso();
    accesoIntentado = true;
    const invalido = validarFormularioAcceso();
    if (invalido) {
      mensaje("Revisa los campos marcados y vuelve a intentarlo.", "error", "acceso");
      invalido.focus();
      return;
    }
    const correo = $("cuentaCorreo").value.trim();
    const contrasena = $("cuentaContrasena").value;
    const nombre = crear ? $("cuentaNombre").value.trim() : "";
    bloquearAcceso(true);
    ocupados(true, $("cuentaEnviar"));
    $("cuentaEnviarTexto").textContent = crear ? "Creando tu cuenta…" : "Iniciando sesión…";
    mensaje(crear ? "Creando tu cuenta…" : "Iniciando sesión…", "", "acceso");
    try {
      const datos = await peticion(crear ? "/registro" : "/acceso", {
        metodo: "POST",
        cuerpo: { correo, contrasena, nombre, dispositivo: "Web" }
      });
      guardarSesion(datos);
      $("cuentaContrasena").value = "";
      accesoIntentado = false;
      if (logica.estadoCuenta(perfil) === "bloqueada") {
        limpiarSesion();
        pintarTodo();
        mensaje(logica.MENSAJE_CUENTA_BLOQUEADA, "error", "acceso");
        $("cuentaEnviar").focus();
        return;
      }
      if (debeCambiarContrasena()) {
        mostrarCambioObligatorio();
        mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
        return;
      }
      const resultado = await trasAcceso(crear);
      if (!haySesion()) return;
      ultimoEnfoqueAcceso = null;
      cerrarAcceso(false);
      ocultarBienvenida();
      pintarTodo();
      const textoBien = crear ? "Cuenta creada. Ya estás dentro." : "Sesión iniciada. Ya estás dentro.";
      if (resultado === "eleccion") {
        mensaje(textoBien + " Decide qué hacemos con la biblioteca de este navegador.", "bien", "cuenta");
        mostrarVista("cuenta", { desplazar: false });
        $("cuentaPasarLocal").focus({ preventScroll: true });
      } else if (resultado === "sinSincronizar") {
        mensaje(textoBien + " La sincronización no ha podido completarse todavía; " +
          "puedes reintentarla desde Cuenta.", "error", "cuenta");
        if (origenAcceso === "bienvenida") {
          mostrarVista("inicio");
          $("play").focus({ preventScroll: true });
        } else {
          mostrarVista("cuenta", { desplazar: false });
          $("cuentaSincronizar").focus({ preventScroll: true });
        }
      } else if (origenAcceso === "bienvenida") {
        mensaje(textoBien, "bien", "cuenta");
        mostrarVista("inicio");
        $("play").focus({ preventScroll: true });
      } else {
        mensaje(textoBien, "bien", "cuenta");
        mostrarVista("cuenta", { desplazar: false });
        $("cuentaSincronizar").focus({ preventScroll: true });
      }
    } catch (fallo) {
      bloquearAcceso(false);
      ocupados(false);
      pintarModoAcceso();
      const textoError = logica.mensajeErrorAcceso(
        crear, fallo.codigo, fallo.message, fallo.codigoApi);
      mensaje(textoError, "error", "acceso");
      if (logica.esCuentaBloqueada(fallo)) {
        $("cuentaContrasena").value = "";
        $("cuentaEnviar").focus();
      } else if (fallo.codigo === 401 || fallo.codigo === 409) {
        $("cuentaCorreo").setAttribute("aria-invalid", "true");
        marcarErrorCampo("cuentaContrasena", "cuentaContrasenaError", textoError);
        $("cuentaContrasena").focus();
        $("cuentaContrasena").select();
      } else {
        $("cuentaEnviar").focus();
      }
    } finally {
      accediendo = false;
      bloquearAcceso(false);
      ocupados(false);
      pintarModoAcceso();
      pintarCuenta();
    }
  }


  function entrarComoInvitado(origen = "acceso") {
    if (haySesion()) {
      cerrarAcceso();
      return;
    }
    try {
      localStorage.setItem(CLAVE_INVITADO, "1");
    } catch {}
    pintarTodo();
    mensaje("Estás como invitado. Tu biblioteca quedará solo en este navegador.", "bien", "cuenta");
    if (origen === "bienvenida" || origen === "acceso") {
      entrarAplicacion();
    } else {
      mostrarVista("cuenta", { desplazar: false });
      $("cuentaInvitadoAcceder").focus({ preventScroll: true });
    }
  }


  async function cerrarSesion() {
    ocupados(true, $("cuentaSalir"));
    try {
      if (tokenActual()) await peticion("/salir", { metodo: "POST", autenticada: true, cuerpo: {} });
    } catch {}
    limpiarSesion();
    $("cuentaContrasena").value = "";
    $("cuentaContrasenaActual").value = "";
    $("cuentaContrasenaNueva").value = "";
    $("cuentaContrasenaBorrar").value = "";
    ocupados(false);
    pintarTodo();
    mostrarVista("inicio", { desplazar: false });
    mostrarBienvenida();
    mensaje("Sesión cerrada. Tu biblioteca sigue guardada en este navegador.", "bien", "bienvenida");
  }


  function validarCambioContrasena() {
    const actual = $("cuentaContrasenaActual").value;
    const nueva = $("cuentaContrasenaNueva").value;
    const invalidos = [
      marcarErrorCampo("cuentaContrasenaActual", "cuentaContrasenaActualError",
        actual ? "" : "Escribe tu contraseña actual."),
      marcarErrorCampo("cuentaContrasenaNueva", "cuentaContrasenaNuevaError",
        !nueva ? "Escribe la contraseña nueva."
          : logica.errorContrasena(nueva, true)
            || (nueva === actual ? "La contraseña nueva debe ser distinta de la actual." : ""))
    ].filter(Boolean);
    return invalidos[0] || null;
  }

  async function cambiarContrasena() {
    const invalido = validarCambioContrasena();
    if (invalido) {
      mensaje("Revisa los campos marcados y vuelve a intentarlo.", "error", "cuenta");
      invalido.focus();
      return;
    }
    const actual = $("cuentaContrasenaActual").value;
    const nueva = $("cuentaContrasenaNueva").value;
    const eraObligatorio = debeCambiarContrasena();
    ocupados(true, $("cuentaCambiarContrasena"));
    mensaje("Cambiando tu contraseña…", "", "cuenta");
    try {
      const datos = await peticion("/cambiar-contrasena", {
        metodo: "POST", autenticada: true, cuerpo: { actual, nueva }
      });
      $("cuentaContrasenaActual").value = "";
      $("cuentaContrasenaNueva").value = "";
      const tokenNuevo = datos.sesion?.token || datos.token || "";
      if (tokenNuevo) {
        try { sessionStorage.setItem(CLAVE_TOKEN, tokenNuevo); } catch {}
      }
      if (datos.usuario && typeof datos.usuario === "object") {
        perfil = datos.usuario;
      }
      if (perfil) {
        perfil.debeCambiarContrasena = false;
        perfil.bloqueado = false;
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      }
      pintarTodo();
      if (eraObligatorio) {
        const resultado = await trasAcceso(false);
        if (!haySesion()) return;
        if (resultado === "eleccion") {
          mensaje("Contraseña cambiada. Decide qué hacemos con la biblioteca de este navegador.",
            "bien", "cuenta");
          mostrarVista("cuenta", { desplazar: false });
          $("cuentaPasarLocal").focus({ preventScroll: true });
        } else if (resultado === "sinSincronizar") {
          mensaje("Contraseña cambiada. La sincronización no ha podido completarse todavía; " +
            "puedes reintentarla desde Cuenta.", "error", "cuenta");
          mostrarVista("cuenta", { desplazar: false });
          $("cuentaSincronizar").focus({ preventScroll: true });
        } else {
          mensaje("Contraseña cambiada. Tu cuenta ya está sincronizada.", "bien", "cuenta");
          mostrarVista("cuenta", { desplazar: false });
          $("cuentaSincronizar").focus({ preventScroll: true });
        }
      } else {
        mensaje("Contraseña cambiada. Las demás sesiones se han cerrado.", "bien", "cuenta");
        $("cuentaCambiarContrasena").focus({ preventScroll: true });
      }
    } catch (fallo) {
      if (!manejarFalloCuenta(fallo)) {
        mensaje(fallo.codigo === 401
          ? "La contraseña actual no es correcta. Revisa los datos e inténtalo de nuevo."
          : fallo.message, "error", "cuenta");
        if (fallo.codigo === 401) {
          marcarErrorCampo("cuentaContrasenaActual", "cuentaContrasenaActualError",
            "La contraseña actual no es correcta.");
          $("cuentaContrasenaActual").focus({ preventScroll: true });
        } else if (haySesion()) {
          $("cuentaCambiarContrasena").focus({ preventScroll: true });
        }
      }
    } finally {
      ocupados(false);
    }
  }


  function validarBorrarCuenta() {
    return marcarErrorCampo("cuentaContrasenaBorrar", "cuentaContrasenaBorrarError",
      $("cuentaContrasenaBorrar").value ? "" : "Escribe tu contraseña para confirmar el borrado.");
  }

  async function borrarCuenta() {
    const invalido = validarBorrarCuenta();
    if (invalido) {
      mensaje("Revisa el campo marcado y vuelve a intentarlo.", "error", "cuenta");
      invalido.focus();
      return;
    }
    const contrasena = $("cuentaContrasenaBorrar").value;
    if (!confirm("Se borrará tu cuenta y los datos sincronizados en el servidor. La biblioteca de este navegador se conservará. Esto no se puede deshacer.")) return;
    ocupados(true, $("cuentaBorrar"));
    mensaje("Borrando tu cuenta…", "", "cuenta");
    try {
      await peticion("/cuenta", {
        metodo: "DELETE", autenticada: true, cuerpo: { contrasena }
      });
      $("cuentaContrasenaBorrar").value = "";
      limpiarSesion();
      try {
        localStorage.setItem(CLAVE_INVITADO, "1");
        localStorage.removeItem(CLAVE_PROPIETARIO);
        localStorage.removeItem(CLAVE_COLA_SINCRONIZACION);
        localStorage.removeItem(CLAVE_COLA_FOTO);
      } catch {}
      pintarTodo();
      mensaje("Cuenta borrada. Sigues como invitado y tu biblioteca continúa en este navegador.", "bien", "cuenta");
      mostrarVista("cuenta", { desplazar: false });
      $("cuentaInvitadoAcceder").focus({ preventScroll: true });
    } catch (fallo) {
      if (!manejarFalloCuenta(fallo)) {
        mensaje(fallo.codigo === 401
          ? "La contraseña no es correcta. Revisa los datos e inténtalo de nuevo."
          : fallo.message, "error", "cuenta");
        if (fallo.codigo === 401) {
          marcarErrorCampo("cuentaContrasenaBorrar", "cuentaContrasenaBorrarError",
            "La contraseña no es correcta.");
        }
      }
    } finally {
      ocupados(false);
      if (haySesion()) $("cuentaBorrar").focus({ preventScroll: true });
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

  function validarPedirRecuperacion() {
    return marcarErrorCampo("recuperacionCorreo", "recuperacionCorreoError",
      logica.errorCorreo($("recuperacionCorreo").value));
  }

  async function pedirRecuperacion() {
    const invalido = validarPedirRecuperacion();
    if (invalido) {
      mensaje("Revisa el correo y vuelve a intentarlo.", "error", "acceso");
      invalido.focus();
      return;
    }
    const correo = $("recuperacionCorreo").value.trim();
    ocupados(true, $("recuperacionPedir"));
    $("recuperacionCorreo").disabled = true;
    mensaje("Pidiendo el enlace de recuperación…", "", "acceso");
    try {
      const datos = await peticion("/recuperacion", { metodo: "POST", cuerpo: { correo } });
      correoRecuperacionActivado = datos.envioActivado === true;
      pintarEstadoEnvioRecuperacion();
      if (correoRecuperacionActivado) {
        mensaje("Si ese correo tiene una cuenta, el enlace de recuperación llegará a esa dirección. " +
          "Caduca en 30 minutos.", "bien", "acceso");
      } else {
        mensaje("Petición registrada, pero el envío por correo aún no está activado, así que todavía " +
          "no podemos mandarte el enlace. No se ha enviado ningún correo.", "error", "acceso");
      }
    } catch (fallo) {
      mensaje(fallo.codigo === 429
        ? "Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo."
        : "No hemos podido pedir el enlace ahora mismo. Inténtalo de nuevo en unos minutos.",
        "error", "acceso");
    } finally {
      $("recuperacionCorreo").disabled = false;
      ocupados(false);
      if ($("accesoDialogo").open) $("recuperacionPedir").focus({ preventScroll: true });
    }
  }


  function validarConfirmarRecuperacion() {
    const nueva = $("recuperacionContrasenaNueva").value;
    const repetida = $("recuperacionContrasenaRepetida").value;
    const invalidos = [
      marcarErrorCampo("recuperacionContrasenaNueva", "recuperacionContrasenaNuevaError",
        !nueva ? "Escribe la contraseña nueva." : logica.errorContrasena(nueva, true)),
      marcarErrorCampo("recuperacionContrasenaRepetida", "recuperacionContrasenaRepetidaError",
        !repetida ? "Repite la contraseña nueva."
          : nueva !== repetida ? "Las dos contraseñas no coinciden. Revísalas y vuelve a intentarlo." : "")
    ].filter(Boolean);
    return invalidos[0] || null;
  }

  async function confirmarRecuperacion() {
    if (!tokenRecuperacion) {
      mensaje("Este enlace de recuperación ya no está disponible. Pide uno nuevo.", "error", "cuenta");
      return;
    }
    const invalido = validarConfirmarRecuperacion();
    if (invalido) {
      mensaje("Revisa los campos marcados y vuelve a intentarlo.", "error", "cuenta");
      invalido.focus();
      return;
    }
    const nueva = $("recuperacionContrasenaNueva").value;
    ocupados(true, $("recuperacionConfirmar"));
    mensaje("Guardando tu contraseña nueva…", "", "cuenta");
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
      mostrarVista("inicio", { desplazar: false });
      mostrarBienvenida(false);
      abrirAcceso("iniciar", "bienvenida");
      mensaje("Contraseña cambiada. Inicia sesión con la nueva; las sesiones anteriores se han cerrado.",
        "bien", "acceso");
    } catch (fallo) {
      mensaje(fallo.codigo === 429
        ? "Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo."
        : "No hemos podido guardar la contraseña con este enlace. Puede haber caducado; pide uno nuevo.",
        "error", "cuenta");
    } finally {
      ocupados(false);
      if (tokenRecuperacion) $("recuperacionConfirmar").focus({ preventScroll: true });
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
    ocultarBienvenida();
    $("recuperacionConfirmarPanel").classList.remove("hidden");
    mostrarVista("cuenta", { desplazar: false });
    $("recuperacionContrasenaNueva").focus({ preventScroll: true });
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

  function pintarPreferencias() {
    const ajustes = ajustesWebActuales();
    const nombresModo = { natural: "Natural", clarity: "Nitidez", bass: "Graves", voice: "Voz" };
    const volumen = Math.max(0, Math.min(100,
      Math.round(Number(leerJson(localStorage, "kebrao_vol", 80)) || 0)));
    const texto = "Sonido " + nombresModo[MODOS[ajustes.modo]] +
      " · Amplificación +" + ajustes.ganancia + " dB · Volumen " + volumen + "%";
    $("accesoAudioResumen").textContent = texto + (haySesion()
      ? " · Se sincroniza con tu cuenta."
      : esInvitado() ? " · Solo en este navegador." : ".");
  }

  function aplicarRestriccionesCambioObligatorio() {
    const obligatorio = debeCambiarContrasena();
    const aviso = $("cuentaCambioObligatorio");
    if (aviso) aviso.classList.toggle("hidden", !obligatorio);
    if (!obligatorio) return;
    for (const identificador of ["cuentaSincronizar", "cuentaCambiarCuenta",
      "perfilNombreGuardar", "cuentaPasarLocal", "cuentaSoloCuenta", "rankingVisible",
      "perfilFotoElegir", "perfilFotoQuitar"]) {
      const elemento = $(identificador);
      if (elemento) elemento.disabled = true;
    }
    $("perfilNombre").disabled = true;
    $("cuentaEleccion").classList.add("hidden");
  }

  const CATEGORIAS_RANKING = [
    ["identificaciones", "Cazadores de temas",
      "Temas identificados con la app, con cuenta."],
    ["horasEscuchadas", "Horas de radio",
      "Tiempo de escucha sincronizado con la cuenta."],
    ["meGusta", "Coleccionistas de favoritos",
      "Temas guardados en Me gusta; en 7 días cuentan los actualizados esa semana."],
    ["cancionesDistintas", "Oído variado",
      "Canciones distintas identificadas, sin repetir."]
  ];
  let rankingPeriodo = "7dias";
  let rankingCargadoEn = 0;
  let secuenciaRanking = 0;

  function mensajeRanking(texto, tipo = "") {
    const elemento = $("rankingMensaje");
    elemento.textContent = texto || "";
    elemento.className = "cuenta-mensaje" + (tipo ? " " + tipo : "");
  }

  function crearAvatarRanking(entrada, clase) {
    const avatar = document.createElement("span");
    avatar.className = clase;
    avatar.setAttribute("aria-hidden", "true");
    pintarAvatar(avatar, entrada.foto, logica.inicialPerfil(entrada.nombre, ""));
    return avatar;
  }

  function pintarRanking(datos) {
    const zona = $("rankingCategorias");
    zona.replaceChildren();
    for (const [clave, titulo, texto] of CATEGORIAS_RANKING) {
      const entradas = datos.categorias[clave] || [];
      const tarjeta = document.createElement("article");
      tarjeta.className = "ranking-categoria";
      tarjeta.append(textoElemento("h3", "ranking-categoria-titulo", titulo));
      tarjeta.append(textoElemento("p", "ranking-categoria-texto", texto));
      if (!entradas.length) {
        tarjeta.append(textoElemento("div", "ranking-vacia",
          datos.periodo === "total"
            ? "Todavía no hay actividad suficiente en esta clasificación. En cuanto la comunidad empiece a sumar, aquí aparecerán los primeros nombres."
            : "Nadie ha sumado en esta clasificación durante los últimos 7 días. Prueba con el total o vuelve cuando la comunidad esté más activa."));
        zona.append(tarjeta);
        continue;
      }
      const podio = document.createElement("div");
      podio.className = "ranking-podio";
      const ordenPodio = [entradas[1], entradas[0], entradas[2]].filter(Boolean);
      for (const entrada of ordenPodio) {
        const puesto = document.createElement("div");
        puesto.className = "ranking-podio-puesto" +
          (entrada.posicion === 1 ? " primero" : "");
        const medalla = document.createElement("span");
        medalla.className = "ranking-podio-medalla";
        medalla.append(crearAvatarRanking(entrada, "ranking-avatar-podio"));
        medalla.append(textoElemento("span", "ranking-podio-posicion",
          String(entrada.posicion)));
        puesto.append(medalla);
        puesto.append(textoElemento("span", "ranking-podio-nombre", entrada.nombre));
        puesto.append(textoElemento("span", "ranking-podio-valor",
          logica.formatoValorRanking(clave, entrada.valor)));
        podio.append(puesto);
      }
      tarjeta.append(podio);
      if (entradas.length > 3) {
        const lista = document.createElement("ol");
        lista.className = "ranking-lista";
        for (const entrada of entradas.slice(3)) {
          const fila = document.createElement("li");
          fila.className = "ranking-fila";
          fila.append(textoElemento("span", "ranking-posicion", String(entrada.posicion)));
          fila.append(crearAvatarRanking(entrada, "ranking-avatar"));
          fila.append(textoElemento("span", "ranking-nombre", entrada.nombre));
          fila.append(textoElemento("span", "ranking-valor",
            logica.formatoValorRanking(clave, entrada.valor)));
          lista.append(fila);
        }
        tarjeta.append(lista);
      }
      zona.append(tarjeta);
    }
  }

  function rankingGuardado(periodo) {
    const guardado = leerJson(localStorage, CLAVE_RANKING_GUARDADO, null);
    if (!guardado || typeof guardado !== "object" || !guardado[periodo]) return null;
    return logica.limpiarRanking(guardado[periodo]);
  }

  function guardarRanking(datos) {
    const guardado = leerJson(localStorage, CLAVE_RANKING_GUARDADO, {});
    const copia = JSON.parse(JSON.stringify(datos));
    for (const entradas of Object.values(copia.categorias || {})) {
      for (const entrada of entradas) entrada.foto = null;
    }
    guardado[datos.periodo] = copia;
    guardarJson(localStorage, CLAVE_RANKING_GUARDADO, guardado);
  }

  async function cargarRanking(forzar = false) {
    if (!forzar && rankingCargadoEn && Date.now() - rankingCargadoEn < 60000) return;
    const secuencia = ++secuenciaRanking;
    const guardado = rankingGuardado(rankingPeriodo);
    if (navigator.onLine === false && guardado) {
      pintarPeriodoRanking();
      pintarRanking(guardado);
      mensajeRanking("Sin conexión: te enseñamos el último ranking guardado en " +
        "este navegador. Se actualizará solo cuando vuelva la conexión.");
      marcarSinConexion();
      return;
    }
    mensajeRanking("Cargando el ranking…");
    $("rankingCategorias").setAttribute("aria-busy", "true");
    try {
      const datos = logica.limpiarRanking(
        await peticion("/ranking" + logica.parametrosRanking(rankingPeriodo)));
      if (secuencia !== secuenciaRanking) return;
      rankingPeriodo = datos.periodo;
      pintarPeriodoRanking();
      pintarRanking(datos);
      guardarRanking(datos);
      rankingCargadoEn = Date.now();
      mensajeRanking(datos.periodo === "total"
        ? "Clasificaciones de todo el tiempo registrado. Las identificaciones cuentan los últimos 180 días, que es lo que se conserva."
        : "Clasificaciones de los últimos 7 días.");
    } catch (fallo) {
      if (secuencia !== secuenciaRanking) return;
      if (guardado) {
        pintarRanking(guardado);
        mensajeRanking("Sin conexión ahora mismo: te enseñamos el último ranking " +
          "guardado en este navegador. Tu biblioteca sigue disponible.");
      } else {
        mensajeRanking("No se ha podido cargar el ranking ahora mismo. " +
          "Tu biblioteca y tus estadísticas siguen aquí; inténtalo de nuevo en un momento.",
          "error");
      }
    } finally {
      $("rankingCategorias").removeAttribute("aria-busy");
    }
  }

  function pintarPeriodoRanking() {
    const esSemana = rankingPeriodo !== "total";
    $("rankingPeriodoSemana").classList.toggle("activa", esSemana);
    $("rankingPeriodoSemana").setAttribute("aria-pressed", String(esSemana));
    $("rankingPeriodoTotal").classList.toggle("activa", !esSemana);
    $("rankingPeriodoTotal").setAttribute("aria-pressed", String(!esSemana));
  }

  function cambiarPeriodoRanking(periodo) {
    if (rankingPeriodo === periodo && rankingCargadoEn) return;
    rankingPeriodo = periodo;
    rankingCargadoEn = 0;
    pintarPeriodoRanking();
    cargarRanking(true);
  }

  async function cambiarVisibilidadRanking() {
    const interruptor = $("rankingVisible");
    if (!haySesion()) return;
    if (debeCambiarContrasena()) {
      interruptor.checked = perfil.apareceEnRanking !== false;
      mostrarCambioObligatorio();
      mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
      return;
    }
    const visible = interruptor.checked;
    interruptor.disabled = true;
    mensaje(visible ? "Volviendo al ranking…" : "Saliendo del ranking…", "", "cuenta");
    try {
      const datos = await peticion("/ranking/visibilidad", {
        metodo: "PATCH", autenticada: true, cuerpo: { visible }
      });
      if (datos.usuario) {
        perfil = datos.usuario;
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      } else if (perfil) {
        perfil.apareceEnRanking = visible;
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      }
      rankingCargadoEn = 0;
      pintarCuenta();
      mensaje(visible
        ? "Ya apareces en el ranking con tu nombre visible."
        : "Ya no apareces en el ranking. Tu cuenta y tus datos siguen igual.",
        "bien", "cuenta");
    } catch (fallo) {
      interruptor.checked = perfil?.apareceEnRanking !== false;
      if (!manejarFalloCuenta(fallo)) mensaje(fallo.message, "error", "cuenta");
    } finally {
      interruptor.disabled = debeCambiarContrasena();
    }
  }

  function pintarCuenta() {
    const sesion = haySesion();
    const invitado = !sesion && esInvitado();
    $("cuentaAcceso").textContent = sesion
      ? (perfil.nombre || perfil.correo || "Cuenta")
      : invitado ? "Invitado" : "Cuenta";
    $("cuentaAcceso").setAttribute("aria-label", sesion
      ? "Ir a tu cuenta, " + (perfil.nombre || perfil.correo || "cuenta KEBRAO")
      : invitado ? "Ir a tu cuenta, modo invitado" : "Ir a tu cuenta");
    $("cuentaSinSesion").classList.toggle("hidden", sesion || invitado);
    $("cuentaInvitado").classList.toggle("hidden", !invitado);
    $("cuentaConSesion").classList.toggle("hidden", !sesion);
    if (!sesion) $("cuentaEleccion").classList.add("hidden");
    $("rankingAjusteSesion").classList.toggle("hidden", !sesion);
    $("rankingAjusteSinSesion").classList.toggle("hidden", sesion);
    $("ajustesSeguridad").classList.toggle("hidden", !sesion);
    const resumen = logica.resumenEstadisticas(estado);
    const racha = logica.rachaEscucha(estado);
    const totalMeGusta = estado.canciones.filter(cancion => cancion.favorito).length;
    $("avisoFavoritoInterruptor").checked = avisoFavoritoActivado();
    $("invitadoRacha").textContent = String(racha);
    $("invitadoEscucha").textContent = duracionTexto(resumen.segundos);
    $("invitadoCanciones").textContent = String(estado.canciones.length);
    $("invitadoMeGusta").textContent = String(totalMeGusta);
    $("accesoEstadisticasResumen").textContent = resumen.segundos > 0
      ? duracionTexto(resumen.segundos) + " de escucha · " + resumen.diasConEscucha +
        (resumen.diasConEscucha === 1 ? " día" : " días")
      : "Tu tiempo de escucha y tus temas";
    pintarPreferencias();
    pintarAvatar($("invitadoAvatar"), invitado ? fotoInvitado() : "", "I");
    $("invitadoFotoQuitar").classList.toggle("hidden", !(invitado && fotoInvitado()));
    if (sesion) {
      pintarAvatar($("perfilAvatar"), perfil.foto,
        logica.inicialPerfil(perfil.nombre, perfil.correo));
      $("perfilFotoQuitar").classList.toggle("hidden", !logica.fotoSegura(perfil.foto));
      $("perfilFotoElegir").textContent = logica.fotoSegura(perfil.foto)
        ? "Cambiar foto" : "Elegir foto";
      $("cuentaNombreVisible").textContent = perfil.nombre || "Tu cuenta KEBRAO";
      $("cuentaCorreoVisible").textContent = perfil.correo || "";
      $("cuentaRol").textContent = perfil.rol === "administrador" ? "Administrador" : "Usuario";
      const ultima = Number(localStorage.getItem(CLAVE_ULTIMA_SINCRONIZACION) || 0);
      $("cuentaUltimaSincronizacion").textContent = debeCambiarContrasena()
        ? "Cambio de contraseña pendiente"
        : estadoConexion === "sinConexion"
        ? (hayCambiosPendientes() ? "Sin conexión · cambios guardados" : "Sin conexión")
        : estadoConexion === "reconectando" || sincronizando
        ? "Reconectando y sincronizando…"
        : sincronizacionEnEspera
        ? "Sincronización en espera"
        : hayCambiosPendientes()
        ? "Cambios pendientes de sincronizar"
        : ultima ? "Sincronizado " + fechaTexto(ultima) : "Sin sincronizar todavía";
      $("perfilRacha").textContent = String(racha);
      $("perfilEscucha").textContent = duracionTexto(resumen.segundos);
      $("perfilDias").textContent = String(resumen.diasConEscucha);
      $("perfilMeGusta").textContent = String(totalMeGusta);
      if (document.activeElement !== $("perfilNombre")) {
        $("perfilNombre").value = perfil.nombre || "";
      }
      $("rankingVisible").checked = perfil.apareceEnRanking !== false;
    }
    if (!debeCambiarContrasena()) {
      $("perfilNombre").disabled = false;
      $("rankingVisible").disabled = false;
      $("perfilFotoElegir").disabled = false;
      $("perfilFotoQuitar").disabled = false;
    }
    pintarConexion();
    aplicarRestriccionesCambioObligatorio();
  }

  async function guardarNombrePerfil() {
    if (!haySesion()) return;
    if (debeCambiarContrasena()) {
      mostrarCambioObligatorio();
      mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
      return;
    }
    const nombre = $("perfilNombre").value.trim();
    const error = logica.errorNombre(nombre);
    marcarErrorCampo("perfilNombre", "perfilNombreError", error);
    if (error) {
      mensaje("Revisa el nombre y vuelve a intentarlo.", "error", "cuenta");
      $("perfilNombre").focus();
      return;
    }
    ocupados(true, $("perfilNombreGuardar"));
    mensaje("Guardando tu nombre…", "", "cuenta");
    try {
      const datos = await peticion("/perfil", {
        metodo: "PATCH", autenticada: true, cuerpo: { nombre }
      });
      if (datos.usuario) {
        perfil = datos.usuario;
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
        if (logica.estadoCuenta(perfil) === "bloqueada") {
          manejarFalloCuenta({ codigoApi: "cuenta_bloqueada" });
          return;
        }
        if (debeCambiarContrasena()) {
          mostrarCambioObligatorio();
          mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
          return;
        }
      } else if (perfil) {
        perfil.nombre = nombre;
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      }
      pintarTodo();
      mensaje(nombre ? "Nombre guardado." : "Nombre quitado de tu cuenta.", "bien", "cuenta");
    } catch (fallo) {
      if (!manejarFalloCuenta(fallo)) mensaje(fallo.message, "error", "cuenta");
    } finally {
      ocupados(false);
      if (haySesion()) $("perfilNombreGuardar").focus({ preventScroll: true });
    }
  }

  function cancionesVisibles() {
    return logica.buscarCanciones(estado.canciones,
      $("bibliotecaBuscar").value.trim(), buscarFiltro, buscarOrden);
  }

  const RUTAS_ICONO = {
    favorito: "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z",
    favoritoBorde: "M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zM12 18.07l-.09-.08C7.17 13.72 4 10.63 4 8.5 4 6.52 5.52 5 7.5 5c1.22 0 2.38.58 3.08 1.56L12 8.58l1.42-2.02C14.12 5.58 15.28 5 16.5 5 18.48 5 20 6.52 20 8.5c0 2.13-3.17 5.22-7.91 9.49l-.09.08z",
    borrar: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
    enlace: "M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z",
    chevron: "M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"
  };

  function iconoSvg(nombre) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const ruta = document.createElementNS("http://www.w3.org/2000/svg", "path");
    ruta.setAttribute("d", RUTAS_ICONO[nombre]);
    svg.append(ruta);
    return svg;
  }

  function crearPortada(cancion) {
    const portadaUrl = logica.portadaSegura(cancion.caratula);
    if (!portadaUrl) return textoElemento("div", "cancion-portada", "K");
    const imagen = document.createElement("img");
    imagen.className = "cancion-portada";
    imagen.src = portadaUrl;
    imagen.alt = "";
    imagen.loading = "lazy";
    imagen.referrerPolicy = "no-referrer";
    return imagen;
  }

  function crearBotonMeGusta(cancion) {
    const corazon = textoElemento("button",
      "cancion-accion" + (cancion.favorito ? " activa" : ""), "");
    corazon.type = "button";
    corazon.append(iconoSvg(cancion.favorito ? "favorito" : "favoritoBorde"));
    corazon.setAttribute("aria-pressed", String(Boolean(cancion.favorito)));
    corazon.title = cancion.favorito ? "Quitar de Me gusta" : "Añadir a Me gusta";
    corazon.setAttribute("aria-label",
      corazon.title + ": " + cancion.artista + " - " + cancion.titulo);
    corazon.addEventListener("click", () => alternarMeGusta(cancion));
    return corazon;
  }

  function botonTituloCancion(cancion) {
    const boton = textoElemento("button", "cancion-titulo cancion-titulo-boton", cancion.titulo);
    boton.type = "button";
    boton.setAttribute("aria-label",
      "Ver canción: " + cancion.titulo + ", de " + cancion.artista);
    boton.addEventListener("click", () => abrirCancion(cancion));
    return boton;
  }

  function botonPortadaCancion(cancion) {
    const boton = textoElemento("button", "cancion-portada-boton", "");
    boton.type = "button";
    boton.setAttribute("aria-label",
      "Ver canción: " + cancion.titulo + ", de " + cancion.artista);
    boton.append(crearPortada(cancion));
    boton.addEventListener("click", () => abrirCancion(cancion));
    return boton;
  }

  function crearFilaCancion(cancion) {
    const fila = document.createElement("article");
    fila.className = "cancion";
    fila.append(botonPortadaCancion(cancion));
    const centro = document.createElement("div");
    centro.append(botonTituloCancion(cancion));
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
      enlace.append(iconoSvg("enlace"));
      enlace.href = url;
      enlace.target = "_blank";
      enlace.rel = "noopener noreferrer";
      enlaces.append(enlace);
    }
    centro.append(enlaces);
    fila.append(centro);
    const acciones = document.createElement("div");
    acciones.className = "cancion-acciones";
    const borrar = textoElemento("button", "cancion-accion", "");
    borrar.type = "button";
    borrar.append(iconoSvg("borrar"));
    borrar.title = "Borrar canción";
    borrar.setAttribute("aria-label", "Borrar " + cancion.artista + " - " + cancion.titulo);
    borrar.addEventListener("click", () => borrarCancion(cancion));
    acciones.append(crearBotonMeGusta(cancion), borrar);
    fila.append(acciones);
    return fila;
  }

  function pintarBiblioteca() {
    document.querySelectorAll("[data-buscar-filtro]").forEach(boton => {
      boton.setAttribute("aria-pressed", String(boton.dataset.buscarFiltro === buscarFiltro));
    });
    document.querySelectorAll("[data-buscar-orden]").forEach(boton => {
      boton.setAttribute("aria-pressed", String(boton.dataset.buscarOrden === buscarOrden));
    });
    const totalHistorial = estado.canciones.filter(cancion => !cancion.favorito).length;
    const totalMeGusta = estado.canciones.filter(cancion => cancion.favorito).length;
    $("bibliotecaResumen").textContent = totalHistorial + " en historial · " +
      totalMeGusta + " en Me gusta" + (haySesion() ? " · sincronizado con tu cuenta" : " · solo en este navegador");
    const borrar = $("bibliotecaBorrar");
    borrar.textContent = buscarFiltro === "megusta" ? "Borrar Me gusta"
      : buscarFiltro === "historial" ? "Borrar historial" : "Borrar una lista";
    borrar.disabled = buscarFiltro === "todos";
    borrar.title = buscarFiltro === "todos"
      ? "Elige Historial o Me gusta para borrar esa lista" : "";
    const consulta = $("bibliotecaBuscar").value.trim();
    const visibles = cancionesVisibles();
    const nombreLista = buscarFiltro === "megusta" ? " en Me gusta"
      : buscarFiltro === "historial" ? " en tu historial" : " en tu biblioteca";
    $("buscarResumen").textContent = visibles.length +
      (visibles.length === 1 ? " canción" : " canciones") + nombreLista +
      (consulta ? " para «" + consulta + "»" : "");
    const lista = $("bibliotecaLista");
    lista.replaceChildren();
    if (!visibles.length) {
      const vacia = textoElemento("div", "biblioteca-vacia", consulta
        ? "Ninguna canción coincide con esa búsqueda. Prueba con otro artista o título."
        : buscarFiltro === "megusta"
          ? "Todavía no tienes canciones en Me gusta. Toca el corazón de una canción del historial para guardarla aquí."
          : estado.canciones.length
            ? "No hay canciones en esta lista todavía."
            : haySesion()
              ? "Tu biblioteca está vacía. Las canciones que identifiques en la app aparecerán aquí al sincronizar."
              : "Tu biblioteca local está vacía. Inicia sesión para ver la de tu cuenta o sigue como invitado.");
      lista.append(vacia);
      return;
    }
    for (const cancion of visibles) lista.append(crearFilaCancion(cancion));
  }

  function crearFilaInicio(cancion) {
    const fila = document.createElement("article");
    fila.className = "inicio-cancion";
    fila.append(botonPortadaCancion(cancion));
    const centro = document.createElement("div");
    centro.append(botonTituloCancion(cancion));
    centro.append(textoElemento("div", "cancion-artista", cancion.artista));
    const datos = [fechaTexto(cancion.momento), "×" + cancion.veces].filter(Boolean);
    centro.append(textoElemento("div", "cancion-meta", datos.join(" · ")));
    fila.append(centro);
    fila.append(crearBotonMeGusta(cancion));
    return fila;
  }

  function pintarHero() {
    const cancion = logica.cancionDestacada(estado.canciones);
    const zona = $("heroCaratula");
    zona.replaceChildren();
    if (!cancion) {
      const vacia = document.createElement("span");
      vacia.className = "hero-caratula-vacia";
      vacia.append(textoElemento("strong", "", "K"));
      vacia.append(textoElemento("small", "", "BREAKBEAT 24/7"));
      zona.append(vacia);
      $("heroEtiqueta").textContent = "EN DIRECTO · BREAKBEAT 24/7";
      $("heroTitulo").textContent = "Todavía no sabemos qué suena";
      $("heroArtista").textContent = haySesion()
        ? "Dale al play y a disfrutar. Cuando identifiques un tema con la app, su carátula aparecerá aquí."
        : "Dale al play y a disfrutar. Inicia sesión o identifica un tema con la app y su carátula aparecerá aquí.";
      $("heroCancion").setAttribute("aria-label", "Ver qué está sonando");
      return;
    }
    const portadaUrl = logica.portadaSegura(cancion.caratula);
    if (portadaUrl) {
      const imagen = document.createElement("img");
      imagen.src = portadaUrl;
      imagen.alt = "Carátula de " + cancion.titulo;
      imagen.referrerPolicy = "no-referrer";
      zona.append(imagen);
    } else {
      const vacia = document.createElement("span");
      vacia.className = "hero-caratula-vacia";
      vacia.append(textoElemento("strong", "",
        logica.inicialPerfil(cancion.artista, cancion.titulo)));
      vacia.append(textoElemento("small", "", "KEBRAO"));
      zona.append(vacia);
    }
    $("heroEtiqueta").textContent = "ÚLTIMA CANCIÓN IDENTIFICADA";
    $("heroTitulo").textContent = cancion.titulo;
    $("heroArtista").textContent = cancion.artista +
      (cancion.genero ? " · " + cancion.genero : "");
    $("heroCancion").setAttribute("aria-label",
      "Ver canción: " + cancion.titulo + ", de " + cancion.artista);
  }

  function pintarInicio() {
    pintarHero();
    const inicio = logica.cancionesInicio(estado.canciones, 4);
    const resumen = logica.resumenEstadisticas(estado);
    const racha = logica.rachaEscucha(estado);
    const resumenInicio = $("resumenInicio");
    if (resumen.segundos === 0 && inicio.totalFavoritos === 0 && racha === 0) {
      resumenInicio.classList.add("hidden");
    } else {
      resumenInicio.classList.remove("hidden");
      $("resumenRacha").textContent = String(racha);
      $("resumenEscucha").textContent = resumen.segundos >= 3600
        ? (resumen.segundos / 3600).toLocaleString("es-ES", {
            minimumFractionDigits: 0, maximumFractionDigits: 1 }) + " h"
        : duracionTexto(resumen.segundos);
      $("resumenMeGusta").textContent = String(inicio.totalFavoritos);
    }
    $("inicioFavoritosResumen").textContent = inicio.totalFavoritos
      ? inicio.totalFavoritos + (inicio.totalFavoritos === 1
        ? " canción en Me gusta" : " canciones en Me gusta")
      : "Aún no has guardado favoritos.";
    $("inicioRecientesResumen").textContent = inicio.total
      ? inicio.total + (inicio.total === 1
        ? " canción en tu biblioteca" : " canciones en tu biblioteca")
      : "Todavía no hay canciones en tu biblioteca.";
    const listaFavoritos = $("inicioFavoritosLista");
    listaFavoritos.replaceChildren();
    if (!inicio.favoritos.length) {
      listaFavoritos.append(textoElemento("div", "biblioteca-vacia",
        "Toca el corazón de una canción de tu biblioteca y aparecerá aquí."));
    } else {
      for (const cancion of inicio.favoritos) listaFavoritos.append(crearFilaInicio(cancion));
    }
    const listaRecientes = $("inicioRecientesLista");
    listaRecientes.replaceChildren();
    if (!inicio.recientes.length) {
      listaRecientes.append(textoElemento("div", "biblioteca-vacia", haySesion()
        ? "Las canciones que identifiques en la app aparecerán aquí al sincronizar tu cuenta."
        : "Inicia sesión para ver tu historial sincronizado. Como invitado, lo que guardes quedará solo en este navegador."));
    } else {
      for (const cancion of inicio.recientes) listaRecientes.append(crearFilaInicio(cancion));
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
    if (vistaActual === "estadisticas") pintarResumenCompartible();
  }


  function mensajeResumen(texto, tipo = "") {
    const elemento = $("resumenMensaje");
    elemento.textContent = texto || "";
    elemento.className = "cuenta-mensaje" + (tipo ? " " + tipo : "");
  }

  function identidadResumen() {
    if (haySesion()) {
      return {
        nombre: String(perfil.nombre || "").trim(),
        foto: logica.fotoSegura(perfil.foto)
      };
    }
    return { nombre: "", foto: fotoInvitado() };
  }

  function cargarFotoResumen(foto) {
    if (fotoResumenGuardada.clave === foto && fotoResumenGuardada.imagen) {
      return Promise.resolve(fotoResumenGuardada.imagen);
    }
    return new Promise(resolver => {
      const imagen = new Image();
      imagen.onload = () => {
        fotoResumenGuardada = { clave: foto, imagen };
        resolver(imagen);
      };
      imagen.onerror = () => resolver(null);
      imagen.src = foto;
    });
  }

  function resumenDesdeControles(identidadCruda) {
    const identidad = identidadCruda || identidadResumen();
    return logica.resumenCompartible(estado, {
      periodo: periodoResumen,
      incluirNombre: $("resumenIncluirNombre").checked,
      nombre: identidad.nombre,
      incluirFoto: $("resumenIncluirFoto").checked,
      foto: identidad.foto,
      incluirArtista: $("resumenIncluirArtista").checked,
      incluirTema: $("resumenIncluirTema").checked
    });
  }

  async function pintarResumenCompartible() {
    const secuencia = ++secuenciaResumen;
    const identidad = identidadResumen();
    const interruptorNombre = $("resumenIncluirNombre");
    const interruptorFoto = $("resumenIncluirFoto");
    interruptorNombre.disabled = !identidad.nombre;
    if (!identidad.nombre) interruptorNombre.checked = false;
    interruptorFoto.disabled = !identidad.foto;
    if (!identidad.foto) interruptorFoto.checked = false;
    const ayudas = [];
    if (!identidad.nombre) {
      ayudas.push(haySesion()
        ? "Para incluir tu nombre, pon un nombre visible en tu cuenta."
        : "El nombre solo puede incluirse con sesión iniciada y nombre visible.");
    }
    if (!identidad.foto) {
      ayudas.push("Todavía no tienes foto de perfil para incluir en la tarjeta.");
    }
    $("resumenAyuda").textContent = ayudas.join(" ");
    $("resumenPeriodoSemana").classList.toggle("activa", periodoResumen === "7dias");
    $("resumenPeriodoSemana").setAttribute("aria-pressed",
      String(periodoResumen === "7dias"));
    $("resumenPeriodoTotal").classList.toggle("activa", periodoResumen === "total");
    $("resumenPeriodoTotal").setAttribute("aria-pressed",
      String(periodoResumen === "total"));
    resumenActual = resumenDesdeControles(identidad);
    $("resumenAviso").textContent = resumenActual.aviso;
    const imagen = resumenActual.foto
      ? await cargarFotoResumen(resumenActual.foto) : null;
    if (secuencia !== secuenciaResumen) return resumenActual;
    const lienzo = $("resumenLienzo");
    lienzo.width = logica.ANCHO_TARJETA_RESUMEN;
    lienzo.height = logica.ALTO_TARJETA_RESUMEN;
    const contexto = lienzo.getContext("2d");
    if (contexto) logica.dibujarTarjetaResumen(contexto, resumenActual, imagen);
    lienzo.setAttribute("aria-label", "Vista previa de tu tarjeta KEBRAO. " +
      logica.textoCompartirResumen(resumenActual));
    const resumenPintado = resumenActual;
    lienzo.toBlob(blob => {
      if (!blob || secuencia !== secuenciaResumen) return;
      let archivo = null;
      try {
        archivo = new File([blob], logica.nombreArchivoResumen(resumenPintado),
          { type: "image/png" });
      } catch {
        archivo = null;
      }
      archivoResumenGuardado = {
        clave: JSON.stringify(resumenPintado), resumen: resumenPintado, blob, archivo
      };
    }, "image/png");
    return resumenActual;
  }

  function cambiarPeriodoResumen(periodo) {
    periodoResumen = periodo === "total" ? "total" : "7dias";
    mensajeResumen("");
    pintarResumenCompartible();
  }

  async function prepararArchivoResumen() {
    const previo = resumenDesdeControles();
    if (archivoResumenGuardado &&
        archivoResumenGuardado.clave === JSON.stringify(previo)) {
      return archivoResumenGuardado;
    }
    const resumen = await pintarResumenCompartible();
    const blob = await new Promise(resolver =>
      $("resumenLienzo").toBlob(resolver, "image/png"));
    if (!blob) throw new Error("imagen no generada");
    let archivo = null;
    try {
      archivo = new File([blob], logica.nombreArchivoResumen(resumen),
        { type: "image/png" });
    } catch {
      archivo = null;
    }
    return { resumen, blob, archivo };
  }

  function botonesResumenOcupados(ocupados) {
    $("resumenCompartir").disabled = ocupados;
    $("resumenDescargar").disabled = ocupados;
  }

  async function descargarResumen() {
    botonesResumenOcupados(true);
    try {
      const { resumen, blob } = await prepararArchivoResumen();
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(blob);
      enlace.download = logica.nombreArchivoResumen(resumen);
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
      mensajeResumen("Imagen descargada en PNG. Ya puedes compartirla donde quieras.",
        "bien");
    } catch {
      mensajeResumen("No se ha podido generar la imagen en este navegador. " +
        "Prueba de nuevo en un momento.", "error");
    } finally {
      botonesResumenOcupados(false);
    }
  }

  async function compartirResumen() {
    botonesResumenOcupados(true);
    try {
      const { resumen, archivo } = await prepararArchivoResumen();
      const puedeCompartir = Boolean(archivo && navigator.share &&
        (!navigator.canShare || navigator.canShare({ files: [archivo] })));
      if (!puedeCompartir) {
        mensajeResumen("Tu navegador no permite compartir la imagen directamente. " +
          "Descarga el PNG y compártelo desde donde quieras.");
        return;
      }
      await navigator.share({
        files: [archivo],
        title: "Mi resumen KEBRAO",
        text: logica.textoCompartirResumen(resumen)
      });
      mensajeResumen("Resumen compartido. El breakbeat no para. Tú tampoco.", "bien");
    } catch (fallo) {
      if (fallo && fallo.name === "AbortError") {
        mensajeResumen("");
      } else {
        mensajeResumen("No se ha podido compartir la imagen. " +
          "Prueba a descargar el PNG.", "error");
      }
    } finally {
      botonesResumenOcupados(false);
    }
  }

  function abrirCancion(cancion) {
    cancionSeleccionadaClave = logica.claveCancion(cancion);
    pintarCancion();
    irVista("cancion");
  }

  function pintarCancion() {
    const seleccionada = estado.canciones.find(cancion =>
      logica.claveCancion(cancion) === cancionSeleccionadaClave);
    const cancion = seleccionada || logica.cancionDestacada(estado.canciones);
    const portada = $("cancionPortada");
    portada.replaceChildren();
    const meGusta = $("cancionMeGusta");
    const youtube = $("cancionYoutube");
    const soundcloud = $("cancionSoundcloud");
    const letra = $("cancionLetra");
    if (!cancion) {
      $("cancionEtiqueta").textContent = "QUÉ ESTÁ SONANDO";
      portada.append(textoElemento("div", "cancion-portada-vacia", "K"));
      $("cancionTitulo").textContent = "Todavía no sabemos qué suena";
      $("cancionArtista").textContent =
        "La web no identifica canciones: eso lo hace la app. Cuando identifiques una, aparecerá aquí con su portada.";
      $("cancionMeta").textContent = haySesion()
        ? "Tu cuenta está sincronizada; en cuanto haya una canción en tu biblioteca, la verás aquí."
        : "Como invitado, tu biblioteca queda solo en este navegador. Inicia sesión para ver la de tu cuenta.";
      $("cancionInfo").textContent = "";
      meGusta.classList.add("hidden");
      youtube.classList.add("hidden");
      soundcloud.classList.add("hidden");
      letra.classList.add("hidden");
      $("cancionNota").textContent = "";
      $("miniTitulo").textContent = "KEBRAO · Breakbeat 24/7";
      return;
    }
    $("cancionEtiqueta").textContent = seleccionada
      ? "CANCIÓN DE TU BIBLIOTECA" : "ÚLTIMA CANCIÓN IDENTIFICADA";
    const portadaUrl = logica.portadaSegura(cancion.caratula);
    if (portadaUrl) {
      const imagen = document.createElement("img");
      imagen.src = portadaUrl;
      imagen.alt = "Portada de " + cancion.titulo;
      imagen.referrerPolicy = "no-referrer";
      portada.append(imagen);
    } else {
      portada.append(textoElemento("div", "cancion-portada-vacia", "K"));
    }
    $("cancionTitulo").textContent = cancion.titulo;
    $("cancionArtista").textContent = cancion.artista;
    $("cancionMeta").textContent = "Identificada " + fechaTexto(cancion.momento) +
      (cancion.veces > 1 ? " · Ha sonado " + cancion.veces + " veces" : "");
    $("cancionInfo").textContent =
      [cancion.genero, cancion.album, cancion.lanzamiento, cancion.sello]
        .filter(Boolean).join(" · ");
    meGusta.classList.remove("hidden");
    meGusta.replaceChildren(
      iconoSvg(cancion.favorito ? "favorito" : "favoritoBorde"),
      document.createTextNode(cancion.favorito ? "En Me gusta" : "Añadir a Me gusta"));
    meGusta.setAttribute("aria-pressed", String(Boolean(cancion.favorito)));
    meGusta.setAttribute("aria-label",
      (cancion.favorito ? "Quitar de Me gusta: " : "Añadir a Me gusta: ") +
      cancion.titulo + ", de " + cancion.artista);
    meGusta.onclick = () => alternarMeGusta(cancion);
    const consulta = encodeURIComponent(cancion.artista + " " + cancion.titulo);
    youtube.classList.remove("hidden");
    youtube.href = "https://music.youtube.com/search?q=" + consulta;
    soundcloud.classList.remove("hidden");
    soundcloud.href = "https://soundcloud.com/search?q=" + consulta;
    if (cancion.letra) {
      letra.classList.remove("hidden");
      $("cancionLetraTexto").textContent = cancion.letra;
    } else {
      letra.classList.add("hidden");
      $("cancionLetraTexto").textContent = "";
    }
    $("cancionNota").textContent =
      "Para saber qué suena ahora mismo, identifícala desde la app; aquí verás la última identificada.";
    const destacada = logica.cancionDestacada(estado.canciones);
    $("miniTitulo").textContent = destacada
      ? destacada.titulo + " · " + destacada.artista
      : "KEBRAO · Breakbeat 24/7";
  }

  function pintarTodo() {
    pintarCuenta();
    pintarBiblioteca();
    pintarEstadisticas();
    pintarInicio();
    pintarCancion();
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
    if (buscarFiltro === "todos") return;
    const esMeGusta = buscarFiltro === "megusta";
    const objetivos = estado.canciones.filter(cancion => cancion.favorito === esMeGusta);
    if (!objetivos.length) {
      mensaje(esMeGusta ? "Me gusta ya está vacío." : "El historial ya está vacío.");
      return;
    }
    const nombre = esMeGusta ? "Me gusta" : "el historial";
    if (!confirm("Se borrarán " + objetivos.length + " canciones de " + nombre + ". ¿Continuar?")) return;
    const ahora = Date.now();
    for (const cancion of objetivos) {
      estado.borradas.push({ artista: cancion.artista, titulo: cancion.titulo, borradoEn: ahora });
    }
    estado.canciones = estado.canciones.filter(cancion => cancion.favorito !== esMeGusta);
    guardarBiblioteca();
    pintarTodo();
    mensaje(esMeGusta ? "Me gusta borrado." : "Historial borrado.", "bien");
    programarSincronizacion();
  }

  function exportarVista() {
    const visibles = cancionesVisibles();
    if (!visibles.length) {
      mensaje("No hay canciones para exportar en esta vista.", "error");
      return;
    }
    const titulo = buscarFiltro === "megusta" ? "Me gusta · KEBRAO"
      : buscarFiltro === "historial" ? "Historial · KEBRAO" : "Biblioteca · KEBRAO";
    const lineas = visibles.map(cancion =>
      fechaTexto(cancion.momento) + " · " + cancion.artista + " - " + cancion.titulo +
      " · ×" + cancion.veces + (cancion.favorito ? " · ♥" : ""));
    const blob = new Blob([[titulo, ...lineas].join("\n")], { type: "text/plain;charset=utf-8" });
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blob);
    enlace.download = buscarFiltro === "megusta" ? "kebrao-me-gusta.txt"
      : buscarFiltro === "historial" ? "kebrao-historial.txt" : "kebrao-biblioteca.txt";
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  }

  function mensajeCopia(texto, tipo = "") {
    const elemento = $("copiaMensaje");
    elemento.textContent = texto || "";
    elemento.className = "cuenta-mensaje" + (tipo ? " " + tipo : "");
  }

  function exportarCopia() {
    prepararAjustesParaSincronizar();
    const volumen = Math.max(0, Math.min(100,
      Math.round(Number(leerJson(localStorage, "kebrao_vol", 80)) || 0)));
    const copia = logica.crearCopiaSeguridad(estado, { volumenWeb: volumen });
    const blob = new Blob([JSON.stringify(copia, null, 2)],
      { type: "application/json;charset=utf-8" });
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blob);
    enlace.download = "kebrao-copia-" + copia.creadoEn.slice(0, 10) + ".json";
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
    const favoritos = copia.canciones.filter(cancion => cancion.favorito).length;
    mensajeCopia("Copia descargada: " + copia.canciones.length + " canciones (" +
      favoritos + " en Me gusta), " + copia.estadisticas.dias.length +
      " días de estadísticas y tus ajustes. Guárdala donde quieras; no contiene " +
      "tu contraseña ni tu sesión.", "bien");
  }

  async function importarCopia(archivo) {
    if (!archivo) return;
    if (archivo.size > 10 * 1024 * 1024) {
      mensajeCopia("Ese archivo es demasiado grande para ser una copia de KEBRAO " +
        "(máximo 10 MB). No se ha importado nada.", "error");
      return;
    }
    let copia;
    try {
      copia = logica.validarCopiaSeguridad(JSON.parse(await archivo.text()));
    } catch (fallo) {
      mensajeCopia(fallo instanceof SyntaxError
        ? "Ese archivo no es un JSON válido, así que no puede ser una copia de " +
          "KEBRAO. No se ha importado nada."
        : fallo.message, "error");
      return;
    }
    const favoritos = copia.canciones.filter(cancion => cancion.favorito).length;
    const confirmado = confirm(
      "¿Importar la copia del " + fechaTexto(Date.parse(copia.creadoEn)) + "?\n\n" +
      "Contiene " + copia.canciones.length + " canciones (" + favoritos +
      " en Me gusta), " + copia.estadisticas.dias.length +
      " días de estadísticas y tus ajustes.\n\n" +
      "Se fusionará con tu biblioteca actual sin duplicar canciones. No se borra " +
      "nada, salvo lo que la copia marque como borrado.");
    if (!confirmado) {
      mensajeCopia("Importación cancelada. Tu biblioteca sigue igual.");
      return;
    }
    try {
      localStorage.setItem(CLAVE_SUPRIMIR_AVISO, String(Date.now() + 15000));
    } catch {}
    const resultado = logica.fusionarCopiaSeguridad(estado, copia);
    estado = resultado.estado;
    guardarBiblioteca();
    const volumen = logica.volumenDeCopia(copia);
    if (volumen !== null && typeof window.aplicarAjustesCuenta === "function") {
      window.aplicarAjustesCuenta({ volumen });
    }
    aplicarAjustesRemotos();
    pintarTodo();
    programarSincronizacion();
    const resumen = resultado.resumen;
    mensajeCopia("Copia importada y fusionada: " + resumen.cancionesNuevas +
      (resumen.cancionesNuevas === 1 ? " canción nueva" : " canciones nuevas") +
      ", " + resumen.favoritosDespues + " en Me gusta y " +
      resumen.cancionesDespues + " en total" +
      (resumen.cancionesEliminadas
        ? "; " + resumen.cancionesEliminadas +
          " marcadas como borradas en la copia han salido de tu biblioteca"
        : "") +
      (haySesion()
        ? ". Se sincronizará con tu cuenta."
        : ". Queda guardada en este navegador."), "bien");
  }

  function enlazarValidacionEnVivo(identificador, validar) {
    const entrada = $(identificador);
    entrada.addEventListener("blur", () => {
      entrada.dataset.tocado = "1";
      validar();
    });
    entrada.addEventListener("input", () => {
      if (entrada.dataset.tocado === "1" || accesoIntentado ||
          entrada.getAttribute("aria-invalid") === "true") validar();
    });
  }

  function enlazarEventos() {
    $("cuentaAcceso").addEventListener("click", () => irVista("cuenta"));
    $("heroCancion").addEventListener("click", () => {
      const cancion = logica.cancionDestacada(estado.canciones);
      if (cancion) abrirCancion(cancion);
      else irVista("cancion");
    });
    $("rankingPeriodoSemana").addEventListener("click", () => cambiarPeriodoRanking("7dias"));
    $("rankingPeriodoTotal").addEventListener("click", () => cambiarPeriodoRanking("total"));
    $("rankingActualizar").addEventListener("click", () => cargarRanking(true));
    $("rankingVisible").addEventListener("change", cambiarVisibilidadRanking);
    $("resumenPeriodoSemana").addEventListener("click", () => cambiarPeriodoResumen("7dias"));
    $("resumenPeriodoTotal").addEventListener("click", () => cambiarPeriodoResumen("total"));
    for (const identificador of ["resumenIncluirNombre", "resumenIncluirFoto",
      "resumenIncluirArtista", "resumenIncluirTema"]) {
      $(identificador).addEventListener("change", () => {
        mensajeResumen("");
        pintarResumenCompartible();
      });
    }
    $("resumenCompartir").addEventListener("click", compartirResumen);
    $("resumenDescargar").addEventListener("click", descargarResumen);
    addEventListener("hashchange", () => {
      if (bienvenidaVisible) mostrarVista(vistaDesdeHash(), { enfocar: false, desplazar: false });
      else mostrarVista(vistaDesdeHash(), { enfocar: true });
    });
    document.querySelectorAll("[data-ir-vista]").forEach(boton => {
      boton.addEventListener("click", () => irVista(boton.dataset.irVista));
    });
    document.querySelectorAll("[data-volver]").forEach(boton => {
      boton.addEventListener("click", () => irVista(ultimaVistaPrincipal));
    });
    $("inicioVerFavoritos").addEventListener("click", () => {
      buscarFiltro = "megusta";
      pintarBiblioteca();
      irVista("biblioteca");
    });
    $("inicioVerRecientes").addEventListener("click", () => {
      buscarFiltro = "historial";
      pintarBiblioteca();
      irVista("biblioteca");
    });
    document.querySelectorAll("[data-buscar-filtro]").forEach(boton => {
      boton.addEventListener("click", () => {
        buscarFiltro = boton.dataset.buscarFiltro;
        pintarBiblioteca();
      });
    });
    document.querySelectorAll("[data-buscar-orden]").forEach(boton => {
      boton.addEventListener("click", () => {
        buscarOrden = boton.dataset.buscarOrden;
        pintarBiblioteca();
      });
    });
    $("perfilNombreFormulario").addEventListener("submit", evento => {
      evento.preventDefault();
      guardarNombrePerfil();
    });
    $("perfilNombre").addEventListener("input", () => {
      if ($("perfilNombre").getAttribute("aria-invalid") === "true") {
        marcarErrorCampo("perfilNombre", "perfilNombreError",
          logica.errorNombre($("perfilNombre").value));
      }
    });
    $("bienvenidaIniciar").addEventListener("click", evento => abrirAcceso("iniciar", "bienvenida", evento.currentTarget));
    $("bienvenidaCrear").addEventListener("click", evento => abrirAcceso("crear", "bienvenida", evento.currentTarget));
    $("bienvenidaInvitado").addEventListener("click", () => entrarComoInvitado("bienvenida"));
    $("cuentaSinSesionIniciar").addEventListener("click", evento => abrirAcceso("iniciar", "cuenta", evento.currentTarget));
    $("cuentaSinSesionCrear").addEventListener("click", evento => abrirAcceso("crear", "cuenta", evento.currentTarget));
    $("cuentaSinSesionInvitado").addEventListener("click", () => entrarComoInvitado("cuenta"));
    $("cuentaInvitadoBoton").addEventListener("click", () => entrarComoInvitado("acceso"));
    $("cuentaInvitadoAcceder").addEventListener("click", evento => abrirAcceso("iniciar", "invitado", evento.currentTarget));
    $("cuentaInvitadoCrear").addEventListener("click", evento => abrirAcceso("crear", "invitado", evento.currentTarget));
    $("cuentaCambiarCuenta").addEventListener("click", evento => abrirAcceso("iniciar", "cambiar", evento.currentTarget));
    $("accesoCerrar").addEventListener("click", () => cerrarAcceso());
    $("accesoDialogo").addEventListener("click", evento => {
      if (evento.target === $("accesoDialogo") && !accediendo) cerrarAcceso();
    });
    $("accesoDialogo").addEventListener("cancel", evento => {
      if (accediendo) {
        evento.preventDefault();
        return;
      }
      setTimeout(() => cerrarAcceso(), 0);
    });
    document.querySelectorAll("[data-ir-privacidad]").forEach(enlace => {
      enlace.addEventListener("click", irPrivacidad);
    });
    $("cuentaIniciar").addEventListener("click", () => cambiarModoAcceso("iniciar"));
    $("cuentaCrear").addEventListener("click", () => cambiarModoAcceso("crear"));
    document.querySelector(".acceso-pestanas").addEventListener("keydown", evento => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(evento.key)) return;
      evento.preventDefault();
      const crear = evento.key === "End" ||
        ((evento.key === "ArrowRight" || evento.key === "ArrowLeft") && modoAcceso === "iniciar");
      cambiarModoAcceso(crear ? "crear" : "iniciar", true);
    });
    document.querySelectorAll("[data-ver-clave]").forEach(boton => {
      boton.addEventListener("click", () => {
        const entrada = $(boton.dataset.verClave);
        const mostrar = entrada.type === "password";
        entrada.type = mostrar ? "text" : "password";
        boton.setAttribute("aria-pressed", String(mostrar));
        const etiqueta = boton.getAttribute("aria-label")
          .replace(mostrar ? /^Mostrar/ : /^Ocultar/, mostrar ? "Ocultar" : "Mostrar");
        boton.setAttribute("aria-label", etiqueta);
        boton.title = etiqueta;
      });
    });
    enlazarValidacionEnVivo("cuentaCorreo", () => validarCampoAcceso("correo"));
    enlazarValidacionEnVivo("cuentaNombre", () => validarCampoAcceso("nombre"));
    enlazarValidacionEnVivo("cuentaContrasena", () => {
      pintarFortaleza();
      validarCampoAcceso("contrasena");
    });
    $("cuentaContrasena").addEventListener("input", pintarFortaleza);
    enlazarValidacionEnVivo("recuperacionCorreo", validarPedirRecuperacion);
    enlazarValidacionEnVivo("cuentaContrasenaActual", validarCambioContrasena);
    enlazarValidacionEnVivo("cuentaContrasenaNueva", validarCambioContrasena);
    enlazarValidacionEnVivo("cuentaContrasenaBorrar", validarBorrarCuenta);
    enlazarValidacionEnVivo("recuperacionContrasenaNueva", validarConfirmarRecuperacion);
    enlazarValidacionEnVivo("recuperacionContrasenaRepetida", validarConfirmarRecuperacion);
    $("cuentaFormulario").addEventListener("submit", evento => {
      evento.preventDefault();
      acceder(modoAcceso === "crear");
    });
    $("cuentaPasarLocal").addEventListener("click", async () => {
      $("cuentaEleccion").classList.add("hidden");
      sincronizacionEnEspera = false;
      await sincronizar("fusionar", true, $("cuentaPasarLocal"));
    });
    $("cuentaSoloCuenta").addEventListener("click", async () => {
      if (!confirm("Se descartará la biblioteca local de este navegador y se cargará solo la de tu cuenta. ¿Continuar?")) return;
      $("cuentaEleccion").classList.add("hidden");
      sincronizacionEnEspera = false;
      await sincronizar("soloCuenta", true, $("cuentaSoloCuenta"));
    });
    $("cuentaAhoraNo").addEventListener("click", () => {
      $("cuentaEleccion").classList.add("hidden");
      pintarCuenta();
      mensaje("Sincronización en espera. Pulsa Sincronizar ahora cuando quieras decidir.", "", "cuenta");
    });
    $("cuentaSincronizar").addEventListener("click", async () => {
      if (debeCambiarContrasena()) {
        mostrarCambioObligatorio();
        mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
        return;
      }
      if (sincronizacionEnEspera) {
        $("cuentaEleccion").classList.remove("hidden");
        $("cuentaEleccion").scrollIntoView({ behavior: comportamientoDesplazamiento(), block: "center" });
        $("cuentaPasarLocal").focus({ preventScroll: true });
        return;
      }
      await sincronizar("fusionar", true, $("cuentaSincronizar"));
    });
    $("cuentaSalir").addEventListener("click", cerrarSesion);
    $("cuentaCambioObligatorioIr").addEventListener("click", () => {
      $("cuentaAjustes").open = true;
      $("cuentaCambiarFormulario").scrollIntoView(
        { behavior: comportamientoDesplazamiento(), block: "center" });
      $("cuentaContrasenaActual").focus({ preventScroll: true });
    });
    $("cuentaCambiarFormulario").addEventListener("submit", evento => {
      evento.preventDefault();
      cambiarContrasena();
    });
    $("cuentaBorrarFormulario").addEventListener("submit", evento => {
      evento.preventDefault();
      borrarCuenta();
    });
    $("recuperacionAbrir").addEventListener("click", () => {
      const panel = $("recuperacionPanel");
      const abrir = panel.classList.contains("hidden");
      panel.classList.toggle("hidden", !abrir);
      $("recuperacionAbrir").setAttribute("aria-expanded", String(abrir));
      if (abrir) {
        if (!$("recuperacionCorreo").value) $("recuperacionCorreo").value = $("cuentaCorreo").value;
        marcarErrorCampo("recuperacionCorreo", "recuperacionCorreoError", "");
        pintarEstadoEnvioRecuperacion();
        consultarCorreoRecuperacion();
        $("recuperacionCorreo").focus();
      }
    });
    $("recuperacionFormulario").addEventListener("submit", evento => {
      evento.preventDefault();
      pedirRecuperacion();
    });
    $("recuperacionConfirmarFormulario").addEventListener("submit", evento => {
      evento.preventDefault();
      confirmarRecuperacion();
    });
    $("recuperacionCancelar").addEventListener("click", () => {
      tokenRecuperacion = "";
      $("recuperacionContrasenaNueva").value = "";
      $("recuperacionContrasenaRepetida").value = "";
      $("recuperacionConfirmarPanel").classList.add("hidden");
      if (!haySesion() && !esInvitado()) {
        mostrarBienvenida();
        mensaje("Recuperación cancelada. Tu contraseña sigue igual.", "", "bienvenida");
      } else {
        mensaje("Recuperación cancelada. Tu contraseña sigue igual.", "", "cuenta");
      }
    });
    $("bibliotecaBuscar").addEventListener("input", pintarBiblioteca);
    $("bibliotecaExportar").addEventListener("click", exportarVista);
    $("bibliotecaBorrar").addEventListener("click", borrarVista);
    $("avisoFavoritoCerrar").addEventListener("click", ocultarAvisoFavorito);
    $("avisoFavoritoVer").addEventListener("click", () => {
      const cancion = cancionAvisoFavorito;
      ocultarAvisoFavorito();
      if (cancion) abrirCancion(cancion);
    });
    $("avisoFavoritoInterruptor").addEventListener("change", evento => {
      estado.ajustes.aviso_favorito = {
        valor: evento.target.checked ? "true" : "false", actualizadoEn: Date.now()
      };
      guardarBiblioteca();
      if (!evento.target.checked) ocultarAvisoFavorito();
      mensaje(evento.target.checked
        ? "Avisos de favoritos activados."
        : "Avisos de favoritos desactivados.", "bien", "cuenta");
      programarSincronizacion();
    });
    $("copiaExportar").addEventListener("click", exportarCopia);
    $("copiaImportar").addEventListener("click", () => $("copiaArchivo").click());
    $("copiaArchivo").addEventListener("change", evento => {
      const archivo = evento.target.files && evento.target.files[0];
      evento.target.value = "";
      importarCopia(archivo);
    });
    addEventListener("storage", evento => {
      if (evento.key !== CLAVE_BIBLIOTECA || !evento.newValue) return;
      let nuevo;
      try {
        nuevo = logica.limpiarEstado(JSON.parse(evento.newValue));
      } catch {
        return;
      }
      const previo = estado;
      if (JSON.stringify(previo) === JSON.stringify(nuevo)) return;
      estado = nuevo;
      pintarTodo();
      detectarAvisoFavorito(previo, nuevo);
    });
    $("perfilFotoElegir").addEventListener("click", () => $("perfilFotoArchivo").click());
    $("perfilFotoArchivo").addEventListener("change", evento => {
      const archivo = evento.target.files && evento.target.files[0];
      evento.target.value = "";
      abrirRecorte(archivo, "cuenta");
    });
    $("perfilFotoQuitar").addEventListener("click", () => aplicarFotoCuenta(null));
    $("invitadoFotoElegir").addEventListener("click", () => $("invitadoFotoArchivo").click());
    $("invitadoFotoArchivo").addEventListener("change", evento => {
      const archivo = evento.target.files && evento.target.files[0];
      evento.target.value = "";
      abrirRecorte(archivo, "invitado");
    });
    $("invitadoFotoQuitar").addEventListener("click", () => aplicarFotoInvitado(null));
    $("fotoZoom").addEventListener("input", evento => {
      const zoomNuevo = Math.max(1, Math.min(3, Number(evento.target.value) / 100 || 1));
      const factor = zoomNuevo / zoomRecorte;
      desplazamientoRecorte = {
        x: 128 - (128 - desplazamientoRecorte.x) * factor,
        y: 128 - (128 - desplazamientoRecorte.y) * factor
      };
      zoomRecorte = zoomNuevo;
      dibujarRecorte();
    });
    const lienzoFoto = $("fotoLienzo");
    lienzoFoto.addEventListener("pointerdown", evento => {
      arrastreRecorte = { x: evento.clientX, y: evento.clientY };
      lienzoFoto.setPointerCapture(evento.pointerId);
    });
    lienzoFoto.addEventListener("pointermove", evento => {
      if (!arrastreRecorte) return;
      const escala = 256 / Math.max(1, lienzoFoto.getBoundingClientRect().width);
      desplazamientoRecorte.x += (evento.clientX - arrastreRecorte.x) * escala;
      desplazamientoRecorte.y += (evento.clientY - arrastreRecorte.y) * escala;
      arrastreRecorte = { x: evento.clientX, y: evento.clientY };
      dibujarRecorte();
    });
    lienzoFoto.addEventListener("pointerup", () => { arrastreRecorte = null; });
    lienzoFoto.addEventListener("pointercancel", () => { arrastreRecorte = null; });
    $("fotoConfirmar").addEventListener("click", confirmarRecorte);
    $("fotoCancelar").addEventListener("click", cerrarRecorte);
    $("fotoDialogo").addEventListener("cancel", evento => {
      evento.preventDefault();
      cerrarRecorte();
    });
    addEventListener("offline", () => {
      marcarSinConexion();
      if (haySesion() && hayCambiosPendientes()) programarReintentoConexion();
      pintarCuenta();
    });
    addEventListener("online", () => {
      intentosReconexion = 0;
      clearTimeout(temporizadorReconexion);
      const habiaPendientes = haySesion() && hayCambiosPendientes();
      estadoConexion = "reconectando";
      pintarConexion();
      pintarCuenta();
      if (vistaActual === "ranking") {
        rankingCargadoEn = 0;
        cargarRanking(true);
      }
      if (habiaPendientes) {
        procesarPendientesConexion().then(() => {
          if (!hayCambiosPendientes()) marcarSincronizado();
          pintarCuenta();
        });
      } else {
        estadoConexion = "enLinea";
        pintarConexion();
        pintarCuenta();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (navigator.onLine === false) {
        marcarSinConexion();
        return;
      }
      if (haySesion() && hayCambiosPendientes()) {
        estadoConexion = "reconectando";
        pintarConexion();
        procesarPendientesConexion();
      }
    });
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
      pintarPreferencias();
      programarSincronizacion();
    });
  }

  async function iniciar() {
    enlazarEventos();
    pintarModoAcceso();
    pintarTodo();
    mostrarVista(vistaDesdeHash(), { enfocar: false, desplazar: false });
    if (bienvenidaVisible) mostrarBienvenida();
    else ocultarBienvenida();
    detectarTokenRecuperacion();
    pintarConexion();
    if (!haySesion()) return;
    if (navigator.onLine === false) {
      marcarSinConexion();
      pintarTodo();
      programarReintentoConexion();
      return;
    }
    try {
      const datos = await peticion("/perfil", { autenticada: true });
      if (datos.usuario) {
        perfil = datos.usuario;
        aplicarColaFotoAlPerfil();
        guardarJson(sessionStorage, CLAVE_PERFIL, perfil);
      }
      if (logica.estadoCuenta(perfil) === "bloqueada") {
        manejarFalloCuenta({ codigoApi: "cuenta_bloqueada" });
        return;
      }
      pintarTodo();
      if (debeCambiarContrasena()) {
        mostrarCambioObligatorio();
        mensaje(logica.MENSAJE_CAMBIO_OBLIGATORIO, "error", "cuenta");
        return;
      }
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
      await procesarColaFoto();
      await sincronizar("fusionar", false);
    } catch (fallo) {
      if (fallo && fallo.sinConexion) {
        marcarSinConexion();
        pintarTodo();
        programarReintentoConexion();
      } else {
        manejarFalloCuenta(fallo);
      }
    }
  }

  iniciar();
})();
