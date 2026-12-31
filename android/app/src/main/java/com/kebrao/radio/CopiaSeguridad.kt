package com.kebrao.radio

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.text.SimpleDateFormat
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Date
import java.util.Locale

class ExcepcionCopia(mensaje: String) : Exception(mensaje)

data class AjusteCopia(val valor: String, val actualizadoEn: Long)

data class DiaEstadisticasCopia(
    val dia: String,
    val milisegundosEscucha: Long,
    val identificaciones: Int,
    val aciertos: Int,
    val meGusta: Int
)

data class EstadisticasCopia(
    val inicio: Long,
    val dias: List<DiaEstadisticasCopia>,
    val escuchaPorHoraMs: LongArray,
    val intentos: Int,
    val correctas: Int
)

data class CopiaValidada(
    val creadoEn: Long,
    val origen: String,
    val canciones: List<TemaReconocido>,
    val borradas: List<TemaBorrado>,
    val estadisticas: EstadisticasCopia,
    val ajustes: Map<String, AjusteCopia>
)

data class ResumenExportacion(
    val canciones: Int,
    val favoritos: Int,
    val borradas: Int
)

data class CopiaCreada(val texto: String, val resumen: ResumenExportacion)

data class ResumenImportacion(
    val cancionesArchivo: Int,
    val favoritosArchivo: Int,
    val cancionesNuevas: Int,
    val favoritosNuevos: Int,
    val borradasArchivo: Int,
    val diasEscuchaActualizados: Int,
    val ajustesActualizados: Int,
    val ajustesArchivo: Int,
    val totalCanciones: Int,
    val totalFavoritos: Int
)

object CopiaSeguridad {
    private val CLAVES_RAIZ = setOf(
        "aplicacion", "versionCopia", "creadoEn", "origen", "canciones",
        "borradas", "estadisticas", "ajustes"
    )
    private val CLAVES_CANCION = setOf(
        "artista", "titulo", "momento", "actualizadoEn", "favorito", "caratula",
        "veces", "genero", "album", "sello", "lanzamiento", "letra"
    )
    private val CLAVES_BORRADA = setOf("artista", "titulo", "borradoEn")
    private val CLAVES_ESTADISTICAS = setOf(
        "inicio", "dias", "escuchaPorHoraMs", "intentos", "correctas"
    )
    private val CLAVES_DIA = setOf(
        "dia", "milisegundosEscucha", "identificaciones", "aciertos", "meGusta"
    )
    private val CLAVES_AJUSTE = setOf("valor", "actualizadoEn")
    private val FORMATO_CREADO_EN = DateTimeFormatter
        .ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'")
        .withZone(ZoneOffset.UTC)
    private val PATRON_CREADO_EN = Regex(
        "\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,3})?Z"
    )

    fun nombreArchivoSugerido(ahoraMs: Long): String {
        val fecha = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(ahoraMs))
        return "kebrao-copia-$fecha.json"
    }

    fun crearTexto(contexto: Context): CopiaCreada {
        val ajustes = Cuenta.ajustesParaCopia(contexto).toMutableMap()
        ajustes[ReglasCopiaSeguridad.CLAVE_AJUSTE_AVISO_FAVORITO] =
            AvisosFavorito.activado(contexto).toString() to
                AvisosFavorito.actualizadoEn(contexto)
        return crearTextoDesdeDatos(
            HistorialTemas.leer(contexto),
            HistorialTemas.leerBorradas(contexto),
            Estadisticas.leer(contexto),
            ajustes,
            System.currentTimeMillis()
        )
    }

    fun crearTextoDesdeDatos(
        cancionesLocales: List<TemaReconocido>,
        borradasLocales: List<TemaBorrado>,
        datos: DatosEstadisticas,
        ajustesLocales: Map<String, Pair<String, Long>>,
        creadoEnMs: Long
    ): CopiaCreada {
        val canciones = sanearCanciones(cancionesLocales, creadoEnMs)
        val borradas = sanearBorradas(borradasLocales, creadoEnMs)
        val arregloCanciones = JSONArray()
        canciones.forEach { tema ->
            arregloCanciones.put(
                JSONObject()
                    .put("artista", tema.artista)
                    .put("titulo", tema.titulo)
                    .put("momento", tema.momento)
                    .put("actualizadoEn", tema.actualizadoEn)
                    .put("favorito", tema.favorito)
                    .put("caratula", tema.caratula)
                    .put("veces", tema.veces)
                    .put("genero", tema.genero)
                    .put("album", tema.album)
                    .put("sello", tema.sello)
                    .put("lanzamiento", tema.lanzamiento)
                    .put("letra", tema.letra)
            )
        }
        val arregloBorradas = JSONArray()
        borradas.forEach { borrada ->
            arregloBorradas.put(
                JSONObject()
                    .put("artista", borrada.artista)
                    .put("titulo", borrada.titulo)
                    .put("borradoEn", borrada.borradoEn)
            )
        }
        val arregloDias = JSONArray()
        diasParaExportar(datos).forEach { dia ->
            arregloDias.put(
                JSONObject()
                    .put("dia", dia.dia)
                    .put("milisegundosEscucha", dia.milisegundosEscucha)
                    .put("identificaciones", dia.identificaciones)
                    .put("aciertos", dia.aciertos)
                    .put("meGusta", dia.meGusta)
            )
        }
        val escuchaPorHoraMs = JSONArray()
        for (hora in 0 until 24) {
            escuchaPorHoraMs.put(
                datos.escuchaPorHora.getOrElse(hora) { 0L }
                    .coerceIn(0L, 34_560_000_000L)
            )
        }
        val estadisticas = JSONObject()
            .put("inicio", momentoParaExportar(datos.inicio, creadoEnMs))
            .put("dias", arregloDias)
            .put("escuchaPorHoraMs", escuchaPorHoraMs)
            .put("intentos", datos.intentosIdentificacion.coerceIn(0, 10_000_000))
            .put("correctas", datos.identificacionesCorrectas.coerceIn(0, 10_000_000))
        val ajustes = JSONObject()
        ReglasCopiaSeguridad.CLAVES_AJUSTES_COPIA.forEach { clave ->
            val entrada = ajustesLocales[clave] ?: return@forEach
            val valor = ReglasCopiaSeguridad.valorAjusteCanonico(clave, entrada.first)
                ?: return@forEach
            ajustes.put(
                clave,
                JSONObject()
                    .put("valor", valor)
                    .put("actualizadoEn", momentoParaExportar(entrada.second, creadoEnMs))
            )
        }
        val raiz = JSONObject()
            .put("aplicacion", ReglasCopiaSeguridad.APLICACION)
            .put("versionCopia", ReglasCopiaSeguridad.VERSION_ACTUAL)
            .put("creadoEn", FORMATO_CREADO_EN.format(Instant.ofEpochMilli(creadoEnMs)))
            .put("origen", "app")
            .put("canciones", arregloCanciones)
            .put("borradas", arregloBorradas)
            .put("estadisticas", estadisticas)
            .put("ajustes", ajustes)
        return CopiaCreada(
            raiz.toString(2),
            ResumenExportacion(
                canciones.size,
                canciones.count { it.favorito },
                borradas.size
            )
        )
    }

    fun leerTextoLimitado(entrada: InputStream): String {
        val salida = java.io.ByteArrayOutputStream()
        val bufer = ByteArray(16384)
        var total = 0
        while (true) {
            val leidos = entrada.read(bufer)
            if (leidos < 0) break
            total += leidos
            if (total > ReglasCopiaSeguridad.MAXIMO_BYTES) {
                throw ExcepcionCopia(
                    "El archivo es demasiado grande para ser una copia de KEBRAO."
                )
            }
            salida.write(bufer, 0, leidos)
        }
        val texto = try {
            Charsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(salida.toByteArray()))
                .toString()
        } catch (_: Exception) {
            throw ExcepcionCopia("El archivo no contiene una copia válida de KEBRAO.")
        }
        return texto.removePrefix("\uFEFF")
    }

    fun leerYValidar(texto: String, ahoraMs: Long = System.currentTimeMillis()): CopiaValidada {
        val raiz = try {
            JSONObject(texto)
        } catch (_: Exception) {
            throw ExcepcionCopia("El archivo no contiene una copia válida de KEBRAO.")
        }
        exigirClaves(raiz, CLAVES_RAIZ, "la copia")
        if (textoDe(raiz, "aplicacion", 40, "la copia") !=
            ReglasCopiaSeguridad.APLICACION
        ) {
            throw ExcepcionCopia("Este archivo no es una copia de seguridad de KEBRAO.")
        }
        val version = largoDe(raiz, "versionCopia", "la copia")
        if (version > ReglasCopiaSeguridad.VERSION_ACTUAL) {
            throw ExcepcionCopia(
                "Esta copia se creó con una versión más reciente de KEBRAO. " +
                    "Actualiza la app para importarla."
            )
        }
        if (version < 1L) {
            throw ExcepcionCopia("La copia no es válida: la versión no es correcta.")
        }
        val creadoEnTexto = textoDe(raiz, "creadoEn", 40, "la copia")
        val creadoEn = if (PATRON_CREADO_EN.matches(creadoEnTexto)) {
            try {
                Instant.parse(creadoEnTexto).toEpochMilli()
            } catch (_: Exception) {
                -1L
            }
        } else {
            -1L
        }
        if (creadoEn < ReglasCopiaSeguridad.MOMENTO_MINIMO_CREADO_MS ||
            creadoEn > ahoraMs + ReglasCopiaSeguridad.TOLERANCIA_FUTURO_MS
        ) {
            throw ExcepcionCopia("La copia no es válida: la fecha de creación no es correcta.")
        }
        val origen = textoDe(raiz, "origen", 20, "la copia")
        if (origen != "app" && origen != "web") {
            throw ExcepcionCopia("La copia no es válida: el origen no es correcto.")
        }
        return CopiaValidada(
            creadoEn,
            origen,
            leerCanciones(arregloDe(raiz, "canciones", "la copia"), ahoraMs),
            leerBorradas(arregloDe(raiz, "borradas", "la copia"), ahoraMs),
            leerEstadisticas(objetoDe(raiz, "estadisticas", "la copia"), ahoraMs),
            leerAjustes(objetoDe(raiz, "ajustes", "la copia"), ahoraMs)
        )
    }

    fun aplicar(contexto: Context, copia: CopiaValidada): ResumenImportacion {
        val antes = HistorialTemas.leer(contexto)
        val clavesAntes = antes.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val favoritosAntes = antes.filter { it.favorito }.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val clavesArchivo = copia.canciones.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val favoritosArchivo = copia.canciones.filter { it.favorito }.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        HistorialTemas.reemplazarDesdeSincronizacion(
            contexto,
            antes + copia.canciones,
            HistorialTemas.leerBorradas(contexto) + copia.borradas
        )
        val despues = HistorialTemas.leer(contexto)
        val clavesDespues = despues.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val favoritosDespues = despues.filter { it.favorito }.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val escuchaPorDia = copia.estadisticas.dias.associate {
            it.dia to it.milisegundosEscucha
        }
        val datosAntes = Estadisticas.leer(contexto)
        val diasActualizados = ReglasCopiaSeguridad.contarMejoras(
            datosAntes.escuchaPorDia,
            escuchaPorDia
        )
        Estadisticas.fusionarDesdeSincronizacion(
            contexto,
            escuchaPorDia,
            copia.estadisticas.dias.associate { it.dia to it.aciertos },
            copia.estadisticas.dias.associate { it.dia to it.meGusta },
            copia.estadisticas.escuchaPorHoraMs,
            copia.estadisticas.intentos,
            copia.estadisticas.correctas,
            copia.estadisticas.inicio
        )
        var ajustesActualizados = 0
        copia.ajustes.forEach { (clave, ajuste) ->
            val aplicado = if (clave == ReglasCopiaSeguridad.CLAVE_AJUSTE_AVISO_FAVORITO) {
                val valor = ajuste.valor.toBoolean()
                if (ReglasCopiaSeguridad.debeAplicarAjuste(
                        ajuste.actualizadoEn,
                        AvisosFavorito.actualizadoEn(contexto)
                    ) && valor != AvisosFavorito.activado(contexto)
                ) {
                    AvisosFavorito.guardarActivado(contexto, valor)
                    true
                } else {
                    false
                }
            } else {
                Cuenta.aplicarAjusteCopia(contexto, clave, ajuste.valor, ajuste.actualizadoEn)
            }
            if (aplicado) ajustesActualizados++
        }
        Cuenta.sincronizarEnSegundoPlano(contexto)
        return ResumenImportacion(
            clavesArchivo.size,
            favoritosArchivo.size,
            clavesArchivo.count { it !in clavesAntes && it in clavesDespues },
            favoritosArchivo.count { it !in favoritosAntes && it in favoritosDespues },
            copia.borradas.map {
                HistorialTemas.claveNormalizada(it.artista, it.titulo)
            }.toSet().size,
            diasActualizados,
            ajustesActualizados,
            copia.ajustes.size,
            despues.size,
            despues.count { it.favorito }
        )
    }

    private fun momentoParaExportar(momentoMs: Long, creadoEnMs: Long): Long =
        momentoMs.coerceIn(0L, creadoEnMs + ReglasCopiaSeguridad.TOLERANCIA_FUTURO_MS)

    private fun textoParaExportar(texto: String, maximo: Int): String =
        texto.trim().filterNot { it.isISOControl() }.take(maximo).trim()

    private fun sanearCanciones(
        locales: List<TemaReconocido>,
        creadoEnMs: Long
    ): List<TemaReconocido> {
        val mapa = LinkedHashMap<String, TemaReconocido>()
        locales.forEach { tema ->
            val artista = textoParaExportar(tema.artista, 300)
            val titulo = textoParaExportar(tema.titulo, 300)
            if (artista.isBlank() || titulo.isBlank()) return@forEach
            val caratula = tema.caratula.trim()
            val saneada = tema.copy(
                artista = artista,
                titulo = titulo,
                momento = momentoParaExportar(tema.momento, creadoEnMs),
                favorito = tema.favorito,
                caratula = if (ReglasCopiaSeguridad.caratulaValida(caratula)) {
                    caratula
                } else {
                    ""
                },
                veces = tema.veces.coerceIn(1, 1_000_000),
                genero = textoParaExportar(tema.genero, 300),
                album = textoParaExportar(tema.album, 300),
                sello = textoParaExportar(tema.sello, 300),
                lanzamiento = textoParaExportar(tema.lanzamiento, 300),
                letra = tema.letra.take(30_000),
                actualizadoEn = momentoParaExportar(tema.actualizadoEn, creadoEnMs)
            )
            val clave = HistorialTemas.claveNormalizada(artista, titulo)
            val previa = mapa[clave]
            mapa[clave] = if (previa == null) saneada else fusionarSaneadas(previa, saneada)
        }
        return mapa.values.sortedByDescending { it.momento }
            .take(ReglasCopiaSeguridad.MAXIMO_CANCIONES)
    }

    private fun fusionarSaneadas(
        previa: TemaReconocido,
        nueva: TemaReconocido
    ): TemaReconocido {
        val reciente = if (nueva.actualizadoEn >= previa.actualizadoEn) nueva else previa
        val otra = if (reciente === nueva) previa else nueva
        return reciente.copy(
            momento = maxOf(previa.momento, nueva.momento),
            favorito = if (nueva.actualizadoEn == previa.actualizadoEn) {
                previa.favorito || nueva.favorito
            } else {
                reciente.favorito
            },
            caratula = reciente.caratula.ifEmpty { otra.caratula },
            veces = maxOf(previa.veces, nueva.veces),
            genero = reciente.genero.ifEmpty { otra.genero },
            album = reciente.album.ifEmpty { otra.album },
            sello = reciente.sello.ifEmpty { otra.sello },
            lanzamiento = reciente.lanzamiento.ifEmpty { otra.lanzamiento },
            letra = reciente.letra.ifEmpty { otra.letra },
            actualizadoEn = maxOf(previa.actualizadoEn, nueva.actualizadoEn)
        )
    }

    private fun sanearBorradas(
        locales: List<TemaBorrado>,
        creadoEnMs: Long
    ): List<TemaBorrado> {
        val mapa = LinkedHashMap<String, TemaBorrado>()
        locales.forEach { borrada ->
            val artista = textoParaExportar(borrada.artista, 300)
            val titulo = textoParaExportar(borrada.titulo, 300)
            if (artista.isBlank() || titulo.isBlank()) return@forEach
            val saneada = TemaBorrado(
                artista,
                titulo,
                momentoParaExportar(borrada.borradoEn, creadoEnMs)
            )
            val clave = HistorialTemas.claveNormalizada(artista, titulo)
            val previa = mapa[clave]
            if (previa == null || saneada.borradoEn > previa.borradoEn) {
                mapa[clave] = saneada
            }
        }
        return mapa.values.sortedByDescending { it.borradoEn }
            .take(ReglasCopiaSeguridad.MAXIMO_BORRADAS)
    }

    private fun diasParaExportar(datos: DatosEstadisticas): List<DiaEstadisticasCopia> {
        val dias = (
            datos.escuchaPorDia.keys + datos.identificacionesPorDia.keys +
                datos.meGustaPorDia.keys
            ).filter { ReglasCopiaSeguridad.diaValido(it) }.sorted()
        return dias.map { dia ->
            val aciertos = (datos.identificacionesPorDia[dia] ?: 0)
                .coerceIn(0, 1_000_000)
            DiaEstadisticasCopia(
                dia,
                (datos.escuchaPorDia[dia] ?: 0L).coerceIn(0L, 172_800_000L),
                aciertos,
                aciertos,
                (datos.meGustaPorDia[dia] ?: 0).coerceIn(0, 1_000_000)
            )
        }.filter {
            it.milisegundosEscucha > 0L || it.identificaciones > 0 ||
                it.aciertos > 0 || it.meGusta > 0
        }
    }

    private fun leerCanciones(arreglo: JSONArray, ahoraMs: Long): List<TemaReconocido> {
        if (arreglo.length() > ReglasCopiaSeguridad.MAXIMO_CANCIONES) {
            throw ExcepcionCopia("La copia no es válida: contiene demasiadas canciones.")
        }
        val claves = mutableSetOf<String>()
        return List(arreglo.length()) { indice ->
            val donde = "la canción ${indice + 1}"
            val objeto = arreglo.opt(indice) as? JSONObject
                ?: throw ExcepcionCopia("La copia no es válida: $donde no tiene el formato correcto.")
            exigirClaves(objeto, CLAVES_CANCION, donde)
            val artista = textoDe(objeto, "artista", 300, donde).trim()
            val titulo = textoDe(objeto, "titulo", 300, donde).trim()
            if (artista.isBlank() || titulo.isBlank() ||
                artista.any { it.isISOControl() } || titulo.any { it.isISOControl() }
            ) {
                throw ExcepcionCopia("La copia no es válida: $donde no tiene artista o título válido.")
            }
            if (!claves.add(HistorialTemas.claveNormalizada(artista, titulo))) {
                throw ExcepcionCopia("La copia no es válida: $donde está duplicada.")
            }
            val momento = largoDe(objeto, "momento", donde)
            val actualizadoEn = largoDe(objeto, "actualizadoEn", donde)
            if (!ReglasCopiaSeguridad.momentoValido(momento, ahoraMs, true) ||
                !ReglasCopiaSeguridad.momentoValido(actualizadoEn, ahoraMs, true)
            ) {
                throw ExcepcionCopia("La copia no es válida: la fecha de $donde no es correcta.")
            }
            val caratula = textoDe(objeto, "caratula", 2000, donde).trim()
            if (!ReglasCopiaSeguridad.caratulaValida(caratula)) {
                throw ExcepcionCopia("La copia no es válida: la carátula de $donde no es correcta.")
            }
            val veces = largoDe(objeto, "veces", donde)
            if (veces !in 1L..1_000_000L) {
                throw ExcepcionCopia("La copia no es válida: las veces de $donde no son correctas.")
            }
            TemaReconocido(
                artista = artista,
                titulo = titulo,
                momento = momento,
                favorito = booleanoDe(objeto, "favorito", donde),
                caratula = caratula,
                veces = veces.toInt(),
                genero = textoCortoDe(objeto, "genero", donde),
                album = textoCortoDe(objeto, "album", donde),
                sello = textoCortoDe(objeto, "sello", donde),
                lanzamiento = textoCortoDe(objeto, "lanzamiento", donde),
                letra = textoDe(objeto, "letra", 30_000, donde),
                actualizadoEn = actualizadoEn
            )
        }
    }

    private fun textoCortoDe(objeto: JSONObject, clave: String, donde: String): String {
        val texto = textoDe(objeto, clave, 300, donde).trim()
        if (texto.any { it.isISOControl() }) {
            throw ExcepcionCopia("La copia no es válida: «$clave» de $donde no es correcto.")
        }
        return texto
    }

    private fun leerBorradas(arreglo: JSONArray, ahoraMs: Long): List<TemaBorrado> {
        if (arreglo.length() > ReglasCopiaSeguridad.MAXIMO_BORRADAS) {
            throw ExcepcionCopia("La copia no es válida: contiene demasiadas canciones borradas.")
        }
        val claves = mutableSetOf<String>()
        return List(arreglo.length()) { indice ->
            val donde = "la canción borrada ${indice + 1}"
            val objeto = arreglo.opt(indice) as? JSONObject
                ?: throw ExcepcionCopia("La copia no es válida: $donde no tiene el formato correcto.")
            exigirClaves(objeto, CLAVES_BORRADA, donde)
            val artista = textoDe(objeto, "artista", 300, donde).trim()
            val titulo = textoDe(objeto, "titulo", 300, donde).trim()
            if (artista.isBlank() || titulo.isBlank() ||
                artista.any { it.isISOControl() } || titulo.any { it.isISOControl() }
            ) {
                throw ExcepcionCopia("La copia no es válida: $donde no tiene artista o título válido.")
            }
            if (!claves.add(HistorialTemas.claveNormalizada(artista, titulo))) {
                throw ExcepcionCopia("La copia no es válida: $donde está duplicada.")
            }
            val borradoEn = largoDe(objeto, "borradoEn", donde)
            if (!ReglasCopiaSeguridad.momentoValido(borradoEn, ahoraMs, true)) {
                throw ExcepcionCopia("La copia no es válida: la fecha de $donde no es correcta.")
            }
            TemaBorrado(artista, titulo, borradoEn)
        }
    }

    private fun leerEstadisticas(objeto: JSONObject, ahoraMs: Long): EstadisticasCopia {
        val donde = "las estadísticas"
        exigirClaves(objeto, CLAVES_ESTADISTICAS, donde)
        val inicio = largoDe(objeto, "inicio", donde)
        if (!ReglasCopiaSeguridad.momentoValido(inicio, ahoraMs, true)) {
            throw ExcepcionCopia("La copia no es válida: la fecha de inicio no es correcta.")
        }
        val arregloDias = arregloDe(objeto, "dias", donde)
        if (arregloDias.length() > ReglasCopiaSeguridad.MAXIMO_DIAS_ESTADISTICAS) {
            throw ExcepcionCopia("La copia no es válida: las estadísticas ocupan demasiados días.")
        }
        val diasVistos = mutableSetOf<String>()
        val dias = List(arregloDias.length()) { indice ->
            val dondeDia = "el día de estadísticas ${indice + 1}"
            val objetoDia = arregloDias.opt(indice) as? JSONObject
                ?: throw ExcepcionCopia(
                    "La copia no es válida: $dondeDia no tiene el formato correcto."
                )
            exigirClaves(objetoDia, CLAVES_DIA, dondeDia)
            val dia = textoDe(objetoDia, "dia", 10, dondeDia)
            if (!ReglasCopiaSeguridad.diaValido(dia)) {
                throw ExcepcionCopia("La copia no es válida: el día «$dia» no es correcto.")
            }
            if (!diasVistos.add(dia)) {
                throw ExcepcionCopia("La copia no es válida: el día «$dia» está duplicado.")
            }
            val milisegundos = largoDe(objetoDia, "milisegundosEscucha", dondeDia)
            if (milisegundos !in 0L..172_800_000L) {
                throw ExcepcionCopia(
                    "La copia no es válida: la escucha del día «$dia» no es correcta."
                )
            }
            DiaEstadisticasCopia(
                dia,
                milisegundos,
                recuentoDe(objetoDia, "identificaciones", dondeDia),
                recuentoDe(objetoDia, "aciertos", dondeDia),
                recuentoDe(objetoDia, "meGusta", dondeDia)
            )
        }
        val escuchaPorHoraArreglo = arregloDe(objeto, "escuchaPorHoraMs", donde)
        if (escuchaPorHoraArreglo.length() != 24) {
            throw ExcepcionCopia("La copia no es válida: la escucha por hora no es correcta.")
        }
        val escuchaPorHoraMs = LongArray(24) { hora ->
            val valor = largoEnArreglo(escuchaPorHoraArreglo, hora, donde)
            if (valor !in 0L..34_560_000_000L) {
                throw ExcepcionCopia("La copia no es válida: la escucha por hora no es correcta.")
            }
            valor
        }
        val intentos = largoDe(objeto, "intentos", donde)
        val correctas = largoDe(objeto, "correctas", donde)
        if (intentos !in 0L..10_000_000L || correctas !in 0L..10_000_000L) {
            throw ExcepcionCopia("La copia no es válida: las identificaciones no son correctas.")
        }
        return EstadisticasCopia(
            inicio,
            dias,
            escuchaPorHoraMs,
            intentos.toInt(),
            correctas.toInt()
        )
    }

    private fun recuentoDe(objeto: JSONObject, clave: String, donde: String): Int {
        val valor = largoDe(objeto, clave, donde)
        if (valor !in 0L..1_000_000L) {
            throw ExcepcionCopia("La copia no es válida: «$clave» de $donde no es correcto.")
        }
        return valor.toInt()
    }

    private fun leerAjustes(objeto: JSONObject, ahoraMs: Long): Map<String, AjusteCopia> {
        val permitidas = ReglasCopiaSeguridad.CLAVES_AJUSTES_COPIA.toSet()
        val claves = clavesDe(objeto)
        if (!permitidas.containsAll(claves)) {
            throw ExcepcionCopia("La copia no es válida: contiene un ajuste no reconocido.")
        }
        return claves.associateWith { clave ->
            val donde = "«$clave»"
            val entrada = objetoDe(objeto, clave, "los ajustes")
            exigirClaves(entrada, CLAVES_AJUSTE, donde)
            val valorCrudo = textoDe(entrada, "valor", 20, donde)
            val valor = ReglasCopiaSeguridad.valorAjusteCanonico(clave, valorCrudo)
                ?: throw ExcepcionCopia(
                    "La copia no es válida: el valor de $donde no es correcto."
                )
            val actualizadoEn = largoDe(entrada, "actualizadoEn", donde)
            if (!ReglasCopiaSeguridad.momentoValido(actualizadoEn, ahoraMs, true)) {
                throw ExcepcionCopia("La copia no es válida: la fecha de $donde no es correcta.")
            }
            AjusteCopia(valor, actualizadoEn)
        }
    }

    private fun clavesDe(objeto: JSONObject): Set<String> =
        objeto.keys().asSequence().toSet()

    private fun exigirClaves(objeto: JSONObject, esperadas: Set<String>, donde: String) {
        val claves = clavesDe(objeto)
        if (claves != esperadas) {
            throw ExcepcionCopia(
                "La copia no es válida: $donde no tiene los datos esperados."
            )
        }
    }

    private fun textoDe(objeto: JSONObject, clave: String, maximo: Int, donde: String): String {
        val valor = objeto.opt(clave)
        if (valor !is String || valor.length > maximo) {
            throw ExcepcionCopia("La copia no es válida: «$clave» de $donde no es correcto.")
        }
        return valor
    }

    private fun largoDe(objeto: JSONObject, clave: String, donde: String): Long {
        return when (val valor = objeto.opt(clave)) {
            is Int -> valor.toLong()
            is Long -> valor
            else -> throw ExcepcionCopia(
                "La copia no es válida: «$clave» de $donde no es correcto."
            )
        }
    }

    private fun largoEnArreglo(arreglo: JSONArray, indice: Int, donde: String): Long {
        return when (val valor = arreglo.opt(indice)) {
            is Int -> valor.toLong()
            is Long -> valor
            else -> throw ExcepcionCopia(
                "La copia no es válida: un valor de $donde no es correcto."
            )
        }
    }

    private fun booleanoDe(objeto: JSONObject, clave: String, donde: String): Boolean {
        val valor = objeto.opt(clave)
        if (valor !is Boolean) {
            throw ExcepcionCopia("La copia no es válida: «$clave» de $donde no es correcto.")
        }
        return valor
    }

    private fun objetoDe(objeto: JSONObject, clave: String, donde: String): JSONObject {
        val valor = objeto.opt(clave)
        if (valor !is JSONObject) {
            throw ExcepcionCopia("La copia no es válida: «$clave» de $donde no es correcto.")
        }
        return valor
    }

    private fun arregloDe(objeto: JSONObject, clave: String, donde: String): JSONArray {
        val valor = objeto.opt(clave)
        if (valor !is JSONArray) {
            throw ExcepcionCopia("La copia no es válida: «$clave» de $donde no es correcto.")
        }
        return valor
    }
}
