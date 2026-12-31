package com.kebrao.radio

class PlanificadorReintentos {
    var programado: Boolean = false
        private set
    var intentos: Int = 0
        private set

    fun programar(): Long? {
        if (programado) return null
        programado = true
        val espera = ReglasConexion.esperaReintentoMs(intentos)
        intentos++
        return espera
    }

    fun ejecutar(): Boolean {
        if (!programado) return false
        programado = false
        return true
    }

    fun cancelar() {
        programado = false
        intentos = 0
    }
}

object EleccionFusion {
    fun mismaCuenta(primera: String, segunda: String): Boolean =
        primera.trim().isNotEmpty() &&
            primera.trim().equals(segunda.trim(), ignoreCase = true)

    fun debeBloquearSubida(
        correoPendiente: String,
        correoActual: String,
        descartarLocal: Boolean
    ): Boolean = !descartarLocal && mismaCuenta(correoPendiente, correoActual)

    fun pendienteAlEntrar(correoDatosLocales: String, correoActual: String): Boolean =
        correoActual.trim().isNotEmpty() && !mismaCuenta(correoDatosLocales, correoActual)
}

object EstadoExterno {
    const val CADUCIDAD_ESTADO_MS = 90_000L
    const val CADUCIDAD_TEMA_MS = 15 * 60_000L

    fun fresco(momento: Long, ahora: Long, caducidadMs: Long): Boolean =
        momento > 0L && ahora - momento in 0..caducidadMs
}

object EstadoCuenta {
    const val CODIGO_BLOQUEADA = "cuenta_bloqueada"
    const val CODIGO_CAMBIO_REQUERIDO = "cambio_contrasena_requerido"
    const val MENSAJE_BLOQUEADA =
        "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO."
    const val MENSAJE_CAMBIO_OBLIGATORIO =
        "Debes cambiar tu contraseña antes de seguir usando tu cuenta. " +
            "Tu biblioteca de este móvil no se pierde."

    fun esBloqueada(codigoApi: String): Boolean = codigoApi == CODIGO_BLOQUEADA

    fun requiereCambio(codigoApi: String): Boolean =
        codigoApi == CODIGO_CAMBIO_REQUERIDO

    fun clasificar(bloqueado: Boolean, debeCambiarContrasena: Boolean): String = when {
        bloqueado -> "bloqueada"
        debeCambiarContrasena -> "debeCambiar"
        else -> "normal"
    }
}

object PlanificacionBateria {
    const val ESPERA_VIGILANTE_SONANDO_MS = 30_000L
    const val ESPERA_VIGILANTE_CONECTANDO_MS = 10_000L
    const val REFRESCO_ESTADO_MS = 45_000L
    const val PUNTO_CONTROL_ESCUCHA_MS = 300_000L
    const val ESPERA_SINCRONIZACION_AUTOMATICA_MS = 600_000L

    fun esperaVigilanteMs(sonandoBien: Boolean): Long =
        if (sonandoBien) ESPERA_VIGILANTE_SONANDO_MS else ESPERA_VIGILANTE_CONECTANDO_MS

    fun esperaAutomaticoMs(ahora: Long, ultimoEscaneo: Long, intervaloMs: Long): Long =
        if (ultimoEscaneo <= 0L) 0L else (ultimoEscaneo + intervaloMs - ahora).coerceAtLeast(0L)

    fun tocaEscanear(ahora: Long, ultimoEscaneo: Long, intervaloMs: Long): Boolean =
        esperaAutomaticoMs(ahora, ultimoEscaneo, intervaloMs) == 0L

    fun debeRefrescarEstado(ahora: Long, ultimoRefresco: Long): Boolean =
        ultimoRefresco <= 0L || ahora - ultimoRefresco >= REFRESCO_ESTADO_MS

    fun debePublicarEstado(
        sonando: Boolean,
        quiereSonar: Boolean,
        texto: String,
        sonandoPublicado: Boolean?,
        quierePublicado: Boolean?,
        textoPublicado: String?,
        ahora: Long,
        ultimoRefresco: Long
    ): Boolean =
        sonando != sonandoPublicado || quiereSonar != quierePublicado ||
            texto != textoPublicado || debeRefrescarEstado(ahora, ultimoRefresco)
}

object ReglasAvisoFavorito {
    const val VENTANA_REPETICION_MS = 30 * 60_000L
    const val CADUCIDAD_REGISTRO_MS = 24 * 60 * 60_000L
    const val MAXIMO_REGISTROS = 100

    fun debeAvisar(
        activado: Boolean,
        eraFavoritoAntes: Boolean,
        ultimoAvisoMs: Long,
        ahoraMs: Long
    ): Boolean {
        if (!activado || !eraFavoritoAntes) return false
        if (ultimoAvisoMs <= 0L) return true
        return ahoraMs - ultimoAvisoMs >= VENTANA_REPETICION_MS
    }

    fun podarRegistros(registros: Map<String, Long>, ahoraMs: Long): Map<String, Long> =
        registros.entries
            .filter { it.value > 0L && ahoraMs - it.value < CADUCIDAD_REGISTRO_MS }
            .sortedByDescending { it.value }
            .take(MAXIMO_REGISTROS)
            .associate { it.key to it.value }
}

object ReglasCopiaSeguridad {
    const val APLICACION = "KEBRAO"
    const val VERSION_ACTUAL = 1
    const val MAXIMO_BYTES = 10 * 1024 * 1024
    const val MAXIMO_CANCIONES = 20_000
    const val MAXIMO_BORRADAS = 20_000
    const val MAXIMO_DIAS_ESTADISTICAS = 5_000
    const val TOLERANCIA_FUTURO_MS = 24 * 60 * 60_000L
    const val MOMENTO_MINIMO_CREADO_MS = 946_684_800_000L

    val CLAVES_AJUSTES_COPIA = listOf(
        "sonido_eq", "ganancia_db", "automatico", "intervalo_min",
        "aviso_favorito", "volumen_web"
    )
    const val CLAVE_AJUSTE_AVISO_FAVORITO = "aviso_favorito"
    const val CLAVE_AJUSTE_VOLUMEN_WEB = "volumen_web"

    fun momentoValido(momentoMs: Long, ahoraMs: Long, permitirCero: Boolean): Boolean {
        if (momentoMs == 0L) return permitirCero
        return momentoMs in 1L..(ahoraMs + TOLERANCIA_FUTURO_MS)
    }

    fun diaValido(dia: String): Boolean {
        if (!Regex("\\d{4}-\\d{2}-\\d{2}").matches(dia)) return false
        val partes = dia.split("-")
        val anio = partes[0].toInt()
        val mes = partes[1].toInt()
        val diaMes = partes[2].toInt()
        if (anio !in 2000..2100 || mes !in 1..12 || diaMes !in 1..31) return false
        val diasDelMes = when (mes) {
            1, 3, 5, 7, 8, 10, 12 -> 31
            4, 6, 9, 11 -> 30
            else -> if (anio % 4 == 0 && (anio % 100 != 0 || anio % 400 == 0)) 29 else 28
        }
        return diaMes <= diasDelMes
    }

    fun valorAjusteCanonico(clave: String, valor: String): String? = when (clave) {
        "sonido_eq" -> valor.takeIf { Regex("[0-3]").matches(it) }
        "ganancia_db" -> valor.takeIf { Regex("1[0-5]|[0-9]").matches(it) }
        "automatico" -> valor.takeIf { it == "true" || it == "false" }
        CLAVE_AJUSTE_AVISO_FAVORITO -> when (valor) {
            "true", "1" -> "true"
            "false", "0" -> "false"
            else -> null
        }
        "intervalo_min" -> valor.takeIf { Regex("[1235]").matches(it) }
        CLAVE_AJUSTE_VOLUMEN_WEB -> valor.takeIf { Regex("100|[0-9]{1,2}").matches(it) }
        else -> null
    }

    fun valorAjusteValido(clave: String, valor: String): Boolean =
        valorAjusteCanonico(clave, valor) != null

    fun caratulaValida(caratula: String): Boolean =
        caratula.isEmpty() || (
            caratula.length <= 2000 &&
                (caratula.startsWith("https://") || caratula.startsWith("http://")) &&
                caratula.none { it.isWhitespace() || it.isISOControl() }
            )

    fun debeAplicarAjuste(fechaImportadaMs: Long, fechaLocalMs: Long): Boolean =
        fechaImportadaMs >= fechaLocalMs

    fun contarMejoras(local: Map<String, Long>, importado: Map<String, Long>): Int =
        importado.count { (clave, valor) -> valor > (local[clave] ?: 0L) }
}

object ReglasConexion {
    const val ESPERA_SIN_RED_MS = 60_000L

    fun esperaReintentoMs(intentosPrevios: Int): Long {
        var espera = 3_000L
        repeat(intentosPrevios.coerceIn(0, 10)) {
            espera = minOf(espera * 2, 30_000L)
        }
        return espera
    }

    fun debeReanudarRadio(
        quiereSonar: Boolean,
        pausadoPorFoco: Boolean,
        hayConexion: Boolean
    ): Boolean = quiereSonar && !pausadoPorFoco && hayConexion
}

object ReglasFoto {
    const val LADO_DESTINO = 256
    const val CALIDAD_INICIAL = 85
    const val CALIDAD_MINIMA = 50
    const val MAXIMO_BYTES = 60_000
    const val MAXIMO_DATOS_URL = 160_000

    fun siguienteCalidad(calidadActual: Int, bytes: Int): Int? {
        if (bytes <= MAXIMO_BYTES) return null
        val siguiente = calidadActual - 10
        return if (siguiente >= CALIDAD_MINIMA) siguiente else null
    }

    fun datosUrlValidos(datos: String?): Boolean {
        if (datos.isNullOrBlank() || datos.length > MAXIMO_DATOS_URL) return false
        val prefijos = listOf(
            "data:image/jpeg;base64,", "data:image/jpg;base64,",
            "data:image/png;base64,", "data:image/webp;base64,"
        )
        return prefijos.any { datos.startsWith(it) } &&
            datos.substringAfter(",").isNotBlank()
    }

    fun escalaParaCubrir(
        ladoVista: Float,
        anchoImagen: Int,
        altoImagen: Int,
        ampliacion: Float
    ): Float {
        if (ladoVista <= 0f || anchoImagen <= 0 || altoImagen <= 0) return 1f
        val base = maxOf(ladoVista / anchoImagen, ladoVista / altoImagen)
        return base * ampliacion.coerceIn(1f, 3f)
    }

    fun limitarDesplazamiento(
        desplazamiento: Float,
        ladoVista: Float,
        ladoImagenEscalada: Float
    ): Float {
        val margen = (ladoImagenEscalada - ladoVista) / 2f
        if (margen <= 0f) return 0f
        return desplazamiento.coerceIn(-margen, margen)
    }

    fun origenRecorte(
        ladoVista: Float,
        ladoImagenEscalada: Float,
        desplazamiento: Float,
        escala: Float
    ): Int {
        if (escala <= 0f) return 0
        val origen = (ladoImagenEscalada - ladoVista) / 2f - desplazamiento
        return (origen / escala).toInt().coerceAtLeast(0)
    }

    fun ladoRecorte(ladoVista: Float, escala: Float): Int =
        if (escala <= 0f) 0 else (ladoVista / escala).toInt().coerceAtLeast(1)
}

object ReglasCola {
    const val MAXIMO_OPERACIONES = 200
    const val CADUCIDAD_DETECCION_MS = 6L * 24 * 60 * 60 * 1000

    val TIPOS_UNICOS = setOf("nombre", "ranking_visible", "foto_subir", "foto_quitar")

    fun deteccionCaducada(momentoMs: Long, ahoraMs: Long): Boolean =
        momentoMs <= 0L || ahoraMs - momentoMs > CADUCIDAD_DETECCION_MS

    fun esErrorDeRed(codigo: Int): Boolean = codigo == 0

    fun debeDescartarTrasError(codigo: Int): Boolean =
        codigo in 400..499 && codigo != 401 && codigo != 403 && codigo != 429
}

enum class PeriodoResumen { SEMANA, TOTAL }

data class TemaResumen(
    val artista: String,
    val titulo: String,
    val momento: Long,
    val veces: Int,
    val favorito: Boolean
)

data class DatosResumen(
    val periodo: PeriodoResumen,
    val escuchaMs: Long,
    val rachaDias: Int,
    val identificaciones: Int,
    val meGusta: Int,
    val artista: String?,
    val artistaVeces: Int,
    val temaTitulo: String?,
    val temaArtista: String?,
    val temaVeces: Int,
    val vacio: Boolean
)

data class OpcionesResumen(
    val incluirNombre: Boolean = false,
    val incluirFoto: Boolean = false,
    val incluirArtista: Boolean = true,
    val incluirTema: Boolean = true
)

object ReglasResumen {
    const val ESLOGAN = "El breakbeat no para. Tú tampoco."

    fun calcular(
        periodo: PeriodoResumen,
        escuchaPorDia: Map<String, Long>,
        identificacionesPorDia: Map<String, Int>,
        meGustaPorDia: Map<String, Int>,
        identificacionesTotales: Int,
        temas: List<TemaResumen>,
        diasSemana: List<String>,
        clavesRecientes: List<String>,
        desdeSemanaMs: Long,
        ahoraMs: Long
    ): DatosResumen {
        val escuchaMs = when (periodo) {
            PeriodoResumen.SEMANA -> diasSemana.sumOf {
                (escuchaPorDia[it] ?: 0L).coerceAtLeast(0L)
            }
            PeriodoResumen.TOTAL -> escuchaPorDia.values.sumOf { it.coerceAtLeast(0L) }
        }
        val identificaciones = when (periodo) {
            PeriodoResumen.SEMANA -> diasSemana.sumOf {
                (identificacionesPorDia[it] ?: 0).coerceAtLeast(0)
            }
            PeriodoResumen.TOTAL -> identificacionesTotales.coerceAtLeast(0)
        }
        val meGusta = when (periodo) {
            PeriodoResumen.SEMANA -> diasSemana.sumOf {
                (meGustaPorDia[it] ?: 0).coerceAtLeast(0)
            }
            PeriodoResumen.TOTAL -> temas.count { it.favorito }
        }
        val temasPeriodo = when (periodo) {
            PeriodoResumen.SEMANA -> temas.filter {
                it.momento in desdeSemanaMs..ahoraMs
            }
            PeriodoResumen.TOTAL -> temas
        }
        val artista = temasPeriodo
            .filter { it.artista.isNotBlank() }
            .groupBy { it.artista.trim() }
            .map { (nombre, canciones) ->
                Triple(
                    nombre,
                    canciones.sumOf { it.veces.coerceAtLeast(0) },
                    canciones.maxOf { it.momento }
                )
            }
            .filter { it.second > 0 }
            .sortedWith(
                compareByDescending<Triple<String, Int, Long>> { it.second }
                    .thenByDescending { it.third }
                    .thenBy { it.first.lowercase() }
            )
            .firstOrNull()
        val tema = temasPeriodo
            .filter { it.titulo.isNotBlank() || it.artista.isNotBlank() }
            .filter { it.veces > 0 }
            .sortedWith(
                compareByDescending<TemaResumen> { it.veces }
                    .thenByDescending { it.momento }
                    .thenBy { it.titulo.lowercase() }
            )
            .firstOrNull()
        val temaTitulo = tema?.let { it.titulo.trim().ifBlank { it.artista.trim() } }
        val temaArtista = tema?.takeIf { it.titulo.isNotBlank() }
            ?.artista?.trim()?.ifBlank { null }
        return DatosResumen(
            periodo = periodo,
            escuchaMs = escuchaMs,
            rachaDias = racha(escuchaPorDia, clavesRecientes),
            identificaciones = identificaciones,
            meGusta = meGusta,
            artista = artista?.first,
            artistaVeces = artista?.second ?: 0,
            temaTitulo = temaTitulo,
            temaArtista = temaArtista,
            temaVeces = tema?.veces ?: 0,
            vacio = escuchaMs <= 0L && identificaciones <= 0 && meGusta <= 0 &&
                artista == null && tema == null
        )
    }

    fun racha(escuchaPorDia: Map<String, Long>, clavesDescendentes: List<String>): Int {
        var indice = 0
        if (clavesDescendentes.isNotEmpty() &&
            (escuchaPorDia[clavesDescendentes[0]] ?: 0L) <= 0L
        ) {
            indice = 1
        }
        var dias = 0
        while (indice < clavesDescendentes.size &&
            (escuchaPorDia[clavesDescendentes[indice]] ?: 0L) > 0L
        ) {
            dias++
            indice++
        }
        return dias
    }

    fun formatearDuracion(milisegundos: Long): String {
        if (milisegundos <= 0L) return "0 min"
        val minutosTotales = milisegundos / 60_000L
        if (minutosTotales < 1L) return "menos de 1 min"
        if (minutosTotales < 60L) return "$minutosTotales min"
        val horas = minutosTotales / 60L
        val minutos = minutosTotales % 60L
        return if (minutos == 0L) "$horas h" else "$horas h $minutos min"
    }

    fun formatearRacha(dias: Int): String =
        if (dias == 1) "1 día" else "${dias.coerceAtLeast(0)} días"

    fun formatearVeces(veces: Int): String =
        if (veces == 1) "1 identificación" else "$veces identificaciones"

    fun textoPeriodo(periodo: PeriodoResumen): String = when (periodo) {
        PeriodoResumen.SEMANA -> "Últimos 7 días"
        PeriodoResumen.TOTAL -> "Total"
    }

    fun etiquetaEscucha(periodo: PeriodoResumen): String = when (periodo) {
        PeriodoResumen.SEMANA -> "de breakbeat en los últimos 7 días"
        PeriodoResumen.TOTAL -> "de breakbeat en total"
    }

    fun etiquetaMeGusta(periodo: PeriodoResumen): String = when (periodo) {
        PeriodoResumen.SEMANA -> "Me gusta nuevos"
        PeriodoResumen.TOTAL -> "En Me gusta"
    }

    fun etiquetaArtista(periodo: PeriodoResumen): String = when (periodo) {
        PeriodoResumen.SEMANA -> "Artista más repetido, oído esta semana"
        PeriodoResumen.TOTAL -> "Artista más oído"
    }

    fun etiquetaTema(periodo: PeriodoResumen): String = when (periodo) {
        PeriodoResumen.SEMANA -> "Tema más repetido, oído esta semana"
        PeriodoResumen.TOTAL -> "Tema más repetido"
    }

    fun tituloVacio(periodo: PeriodoResumen): String = when (periodo) {
        PeriodoResumen.SEMANA -> "Esta semana todavía hay poco que contar."
        PeriodoResumen.TOTAL -> "Todavía hay poco que contar."
    }

    fun textoVacio(periodo: PeriodoResumen): String = when (periodo) {
        PeriodoResumen.SEMANA ->
            "Pon la radio un rato, identifica temas y vuelve a por tu resumen."
        PeriodoResumen.TOTAL ->
            "Pon la radio, identifica temas y vuelve a por tu resumen."
    }

    fun nombreVisible(nombreGuardado: String, incluirNombre: Boolean): String? =
        if (incluirNombre) nombreGuardado.trim().ifBlank { null } else null

    fun fotoVisible(hayFoto: Boolean, incluirFoto: Boolean): Boolean =
        hayFoto && incluirFoto

    fun textoCompartir(): String = "Mi resumen en KEBRAO. $ESLOGAN"
}
