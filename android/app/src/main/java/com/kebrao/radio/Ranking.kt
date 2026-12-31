package com.kebrao.radio

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.util.Locale

data class EntradaRanking(
    val posicion: Int,
    val nombre: String,
    val valor: Double,
    val valorTexto: String,
    val foto: String? = null
)

data class CategoriaRanking(
    val clave: String,
    val titulo: String,
    val descripcion: String,
    val entradas: List<EntradaRanking>
)

object Ranking {
    private const val DIRECCION = "https://kebrao-stream.pages.dev/api/ranking"

    private val definiciones = listOf(
        Definicion(
            "identificaciones", "Canciones identificadas",
            "Quién pone nombre a lo que suena, con constancia y buen oído.",
            listOf(
                "identificaciones", "masidentificaciones", "cancionesidentificadas",
                "detecciones", "identificadas"
            ),
            listOf("identificaciones", "detecciones", "canciones", "aciertos")
        ),
        Definicion(
            "escucha", "Horas de escucha",
            "El tiempo de radio que acumula cada oyente de la comunidad.",
            listOf(
                "escucha", "horasescuchadas", "mashorasescuchadas", "tiempoescucha",
                "horas", "escuchasegundos", "segundosescucha"
            ),
            listOf("segundosescucha", "segundos", "horasescuchadas", "horas", "tiempoescucha")
        ),
        Definicion(
            "meGusta", "Me gusta",
            "Canciones guardadas como favoritas en la biblioteca de cada cuenta.",
            listOf("megusta", "masmegusta", "favoritos", "favoritas"),
            listOf("megusta", "favoritos", "favoritas")
        ),
        Definicion(
            "racha", "Racha de días",
            "Días seguidos volviendo a escuchar la emisión.",
            listOf("racha", "rachadias", "diasseguidos", "rachadedias"),
            listOf("rachadias", "racha", "dias")
        ),
        Definicion(
            "distintas", "Canciones distintas",
            "Variedad de temas descubiertos a lo largo de la programación.",
            listOf(
                "cancionesdistintas", "temasdistintos", "distintas",
                "cancionesdiferentes"
            ),
            listOf("cancionesdistintas", "temasdistintos", "distintas")
        )
    )

    private data class Definicion(
        val clave: String,
        val titulo: String,
        val descripcion: String,
        val clavesCategoria: List<String>,
        val clavesValor: List<String>
    )

    fun obtener(
        periodo: String,
        contexto: android.content.Context? = null
    ): List<CategoriaRanking> {
        val conexion = URL("$DIRECCION?periodo=$periodo")
            .openConnection() as HttpURLConnection
        conexion.requestMethod = "GET"
        conexion.connectTimeout = 10_000
        conexion.readTimeout = 20_000
        conexion.setRequestProperty("Accept", "application/json")
        conexion.setRequestProperty("User-Agent", "KEBRAO-Android")
        try {
            val codigo = conexion.responseCode
            Conexion.registrarExitoRed()
            if (codigo !in 200..299) {
                throw ExcepcionCuenta("El ranking no está disponible ahora mismo.", codigo)
            }
            val texto = conexion.inputStream.bufferedReader(Charsets.UTF_8)
                .use { it.readText() }
            return analizar(JSONObject(texto))
        } catch (excepcion: ExcepcionCuenta) {
            throw excepcion
        } catch (_: Exception) {
            Conexion.registrarFalloRed()
            throw ExcepcionCuenta(
                if (contexto != null && !Conexion.hayConexion(contexto)) {
                    "Sin conexión. El ranking se cargará cuando vuelva la conexión."
                } else {
                    "El ranking no está disponible ahora mismo."
                }
            )
        } finally {
            conexion.disconnect()
        }
    }

    fun analizar(raiz: JSONObject): List<CategoriaRanking> {
        val fuentes = mutableListOf<Pair<String, Any>>()
        recogerFuentes(raiz, fuentes)
        val categorias = mutableListOf<CategoriaRanking>()
        definiciones.forEach { definicion ->
            val fuente = fuentes.firstOrNull { (clave, _) ->
                normalizarClave(clave) in definicion.clavesCategoria
            } ?: return@forEach
            val entradas = analizarEntradas(definicion, fuente.second)
            categorias.add(
                CategoriaRanking(
                    definicion.clave, definicion.titulo,
                    definicion.descripcion, entradas
                )
            )
        }
        return categorias
    }

    private fun recogerFuentes(objeto: JSONObject, fuentes: MutableList<Pair<String, Any>>) {
        val categorias = objeto.opt("categorias")
        when (categorias) {
            is JSONObject -> categorias.keys().forEach { clave ->
                categorias.opt(clave)?.let { fuentes.add(clave to it) }
            }
            is JSONArray -> for (indice in 0 until categorias.length()) {
                val categoria = categorias.optJSONObject(indice) ?: continue
                val clave = listOf("clave", "id", "tipo", "nombre", "titulo")
                    .firstNotNullOfOrNull { campo ->
                        categoria.optString(campo).trim().takeIf { it.isNotEmpty() }
                    } ?: continue
                fuentes.add(clave to categoria)
            }
        }
        objeto.keys().forEach { clave ->
            if (normalizarClave(clave) == "categorias") return@forEach
            objeto.opt(clave)?.let { fuentes.add(clave to it) }
        }
        listOf("datos", "resultado", "ranking").forEach { clave ->
            val anidado = objeto.optJSONObject(clave)
            if (anidado != null && anidado !== objeto) recogerFuentes(anidado, fuentes)
        }
    }

    private fun analizarEntradas(
        definicion: Definicion,
        fuente: Any
    ): List<EntradaRanking> {
        val arreglo = when (fuente) {
            is JSONArray -> fuente
            is JSONObject -> listOf("entradas", "lista", "ranking", "items", "resultados", "oyentes")
                .firstNotNullOfOrNull { campo -> fuente.optJSONArray(campo) }
            else -> null
        } ?: return emptyList()
        val entradas = mutableListOf<EntradaRanking>()
        for (indice in 0 until arreglo.length()) {
            val objeto = arreglo.optJSONObject(indice) ?: continue
            val nombre = listOf(
                "nombre", "nombrevisible", "alias", "usuario", "oyente", "nombrepublico"
            ).firstNotNullOfOrNull { campo ->
                valorTexto(objeto, campo)?.trim()?.takeIf { it.isNotEmpty() }
            } ?: "Oyente KEBRAO"
            val campoValor = definicion.clavesValor.firstOrNull { campo ->
                valorNumero(objeto, campo) != null
            } ?: listOf("valor", "total", "cantidad", "puntos", "numero")
                .firstOrNull { campo -> valorNumero(objeto, campo) != null }
            val valor = campoValor?.let { valorNumero(objeto, it) } ?: 0.0
            val posicion = listOf("posicion", "puesto", "orden")
                .firstNotNullOfOrNull { campo -> valorNumero(objeto, campo) }
                ?.toInt()?.takeIf { it > 0 } ?: (indice + 1)
            val foto = listOf("foto", "fotoperfil", "avatar", "imagen")
                .firstNotNullOfOrNull { campo ->
                    valorTexto(objeto, campo)?.trim()
                        ?.takeIf { ReglasFoto.datosUrlValidos(it) }
                }
            entradas.add(
                EntradaRanking(
                    posicion, nombre.take(60), valor,
                    formatearValor(definicion.clave, campoValor ?: "", valor),
                    foto
                )
            )
        }
        return entradas.sortedWith(
            compareBy<EntradaRanking> { it.posicion }.thenByDescending { it.valor }
        ).mapIndexed { indice, entrada -> entrada.copy(posicion = indice + 1) }
    }

    private fun formatearValor(claveCategoria: String, campoValor: String, valor: Double): String {
        val campo = normalizarClave(campoValor)
        return when (claveCategoria) {
            "escucha" -> {
                val segundos = when {
                    campo.contains("segundo") || campo == "valor" -> valor
                    campo.contains("minuto") -> valor * 60
                    else -> valor * 3600
                }
                val horas = (segundos / 3600).toInt()
                val minutos = ((segundos % 3600) / 60).toInt()
                when {
                    horas > 0 && minutos > 0 -> "$horas h $minutos min"
                    horas > 0 -> "$horas h"
                    minutos > 0 -> "$minutos min"
                    else -> "0 min"
                }
            }
            "identificaciones" -> "${formatearEntero(valor)} identificaciones"
            "meGusta" -> "${formatearEntero(valor)} me gusta"
            "racha" -> if (valor == 1.0) "1 día" else "${formatearEntero(valor)} días"
            "distintas" -> "${formatearEntero(valor)} canciones"
            else -> formatearEntero(valor)
        }
    }

    private fun formatearEntero(valor: Double): String =
        String.format(Locale("es", "ES"), "%,d", valor.toLong())

    private fun valorTexto(objeto: JSONObject, campoBuscado: String): String? {
        objeto.keys().forEach { clave ->
            if (normalizarClave(clave) == normalizarClave(campoBuscado)) {
                val valor = objeto.opt(clave)
                if (valor is String) return valor
            }
        }
        return null
    }

    private fun valorNumero(objeto: JSONObject, campoBuscado: String): Double? {
        objeto.keys().forEach { clave ->
            if (normalizarClave(clave) == normalizarClave(campoBuscado)) {
                return when (val valor = objeto.opt(clave)) {
                    is Number -> valor.toDouble()
                    is String -> valor.trim().replace(",", ".").toDoubleOrNull()
                    else -> null
                }
            }
        }
        return null
    }

    private fun normalizarClave(clave: String): String =
        Normalizer.normalize(clave.trim().lowercase(), Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
            .replace(Regex("[^a-z0-9]"), "")
}
