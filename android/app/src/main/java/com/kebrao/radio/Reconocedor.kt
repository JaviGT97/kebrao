package com.kebrao.radio

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaCodec
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.widget.ImageView
import android.media.MediaExtractor
import android.media.MediaFormat
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.text.Normalizer
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.zip.CRC32
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin

data class TemaReconocido(
    val artista: String,
    val titulo: String,
    val momento: Long,
    val favorito: Boolean = false,
    val caratula: String = "",
    val veces: Int = 1,
    val genero: String = "",
    val album: String = "",
    val sello: String = "",
    val lanzamiento: String = "",
    val letra: String = "",
    val actualizadoEn: Long = momento
) {
    fun infoBreve(): String =
        listOf(genero, album, lanzamiento, sello).filter { it.isNotBlank() }.joinToString(" · ")
}

data class TemaBorrado(
    val artista: String,
    val titulo: String,
    val borradoEn: Long
)

object HistorialTemas {
    private const val NOMBRE = "historial_temas"
    private const val CLAVE = "temas"
    private const val CLAVE_BORRADAS = "temas_borrados"
    private const val TOPE = 300
    private const val TOPE_BORRADAS = 1000
    private var cache: List<TemaReconocido>? = null
    private var cacheBorradas: List<TemaBorrado>? = null

    fun claveNormalizada(artista: String, titulo: String): String =
        normalizar(artista) + "\u0000" + normalizar(titulo)

    private fun normalizar(texto: String): String =
        Normalizer.normalize(texto.trim().lowercase(), Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
            .replace(Regex("\\s+"), " ")

    @Synchronized
    fun guardar(contexto: Context, tema: TemaReconocido) {
        val ahora = System.currentTimeMillis()
        val clave = claveNormalizada(tema.artista, tema.titulo)
        val lista = leer(contexto).toMutableList()
        val existente = lista.firstOrNull { claveNormalizada(it.artista, it.titulo) == clave }
        if (existente != null) lista.remove(existente)
        val guardado = tema.copy(
            momento = if (tema.momento > 0L) tema.momento else ahora,
            favorito = existente?.favorito ?: tema.favorito,
            caratula = tema.caratula.ifEmpty { existente?.caratula ?: "" },
            veces = (existente?.veces ?: 0) + 1,
            genero = tema.genero.ifEmpty { existente?.genero ?: "" },
            album = tema.album.ifEmpty { existente?.album ?: "" },
            sello = tema.sello.ifEmpty { existente?.sello ?: "" },
            lanzamiento = tema.lanzamiento.ifEmpty { existente?.lanzamiento ?: "" },
            letra = tema.letra.ifEmpty { existente?.letra ?: "" },
            actualizadoEn = ahora
        )
        lista.add(0, guardado)
        recortar(lista)
        escribir(contexto, lista)
        AvisosFavorito.avisarSiProcede(contexto, guardado, existente?.favorito == true)
        val borradasPrevias = leerBorradas(contexto)
        val borradas = borradasPrevias.filter {
            claveNormalizada(it.artista, it.titulo) != clave
        }
        if (borradas.size != borradasPrevias.size) escribirBorradas(contexto, borradas)
    }

    @Synchronized
    fun leer(contexto: Context): List<TemaReconocido> {
        cache?.let { return it }
        val texto = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE).getString(CLAVE, "[]") ?: "[]"
        val arreglo = try {
            JSONArray(texto)
        } catch (_: Exception) {
            JSONArray()
        }
        val leidos = List(arreglo.length()) { indice ->
            val objeto = arreglo.optJSONObject(indice) ?: JSONObject()
            val momento = objeto.optLong("momento")
            val actualizadoEn = objeto.optLong("actualizadoEn", 0L).takeIf { it > 0L } ?: momento
            TemaReconocido(
                objeto.optString("artista"),
                objeto.optString("titulo"),
                momento,
                objeto.optBoolean("favorito", false),
                objeto.optString("caratula", ""),
                objeto.optInt("veces", 1).coerceAtLeast(1),
                objeto.optString("genero", ""),
                objeto.optString("album", ""),
                objeto.optString("sello", ""),
                objeto.optString("lanzamiento", ""),
                objeto.optString("letra", ""),
                actualizadoEn
            )
        }.filter { it.artista.isNotBlank() || it.titulo.isNotBlank() }
        val fusionados = LinkedHashMap<String, TemaReconocido>()
        leidos.forEach { tema ->
            val clave = claveNormalizada(tema.artista, tema.titulo)
            val previo = fusionados[clave]
            fusionados[clave] = if (previo == null) {
                tema
            } else {
                previo.copy(
                    momento = maxOf(previo.momento, tema.momento),
                    favorito = when {
                        tema.actualizadoEn > previo.actualizadoEn -> tema.favorito
                        previo.actualizadoEn > tema.actualizadoEn -> previo.favorito
                        else -> previo.favorito || tema.favorito
                    },
                    caratula = previo.caratula.ifEmpty { tema.caratula },
                    veces = previo.veces + tema.veces,
                    genero = previo.genero.ifEmpty { tema.genero },
                    album = previo.album.ifEmpty { tema.album },
                    sello = previo.sello.ifEmpty { tema.sello },
                    lanzamiento = previo.lanzamiento.ifEmpty { tema.lanzamiento },
                    letra = previo.letra.ifEmpty { tema.letra },
                    actualizadoEn = maxOf(previo.actualizadoEn, tema.actualizadoEn)
                )
            }
        }
        val resultado = fusionados.values.sortedByDescending { it.momento }
        cache = resultado
        return resultado
    }

    @Synchronized
    fun leerBorradas(contexto: Context): List<TemaBorrado> {
        cacheBorradas?.let { return it }
        val texto = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
            .getString(CLAVE_BORRADAS, "[]") ?: "[]"
        val arreglo = try {
            JSONArray(texto)
        } catch (_: Exception) {
            JSONArray()
        }
        val fusionadas = LinkedHashMap<String, TemaBorrado>()
        for (indice in 0 until arreglo.length()) {
            val objeto = arreglo.optJSONObject(indice) ?: continue
            val borrada = TemaBorrado(
                objeto.optString("artista"),
                objeto.optString("titulo"),
                objeto.optLong("borradoEn")
            )
            if (borrada.artista.isBlank() && borrada.titulo.isBlank()) continue
            val clave = claveNormalizada(borrada.artista, borrada.titulo)
            val previa = fusionadas[clave]
            if (previa == null || borrada.borradoEn > previa.borradoEn) fusionadas[clave] = borrada
        }
        val resultado = fusionadas.values.sortedByDescending { it.borradoEn }.take(TOPE_BORRADAS)
        cacheBorradas = resultado
        return resultado
    }

    @Synchronized
    fun borrarTema(contexto: Context, tema: TemaReconocido) {
        val lista = leer(contexto).toMutableList()
        val posicion = posicionDe(lista, tema)
        if (posicion < 0) return
        val borrado = lista.removeAt(posicion)
        escribir(contexto, lista)
        anadirBorradas(contexto, listOf(borrado), System.currentTimeMillis())
    }

    @Synchronized
    fun alternarFavoritoTema(contexto: Context, tema: TemaReconocido) {
        val lista = leer(contexto).toMutableList()
        val posicion = posicionDe(lista, tema)
        if (posicion < 0) return
        val guardado = lista[posicion]
        lista[posicion] = guardado.copy(
            favorito = !guardado.favorito,
            actualizadoEn = System.currentTimeMillis()
        )
        if (!guardado.favorito) Estadisticas.registrarMeGusta(contexto)
        escribir(contexto, lista)
    }

    @Synchronized
    fun vaciarSinFavoritos(contexto: Context) {
        val lista = leer(contexto)
        val borrados = lista.filter { !it.favorito }
        if (borrados.isEmpty()) return
        escribir(contexto, lista.filter { it.favorito })
        anadirBorradas(contexto, borrados, System.currentTimeMillis())
    }

    @Synchronized
    fun vaciarFavoritos(contexto: Context) {
        val lista = leer(contexto)
        val borrados = lista.filter { it.favorito }
        if (borrados.isEmpty()) return
        escribir(contexto, lista.filter { !it.favorito })
        anadirBorradas(contexto, borrados, System.currentTimeMillis())
    }

    @Synchronized
    fun reemplazarDesdeSincronizacion(
        contexto: Context,
        canciones: List<TemaReconocido>,
        borradas: List<TemaBorrado>
    ) {
        val mapaBorradas = LinkedHashMap<String, TemaBorrado>()
        borradas.filter { it.artista.isNotBlank() || it.titulo.isNotBlank() }.forEach { borrada ->
            val clave = claveNormalizada(borrada.artista, borrada.titulo)
            val previa = mapaBorradas[clave]
            if (previa == null || borrada.borradoEn > previa.borradoEn) mapaBorradas[clave] = borrada
        }
        val mapaCanciones = LinkedHashMap<String, TemaReconocido>()
        canciones.filter { it.artista.isNotBlank() || it.titulo.isNotBlank() }.forEach { cancion ->
            val clave = claveNormalizada(cancion.artista, cancion.titulo)
            val previa = mapaCanciones[clave]
            mapaCanciones[clave] = if (previa == null) cancion else fusionarCanciones(previa, cancion)
        }
        val clavesResucitadas = mutableListOf<String>()
        val lista = mapaCanciones.entries.filter { (clave, cancion) ->
            val borrada = mapaBorradas[clave]
            when {
                borrada == null -> true
                maxOf(cancion.actualizadoEn, cancion.momento) > borrada.borradoEn -> {
                    clavesResucitadas.add(clave)
                    true
                }
                else -> false
            }
        }.map { it.value }.sortedByDescending { it.momento }.toMutableList()
        clavesResucitadas.forEach { mapaBorradas.remove(it) }
        recortar(lista)
        escribir(contexto, lista)
        escribirBorradas(contexto, mapaBorradas.values.toList())
    }

    private fun posicionDe(lista: List<TemaReconocido>, tema: TemaReconocido): Int {
        val clave = claveNormalizada(tema.artista, tema.titulo)
        val exacta = lista.indexOfFirst {
            claveNormalizada(it.artista, it.titulo) == clave && it.momento == tema.momento
        }
        return if (exacta >= 0) exacta else lista.indexOfFirst {
            claveNormalizada(it.artista, it.titulo) == clave
        }
    }

    private fun fusionarCanciones(previa: TemaReconocido, nueva: TemaReconocido): TemaReconocido {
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

    private fun recortar(lista: MutableList<TemaReconocido>) {
        while (lista.size > TOPE) {
            val posicion = lista.indexOfLast { !it.favorito }
            if (posicion < 0) break
            lista.removeAt(posicion)
        }
    }

    private fun anadirBorradas(contexto: Context, temas: List<TemaReconocido>, borradoEn: Long) {
        val mapa = LinkedHashMap<String, TemaBorrado>()
        leerBorradas(contexto).forEach { mapa[claveNormalizada(it.artista, it.titulo)] = it }
        temas.forEach { tema ->
            val clave = claveNormalizada(tema.artista, tema.titulo)
            val previa = mapa[clave]
            if (previa == null || borradoEn > previa.borradoEn) {
                mapa[clave] = TemaBorrado(tema.artista, tema.titulo, borradoEn)
            }
        }
        escribirBorradas(contexto, mapa.values.toList())
    }

    private fun escribir(contexto: Context, lista: List<TemaReconocido>) {
        cache = lista.sortedByDescending { it.momento }
        val arreglo = JSONArray()
        lista.forEach { tema ->
            arreglo.put(
                JSONObject().put("artista", tema.artista).put("titulo", tema.titulo)
                    .put("momento", tema.momento).put("favorito", tema.favorito)
                    .put("caratula", tema.caratula).put("veces", tema.veces)
                    .put("genero", tema.genero).put("album", tema.album).put("sello", tema.sello)
                    .put("lanzamiento", tema.lanzamiento).put("letra", tema.letra)
                    .put("actualizadoEn", tema.actualizadoEn)
            )
        }
        contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE).edit().putString(CLAVE, arreglo.toString()).apply()
    }

    private fun escribirBorradas(contexto: Context, lista: List<TemaBorrado>) {
        val ordenadas = lista.sortedByDescending { it.borradoEn }.take(TOPE_BORRADAS)
        cacheBorradas = ordenadas
        val arreglo = JSONArray()
        ordenadas.forEach { borrada ->
            arreglo.put(
                JSONObject().put("artista", borrada.artista).put("titulo", borrada.titulo)
                    .put("borradoEn", borrada.borradoEn)
            )
        }
        contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE).edit()
            .putString(CLAVE_BORRADAS, arreglo.toString()).apply()
    }
}

enum class EstadoReconocimiento {
    RECONOCIDO, NO_RECONOCIDO, ERROR, LIMITE_TEMPORAL, SIN_CONEXION
}

data class ResultadoReconocimiento(val estado: EstadoReconocimiento, val tema: TemaReconocido? = null)

object Reconocedor {
    private const val MUESTRAS_MAXIMAS = 16000 * 12

    private class LimiteTemporalReconocimiento : Exception()

    @Synchronized
    fun reconocer(contexto: Context): ResultadoReconocimiento {
        if (!Conexion.hayConexion(contexto)) {
            return ResultadoReconocimiento(EstadoReconocimiento.SIN_CONEXION)
        }
        val resultado = reconocerInterno(contexto)
        Estadisticas.registrarIdentificacion(
            contexto,
            resultado.estado == EstadoReconocimiento.RECONOCIDO
        )
        if (resultado.estado == EstadoReconocimiento.RECONOCIDO &&
            resultado.tema != null
        ) {
            Cuenta.enviarDeteccionEnSegundoPlano(contexto, resultado.tema)
        }
        return resultado
    }

    private fun reconocerInterno(contexto: Context): ResultadoReconocimiento {
        val archivo = try {
            capturar(contexto)
        } catch (_: LimiteTemporalReconocimiento) {
            return ResultadoReconocimiento(EstadoReconocimiento.LIMITE_TEMPORAL)
        } ?: return ResultadoReconocimiento(EstadoReconocimiento.ERROR)
        try {
            val decodificadas = decodificar(archivo) ?: return ResultadoReconocimiento(EstadoReconocimiento.ERROR)
            val muestras = if (decodificadas.size > MUESTRAS_MAXIMAS) {
                decodificadas.copyOf(MUESTRAS_MAXIMAS)
            } else {
                decodificadas
            }
            val uri = HuellaShazam.generar(muestras) ?: return ResultadoReconocimiento(EstadoReconocimiento.ERROR)
            val resultado = consultar(uri, muestras.size * 1000 / 16000)
            return resultado
        } finally {
            archivo.delete()
        }
    }

    private fun capturar(contexto: Context): File? {
        val archivo = File(contexto.cacheDir, "fragmento-reconocer.audio")
        val conexion = URL(RadioService.STREAM_URL).openConnection() as HttpURLConnection
        conexion.connectTimeout = 10000
        conexion.readTimeout = 15000
        conexion.setRequestProperty("User-Agent", "Kebrao/1.32")
        return try {
            if (conexion.responseCode == 429) throw LimiteTemporalReconocimiento()
            conexion.inputStream.use { entrada ->
                archivo.outputStream().use { salida ->
                    val limite = System.currentTimeMillis() + 12000
                    val bufer = ByteArray(16384)
                    while (System.currentTimeMillis() < limite) {
                        val leidos = entrada.read(bufer)
                        if (leidos < 0) break
                        salida.write(bufer, 0, leidos)
                    }
                }
            }
            if (archivo.length() > 20000) archivo else null
        } catch (limite: LimiteTemporalReconocimiento) {
            throw limite
        } catch (_: Exception) {
            null
        } finally {
            conexion.disconnect()
        }
    }

    private fun decodificar(archivo: File): IntArray? {
        val extractor = MediaExtractor()
        return try {
            extractor.setDataSource(archivo.absolutePath)
            var pista = -1
            var formato: MediaFormat? = null
            for (indice in 0 until extractor.trackCount) {
                val candidato = extractor.getTrackFormat(indice)
                if (candidato.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true) {
                    pista = indice
                    formato = candidato
                    break
                }
            }
            if (pista < 0 || formato == null) return null
            extractor.selectTrack(pista)
            val frecuencia = formato.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            val canales = formato.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            val decodificador = MediaCodec.createDecoderByType(formato.getString(MediaFormat.KEY_MIME)!!)
            decodificador.configure(formato, null, null, 0)
            decodificador.start()
            var muestras = IntArray(frecuencia * 13)
            var totalMuestras = 0
            val muestrasNecesarias = frecuencia * 12
            val info = MediaCodec.BufferInfo()
            var finEntrada = false
            var finSalida = false
            val limite = System.currentTimeMillis() + 30000
            while (!finSalida && System.currentTimeMillis() < limite) {
                if (!finEntrada) {
                    val indiceEntrada = decodificador.dequeueInputBuffer(10000)
                    if (indiceEntrada >= 0) {
                        val bufer = decodificador.getInputBuffer(indiceEntrada)!!
                        val leidos = extractor.readSampleData(bufer, 0)
                        if (leidos < 0) {
                            decodificador.queueInputBuffer(indiceEntrada, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            finEntrada = true
                        } else {
                            decodificador.queueInputBuffer(indiceEntrada, 0, leidos, extractor.sampleTime, 0)
                            extractor.advance()
                        }
                    }
                }
                val indiceSalida = decodificador.dequeueOutputBuffer(info, 10000)
                if (indiceSalida >= 0) {
                    val bufer = decodificador.getOutputBuffer(indiceSalida)!!
                    bufer.position(info.offset)
                    bufer.limit(info.offset + info.size)
                    bufer.order(ByteOrder.LITTLE_ENDIAN)
                    while (bufer.remaining() >= 2 * canales && totalMuestras < muestrasNecesarias) {
                        var suma = 0
                        repeat(canales) { suma += bufer.short.toInt() }
                        if (totalMuestras == muestras.size) muestras = muestras.copyOf(muestras.size * 2)
                        muestras[totalMuestras++] = suma / canales
                    }
                    decodificador.releaseOutputBuffer(indiceSalida, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) finSalida = true
                }
            }
            decodificador.stop()
            decodificador.release()
            if (totalMuestras < frecuencia * 5) return null
            remuestrear(muestras.copyOf(totalMuestras), frecuencia)
        } catch (_: Exception) {
            null
        } finally {
            extractor.release()
        }
    }

    private fun remuestrear(muestras: IntArray, frecuenciaOrigen: Int): IntArray {
        val total = (muestras.size.toLong() * 16000 / frecuenciaOrigen).toInt()
        return IntArray(total) { indice ->
            val posicion = indice.toDouble() * frecuenciaOrigen / 16000
            val entero = posicion.toInt().coerceAtMost(muestras.size - 2)
            val fraccion = posicion - entero
            (muestras[entero] * (1 - fraccion) + muestras[entero + 1] * fraccion).roundToInt()
        }
    }

    private fun consultar(uri: String, milisegundos: Int): ResultadoReconocimiento {
        val url = "https://amp.shazam.com/discovery/v5/es/ES/iphone/-/tag/${UUID.randomUUID()}/${UUID.randomUUID()}" +
            "?sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&hubv5minorversion=v5.1&hidelb=true&video=v3"
        val cuerpo = JSONObject()
            .put("timezone", "Europe/Madrid")
            .put("signature", JSONObject().put("uri", uri).put("samplems", milisegundos))
            .put("timestamp", System.currentTimeMillis())
            .put("context", JSONObject())
            .put("geolocation", JSONObject())
        val conexion = URL(url).openConnection() as HttpURLConnection
        conexion.requestMethod = "POST"
        conexion.connectTimeout = 15000
        conexion.readTimeout = 20000
        conexion.doOutput = true
        conexion.setRequestProperty("Content-Type", "application/json")
        conexion.setRequestProperty("User-Agent", "Shazam/14.1.0 (iPhone; iOS 17.0; Scale/3.00)")
        conexion.setRequestProperty("Accept-Language", "es-ES")
        return try {
            conexion.outputStream.use { it.write(cuerpo.toString().toByteArray(Charsets.UTF_8)) }
            if (conexion.responseCode == 429) {
                return ResultadoReconocimiento(EstadoReconocimiento.LIMITE_TEMPORAL)
            }
            if (conexion.responseCode !in 200..299) return ResultadoReconocimiento(EstadoReconocimiento.ERROR)
            val respuesta = JSONObject(conexion.inputStream.bufferedReader().readText())
            val pista = respuesta.optJSONObject("track")
                ?: return ResultadoReconocimiento(EstadoReconocimiento.NO_RECONOCIDO)
            val titulo = pista.optString("title").trim()
            val artista = pista.optString("subtitle").trim()
            val imagenes = pista.optJSONObject("images")
            val caratula = listOf("coverart", "coverarthq", "background")
                .firstNotNullOfOrNull { clave ->
                    imagenes?.optString(clave)?.trim()?.takeIf { it.startsWith("http") }
                } ?: ""
            if (titulo.isEmpty() && artista.isEmpty()) {
                ResultadoReconocimiento(EstadoReconocimiento.NO_RECONOCIDO)
            } else {
                val genero = pista.optJSONObject("genres")?.optString("primary")?.trim() ?: ""
                var album = ""
                var sello = ""
                var lanzamiento = ""
                var letra = ""
                val secciones = pista.optJSONArray("sections")
                if (secciones != null) {
                    for (indice in 0 until secciones.length()) {
                        val seccion = secciones.optJSONObject(indice) ?: continue
                        when (seccion.optString("type")) {
                            "SONG" -> {
                                val metadatos = seccion.optJSONArray("metadata")
                                if (metadatos != null) {
                                    for (posicion in 0 until metadatos.length()) {
                                        val dato = metadatos.optJSONObject(posicion) ?: continue
                                        val valor = dato.optString("text").trim()
                                        when (dato.optString("title").trim().lowercase()) {
                                            "album", "álbum" -> album = valor
                                            "label", "sello" -> sello = valor
                                            "released", "lanzamiento", "fecha de lanzamiento", "lanzado a la venta", "publicado" -> lanzamiento = valor
                                        }
                                    }
                                }
                            }
                            "LYRICS" -> {
                                val lineas = seccion.optJSONArray("text")
                                if (lineas != null) {
                                    letra = List(lineas.length()) { lineas.optString(it) }
                                        .joinToString("\n").trim().take(6000)
                                }
                            }
                        }
                    }
                }
                ResultadoReconocimiento(
                    EstadoReconocimiento.RECONOCIDO,
                    TemaReconocido(
                        artista, titulo, System.currentTimeMillis(), caratula = caratula,
                        genero = genero, album = album, sello = sello,
                        lanzamiento = lanzamiento, letra = letra
                    )
                )
            }
        } catch (_: Exception) {
            ResultadoReconocimiento(EstadoReconocimiento.ERROR)
        } finally {
            conexion.disconnect()
        }
    }
}

object HuellaShazam {
    private data class Pico(val paso: Int, val magnitud: Int, val frecuencia: Int)

    private val ventana = DoubleArray(2048) { indice -> 0.5 - 0.5 * cos(2 * PI * (indice + 1) / 2049) }
    private val desplazamientosVecinos = intArrayOf(-10, -7, -4, -3, 1, 2, 5, 8)
    private val desplazamientosLejanos = intArrayOf(
        -53, -45,
        165, 172, 179, 186, 193, 200,
        214, 221, 228, 235, 242, 249
    )

    fun generar(muestras: IntArray): String? {
        if (muestras.size < 16000 * 5) return null
        val anillo = IntArray(2048)
        var posicionAnillo = 0
        val salidas = Array(256) { DoubleArray(1025) }
        val extendidas = Array(256) { DoubleArray(1025) }
        var posicionSalidas = 0
        var escritas = 0
        val picos = Array(4) { mutableListOf<Pico>() }
        val real = DoubleArray(2048)
        val imaginaria = DoubleArray(2048)
        var posicion = 0
        while (posicion + 128 <= muestras.size) {
            for (indice in 0 until 128) {
                anillo[posicionAnillo] = muestras[posicion + indice]
                posicionAnillo = (posicionAnillo + 1) % 2048
            }
            var indiceAnillo = posicionAnillo
            for (indice in 0 until 2048) {
                real[indice] = anillo[indiceAnillo] * ventana[indice]
                indiceAnillo++
                if (indiceAnillo == 2048) indiceAnillo = 0
            }
            imaginaria.fill(0.0)
            fft(real, imaginaria)
            val salida = salidas[posicionSalidas]
            for (indice in 0 until 1025) {
                salida[indice] = max(0.0000000001, (real[indice] * real[indice] + imaginaria[indice] * imaginaria[indice]) / 131072.0)
            }
            val extendida = extendidas[posicionSalidas]
            salida.copyInto(extendida)
            val previa1 = extendidas[modulo(posicionSalidas - 1, 256)]
            val previa3 = extendidas[modulo(posicionSalidas - 3, 256)]
            val previa6 = extendidas[modulo(posicionSalidas - 6, 256)]
            for (bin in 0 until 1025) {
                if (bin < 1023) {
                    extendida[bin] = max(extendida[bin], max(extendida[bin + 1], extendida[bin + 2]))
                }
                var maximo = extendida[bin]
                previa1[bin] = max(previa1[bin], maximo)
                maximo = previa1[bin]
                previa3[bin] = max(previa3[bin], maximo)
                maximo = previa3[bin]
                previa6[bin] = max(previa6[bin], maximo)
            }
            posicionSalidas = (posicionSalidas + 1) % 256
            escritas++
            if (escritas >= 46) {
                reconocerPicos(salidas, extendidas, posicionSalidas, escritas, picos)
            }
            posicion += 128
        }
        if (picos.all { it.isEmpty() }) return null
        return codificar(muestras.size, picos)
    }

    private fun reconocerPicos(
        salidas: Array<DoubleArray>,
        extendidas: Array<DoubleArray>,
        posicionSalidas: Int,
        escritas: Int,
        picos: Array<MutableList<Pico>>
    ) {
        val fftMenos46 = salidas[modulo(posicionSalidas - 46, 256)]
        val fftMenos49 = extendidas[modulo(posicionSalidas - 49, 256)]
        for (bin in 10 until 1015) {
            if (fftMenos46[bin] < 1.0 / 64 || fftMenos46[bin] < fftMenos49[bin - 1]) continue
            var maximoVecino = 0.0
            for (desplazamiento in desplazamientosVecinos) {
                maximoVecino = max(maximoVecino, fftMenos49[bin + desplazamiento])
            }
            if (fftMenos46[bin] <= maximoVecino) continue
            var maximoOtras = maximoVecino
            for (desplazamiento in desplazamientosLejanos) {
                maximoOtras = max(maximoOtras, extendidas[modulo(posicionSalidas + desplazamiento, 256)][bin - 1])
            }
            if (fftMenos46[bin] <= maximoOtras) continue
            val magnitud = ln(max(1.0 / 64, fftMenos46[bin])) * 1477.3 + 6144
            val antes = ln(max(1.0 / 64, fftMenos46[bin - 1])) * 1477.3 + 6144
            val despues = ln(max(1.0 / 64, fftMenos46[bin + 1])) * 1477.3 + 6144
            val variacion1 = magnitud * 2 - antes - despues
            if (variacion1 <= 0) continue
            val variacion2 = (despues - antes) * 32 / variacion1
            val frecuenciaCorregida = bin * 64 + variacion2
            val frecuenciaHz = frecuenciaCorregida * (16000.0 / 2 / 1024 / 64)
            val banda = when {
                frecuenciaHz < 250 -> continue
                frecuenciaHz <= 520 -> 0
                frecuenciaHz <= 1450 -> 1
                frecuenciaHz <= 3500 -> 2
                frecuenciaHz <= 5500 -> 3
                else -> continue
            }
            picos[banda].add(Pico(escritas - 46, magnitud.roundToInt(), frecuenciaCorregida.roundToInt()))
        }
    }

    private fun codificar(numeroMuestras: Int, picos: Array<MutableList<Pico>>): String {
        val contenido = mutableListOf<Byte>()
        for (banda in 0..3) {
            if (picos[banda].isEmpty()) continue
            val buferPicos = mutableListOf<Byte>()
            var pasoAnterior = 0
            for (pico in picos[banda]) {
                if (pico.paso - pasoAnterior >= 0xff) {
                    buferPicos.add(0xff.toByte())
                    escribirInt32(buferPicos, pico.paso)
                    pasoAnterior = pico.paso
                }
                buferPicos.add((pico.paso - pasoAnterior).toByte())
                escribirInt16(buferPicos, pico.magnitud - 1)
                escribirInt16(buferPicos, pico.frecuencia - 1)
                pasoAnterior = pico.paso
            }
            escribirInt32(contenido, 0x60030040 + banda)
            escribirInt32(contenido, buferPicos.size)
            contenido.addAll(buferPicos)
            val relleno = 4 - (buferPicos.size % 4)
            if (relleno < 4) repeat(relleno) { contenido.add(0) }
        }
        val total = mutableListOf<Byte>()
        escribirCabecera(total, 0, contenido.size + 8, numeroMuestras)
        escribirInt32(total, 0x40000000)
        escribirInt32(total, contenido.size + 8)
        total.addAll(contenido)
        val crc = CRC32()
        val bytes = total.map { it }.toByteArray()
        crc.update(bytes, 8, bytes.size - 8)
        val cabecera = mutableListOf<Byte>()
        escribirCabecera(cabecera, crc.value.toInt(), contenido.size + 8, numeroMuestras)
        for (indice in cabecera.indices) total[indice] = cabecera[indice]
        return "data:audio/vnd.shazam.sig;base64," + Base64.encodeToString(total.toByteArray(), Base64.NO_WRAP)
    }

    private fun escribirCabecera(destino: MutableList<Byte>, crc: Int, tamano: Int, numeroMuestras: Int) {
        escribirInt32(destino, 0xcafe2580.toInt())
        escribirInt32(destino, crc)
        escribirInt32(destino, tamano)
        escribirInt32(destino, 0x94119c00.toInt())
        escribirInt32(destino, 0)
        escribirInt32(destino, 0)
        escribirInt32(destino, 0)
        escribirInt32(destino, 3 shl 27)
        escribirInt32(destino, 0)
        escribirInt32(destino, 0)
        escribirInt32(destino, (numeroMuestras + 16000 * 0.24).roundToInt())
        escribirInt32(destino, (15 shl 19) + 0x40000)
    }

    private fun escribirInt32(destino: MutableList<Byte>, valor: Int) {
        destino.add((valor and 0xff).toByte())
        destino.add(((valor shr 8) and 0xff).toByte())
        destino.add(((valor shr 16) and 0xff).toByte())
        destino.add(((valor shr 24) and 0xff).toByte())
    }

    private fun escribirInt16(destino: MutableList<Byte>, valor: Int) {
        destino.add((valor and 0xff).toByte())
        destino.add(((valor shr 8) and 0xff).toByte())
    }

    private fun modulo(valor: Int, divisor: Int): Int = ((valor % divisor) + divisor) % divisor

    private fun fft(real: DoubleArray, imaginaria: DoubleArray) {
        val n = real.size
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) {
                j = j xor bit
                bit = bit shr 1
            }
            j = j or bit
            if (i < j) {
                var temporal = real[i]; real[i] = real[j]; real[j] = temporal
                temporal = imaginaria[i]; imaginaria[i] = imaginaria[j]; imaginaria[j] = temporal
            }
        }
        var longitud = 2
        while (longitud <= n) {
            val angulo = -2 * PI / longitud
            val pasoReal = cos(angulo)
            val pasoImaginaria = sin(angulo)
            var inicio = 0
            while (inicio < n) {
                var factorReal = 1.0
                var factorImaginaria = 0.0
                for (k in 0 until longitud / 2) {
                    val par = inicio + k
                    val impar = par + longitud / 2
                    val temporalReal = real[impar] * factorReal - imaginaria[impar] * factorImaginaria
                    val temporalImaginaria = real[impar] * factorImaginaria + imaginaria[impar] * factorReal
                    real[impar] = real[par] - temporalReal
                    imaginaria[impar] = imaginaria[par] - temporalImaginaria
                    real[par] += temporalReal
                    imaginaria[par] += temporalImaginaria
                    val nuevoFactorReal = factorReal * pasoReal - factorImaginaria * pasoImaginaria
                    factorImaginaria = factorReal * pasoImaginaria + factorImaginaria * pasoReal
                    factorReal = nuevoFactorReal
                }
                inicio += longitud
            }
            longitud = longitud shl 1
        }
    }
}

object CargadorCaratulas {
    private const val TOPE_DESCARGA_BYTES = 4 * 1024 * 1024
    private const val TOPE_DISCO_BYTES = 20L * 1024L * 1024L
    private const val ESPERA_TRAS_FALLO_MS = 120_000L
    private val memoria = object : LruCache<String, Bitmap>(4 * 1024) {
        override fun sizeOf(clave: String, mapa: Bitmap): Int = mapa.byteCount / 1024
    }
    private val principal = Handler(Looper.getMainLooper())
    private val fallosRecientes = mutableMapOf<String, Long>()
    private val enCurso = mutableSetOf<String>()

    fun mostrar(contexto: Context, vista: ImageView, url: String) {
        if (vista.tag == url) {
            if (url.isEmpty() || memoria.get(url) != null) return
        }
        vista.tag = url
        if (url.isEmpty()) {
            vista.setImageResource(R.drawable.kebrao_cover)
            return
        }
        memoria.get(url)?.let {
            vista.setImageBitmap(it)
            return
        }
        vista.setImageResource(R.drawable.kebrao_cover)
        if (!Conexion.hayConexion(contexto)) return
        synchronized(fallosRecientes) {
            val ultimoFallo = fallosRecientes[url] ?: 0L
            if (System.currentTimeMillis() - ultimoFallo < ESPERA_TRAS_FALLO_MS) return
            if (!enCurso.add(url)) return
        }
        Thread {
            val mapa = try {
                descargar(contexto, url)
            } catch (_: Exception) {
                null
            }
            synchronized(fallosRecientes) {
                enCurso.remove(url)
                if (mapa == null) {
                    fallosRecientes[url] = System.currentTimeMillis()
                } else {
                    fallosRecientes.remove(url)
                }
            }
            if (mapa != null) {
                memoria.put(url, mapa)
                principal.post {
                    if (vista.tag == url) vista.setImageBitmap(mapa)
                }
            }
        }.start()
    }

    fun descargar(contexto: Context, url: String): Bitmap? {
        val carpeta = File(contexto.cacheDir, "caratulas").apply { mkdirs() }
        val archivo = File(carpeta, nombreArchivo(url))
        if (archivo.exists() && archivo.length() in 1..TOPE_DESCARGA_BYTES.toLong()) {
            decodificarReducido(archivo)?.let {
                if (System.currentTimeMillis() - archivo.lastModified() > 86_400_000L) {
                    archivo.setLastModified(System.currentTimeMillis())
                }
                return it
            }
            archivo.delete()
        }
        val conexion = URL(url).openConnection() as HttpURLConnection
        conexion.connectTimeout = 8000
        conexion.readTimeout = 10000
        return try {
            if (conexion.responseCode !in 200..299) return null
            if (conexion.contentLengthLong > TOPE_DESCARGA_BYTES) return null
            val bytes = conexion.inputStream.use { entrada ->
                val salida = java.io.ByteArrayOutputStream()
                val bufer = ByteArray(16384)
                var total = 0
                while (true) {
                    val leidos = entrada.read(bufer)
                    if (leidos < 0) break
                    total += leidos
                    if (total > TOPE_DESCARGA_BYTES) return null
                    salida.write(bufer, 0, leidos)
                }
                salida.toByteArray()
            }
            val mapa = decodificarReducido(bytes) ?: return null
            archivo.writeBytes(bytes)
            podarCarpeta(carpeta, archivo)
            mapa
        } catch (_: Exception) {
            null
        } finally {
            conexion.disconnect()
        }
    }

    private fun nombreArchivo(url: String): String {
        val huella = java.security.MessageDigest.getInstance("SHA-256")
            .digest(url.toByteArray(Charsets.UTF_8))
        return huella.joinToString("") { "%02x".format(it) } + ".img"
    }

    private fun podarCarpeta(carpeta: File, conservar: File) {
        val archivos = carpeta.listFiles()?.filter { it.isFile } ?: return
        var total = archivos.sumOf { it.length() }
        if (total <= TOPE_DISCO_BYTES) return
        for (archivo in archivos.sortedBy { it.lastModified() }) {
            if (total <= TOPE_DISCO_BYTES) break
            if (archivo.absolutePath == conservar.absolutePath) continue
            val tamano = archivo.length()
            if (archivo.delete()) total -= tamano
        }
    }

    private fun reduccionPara(ancho: Int, alto: Int): Int {
        var reduccion = 1
        while (ancho / (reduccion * 2) >= 256 && alto / (reduccion * 2) >= 256) {
            reduccion *= 2
        }
        return reduccion
    }

    private fun decodificarReducido(bytes: ByteArray): Bitmap? {
        val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, limites)
        if (limites.outWidth <= 0 || limites.outHeight <= 0) return null
        return BitmapFactory.decodeByteArray(
            bytes, 0, bytes.size,
            BitmapFactory.Options().apply {
                inSampleSize = reduccionPara(limites.outWidth, limites.outHeight)
            }
        )
    }

    private fun decodificarReducido(archivo: File): Bitmap? {
        val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(archivo.absolutePath, limites)
        if (limites.outWidth <= 0 || limites.outHeight <= 0) return null
        return BitmapFactory.decodeFile(
            archivo.absolutePath,
            BitmapFactory.Options().apply {
                inSampleSize = reduccionPara(limites.outWidth, limites.outHeight)
            }
        )
    }
}

private val formatoMomento = SimpleDateFormat("dd/MM HH:mm", Locale("es", "ES"))

fun formatearMomento(momento: Long): String =
    if (momento in 1L..253_402_300_799_999L) {
        synchronized(formatoMomento) { formatoMomento.format(Date(momento)) }
    } else {
        ""
    }
