package com.kebrao.radio

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.security.MessageDigest
import java.time.Instant
import java.time.OffsetDateTime
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

data class UsuarioCuenta(
    val correo: String,
    val nombre: String,
    val rol: String,
    val bloqueado: Boolean = false,
    val bloqueadoEn: String = "",
    val motivoBloqueo: String = "",
    val debeCambiarContrasena: Boolean = false,
    val apareceEnRanking: Boolean? = null,
    val foto: String? = null
)


enum class ModoCuenta { SIN_SESION, INVITADO, CON_SESION }

class ExcepcionCuenta(
    mensaje: String,
    val codigo: Int = 0,
    val codigoApi: String = ""
) : Exception(mensaje)

object Cuenta {
    private const val BASE = "https://kebrao-stream.pages.dev/api"
    private const val NOMBRE_PREFERENCIAS = "cuenta_kebrao"
    private const val CLAVE_TOKEN_CIFRADO = "token_cifrado"
    private const val CLAVE_TOKEN_VECTOR = "token_vector"
    private const val CLAVE_CORREO = "correo"
    private const val CLAVE_NOMBRE = "nombre"
    private const val CLAVE_ROL = "rol"
    private const val CLAVE_DEBE_CAMBIAR = "debe_cambiar_contrasena"
    private const val CLAVE_AVISO_BLOQUEO = "aviso_cuenta_bloqueada"
    private const val CLAVE_CADUCA_EN = "caduca_en"
    private const val CLAVE_INVITADO = "invitado"
    private const val CLAVE_NOMBRE_LOCAL = "nombre_local"
    private const val CLAVE_ULTIMA_SINCRONIZACION = "ultima_sincronizacion"
    private const val CLAVE_ULTIMO_INTENTO = "ultimo_intento_sincronizacion"
    private const val CLAVE_ULTIMO_ERROR = "ultimo_error_sincronizacion"
    private const val CLAVE_DESCARTAR_LOCAL = "descartar_local_pendiente"
    private const val CLAVE_ULTIMAS_DETECCIONES = "ultimas_detecciones"
    private const val ESPERA_DETECCION_MS = 8 * 60_000L
    private const val CLAVE_ELECCION_PENDIENTE = "eleccion_fusion_pendiente_correo"
    private const val CLAVE_CORREO_DATOS_LOCALES = "correo_datos_locales"
    private const val ALIAS_CLAVE = "kebrao_cuenta_token"
    private const val ESPERA_SINCRONIZACION_MS = 60_000L
    private const val AJUSTE_SONIDO = "sonido_eq"
    private const val AJUSTE_GANANCIA = "ganancia_db"
    private const val AJUSTE_AUTOMATICO = "automatico"
    private const val AJUSTE_INTERVALO = "intervalo_min"
    private const val AJUSTE_DETALLE = "estadisticas_detalle"
    private const val AJUSTE_VOLUMEN_WEB = "volumen_web"
    private const val CLAVE_VOLUMEN_WEB_VALOR = "ajuste_volumen_web_valor"
    private const val CLAVE_VOLUMEN_WEB_FECHA = "ajuste_volumen_web_actualizado_en"
    private const val CLAVE_RANKING_VISIBLE = "ranking_visible"
    private const val CLAVE_FOTO_CUENTA = "foto_cuenta"
    private const val CLAVE_FOTO_CORREO = "foto_correo"
    private const val CLAVE_FOTO_LOCAL = "foto_local"
    private const val CLAVE_COLA_PENDIENTE = "cola_pendiente"
    private val clavesAjustes = listOf(
        AJUSTE_SONIDO, AJUSTE_GANANCIA, AJUSTE_AUTOMATICO, AJUSTE_INTERVALO
    )
    private val bloqueoSincronizacion = Any()
    private val bloqueoCola = Any()
    @Volatile
    private var procesandoCola = false
    private var ultimaRecuperacionEn = 0L
    private val bloqueoDetecciones = Any()
    private val bloqueoAjustes = Any()
    private val principal = Handler(Looper.getMainLooper())
    @Volatile
    private var tokenEnMemoria: String? = null
    @Volatile
    private var sincronizacionProgramada = false
    private var tareaProgramada: Runnable? = null
    private var momentoTareaProgramada = 0L
    private val avisosPendientes = mutableListOf<(Boolean) -> Unit>()

    private fun preferencias(contexto: Context): SharedPreferences =
        contexto.applicationContext.getSharedPreferences(NOMBRE_PREFERENCIAS, Context.MODE_PRIVATE)

    fun estado(contexto: Context): ModoCuenta = when {
        tokenActual(contexto) != null -> ModoCuenta.CON_SESION
        preferencias(contexto).getBoolean(CLAVE_INVITADO, false) -> ModoCuenta.INVITADO
        else -> ModoCuenta.SIN_SESION
    }

    fun haySesion(contexto: Context): Boolean = estado(contexto) == ModoCuenta.CON_SESION

    fun consumirAvisoBloqueo(contexto: Context): Boolean {
        val preferencias = preferencias(contexto)
        val pendiente = preferencias.getBoolean(CLAVE_AVISO_BLOQUEO, false)
        if (pendiente) {
            preferencias.edit().remove(CLAVE_AVISO_BLOQUEO).apply()
        }
        return pendiente
    }

    fun debeCambiarContrasena(contexto: Context): Boolean =
        haySesion(contexto) &&
            preferencias(contexto).getBoolean(CLAVE_DEBE_CAMBIAR, false)

    fun usuarioActual(contexto: Context): UsuarioCuenta? {
        if (tokenActual(contexto) == null) return null
        val preferencias = preferencias(contexto)
        return UsuarioCuenta(
            preferencias.getString(CLAVE_CORREO, "") ?: "",
            preferencias.getString(CLAVE_NOMBRE, "") ?: "",
            preferencias.getString(CLAVE_ROL, "") ?: "",
            debeCambiarContrasena =
                preferencias.getBoolean(CLAVE_DEBE_CAMBIAR, false),
            apareceEnRanking = aparecerEnRanking(contexto),
            foto = fotoActual(contexto) ?: ""
        )
    }

    fun entrarComoInvitado(contexto: Context) {
        if (tokenActual(contexto) == null) {
            preferencias(contexto).edit().putBoolean(CLAVE_INVITADO, true).apply()
        }
    }

    fun nombreLocal(contexto: Context): String =
        preferencias(contexto).getString(CLAVE_NOMBRE_LOCAL, "") ?: ""

    fun guardarNombreLocal(contexto: Context, nombre: String) {
        preferencias(contexto).edit().putString(CLAVE_NOMBRE_LOCAL, nombre.trim().take(60)).apply()
    }

    fun salirDeInvitado(contexto: Context) {
        if (tokenActual(contexto) == null) {
            preferencias(contexto).edit().putBoolean(CLAVE_INVITADO, false).apply()
        }
    }

    fun ultimaSincronizacion(contexto: Context): Long =
        preferencias(contexto).getLong(CLAVE_ULTIMA_SINCRONIZACION, 0L)

    fun ultimoErrorSincronizacion(contexto: Context): String =
        preferencias(contexto).getString(CLAVE_ULTIMO_ERROR, "") ?: ""

    fun registrar(
        contexto: Context,
        correo: String,
        contrasena: String,
        nombre: String
    ): UsuarioCuenta {
        val cuerpo = JSONObject()
            .put("correo", correo.trim())
            .put("contrasena", contrasena)
            .put("nombre", nombre.trim())
            .put("dispositivo", dispositivo())
        val respuesta = peticion(contexto, "POST", "/registro", cuerpo, false)
        return guardarSesion(contexto, respuesta, correo.trim())
    }

    fun iniciarSesion(contexto: Context, correo: String, contrasena: String): UsuarioCuenta {
        val cuerpo = JSONObject()
            .put("correo", correo.trim())
            .put("contrasena", contrasena)
            .put("nombre", "")
            .put("dispositivo", dispositivo())
        val respuesta = peticion(contexto, "POST", "/acceso", cuerpo, false)
        return guardarSesion(contexto, respuesta, correo.trim())
    }

    private fun usuarioDesdeObjeto(
        objeto: JSONObject,
        preferencias: SharedPreferences,
        correoRespaldo: String = "",
        nombreRespaldo: String? = null
    ): UsuarioCuenta = UsuarioCuenta(
        objeto.optString("correo").ifBlank {
            correoRespaldo.ifBlank { preferencias.getString(CLAVE_CORREO, "") ?: "" }
        },
        if (objeto.has("nombre")) objeto.optString("nombre")
        else nombreRespaldo ?: (preferencias.getString(CLAVE_NOMBRE, "") ?: ""),
        if (objeto.has("rol")) objeto.optString("rol")
        else preferencias.getString(CLAVE_ROL, "") ?: "",
        bloqueado = objeto.optBoolean("bloqueado", false),
        bloqueadoEn = objeto.optString("bloqueadoEn"),
        motivoBloqueo = objeto.optString("motivoBloqueo"),
        debeCambiarContrasena = if (objeto.has("debeCambiarContrasena")) {
            objeto.optBoolean("debeCambiarContrasena", false)
        } else {
            preferencias.getBoolean(CLAVE_DEBE_CAMBIAR, false)
        },
        apareceEnRanking = if (objeto.has("apareceEnRanking")) {
            objeto.optBoolean("apareceEnRanking", true)
        } else {
            null
        },
        foto = fotoDesdeObjeto(objeto)
    )

    private fun fotoDesdeObjeto(objeto: JSONObject): String? {
        val campo = listOf("foto", "datosUrl", "dataUrl", "fotoPerfil", "avatar")
            .firstOrNull { objeto.has(it) } ?: return null
        if (objeto.isNull(campo)) return ""
        val valor = objeto.optString(campo).trim()
        return if (ReglasFoto.datosUrlValidos(valor)) valor else ""
    }

    private fun guardarDatosUsuario(
        preferencias: SharedPreferences,
        usuario: UsuarioCuenta
    ) {
        val editor = preferencias.edit()
            .putString(CLAVE_CORREO, usuario.correo)
            .putString(CLAVE_NOMBRE, usuario.nombre)
            .putString(CLAVE_ROL, usuario.rol)
            .putBoolean(CLAVE_DEBE_CAMBIAR, usuario.debeCambiarContrasena)
        usuario.apareceEnRanking?.let { editor.putBoolean(CLAVE_RANKING_VISIBLE, it) }
        val fotoPendiente = synchronized(bloqueoCola) {
            leerColaDesdePreferencias(preferencias).any { operacion ->
                operacion.optString("tipo") in setOf("foto_subir", "foto_quitar")
            }
        }
        if (!fotoPendiente) {
            usuario.foto?.let { foto ->
                if (foto.isBlank()) {
                    editor.remove(CLAVE_FOTO_CUENTA)
                } else {
                    editor.putString(CLAVE_FOTO_CUENTA, foto)
                }
                editor.putString(CLAVE_FOTO_CORREO, usuario.correo)
            }
        }
        editor.apply()
    }

    fun fotoActual(contexto: Context): String? {
        val preferencias = preferencias(contexto)
        val foto = if (tokenActual(contexto) != null) {
            val correo = preferencias.getString(CLAVE_CORREO, "") ?: ""
            val correoFoto = preferencias.getString(CLAVE_FOTO_CORREO, "") ?: ""
            if (EleccionFusion.mismaCuenta(correoFoto, correo)) {
                preferencias.getString(CLAVE_FOTO_CUENTA, "") ?: ""
            } else {
                ""
            }
        } else {
            preferencias.getString(CLAVE_FOTO_LOCAL, "") ?: ""
        }
        return foto.takeIf { ReglasFoto.datosUrlValidos(it) }
    }

    fun guardarFotoLocal(contexto: Context, datosUrl: String?) {
        val editor = preferencias(contexto).edit()
        if (datosUrl.isNullOrBlank()) {
            editor.remove(CLAVE_FOTO_LOCAL)
        } else {
            editor.putString(CLAVE_FOTO_LOCAL, datosUrl)
        }
        editor.apply()
    }

    private fun guardarFotoCuentaEnCache(contexto: Context, datosUrl: String?) {
        val preferencias = preferencias(contexto)
        val editor = preferencias.edit()
            .putString(CLAVE_FOTO_CORREO, preferencias.getString(CLAVE_CORREO, "") ?: "")
        if (datosUrl.isNullOrBlank()) {
            editor.remove(CLAVE_FOTO_CUENTA)
        } else {
            editor.putString(CLAVE_FOTO_CUENTA, datosUrl)
        }
        editor.apply()
    }

    fun subirFoto(contexto: Context, datosUrl: String): Boolean {
        if (!ReglasFoto.datosUrlValidos(datosUrl)) {
            throw ExcepcionCuenta("La foto no es válida. Elige otra imagen.", 400)
        }
        if (debeCambiarContrasena(contexto)) {
            throw ExcepcionCuenta(
                EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO,
                403,
                EstadoCuenta.CODIGO_CAMBIO_REQUERIDO
            )
        }
        val anterior = fotoActual(contexto)
        guardarFotoCuentaEnCache(contexto, datosUrl)
        return try {
            val respuesta = peticionFoto(contexto, "PUT", JSONObject().put("foto", datosUrl))
            val objeto = respuesta.optJSONObject("usuario") ?: respuesta
            fotoDesdeObjeto(objeto)?.let { guardarFotoCuentaEnCache(contexto, it) }
            true
        } catch (excepcion: ExcepcionCuenta) {
            if (ReglasCola.esErrorDeRed(excepcion.codigo)) {
                encolar(contexto, operacion("foto_subir", contexto).put("foto", datosUrl))
                false
            } else {
                guardarFotoCuentaEnCache(contexto, anterior)
                throw excepcion
            }
        }
    }

    fun quitarFoto(contexto: Context): Boolean {
        if (debeCambiarContrasena(contexto)) {
            throw ExcepcionCuenta(
                EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO,
                403,
                EstadoCuenta.CODIGO_CAMBIO_REQUERIDO
            )
        }
        val anterior = fotoActual(contexto)
        guardarFotoCuentaEnCache(contexto, null)
        return try {
            peticion(contexto, "DELETE", "/perfil/foto", null, true)
            true
        } catch (excepcion: ExcepcionCuenta) {
            if (ReglasCola.esErrorDeRed(excepcion.codigo)) {
                encolar(contexto, operacion("foto_quitar", contexto))
                false
            } else {
                guardarFotoCuentaEnCache(contexto, anterior)
                throw excepcion
            }
        }
    }

    private fun peticionFoto(
        contexto: Context,
        metodo: String,
        cuerpo: JSONObject
    ): JSONObject = peticion(contexto, metodo, "/perfil/foto", cuerpo, true)

    private fun comprobarNoBloqueado(contexto: Context, usuario: UsuarioCuenta) {
        if (usuario.bloqueado) {
            limpiarSesion(contexto)
            throw ExcepcionCuenta(
                EstadoCuenta.MENSAJE_BLOQUEADA, 403, EstadoCuenta.CODIGO_BLOQUEADA
            )
        }
    }

    fun perfil(contexto: Context): UsuarioCuenta {
        val respuesta = try {
            peticion(contexto, "GET", "/perfil", null, true)
        } catch (excepcion: ExcepcionCuenta) {
            if (excepcion.codigo == 401 ||
                EstadoCuenta.esBloqueada(excepcion.codigoApi)
            ) {
                limpiarSesion(contexto)
            }
            if (EstadoCuenta.requiereCambio(excepcion.codigoApi)) {
                preferencias(contexto).edit()
                    .putBoolean(CLAVE_DEBE_CAMBIAR, true).apply()
            }
            throw excepcion
        }
        val objeto = respuesta.optJSONObject("usuario") ?: respuesta
        val preferencias = preferencias(contexto)
        val usuario = usuarioDesdeObjeto(objeto, preferencias)
        comprobarNoBloqueado(contexto, usuario)
        guardarDatosUsuario(preferencias, usuario)
        return usuario
    }

    fun actualizarNombre(contexto: Context, nombre: String): UsuarioCuenta {
        if (debeCambiarContrasena(contexto)) {
            throw ExcepcionCuenta(
                EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO,
                403,
                EstadoCuenta.CODIGO_CAMBIO_REQUERIDO
            )
        }
        val nombreLimpio = nombre.trim()
        if (nombreLimpio.length > 60) {
            throw ExcepcionCuenta("El nombre es demasiado largo: máximo 60 caracteres.", 400)
        }
        val respuesta = try {
            peticion(contexto, "PATCH", "/perfil", JSONObject().put("nombre", nombreLimpio), true)
        } catch (excepcion: ExcepcionCuenta) {
            if (excepcion.codigo == 401 ||
                EstadoCuenta.esBloqueada(excepcion.codigoApi)
            ) {
                limpiarSesion(contexto)
            }
            if (EstadoCuenta.requiereCambio(excepcion.codigoApi)) {
                preferencias(contexto).edit()
                    .putBoolean(CLAVE_DEBE_CAMBIAR, true).apply()
            }
            if (ReglasCola.esErrorDeRed(excepcion.codigo)) {
                encolar(
                    contexto,
                    operacion("nombre", contexto).put("nombre", nombreLimpio)
                )
                preferencias(contexto).edit()
                    .putString(CLAVE_NOMBRE, nombreLimpio).apply()
                return usuarioActual(contexto) ?: UsuarioCuenta(
                    preferencias(contexto).getString(CLAVE_CORREO, "") ?: "",
                    nombreLimpio, ""
                )
            }
            throw excepcion
        }
        val objeto = respuesta.optJSONObject("usuario") ?: respuesta
        val preferencias = preferencias(contexto)
        val usuario = usuarioDesdeObjeto(
            objeto, preferencias, nombreRespaldo = nombreLimpio
        )
        comprobarNoBloqueado(contexto, usuario)
        guardarDatosUsuario(preferencias, usuario)
        return usuario
    }

    fun cerrarSesion(contexto: Context): Boolean {
        if (tokenActual(contexto) == null) {
            limpiarSesion(contexto)
            return true
        }
        var avisado = false
        try {
            peticion(contexto, "POST", "/salir", JSONObject(), true)
            avisado = true
        } catch (excepcion: ExcepcionCuenta) {
            avisado = excepcion.codigo == 401
        } catch (_: Exception) {
            avisado = false
        }
        limpiarSesion(contexto)
        return avisado
    }

    fun cambiarContrasena(contexto: Context, actual: String, nueva: String) {
        val cuerpo = JSONObject().put("actual", actual).put("nueva", nueva)
        val respuesta = peticion(contexto, "POST", "/cambiar-contrasena", cuerpo, true)
        val sesion = respuesta.optJSONObject("sesion")
        val tokenNuevo = sesion?.optString("token")?.takeIf { it.isNotBlank() }
            ?: respuesta.optString("token").takeIf { it.isNotBlank() }
        if (tokenNuevo != null) {
            val correo = preferencias(contexto).getString(CLAVE_CORREO, "") ?: ""
            val descartarLocal = preferencias(contexto).getBoolean(CLAVE_DESCARTAR_LOCAL, false)
            val eleccionPendiente =
                preferencias(contexto).getString(CLAVE_ELECCION_PENDIENTE, "") ?: ""
            val correoDatosLocales =
                preferencias(contexto).getString(CLAVE_CORREO_DATOS_LOCALES, "") ?: ""
            guardarSesion(contexto, respuesta, correo)
            val editor = preferencias(contexto).edit()
                .putBoolean(CLAVE_DESCARTAR_LOCAL, descartarLocal)
            if (eleccionPendiente.isBlank()) {
                editor.remove(CLAVE_ELECCION_PENDIENTE)
            } else {
                editor.putString(CLAVE_ELECCION_PENDIENTE, eleccionPendiente)
            }
            if (correoDatosLocales.isBlank()) {
                editor.remove(CLAVE_CORREO_DATOS_LOCALES)
            } else {
                editor.putString(CLAVE_CORREO_DATOS_LOCALES, correoDatosLocales)
            }
            editor.apply()
            preferencias(contexto).edit()
                .putBoolean(CLAVE_DEBE_CAMBIAR, false).apply()
        } else {
            val objeto = respuesta.optJSONObject("usuario")
            if (objeto != null) {
                val usuario = usuarioDesdeObjeto(objeto, preferencias(contexto))
                comprobarNoBloqueado(contexto, usuario)
                guardarDatosUsuario(
                    preferencias(contexto),
                    usuario.copy(debeCambiarContrasena = false)
                )
            } else {
                preferencias(contexto).edit()
                    .putBoolean(CLAVE_DEBE_CAMBIAR, false).apply()
            }
        }
    }

    fun borrarCuenta(contexto: Context, contrasena: String) {
        val cuerpo = JSONObject().put("contrasena", contrasena)
        peticion(contexto, "DELETE", "/cuenta", cuerpo, true)
        limpiarSesion(contexto)
    }

    fun solicitarRecuperacion(contexto: Context, correo: String) {
        val cuerpo = JSONObject().put("correo", correo.trim())
        try {
            peticion(contexto, "POST", "/recuperacion", cuerpo, false)
        } catch (excepcion: ExcepcionCuenta) {
            if (excepcion.codigo == 404 || excepcion.codigo == 501) {
                throw ExcepcionCuenta(
                    "La recuperación de contraseña todavía no está disponible en el servidor.",
                    excepcion.codigo
                )
            }
            throw excepcion
        }
    }

    fun descargarSoloCuenta(contexto: Context): Boolean {
        preferencias(contexto).edit().putBoolean(CLAVE_DESCARTAR_LOCAL, true).apply()
        return sincronizar(contexto, true)
    }

    fun hayEleccionPendiente(contexto: Context): Boolean {
        val preferencias = preferencias(contexto)
        return tokenActual(contexto) != null && EleccionFusion.mismaCuenta(
            preferencias.getString(CLAVE_ELECCION_PENDIENTE, "") ?: "",
            preferencias.getString(CLAVE_CORREO, "") ?: ""
        )
    }

    fun autorizarPasarLocal(contexto: Context) {
        val preferencias = preferencias(contexto)
        val correo = preferencias.getString(CLAVE_CORREO, "") ?: ""
        preferencias.edit()
            .putString(CLAVE_CORREO_DATOS_LOCALES, correo)
            .remove(CLAVE_ELECCION_PENDIENTE)
            .putBoolean(CLAVE_DESCARTAR_LOCAL, false)
            .apply()
    }

    fun hayDatosLocalesPrevios(contexto: Context): Boolean {
        if (HistorialTemas.leer(contexto).isNotEmpty()) return true
        if (HistorialTemas.leerBorradas(contexto).isNotEmpty()) return true
        val datos = Estadisticas.leer(contexto)
        if (datos.escuchaTotalMs > 0L || datos.intentosIdentificacion > 0 ||
            datos.identificacionesCorrectas > 0 ||
            datos.identificacionesPorDia.values.any { it > 0 } ||
            datos.meGustaPorDia.values.any { it > 0 } ||
            datos.escuchaPorHora.any { it > 0L }
        ) {
            return true
        }
        return clavesAjustes.any { clave ->
            leerValorAjuste(contexto, clave) != valorPorDefectoAjuste(clave)
        }
    }

    fun sincronizarEnSegundoPlano(
        contexto: Context,
        forzado: Boolean = false,
        esperaMinimaMs: Long = ESPERA_SINCRONIZACION_MS,
        alTerminar: ((Boolean) -> Unit)? = null
    ) {
        val contextoAplicacion = contexto.applicationContext
        if (!haySesion(contextoAplicacion) ||
            debeCambiarContrasena(contextoAplicacion)
        ) {
            alTerminar?.invoke(false)
            return
        }
        if (hayEleccionPendiente(contextoAplicacion) &&
            !preferencias(contextoAplicacion).getBoolean(CLAVE_DESCARTAR_LOCAL, false)
        ) {
            alTerminar?.invoke(false)
            return
        }
        val ahora = System.currentTimeMillis()
        val ultimoIntento = preferencias(contextoAplicacion).getLong(CLAVE_ULTIMO_INTENTO, 0L)
        val espera = maxOf(ESPERA_SINCRONIZACION_MS, esperaMinimaMs)
        if (!forzado && ahora - ultimoIntento < espera) {
            if (alTerminar != null) {
                synchronized(avisosPendientes) {
                    if (avisosPendientes.size < 8) avisosPendientes.add(alTerminar)
                }
            }
            programarSincronizacion(
                contextoAplicacion,
                espera - (ahora - ultimoIntento) + 250L
            )
            return
        }
        if (!Conexion.hayConexion(contextoAplicacion)) {
            alTerminar?.invoke(false)
            return
        }
        Thread {
            val exito = try {
                procesarCola(contextoAplicacion)
                sincronizar(contextoAplicacion, forzado)
            } catch (_: Exception) {
                false
            }
            alTerminar?.invoke(exito)
            avisarPendientes(exito)
        }.start()
    }

    fun enviarDeteccionEnSegundoPlano(contexto: Context, tema: TemaReconocido) {
        val contextoAplicacion = contexto.applicationContext
        val titulo = tema.titulo.trim()
        val artista = tema.artista.trim()
        if (titulo.isEmpty() || artista.isEmpty()) return
        if (!haySesion(contextoAplicacion) ||
            debeCambiarContrasena(contextoAplicacion)
        ) {
            return
        }
        val correo = preferencias(contextoAplicacion).getString(CLAVE_CORREO, "") ?: ""
        val ahora = System.currentTimeMillis()
        val huella = huellaDeteccion(correo, artista, titulo)
        synchronized(bloqueoDetecciones) {
            val ultimas = leerUltimasDetecciones(contextoAplicacion)
            val ultima = ultimas[huella] ?: 0L
            if (ahora - ultima < ESPERA_DETECCION_MS) return
            ultimas.entries.removeAll { ahora - it.value >= ESPERA_DETECCION_MS }
            ultimas[huella] = ahora
            preferencias(contextoAplicacion).edit()
                .putString(
                    CLAVE_ULTIMAS_DETECCIONES,
                    JSONObject(ultimas as Map<*, *>).toString()
                )
                .apply()
        }
        val momento = if (tema.momento > 0L) tema.momento else ahora
        if (!Conexion.hayConexion(contextoAplicacion)) {
            encolarDeteccion(contextoAplicacion, correo, huella, tema, momento)
            return
        }
        Thread {
            try {
                val correoActual =
                    preferencias(contextoAplicacion).getString(CLAVE_CORREO, "") ?: ""
                if (!haySesion(contextoAplicacion) ||
                    debeCambiarContrasena(contextoAplicacion) ||
                    (correo.isNotEmpty() &&
                        !EleccionFusion.mismaCuenta(correo, correoActual))
                ) {
                    return@Thread
                }
                val cuerpo = JSONObject()
                    .put("titulo", titulo.take(300))
                    .put("artista", artista.take(300))
                    .put("momento", Instant.ofEpochMilli(momento).toString())
                if (tema.genero.isNotBlank()) {
                    cuerpo.put("genero", tema.genero.trim().take(300))
                }
                if (tema.album.isNotBlank()) {
                    cuerpo.put("album", tema.album.trim().take(300))
                }
                if (tema.sello.isNotBlank()) {
                    cuerpo.put("sello", tema.sello.trim().take(300))
                }
                if (tema.lanzamiento.isNotBlank()) {
                    cuerpo.put("lanzamiento", tema.lanzamiento.trim().take(300))
                }
                peticion(contextoAplicacion, "POST", "/detecciones", cuerpo, true)
            } catch (excepcion: ExcepcionCuenta) {
                if (excepcion.codigo == 401 ||
                    EstadoCuenta.esBloqueada(excepcion.codigoApi)
                ) {
                    limpiarSesion(contextoAplicacion)
                    if (EstadoCuenta.esBloqueada(excepcion.codigoApi)) {
                        preferencias(contextoAplicacion).edit()
                            .putBoolean(CLAVE_AVISO_BLOQUEO, true).apply()
                    }
                } else if (ReglasCola.esErrorDeRed(excepcion.codigo) ||
                    excepcion.codigo == 429 || excepcion.codigo >= 500
                ) {
                    encolarDeteccion(contextoAplicacion, correo, huella, tema, momento)
                }
            } catch (_: Exception) {
                encolarDeteccion(contextoAplicacion, correo, huella, tema, momento)
            }
        }.start()
    }

    private fun encolarDeteccion(
        contexto: Context,
        correo: String,
        huella: String,
        tema: TemaReconocido,
        momento: Long
    ) {
        if (ReglasCola.deteccionCaducada(momento, System.currentTimeMillis())) return
        val operacion = JSONObject()
            .put("tipo", "deteccion")
            .put("correo", correo)
            .put("huella", huella)
            .put("titulo", tema.titulo.trim().take(300))
            .put("artista", tema.artista.trim().take(300))
            .put("momento", momento)
        if (tema.genero.isNotBlank()) operacion.put("genero", tema.genero.trim().take(300))
        if (tema.album.isNotBlank()) operacion.put("album", tema.album.trim().take(300))
        if (tema.sello.isNotBlank()) operacion.put("sello", tema.sello.trim().take(300))
        if (tema.lanzamiento.isNotBlank()) {
            operacion.put("lanzamiento", tema.lanzamiento.trim().take(300))
        }
        encolar(contexto, operacion)
    }

    private fun leerUltimasDetecciones(contexto: Context): MutableMap<String, Long> {
        val texto = preferencias(contexto).getString(CLAVE_ULTIMAS_DETECCIONES, "") ?: ""
        if (texto.isBlank()) return mutableMapOf()
        return try {
            val objeto = JSONObject(texto)
            val mapa = mutableMapOf<String, Long>()
            objeto.keys().forEach { clave -> mapa[clave] = objeto.optLong(clave) }
            mapa
        } catch (_: Exception) {
            mutableMapOf()
        }
    }

    private fun huellaDeteccion(correo: String, artista: String, titulo: String): String {
        val texto = correo.trim().lowercase() + "\u0000" +
            HistorialTemas.claveNormalizada(artista, titulo)
        val resumen = MessageDigest.getInstance("SHA-256")
            .digest(texto.toByteArray(Charsets.UTF_8))
        return resumen.joinToString("") { "%02x".format(it) }
    }

    fun aparecerEnRanking(contexto: Context): Boolean =
        preferencias(contexto).getBoolean(CLAVE_RANKING_VISIBLE, true)

    fun guardarAparecerEnRanking(contexto: Context, aparecer: Boolean) {
        val contextoAplicacion = contexto.applicationContext
        preferencias(contextoAplicacion).edit()
            .putBoolean(CLAVE_RANKING_VISIBLE, aparecer).apply()
        if (!haySesion(contextoAplicacion) ||
            debeCambiarContrasena(contextoAplicacion)
        ) {
            return
        }
        if (!Conexion.hayConexion(contextoAplicacion)) {
            encolar(
                contextoAplicacion,
                operacion("ranking_visible", contextoAplicacion).put("visible", aparecer)
            )
            return
        }
        Thread {
            try {
                peticion(
                    contextoAplicacion, "PATCH", "/ranking/visibilidad",
                    JSONObject().put("visible", aparecer), true
                )
            } catch (excepcion: ExcepcionCuenta) {
                if (excepcion.codigo == 401 ||
                    EstadoCuenta.esBloqueada(excepcion.codigoApi)
                ) {
                    limpiarSesion(contextoAplicacion)
                    if (EstadoCuenta.esBloqueada(excepcion.codigoApi)) {
                        preferencias(contextoAplicacion).edit()
                            .putBoolean(CLAVE_AVISO_BLOQUEO, true).apply()
                    }
                } else if (ReglasCola.esErrorDeRed(excepcion.codigo) ||
                    excepcion.codigo == 429 || excepcion.codigo >= 500
                ) {
                    encolar(
                        contextoAplicacion,
                        operacion("ranking_visible", contextoAplicacion)
                            .put("visible", aparecer)
                    )
                }
            } catch (_: Exception) {
            }
        }.start()
    }

    private fun operacion(tipo: String, contexto: Context): JSONObject = JSONObject()
        .put("tipo", tipo)
        .put("correo", preferencias(contexto).getString(CLAVE_CORREO, "") ?: "")
        .put("creadaEn", System.currentTimeMillis())

    private fun leerCola(contexto: Context): MutableList<JSONObject> =
        leerColaDesdePreferencias(preferencias(contexto))

    private fun leerColaDesdePreferencias(
        preferencias: SharedPreferences
    ): MutableList<JSONObject> {
        val texto = preferencias.getString(CLAVE_COLA_PENDIENTE, "") ?: ""
        if (texto.isBlank()) return mutableListOf()
        return try {
            val arreglo = JSONArray(texto)
            MutableList(arreglo.length()) { indice ->
                arreglo.optJSONObject(indice) ?: JSONObject()
            }.filter { it.optString("tipo").isNotBlank() }.toMutableList()
        } catch (_: Exception) {
            mutableListOf()
        }
    }

    private fun escribirCola(contexto: Context, cola: List<JSONObject>) {
        val arreglo = JSONArray()
        cola.forEach { arreglo.put(it) }
        preferencias(contexto).edit()
            .putString(CLAVE_COLA_PENDIENTE, arreglo.toString()).apply()
    }

    fun pendientes(contexto: Context): Int = synchronized(bloqueoCola) {
        leerCola(contexto.applicationContext).size
    }

    private fun encolar(contexto: Context, nueva: JSONObject) {
        synchronized(bloqueoCola) {
            val cola = leerCola(contexto)
            val tipo = nueva.optString("tipo")
            when {
                tipo in ReglasCola.TIPOS_UNICOS -> {
                    cola.removeAll { existente ->
                        val tipoExistente = existente.optString("tipo")
                        tipoExistente == tipo ||
                            (tipo == "foto_subir" && tipoExistente == "foto_quitar") ||
                            (tipo == "foto_quitar" && tipoExistente == "foto_subir")
                    }
                }
                tipo == "deteccion" -> {
                    val huella = nueva.optString("huella")
                    val momento = nueva.optLong("momento")
                    if (cola.any { existente ->
                            existente.optString("tipo") == "deteccion" &&
                                existente.optString("huella") == huella &&
                                existente.optLong("momento") == momento
                        }
                    ) {
                        return
                    }
                }
            }
            cola.add(nueva)
            while (cola.size > ReglasCola.MAXIMO_OPERACIONES) {
                val indiceDeteccion = cola.indexOfFirst {
                    it.optString("tipo") == "deteccion"
                }
                cola.removeAt(if (indiceDeteccion >= 0) indiceDeteccion else 0)
            }
            escribirCola(contexto, cola)
        }
    }

    fun alRecuperarConexion(contexto: Context) {
        val contextoAplicacion = contexto.applicationContext
        val ahora = System.currentTimeMillis()
        synchronized(bloqueoCola) {
            if (ahora - ultimaRecuperacionEn < 15_000L) return
            ultimaRecuperacionEn = ahora
        }
        procesarColaEnSegundoPlano(contextoAplicacion)
        sincronizarEnSegundoPlano(contextoAplicacion, forzado = true)
    }

    fun procesarColaEnSegundoPlano(
        contexto: Context,
        alTerminar: ((Boolean) -> Unit)? = null
    ) {
        val contextoAplicacion = contexto.applicationContext
        if (!haySesion(contextoAplicacion) ||
            debeCambiarContrasena(contextoAplicacion) ||
            !Conexion.hayConexion(contextoAplicacion)
        ) {
            alTerminar?.invoke(false)
            return
        }
        Thread {
            val exito = procesarCola(contextoAplicacion)
            alTerminar?.invoke(exito)
        }.start()
    }

    private fun procesarCola(contexto: Context): Boolean {
        synchronized(bloqueoCola) {
            if (procesandoCola) return false
            procesandoCola = true
        }
        try {
            while (true) {
                if (!haySesion(contexto) || debeCambiarContrasena(contexto) ||
                    !Conexion.hayConexion(contexto)
                ) {
                    return false
                }
                val operacion = synchronized(bloqueoCola) {
                    leerCola(contexto).firstOrNull()
                } ?: return true
                val correoActual =
                    preferencias(contexto).getString(CLAVE_CORREO, "") ?: ""
                val correoOperacion = operacion.optString("correo")
                if (correoOperacion.isNotBlank() &&
                    !EleccionFusion.mismaCuenta(correoOperacion, correoActual)
                ) {
                    retirarDeCola(contexto, operacion)
                    continue
                }
                try {
                    ejecutarOperacion(contexto, operacion)
                    retirarDeCola(contexto, operacion)
                } catch (excepcion: ExcepcionCuenta) {
                    when {
                        excepcion.codigo == 401 ||
                            EstadoCuenta.esBloqueada(excepcion.codigoApi) -> {
                            limpiarSesion(contexto)
                            if (EstadoCuenta.esBloqueada(excepcion.codigoApi)) {
                                preferencias(contexto).edit()
                                    .putBoolean(CLAVE_AVISO_BLOQUEO, true).apply()
                            }
                            return false
                        }
                        EstadoCuenta.requiereCambio(excepcion.codigoApi) -> {
                            preferencias(contexto).edit()
                                .putBoolean(CLAVE_DEBE_CAMBIAR, true).apply()
                            return false
                        }
                        ReglasCola.debeDescartarTrasError(excepcion.codigo) ->
                            retirarDeCola(contexto, operacion)
                        else -> return false
                    }
                } catch (_: Exception) {
                    return false
                }
            }
        } finally {
            synchronized(bloqueoCola) { procesandoCola = false }
        }
    }

    private fun retirarDeCola(contexto: Context, operacion: JSONObject) {
        synchronized(bloqueoCola) {
            val cola = leerCola(contexto)
            val indice = cola.indexOfFirst { it.toString() == operacion.toString() }
            if (indice >= 0) {
                cola.removeAt(indice)
                escribirCola(contexto, cola)
            }
        }
    }

    private fun ejecutarOperacion(contexto: Context, operacion: JSONObject) {
        when (operacion.optString("tipo")) {
            "deteccion" -> {
                val momento = operacion.optLong("momento")
                if (ReglasCola.deteccionCaducada(momento, System.currentTimeMillis())) {
                    return
                }
                val cuerpo = JSONObject()
                    .put("titulo", operacion.optString("titulo").take(300))
                    .put("artista", operacion.optString("artista").take(300))
                    .put("momento", Instant.ofEpochMilli(momento).toString())
                listOf("genero", "album", "sello", "lanzamiento").forEach { campo ->
                    val valor = operacion.optString(campo)
                    if (valor.isNotBlank()) cuerpo.put(campo, valor.take(300))
                }
                peticion(contexto, "POST", "/detecciones", cuerpo, true)
            }
            "nombre" -> peticion(
                contexto, "PATCH", "/perfil",
                JSONObject().put("nombre", operacion.optString("nombre").take(60)), true
            )
            "ranking_visible" -> peticion(
                contexto, "PATCH", "/ranking/visibilidad",
                JSONObject().put("visible", operacion.optBoolean("visible", true)), true
            )
            "foto_subir" -> {
                val foto = operacion.optString("foto")
                if (ReglasFoto.datosUrlValidos(foto)) {
                    peticionFoto(contexto, "PUT", JSONObject().put("foto", foto))
                    guardarFotoCuentaEnCache(contexto, foto)
                }
            }
            "foto_quitar" -> {
                peticion(contexto, "DELETE", "/perfil/foto", null, true)
                guardarFotoCuentaEnCache(contexto, null)
            }
        }
    }

    fun sincronizar(contexto: Context, forzado: Boolean = false): Boolean =
        synchronized(bloqueoSincronizacion) {
            sincronizarBloqueado(contexto.applicationContext, forzado)
        }

    private fun sincronizarBloqueado(contexto: Context, forzado: Boolean): Boolean {
        if (tokenActual(contexto) == null) return false
        if (debeCambiarContrasena(contexto)) {
            preferencias(contexto).edit()
                .putString(
                    CLAVE_ULTIMO_ERROR,
                    EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO
                )
                .apply()
            return false
        }
        val preferencias = preferencias(contexto)
        val ahora = System.currentTimeMillis()
        val ultimoIntento = preferencias.getLong(CLAVE_ULTIMO_INTENTO, 0L)
        if (!forzado && ahora - ultimoIntento < ESPERA_SINCRONIZACION_MS) {
            programarSincronizacion(
                contexto,
                ESPERA_SINCRONIZACION_MS - (ahora - ultimoIntento) + 250L
            )
            return false
        }
        val descartarLocal = preferencias.getBoolean(CLAVE_DESCARTAR_LOCAL, false)
        if (EleccionFusion.debeBloquearSubida(
                preferencias.getString(CLAVE_ELECCION_PENDIENTE, "") ?: "",
                preferencias.getString(CLAVE_CORREO, "") ?: "",
                descartarLocal
            )
        ) {
            return false
        }
        preferencias.edit().putLong(CLAVE_ULTIMO_INTENTO, ahora).apply()
        return try {
            val respuesta = if (descartarLocal) {
                peticion(contexto, "GET", "/sincronizacion", null, true)
            } else {
                peticion(
                    contexto, "POST", "/sincronizacion",
                    construirCuerpoSincronizacion(contexto, ahora), true
                )
            }
            aplicarRespuestaSincronizacion(contexto, respuesta, ahora, descartarLocal)
            val sincronizadoEn = respuesta.optLong("sincronizadoEn", 0L)
            preferencias.edit()
                .putLong(
                    CLAVE_ULTIMA_SINCRONIZACION,
                    if (sincronizadoEn > 0L) sincronizadoEn else System.currentTimeMillis()
                )
                .putString(CLAVE_ULTIMO_ERROR, "")
                .putBoolean(CLAVE_DESCARTAR_LOCAL, false)
                .putString(
                    CLAVE_CORREO_DATOS_LOCALES,
                    preferencias.getString(CLAVE_CORREO, "") ?: ""
                )
                .remove(CLAVE_ELECCION_PENDIENTE)
                .apply()
            cancelarSincronizacionProgramada()
            true
        } catch (excepcion: ExcepcionCuenta) {
            if (EstadoCuenta.requiereCambio(excepcion.codigoApi)) {
                preferencias.edit()
                    .putBoolean(CLAVE_DEBE_CAMBIAR, true)
                    .putString(
                        CLAVE_ULTIMO_ERROR,
                        EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO
                    )
                    .apply()
            } else {
                preferencias.edit()
                    .putString(
                        CLAVE_ULTIMO_ERROR,
                        if (ReglasCola.esErrorDeRed(excepcion.codigo)) {
                            "Sin conexión. Se sincronizará solo al volver la conexión."
                        } else {
                            excepcion.message ?: ""
                        }
                    )
                    .apply()
            }
            if (excepcion.codigo == 401 ||
                EstadoCuenta.esBloqueada(excepcion.codigoApi)
            ) {
                limpiarSesion(contexto)
                if (EstadoCuenta.esBloqueada(excepcion.codigoApi)) {
                    preferencias.edit()
                        .putBoolean(CLAVE_AVISO_BLOQUEO, true).apply()
                }
            }
            false
        } catch (_: Exception) {
            preferencias.edit()
                .putString(
                    CLAVE_ULTIMO_ERROR,
                    "Sin conexión. Se sincronizará solo al volver la conexión."
                )
                .apply()
            false
        }
    }

    private fun programarSincronizacion(contexto: Context, esperaMs: Long) {
        synchronized(bloqueoAjustes) {
            val momento = System.currentTimeMillis() + esperaMs.coerceAtLeast(250L)
            if (sincronizacionProgramada && momento >= momentoTareaProgramada) return
            tareaProgramada?.let { principal.removeCallbacks(it) }
            sincronizacionProgramada = true
            momentoTareaProgramada = momento
            val tarea = Runnable {
                sincronizacionProgramada = false
                tareaProgramada = null
                momentoTareaProgramada = 0L
                sincronizarEnSegundoPlano(contexto)
            }
            tareaProgramada = tarea
            principal.postDelayed(tarea, esperaMs.coerceAtLeast(250L))
        }
    }

    private fun cancelarSincronizacionProgramada() {
        synchronized(bloqueoAjustes) {
            tareaProgramada?.let { principal.removeCallbacks(it) }
            tareaProgramada = null
            momentoTareaProgramada = 0L
            sincronizacionProgramada = false
        }
    }

    private fun avisarPendientes(exito: Boolean) {
        val avisos = synchronized(avisosPendientes) {
            val copia = avisosPendientes.toList()
            avisosPendientes.clear()
            copia
        }
        avisos.forEach { aviso ->
            try {
                aviso(exito)
            } catch (_: Exception) {
            }
        }
    }

    private fun construirCuerpoSincronizacion(contexto: Context, ahora: Long): JSONObject {
        observarAjustes(contexto)
        val canciones = JSONArray()
        HistorialTemas.leer(contexto).forEach { tema ->
            canciones.put(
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
        val borradas = JSONArray()
        HistorialTemas.leerBorradas(contexto).forEach { borrada ->
            borradas.put(
                JSONObject()
                    .put("artista", borrada.artista)
                    .put("titulo", borrada.titulo)
                    .put("borradoEn", borrada.borradoEn)
            )
        }
        val datos = Estadisticas.leer(contexto)
        val dias = (datos.escuchaPorDia.keys + datos.identificacionesPorDia.keys).sorted()
        val estadisticas = JSONArray()
        dias.forEach { dia ->
            val aciertos = datos.identificacionesPorDia[dia] ?: 0
            estadisticas.put(
                JSONObject()
                    .put("dia", dia)
                    .put("segundosEscucha", (datos.escuchaPorDia[dia] ?: 0L) / 1000L)
                    .put("identificaciones", aciertos)
                    .put("aciertos", aciertos)
            )
        }
        val ajustes = JSONObject()
        clavesAjustes.forEach { clave ->
            ajustes.put(
                clave,
                JSONObject()
                    .put("valor", leerValorAjuste(contexto, clave))
                    .put("actualizadoEn", fechaAjuste(contexto, clave))
            )
        }
        val escuchaPorHora = JSONObject()
        datos.escuchaPorHora.forEachIndexed { hora, valor ->
            if (valor > 0L) escuchaPorHora.put(hora.toString(), valor)
        }
        val meGustaPorDia = JSONObject()
        datos.meGustaPorDia.forEach { (dia, valor) -> meGustaPorDia.put(dia, valor) }
        val detalle = JSONObject()
            .put("inicio", datos.inicio)
            .put("escuchaPorHora", escuchaPorHora)
            .put("meGustaPorDia", meGustaPorDia)
            .put("intentos", datos.intentosIdentificacion)
            .put("correctas", datos.identificacionesCorrectas)
        ajustes.put(
            AJUSTE_DETALLE,
            JSONObject().put("valor", detalle.toString()).put("actualizadoEn", ahora)
        )
        return JSONObject()
            .put("canciones", canciones)
            .put("borradas", borradas)
            .put("estadisticas", estadisticas)
            .put("ajustes", ajustes)
            .put("sincronizadoEn", ahora)
    }

    private fun aplicarRespuestaSincronizacion(
        contexto: Context,
        respuesta: JSONObject,
        inicioSincronizacion: Long,
        descartarLocal: Boolean
    ) {
        if (!respuesta.has("canciones") || !respuesta.has("borradas")) {
            throw ExcepcionCuenta(
                "El servidor ha devuelto una sincronización no válida. Se reintentará más tarde."
            )
        }
        observarAjustes(contexto)
        val mapaCanciones = LinkedHashMap<String, TemaReconocido>()
        val arregloCanciones = respuesta.optJSONArray("canciones") ?: JSONArray()
        for (indice in 0 until arregloCanciones.length()) {
            val objeto = arregloCanciones.optJSONObject(indice) ?: continue
            val momento = objeto.optLong("momento")
            val cancion = TemaReconocido(
                artista = objeto.optString("artista"),
                titulo = objeto.optString("titulo"),
                momento = momento,
                favorito = objeto.optBoolean("favorito", false),
                caratula = objeto.optString("caratula", ""),
                veces = objeto.optInt("veces", 1).coerceAtLeast(1),
                genero = objeto.optString("genero", ""),
                album = objeto.optString("album", ""),
                sello = objeto.optString("sello", ""),
                lanzamiento = objeto.optString("lanzamiento", ""),
                letra = objeto.optString("letra", ""),
                actualizadoEn = objeto.optLong("actualizadoEn", 0L).takeIf { it > 0L } ?: momento
            )
            if (cancion.artista.isNotBlank() || cancion.titulo.isNotBlank()) {
                mapaCanciones[HistorialTemas.claveNormalizada(cancion.artista, cancion.titulo)] =
                    cancion
            }
        }
        val mapaBorradas = LinkedHashMap<String, TemaBorrado>()
        val arregloBorradas = respuesta.optJSONArray("borradas") ?: JSONArray()
        for (indice in 0 until arregloBorradas.length()) {
            val objeto = arregloBorradas.optJSONObject(indice) ?: continue
            val borrada = TemaBorrado(
                objeto.optString("artista"),
                objeto.optString("titulo"),
                objeto.optLong("borradoEn")
            )
            if (borrada.artista.isNotBlank() || borrada.titulo.isNotBlank()) {
                mapaBorradas[HistorialTemas.claveNormalizada(borrada.artista, borrada.titulo)] =
                    borrada
            }
        }
        HistorialTemas.leer(contexto)
            .filter { it.actualizadoEn > inicioSincronizacion }
            .forEach { local ->
                val clave = HistorialTemas.claveNormalizada(local.artista, local.titulo)
                val borrada = mapaBorradas[clave]
                if (borrada == null || local.actualizadoEn > borrada.borradoEn) {
                    mapaCanciones[clave] = local
                    mapaBorradas.remove(clave)
                }
            }
        HistorialTemas.leerBorradas(contexto)
            .filter { it.borradoEn > inicioSincronizacion }
            .forEach { local ->
                val clave = HistorialTemas.claveNormalizada(local.artista, local.titulo)
                val cancion = mapaCanciones[clave]
                if (cancion == null ||
                    local.borradoEn >= maxOf(cancion.actualizadoEn, cancion.momento)
                ) {
                    mapaCanciones.remove(clave)
                    mapaBorradas[clave] = local
                }
            }
        HistorialTemas.reemplazarDesdeSincronizacion(
            contexto,
            mapaCanciones.values.toList(),
            mapaBorradas.values.toList()
        )
        val escuchaPorDiaMs = mutableMapOf<String, Long>()
        val aciertosPorDia = mutableMapOf<String, Int>()
        val arregloEstadisticas = respuesta.optJSONArray("estadisticas") ?: JSONArray()
        for (indice in 0 until arregloEstadisticas.length()) {
            val objeto = arregloEstadisticas.optJSONObject(indice) ?: continue
            val dia = objeto.optString("dia")
            if (dia.isBlank()) continue
            escuchaPorDiaMs[dia] = objeto.optLong("segundosEscucha").coerceAtLeast(0L) * 1000L
            aciertosPorDia[dia] = if (objeto.has("aciertos")) {
                objeto.optInt("aciertos").coerceAtLeast(0)
            } else {
                objeto.optInt("identificaciones").coerceAtLeast(0)
            }
        }
        val ajustes = respuesta.optJSONObject("ajustes") ?: JSONObject()
        val detalle = leerDetalleEstadisticas(ajustes.optJSONObject(AJUSTE_DETALLE))
        if (descartarLocal) {
            Estadisticas.reemplazarDesdeSincronizacion(
                contexto,
                escuchaPorDiaMs,
                aciertosPorDia,
                detalle.meGustaPorDia,
                detalle.escuchaPorHora,
                detalle.intentos,
                detalle.correctas,
                detalle.inicio
            )
        } else {
            Estadisticas.fusionarDesdeSincronizacion(
                contexto,
                escuchaPorDiaMs,
                aciertosPorDia,
                detalle.meGustaPorDia,
                detalle.escuchaPorHora,
                detalle.intentos,
                detalle.correctas,
                detalle.inicio
            )
        }
        aplicarAjustesRemotos(contexto, ajustes, inicioSincronizacion, descartarLocal)
    }

    private data class DetalleEstadisticas(
        val inicio: Long,
        val escuchaPorHora: LongArray,
        val meGustaPorDia: Map<String, Int>,
        val intentos: Int,
        val correctas: Int
    )

    private fun leerDetalleEstadisticas(entrada: JSONObject?): DetalleEstadisticas {
        val vacio = DetalleEstadisticas(0L, LongArray(24), emptyMap(), 0, 0)
        if (entrada == null) return vacio
        val valor = entrada.opt("valor")
        val detalle = when (valor) {
            is JSONObject -> valor
            is String -> try {
                JSONObject(valor)
            } catch (_: Exception) {
                return vacio
            }
            else -> return vacio
        }
        val escuchaPorHora = LongArray(24)
        val horasObjeto = detalle.optJSONObject("escuchaPorHora")
        val horasArreglo = detalle.optJSONArray("escuchaPorHora")
        for (hora in 0 until 24) {
            escuchaPorHora[hora] = when {
                horasObjeto != null -> horasObjeto.optLong(hora.toString())
                horasArreglo != null -> horasArreglo.optLong(hora)
                else -> 0L
            }.coerceAtLeast(0L)
        }
        val meGustaPorDia = mutableMapOf<String, Int>()
        val meGustaObjeto = detalle.optJSONObject("meGustaPorDia")
        if (meGustaObjeto != null) {
            meGustaObjeto.keys().forEach { dia ->
                meGustaPorDia[dia] = meGustaObjeto.optInt(dia).coerceAtLeast(0)
            }
        }
        return DetalleEstadisticas(
            detalle.optLong("inicio"),
            escuchaPorHora,
            meGustaPorDia,
            detalle.optInt("intentos").coerceAtLeast(0),
            detalle.optInt("correctas").coerceAtLeast(0)
        )
    }

    fun observarAjustes(contexto: Context) {
        synchronized(bloqueoAjustes) {
            val preferencias = preferencias(contexto)
            val editor = preferencias.edit()
            var cambios = false
            val ahora = System.currentTimeMillis()
            clavesAjustes.forEach { clave ->
                val valorActual = leerValorAjuste(contexto, clave)
                val valorVisto = preferencias.getString(claveAjusteVisto(clave), null)
                when {
                    valorVisto == null -> {
                        editor.putString(claveAjusteVisto(clave), valorActual)
                        editor.putLong(
                            claveAjusteFecha(clave),
                            if (valorActual != valorPorDefectoAjuste(clave)) ahora else 0L
                        )
                        cambios = true
                    }
                    valorVisto != valorActual -> {
                        editor.putString(claveAjusteVisto(clave), valorActual)
                        editor.putLong(claveAjusteFecha(clave), ahora)
                        cambios = true
                    }
                }
            }
            if (cambios) editor.apply()
        }
    }

    fun ajustesParaCopia(contexto: Context): Map<String, Pair<String, Long>> {
        observarAjustes(contexto)
        val ajustes = clavesAjustes.associateWith { clave ->
            leerValorAjuste(contexto, clave) to fechaAjuste(contexto, clave)
        }.toMutableMap()
        val volumenWeb = preferencias(contexto).getString(CLAVE_VOLUMEN_WEB_VALOR, null)
        if (volumenWeb != null) {
            ajustes[AJUSTE_VOLUMEN_WEB] = volumenWeb to
                preferencias(contexto).getLong(CLAVE_VOLUMEN_WEB_FECHA, 0L)
        }
        return ajustes
    }

    fun aplicarAjusteCopia(
        contexto: Context,
        clave: String,
        valor: String,
        fechaImportadaMs: Long
    ): Boolean {
        if (clave == AJUSTE_VOLUMEN_WEB) {
            synchronized(bloqueoAjustes) {
                val preferencias = preferencias(contexto)
                val fechaLocal = preferencias.getLong(CLAVE_VOLUMEN_WEB_FECHA, 0L)
                if (!ReglasCopiaSeguridad.debeAplicarAjuste(fechaImportadaMs, fechaLocal)) {
                    return false
                }
                if (valor == preferencias.getString(CLAVE_VOLUMEN_WEB_VALOR, null)) {
                    return false
                }
                preferencias.edit()
                    .putString(CLAVE_VOLUMEN_WEB_VALOR, valor)
                    .putLong(CLAVE_VOLUMEN_WEB_FECHA, System.currentTimeMillis())
                    .apply()
                return true
            }
        }
        if (clave !in clavesAjustes) return false
        observarAjustes(contexto)
        synchronized(bloqueoAjustes) {
            val fechaLocal = fechaAjuste(contexto, clave)
            if (!ReglasCopiaSeguridad.debeAplicarAjuste(fechaImportadaMs, fechaLocal)) {
                return false
            }
            if (valor == leerValorAjuste(contexto, clave)) return false
            if (!aplicarValorAjuste(contexto, clave, valor)) return false
            preferencias(contexto).edit()
                .putString(claveAjusteVisto(clave), valor)
                .putLong(claveAjusteFecha(clave), System.currentTimeMillis())
                .apply()
            return true
        }
    }

    private fun aplicarAjustesRemotos(
        contexto: Context,
        ajustes: JSONObject,
        inicioSincronizacion: Long,
        descartarLocal: Boolean
    ) {
        synchronized(bloqueoAjustes) {
            val preferencias = preferencias(contexto)
            val editor = preferencias.edit()
            var cambios = false
            clavesAjustes.forEach { clave ->
                val entrada = ajustes.optJSONObject(clave)
                val valorRemoto = entrada?.let { normalizarValorAjuste(it.opt("valor")) }
                val fechaRemota = entrada?.optLong("actualizadoEn") ?: 0L
                val fechaLocal = preferencias.getLong(claveAjusteFecha(clave), 0L)
                val valorLocal = leerValorAjuste(contexto, clave)
                val cambiadoDuranteSincronizacion =
                    fechaLocal > inicioSincronizacion && valorLocal != valorRemoto
                when {
                    cambiadoDuranteSincronizacion -> Unit
                    descartarLocal -> {
                        val valorFinal = valorRemoto ?: valorPorDefectoAjuste(clave)
                        if (valorFinal == valorLocal ||
                            aplicarValorAjuste(contexto, clave, valorFinal)
                        ) {
                            editor.putString(claveAjusteVisto(clave), valorFinal)
                            editor.putString(claveAjusteSincronizado(clave), valorFinal)
                            editor.putLong(claveAjusteFecha(clave), fechaRemota)
                            cambios = true
                        }
                    }
                    valorRemoto == null -> Unit
                    fechaRemota >= fechaLocal -> {
                        if (valorRemoto == valorLocal ||
                            aplicarValorAjuste(contexto, clave, valorRemoto)
                        ) {
                            editor.putString(claveAjusteVisto(clave), valorRemoto)
                            editor.putString(claveAjusteSincronizado(clave), valorRemoto)
                            editor.putLong(claveAjusteFecha(clave), fechaRemota)
                            cambios = true
                        }
                    }
                    valorRemoto == valorLocal -> {
                        editor.putString(claveAjusteVisto(clave), valorLocal)
                        editor.putString(claveAjusteSincronizado(clave), valorLocal)
                        cambios = true
                    }
                    else -> Unit
                }
            }
            if (cambios) editor.apply()
        }
    }

    private fun claveAjusteVisto(clave: String): String = "ajuste_${clave}_visto"

    private fun claveAjusteSincronizado(clave: String): String = "ajuste_${clave}_sincronizado"

    private fun claveAjusteFecha(clave: String): String = "ajuste_${clave}_actualizado_en"

    private fun fechaAjuste(contexto: Context, clave: String): Long =
        preferencias(contexto).getLong(claveAjusteFecha(clave), 0L)

    private fun valorPorDefectoAjuste(clave: String): String = when (clave) {
        AJUSTE_SONIDO -> RadioService.EQ_NATURAL.toString()
        AJUSTE_GANANCIA -> RadioService.DEFAULT_GAIN_DB.toString()
        AJUSTE_AUTOMATICO -> false.toString()
        AJUSTE_INTERVALO -> RadioService.INTERVALO_POR_DEFECTO_MIN.toString()
        else -> ""
    }

    private fun leerValorAjuste(contexto: Context, clave: String): String {
        val preferenciasRadio = contexto.applicationContext
            .getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
        return when (clave) {
            AJUSTE_SONIDO -> preferenciasRadio
                .getInt(RadioService.KEY_EQ, RadioService.EQ_NATURAL).toString()
            AJUSTE_GANANCIA -> preferenciasRadio
                .getInt(RadioService.KEY_GAIN_DB, RadioService.DEFAULT_GAIN_DB).toString()
            AJUSTE_AUTOMATICO -> preferenciasRadio
                .getBoolean(RadioService.PREF_AUTOMATICO, false).toString()
            AJUSTE_INTERVALO -> preferenciasRadio
                .getInt(RadioService.PREF_INTERVALO, RadioService.INTERVALO_POR_DEFECTO_MIN)
                .toString()
            else -> ""
        }
    }

    private fun aplicarValorAjuste(contexto: Context, clave: String, valor: String): Boolean {
        val editor = contexto.applicationContext
            .getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE).edit()
        val aplicado = when (clave) {
            AJUSTE_SONIDO -> {
                val numero = valor.toIntOrNull()
                if (numero != null && numero in 0..3) {
                    editor.putInt(RadioService.KEY_EQ, numero)
                    true
                } else {
                    false
                }
            }
            AJUSTE_GANANCIA -> {
                val numero = valor.toIntOrNull()
                if (numero != null && numero in 0..RadioService.MAX_GAIN_DB) {
                    editor.putInt(RadioService.KEY_GAIN_DB, numero)
                    true
                } else {
                    false
                }
            }
            AJUSTE_AUTOMATICO -> {
                if (valor == "true" || valor == "false") {
                    editor.putBoolean(RadioService.PREF_AUTOMATICO, valor.toBoolean())
                    true
                } else {
                    false
                }
            }
            AJUSTE_INTERVALO -> {
                val numero = valor.toIntOrNull()
                if (numero != null && numero in listOf(1, 2, 3, 5)) {
                    editor.putInt(RadioService.PREF_INTERVALO, numero)
                    true
                } else {
                    false
                }
            }
            else -> false
        }
        if (aplicado) editor.apply()
        return aplicado
    }

    private fun normalizarValorAjuste(valor: Any?): String? = when (valor) {
        null, JSONObject.NULL -> null
        is Boolean -> valor.toString()
        is Number -> valor.toLong().toString()
        is String -> {
            val texto = valor.trim()
            when {
                texto.equals("true", true) -> "true"
                texto.equals("false", true) -> "false"
                else -> texto.toLongOrNull()?.toString()
            }
        }
        else -> null
    }

    private fun guardarSesion(
        contexto: Context,
        respuesta: JSONObject,
        correoRespaldo: String
    ): UsuarioCuenta {
        val objetoUsuario = respuesta.optJSONObject("usuario") ?: respuesta
        val sesion = respuesta.optJSONObject("sesion")
        val token = sesion?.optString("token")?.takeIf { it.isNotBlank() }
            ?: respuesta.optString("token").takeIf { it.isNotBlank() }
            ?: throw ExcepcionCuenta(
                "El servidor no ha devuelto una sesión válida. Inténtalo de nuevo."
            )
        val usuario = usuarioDesdeObjeto(
            objetoUsuario,
            preferencias(contexto),
            correoRespaldo = correoRespaldo,
            nombreRespaldo = ""
        )
        if (usuario.bloqueado) {
            throw ExcepcionCuenta(
                EstadoCuenta.MENSAJE_BLOQUEADA, 403, EstadoCuenta.CODIGO_BLOQUEADA
            )
        }
        val caducaEn = analizarCaducidad(sesion?.opt("caducaEn") ?: respuesta.opt("caducaEn"))
        cifrarToken(contexto, token)
        val preferencias = preferencias(contexto)
        val correoDatosLocales = preferencias.getString(CLAVE_CORREO_DATOS_LOCALES, "") ?: ""
        val pendientePrevia = preferencias.getString(CLAVE_ELECCION_PENDIENTE, "") ?: ""
        val editor = preferencias.edit()
            .putString(CLAVE_CORREO, usuario.correo)
            .putString(CLAVE_NOMBRE, usuario.nombre)
            .putString(CLAVE_ROL, usuario.rol)
            .putBoolean(CLAVE_DEBE_CAMBIAR, usuario.debeCambiarContrasena)
            .putLong(CLAVE_CADUCA_EN, caducaEn)
            .putBoolean(CLAVE_INVITADO, false)
            .putString(CLAVE_ULTIMO_ERROR, "")
        usuario.apareceEnRanking?.let { editor.putBoolean(CLAVE_RANKING_VISIBLE, it) }
        val fotoConocida = usuario.foto
        if (fotoConocida != null) {
            if (fotoConocida.isBlank()) {
                editor.remove(CLAVE_FOTO_CUENTA)
            } else {
                editor.putString(CLAVE_FOTO_CUENTA, fotoConocida)
            }
            editor.putString(CLAVE_FOTO_CORREO, usuario.correo)
        } else if (!EleccionFusion.mismaCuenta(
                preferencias.getString(CLAVE_FOTO_CORREO, "") ?: "", usuario.correo
            )
        ) {
            editor.remove(CLAVE_FOTO_CUENTA)
            editor.remove(CLAVE_FOTO_CORREO)
        }
        if (EleccionFusion.pendienteAlEntrar(correoDatosLocales, usuario.correo)) {
            editor.putString(CLAVE_ELECCION_PENDIENTE, usuario.correo)
            editor.putBoolean(CLAVE_DESCARTAR_LOCAL, false)
        } else if (!EleccionFusion.mismaCuenta(pendientePrevia, usuario.correo)) {
            editor.remove(CLAVE_ELECCION_PENDIENTE)
        }
        editor.apply()
        return usuario
    }

    private fun limpiarSesion(contexto: Context) {
        tokenEnMemoria = null
        cancelarSincronizacionProgramada()
        val editor = preferencias(contexto).edit()
            .remove(CLAVE_TOKEN_CIFRADO)
            .remove(CLAVE_TOKEN_VECTOR)
            .remove(CLAVE_CORREO)
            .remove(CLAVE_NOMBRE)
            .remove(CLAVE_ROL)
            .remove(CLAVE_DEBE_CAMBIAR)
            .remove(CLAVE_CADUCA_EN)
            .remove(CLAVE_ULTIMA_SINCRONIZACION)
            .remove(CLAVE_ULTIMO_INTENTO)
            .remove(CLAVE_ULTIMO_ERROR)
            .putBoolean(CLAVE_INVITADO, false)
            .putBoolean(CLAVE_DESCARTAR_LOCAL, false)
            .remove(CLAVE_ELECCION_PENDIENTE)
            .remove(CLAVE_CORREO_DATOS_LOCALES)
            .remove(CLAVE_FOTO_CUENTA)
            .remove(CLAVE_FOTO_CORREO)
            .remove(CLAVE_COLA_PENDIENTE)
        clavesAjustes.forEach { clave ->
            editor.remove(claveAjusteVisto(clave))
            editor.remove(claveAjusteSincronizado(clave))
            editor.remove(claveAjusteFecha(clave))
        }
        editor.apply()
        avisarPendientes(false)
    }

    private fun analizarCaducidad(valor: Any?): Long {
        val numero = when (valor) {
            is Number -> valor.toLong()
            is String -> valor.trim().toLongOrNull() ?: try {
                Instant.parse(valor.trim()).toEpochMilli()
            } catch (_: Exception) {
                try {
                    OffsetDateTime.parse(valor.trim()).toInstant().toEpochMilli()
                } catch (_: Exception) {
                    0L
                }
            }
            else -> 0L
        }
        return if (numero in 1L..9_999_999_999L) numero * 1000L else numero
    }

    private fun dispositivo(): String =
        listOf(Build.MANUFACTURER, Build.MODEL)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .joinToString(" ")
            .ifBlank { "Android" }
            .take(80)

    private fun tokenActual(contexto: Context): String? {
        val preferencias = preferencias(contexto)
        val caducaEn = preferencias.getLong(CLAVE_CADUCA_EN, 0L)
        if (caducaEn > 0L && caducaEn <= System.currentTimeMillis()) {
            limpiarSesion(contexto)
            return null
        }
        tokenEnMemoria?.let { return it }
        val cifrado = preferencias.getString(CLAVE_TOKEN_CIFRADO, null) ?: return null
        val vector = preferencias.getString(CLAVE_TOKEN_VECTOR, null) ?: return null
        return try {
            val cifrador = Cipher.getInstance("AES/GCM/NoPadding")
            cifrador.init(
                Cipher.DECRYPT_MODE,
                claveCifrado(),
                GCMParameterSpec(128, Base64.decode(vector, Base64.NO_WRAP))
            )
            val token = String(
                cifrador.doFinal(Base64.decode(cifrado, Base64.NO_WRAP)),
                Charsets.UTF_8
            )
            tokenEnMemoria = token
            token
        } catch (_: Exception) {
            limpiarSesion(contexto)
            null
        }
    }

    private fun cifrarToken(contexto: Context, token: String) {
        try {
            val cifrador = Cipher.getInstance("AES/GCM/NoPadding")
            cifrador.init(Cipher.ENCRYPT_MODE, claveCifrado())
            val cifrado = cifrador.doFinal(token.toByteArray(Charsets.UTF_8))
            preferencias(contexto).edit()
                .putString(
                    CLAVE_TOKEN_CIFRADO,
                    Base64.encodeToString(cifrado, Base64.NO_WRAP)
                )
                .putString(
                    CLAVE_TOKEN_VECTOR,
                    Base64.encodeToString(cifrador.iv, Base64.NO_WRAP)
                )
                .apply()
            tokenEnMemoria = token
        } catch (_: Exception) {
            throw ExcepcionCuenta(
                "No se ha podido guardar la sesión en este móvil. Inténtalo de nuevo."
            )
        }
    }

    private fun claveCifrado(): SecretKey {
        val almacen = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (almacen.getKey(ALIAS_CLAVE, null) as? SecretKey)?.let { return it }
        val generador = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            "AndroidKeyStore"
        )
        generador.init(
            KeyGenParameterSpec.Builder(
                ALIAS_CLAVE,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return generador.generateKey()
    }

    private fun peticion(
        contexto: Context,
        metodo: String,
        ruta: String,
        cuerpo: JSONObject?,
        conSesion: Boolean
    ): JSONObject {
        val conexion = URL(BASE + ruta).openConnection() as HttpURLConnection
        conexion.requestMethod = metodo
        conexion.connectTimeout = 10_000
        conexion.readTimeout = 30_000
        conexion.setRequestProperty("Accept", "application/json")
        conexion.setRequestProperty("User-Agent", "KEBRAO-Android")
        if (conSesion) {
            val token = tokenActual(contexto)
                ?: throw ExcepcionCuenta("No hay sesión iniciada.", 401)
            conexion.setRequestProperty("Authorization", "Bearer $token")
        }
        try {
            if (cuerpo != null) {
                conexion.doOutput = true
                conexion.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                conexion.outputStream.use { salida ->
                    salida.write(cuerpo.toString().toByteArray(Charsets.UTF_8))
                }
            }
            val codigo = conexion.responseCode
            Conexion.registrarExitoRed()
            val flujo = if (codigo in 200..299) conexion.inputStream else conexion.errorStream
            val texto = flujo?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            val objeto = if (texto.isBlank()) {
                JSONObject()
            } else {
                try {
                    JSONObject(texto)
                } catch (_: Exception) {
                    if (codigo in 200..299) {
                        throw ExcepcionCuenta(
                            "El servidor ha devuelto una respuesta no válida.",
                            codigo
                        )
                    } else {
                        JSONObject()
                    }
                }
            }
            if (codigo !in 200..299) {
                val codigoApi = objeto.optString("codigo")
                val mensaje = when {
                    EstadoCuenta.esBloqueada(codigoApi) ->
                        EstadoCuenta.MENSAJE_BLOQUEADA
                    EstadoCuenta.requiereCambio(codigoApi) ->
                        EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO
                    else -> objeto.optString("error").ifBlank { mensajeGenerico(codigo) }
                }
                if (conSesion && ruta != "/salir" &&
                    EstadoCuenta.esBloqueada(codigoApi)
                ) {
                    limpiarSesion(contexto)
                }
                if (conSesion && EstadoCuenta.requiereCambio(codigoApi)) {
                    preferencias(contexto).edit()
                        .putBoolean(CLAVE_DEBE_CAMBIAR, true).apply()
                }
                throw ExcepcionCuenta(mensaje, codigo, codigoApi)
            }
            return objeto
        } catch (excepcion: ExcepcionCuenta) {
            throw excepcion
        } catch (_: Exception) {
            Conexion.registrarFalloRed()
            throw ExcepcionCuenta(
                "Sin conexión. Comprueba tu conexión e inténtalo de nuevo."
            )
        } finally {
            conexion.disconnect()
        }
    }

    private fun mensajeGenerico(codigo: Int): String = when {
        codigo == 401 -> "La sesión no es válida. Inicia sesión de nuevo."
        codigo == 403 -> "No tienes permiso para hacer esto."
        codigo == 429 -> "Demasiados intentos. Espera un poco e inténtalo de nuevo."
        codigo >= 500 -> "El servidor no está disponible ahora mismo. Inténtalo de nuevo."
        else -> "No se ha podido completar la operación (código $codigo)."
    }
}
