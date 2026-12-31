package com.kebrao.radio

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class DatosEstadisticas(
    val inicio: Long,
    val escuchaTotalMs: Long,
    val escuchaPorDia: Map<String, Long>,
    val escuchaPorHora: LongArray,
    val identificacionesPorDia: Map<String, Int>,
    val meGustaPorDia: Map<String, Int>,
    val intentosIdentificacion: Int,
    val identificacionesCorrectas: Int
)

object Estadisticas {
    private const val NOMBRE = "estadisticas"
    private const val CLAVE_INICIO = "inicio"
    private const val CLAVE_ESCUCHA_DIA = "escucha_por_dia"
    private const val CLAVE_ESCUCHA_HORA = "escucha_por_hora"
    private const val CLAVE_IDENTIFICACIONES_DIA = "identificaciones_por_dia"
    private const val CLAVE_ME_GUSTA_DIA = "me_gusta_por_dia"
    private const val CLAVE_INTENTOS = "intentos_identificacion"
    private const val CLAVE_CORRECTAS = "identificaciones_correctas"

    private val formatoDia = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    private var cache: DatosEstadisticas? = null

    @Synchronized
    fun asegurarInicio(contexto: Context) {
        val preferencias = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
        if (preferencias.getLong(CLAVE_INICIO, 0L) <= 0L) {
            preferencias.edit().putLong(CLAVE_INICIO, System.currentTimeMillis()).apply()
            cache = null
        }
    }

    @Synchronized
    fun registrarEscucha(contexto: Context, inicio: Long, fin: Long) {
        if (fin <= inicio) return
        cache = null
        asegurarInicio(contexto)
        val preferencias = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
        val porDia = leerMapaLong(preferencias.getString(CLAVE_ESCUCHA_DIA, null)).toMutableMap()
        val porHora = leerHoras(preferencias.getString(CLAVE_ESCUCHA_HORA, null))
        var cursor = inicio
        while (cursor < fin) {
            val calendario = Calendar.getInstance().apply { timeInMillis = cursor }
            val hora = calendario.get(Calendar.HOUR_OF_DAY)
            calendario.set(Calendar.MINUTE, 0)
            calendario.set(Calendar.SECOND, 0)
            calendario.set(Calendar.MILLISECOND, 0)
            calendario.add(Calendar.HOUR_OF_DAY, 1)
            val siguienteHora = calendario.timeInMillis
            val tramoFin = minOf(fin, siguienteHora)
            val duracion = tramoFin - cursor
            if (duracion > 0) {
                val dia = claveDia(cursor)
                porDia[dia] = (porDia[dia] ?: 0L) + duracion
                porHora[hora] += duracion
            }
            cursor = tramoFin
        }
        preferencias.edit()
            .putString(CLAVE_ESCUCHA_DIA, escribirMapaLong(podar(porDia)))
            .putString(CLAVE_ESCUCHA_HORA, escribirHoras(porHora))
            .apply()
    }

    @Synchronized
    fun registrarIdentificacion(contexto: Context, reconocida: Boolean) {
        cache = null
        asegurarInicio(contexto)
        val preferencias = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
        val editor = preferencias.edit()
            .putInt(CLAVE_INTENTOS, preferencias.getInt(CLAVE_INTENTOS, 0) + 1)
        if (reconocida) {
            editor.putInt(CLAVE_CORRECTAS, preferencias.getInt(CLAVE_CORRECTAS, 0) + 1)
            val porDia = leerMapaInt(preferencias.getString(CLAVE_IDENTIFICACIONES_DIA, null)).toMutableMap()
            val dia = claveDia(System.currentTimeMillis())
            porDia[dia] = (porDia[dia] ?: 0) + 1
            editor.putString(CLAVE_IDENTIFICACIONES_DIA, escribirMapaInt(podar(porDia)))
        }
        editor.apply()
    }

    @Synchronized
    fun registrarMeGusta(contexto: Context) {
        cache = null
        asegurarInicio(contexto)
        val preferencias = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
        val porDia = leerMapaInt(preferencias.getString(CLAVE_ME_GUSTA_DIA, null)).toMutableMap()
        val dia = claveDia(System.currentTimeMillis())
        porDia[dia] = (porDia[dia] ?: 0) + 1
        preferencias.edit()
            .putString(CLAVE_ME_GUSTA_DIA, escribirMapaInt(podar(porDia)))
            .apply()
    }

    @Synchronized
    fun leer(contexto: Context): DatosEstadisticas {
        cache?.let { return it }
        asegurarInicio(contexto)
        val preferencias = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
        val porDia = leerMapaLong(preferencias.getString(CLAVE_ESCUCHA_DIA, null))
        val datos = DatosEstadisticas(
            inicio = preferencias.getLong(CLAVE_INICIO, System.currentTimeMillis()),
            escuchaTotalMs = porDia.values.sum(),
            escuchaPorDia = porDia,
            escuchaPorHora = leerHoras(preferencias.getString(CLAVE_ESCUCHA_HORA, null)),
            identificacionesPorDia = leerMapaInt(preferencias.getString(CLAVE_IDENTIFICACIONES_DIA, null)),
            meGustaPorDia = leerMapaInt(preferencias.getString(CLAVE_ME_GUSTA_DIA, null)),
            intentosIdentificacion = preferencias.getInt(CLAVE_INTENTOS, 0),
            identificacionesCorrectas = preferencias.getInt(CLAVE_CORRECTAS, 0)
        )
        cache = datos
        return datos
    }

    @Synchronized
    fun fusionarDesdeSincronizacion(
        contexto: Context,
        escuchaPorDiaMs: Map<String, Long>,
        aciertosPorDia: Map<String, Int>,
        meGustaPorDiaRemoto: Map<String, Int>,
        escuchaPorHoraRemota: LongArray,
        intentosRemotos: Int,
        correctasRemotas: Int,
        inicioRemoto: Long
    ) {
        asegurarInicio(contexto)
        val preferencias = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
        val patronDia = Regex("\\d{4}-\\d{2}-\\d{2}")
        val porDia = leerMapaLong(preferencias.getString(CLAVE_ESCUCHA_DIA, null)).toMutableMap()
        escuchaPorDiaMs.forEach { (dia, valor) ->
            if (patronDia.matches(dia) && valor > (porDia[dia] ?: 0L)) porDia[dia] = valor
        }
        val identificaciones = leerMapaInt(
            preferencias.getString(CLAVE_IDENTIFICACIONES_DIA, null)
        ).toMutableMap()
        aciertosPorDia.forEach { (dia, valor) ->
            if (patronDia.matches(dia) && valor > (identificaciones[dia] ?: 0)) {
                identificaciones[dia] = valor
            }
        }
        val meGusta = leerMapaInt(preferencias.getString(CLAVE_ME_GUSTA_DIA, null)).toMutableMap()
        meGustaPorDiaRemoto.forEach { (dia, valor) ->
            if (patronDia.matches(dia) && valor > (meGusta[dia] ?: 0)) meGusta[dia] = valor
        }
        val porHora = leerHoras(preferencias.getString(CLAVE_ESCUCHA_HORA, null))
        for (hora in 0 until 24) {
            val valor = escuchaPorHoraRemota.getOrElse(hora) { 0L }
            if (valor > porHora[hora]) porHora[hora] = valor
        }
        val inicioActual = preferencias.getLong(CLAVE_INICIO, 0L)
        val editor = preferencias.edit()
            .putString(CLAVE_ESCUCHA_DIA, escribirMapaLong(podar(porDia)))
            .putString(CLAVE_ESCUCHA_HORA, escribirHoras(porHora))
            .putString(CLAVE_IDENTIFICACIONES_DIA, escribirMapaInt(podar(identificaciones)))
            .putString(CLAVE_ME_GUSTA_DIA, escribirMapaInt(podar(meGusta)))
            .putInt(
                CLAVE_INTENTOS,
                maxOf(preferencias.getInt(CLAVE_INTENTOS, 0), intentosRemotos.coerceAtLeast(0))
            )
            .putInt(
                CLAVE_CORRECTAS,
                maxOf(preferencias.getInt(CLAVE_CORRECTAS, 0), correctasRemotas.coerceAtLeast(0))
            )
        if (inicioRemoto > 0L && (inicioActual <= 0L || inicioRemoto < inicioActual)) {
            editor.putLong(CLAVE_INICIO, inicioRemoto)
        }
        editor.apply()
        cache = null
    }

    @Synchronized
    fun reemplazarDesdeSincronizacion(
        contexto: Context,
        escuchaPorDiaMs: Map<String, Long>,
        aciertosPorDia: Map<String, Int>,
        meGustaPorDiaRemoto: Map<String, Int>,
        escuchaPorHoraRemota: LongArray,
        intentosRemotos: Int,
        correctasRemotas: Int,
        inicioRemoto: Long
    ) {
        val preferencias = contexto.getSharedPreferences(NOMBRE, Context.MODE_PRIVATE)
        val patronDia = Regex("\\d{4}-\\d{2}-\\d{2}")
        val porDia = escuchaPorDiaMs.filter { (dia, valor) ->
            patronDia.matches(dia) && valor > 0L
        }
        val identificaciones = aciertosPorDia.filter { (dia, valor) ->
            patronDia.matches(dia) && valor > 0
        }
        val meGusta = meGustaPorDiaRemoto.filter { (dia, valor) ->
            patronDia.matches(dia) && valor > 0
        }
        val porHora = LongArray(24) { hora ->
            escuchaPorHoraRemota.getOrElse(hora) { 0L }.coerceAtLeast(0L)
        }
        preferencias.edit()
            .putString(CLAVE_ESCUCHA_DIA, escribirMapaLong(podar(porDia)))
            .putString(CLAVE_ESCUCHA_HORA, escribirHoras(porHora))
            .putString(CLAVE_IDENTIFICACIONES_DIA, escribirMapaInt(podar(identificaciones)))
            .putString(CLAVE_ME_GUSTA_DIA, escribirMapaInt(podar(meGusta)))
            .putInt(CLAVE_INTENTOS, intentosRemotos.coerceAtLeast(0))
            .putInt(CLAVE_CORRECTAS, correctasRemotas.coerceAtLeast(0))
            .putLong(
                CLAVE_INICIO,
                if (inicioRemoto > 0L) inicioRemoto else System.currentTimeMillis()
            )
            .apply()
        cache = null
    }

    fun claveDia(momento: Long): String = synchronized(formatoDia) { formatoDia.format(Date(momento)) }

    fun ultimosDias(cantidad: Int): List<String> {
        val calendario = Calendar.getInstance()
        calendario.add(Calendar.DAY_OF_YEAR, -(cantidad - 1))
        return List(cantidad) {
            val dia = claveDia(calendario.timeInMillis)
            calendario.add(Calendar.DAY_OF_YEAR, 1)
            dia
        }
    }

    private fun <T> podar(mapa: Map<String, T>): Map<String, T> =
        if (mapa.size <= 400) mapa else mapa.entries.sortedBy { it.key }.takeLast(400).associate { it.key to it.value }

    private fun leerMapaLong(texto: String?): Map<String, Long> {
        if (texto.isNullOrEmpty()) return emptyMap()
        return try {
            val objeto = JSONObject(texto)
            objeto.keys().asSequence().associateWith { objeto.optLong(it) }.filterValues { it > 0L }
        } catch (_: Exception) {
            emptyMap()
        }
    }

    private fun leerMapaInt(texto: String?): Map<String, Int> {
        if (texto.isNullOrEmpty()) return emptyMap()
        return try {
            val objeto = JSONObject(texto)
            objeto.keys().asSequence().associateWith { objeto.optInt(it) }.filterValues { it > 0 }
        } catch (_: Exception) {
            emptyMap()
        }
    }

    private fun escribirMapaLong(mapa: Map<String, Long>): String {
        val objeto = JSONObject()
        mapa.forEach { (dia, valor) -> objeto.put(dia, valor) }
        return objeto.toString()
    }

    private fun escribirMapaInt(mapa: Map<String, Int>): String {
        val objeto = JSONObject()
        mapa.forEach { (dia, valor) -> objeto.put(dia, valor) }
        return objeto.toString()
    }

    private fun leerHoras(texto: String?): LongArray {
        val horas = LongArray(24)
        if (texto.isNullOrEmpty()) return horas
        return try {
            val objeto = JSONObject(texto)
            for (hora in 0 until 24) horas[hora] = objeto.optLong(hora.toString()).coerceAtLeast(0L)
            horas
        } catch (_: Exception) {
            horas
        }
    }

    private fun escribirHoras(horas: LongArray): String {
        val objeto = JSONObject()
        horas.forEachIndexed { hora, valor -> if (valor > 0L) objeto.put(hora.toString(), valor) }
        return objeto.toString()
    }
}
