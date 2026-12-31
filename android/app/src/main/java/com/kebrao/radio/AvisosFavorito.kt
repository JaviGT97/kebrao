package com.kebrao.radio

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.security.MessageDigest

object AvisosFavorito {
    const val EXTRA_ARTISTA = "aviso_favorito_artista"
    const val EXTRA_TITULO = "aviso_favorito_titulo"

    private const val CANAL = "avisos_favoritos"
    private const val CLAVE_ACTIVADO = "aviso_favorito_activado"
    private const val CLAVE_ACTIVADO_EN = "aviso_favorito_actualizado_en"
    private const val CLAVE_ULTIMOS_AVISOS = "ultimos_avisos_favorito"
    private const val CLAVE_PERMISO_PEDIDO = "permiso_notificaciones_pedido"
    private const val BASE_IDENTIFICADOR = 3000

    private fun preferencias(contexto: Context) =
        contexto.applicationContext.getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)

    fun activado(contexto: Context): Boolean =
        preferencias(contexto).getBoolean(CLAVE_ACTIVADO, false)

    fun actualizadoEn(contexto: Context): Long =
        preferencias(contexto).getLong(CLAVE_ACTIVADO_EN, 0L)

    fun guardarActivado(contexto: Context, activado: Boolean) {
        preferencias(contexto).edit()
            .putBoolean(CLAVE_ACTIVADO, activado)
            .putLong(CLAVE_ACTIVADO_EN, System.currentTimeMillis())
            .apply()
        if (activado) asegurarCanal(contexto)
    }

    fun permisoConcedido(contexto: Context): Boolean =
        Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(
                contexto,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED

    fun permisoYaPedido(contexto: Context): Boolean =
        preferencias(contexto).getBoolean(CLAVE_PERMISO_PEDIDO, false)

    fun marcarPermisoPedido(contexto: Context) {
        preferencias(contexto).edit().putBoolean(CLAVE_PERMISO_PEDIDO, true).apply()
    }

    fun avisarSiProcede(contexto: Context, tema: TemaReconocido, eraFavoritoAntes: Boolean) {
        try {
            val contextoAplicacion = contexto.applicationContext
            val ahora = System.currentTimeMillis()
            val huella = huellaTema(tema)
            val registros = leerRegistros(contextoAplicacion)
            if (!ReglasAvisoFavorito.debeAvisar(
                    activado(contextoAplicacion),
                    eraFavoritoAntes,
                    registros[huella] ?: 0L,
                    ahora
                )
            ) {
                return
            }
            if (!permisoConcedido(contextoAplicacion)) return
            val gestor = contextoAplicacion.getSystemService(Context.NOTIFICATION_SERVICE)
                as NotificationManager
            if (!gestor.areNotificationsEnabled()) return
            if (gestor.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL &&
                gestor.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
            ) {
                return
            }
            asegurarCanal(contextoAplicacion)
            val canal = gestor.getNotificationChannel(CANAL)
            if (canal != null && canal.importance == NotificationManager.IMPORTANCE_NONE) return
            val identificador = BASE_IDENTIFICADOR + (huella.hashCode() and 0xFFFF)
            val intencion = Intent(contextoAplicacion, MainActivity::class.java)
                .addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
                .putExtra(EXTRA_ARTISTA, tema.artista)
                .putExtra(EXTRA_TITULO, tema.titulo)
            val intencionPendiente = PendingIntent.getActivity(
                contextoAplicacion,
                identificador,
                intencion,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val titulo = tema.titulo.ifBlank { tema.artista }
            val texto = if (tema.artista.isNotBlank() && tema.titulo.isNotBlank()) {
                "${tema.artista} · de tu lista Me gusta, ahora en KEBRAO"
            } else {
                "De tu lista Me gusta, ahora en KEBRAO"
            }
            val notificacion = NotificationCompat.Builder(contextoAplicacion, CANAL)
                .setSmallIcon(R.drawable.ic_stat_kebrao)
                .setContentTitle(titulo)
                .setContentText(texto)
                .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
                .setSubText("KEBRAO")
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setAutoCancel(true)
                .setTimeoutAfter(ReglasAvisoFavorito.VENTANA_REPETICION_MS)
                .setContentIntent(intencionPendiente)
                .build()
            NotificationManagerCompat.from(contextoAplicacion)
                .notify(identificador, notificacion)
            val podados = ReglasAvisoFavorito.podarRegistros(
                registros + (huella to ahora),
                ahora
            )
            val objeto = JSONObject()
            podados.forEach { (clave, momento) -> objeto.put(clave, momento) }
            preferencias(contextoAplicacion).edit()
                .putString(CLAVE_ULTIMOS_AVISOS, objeto.toString())
                .apply()
        } catch (_: Exception) {
        }
    }

    private fun asegurarCanal(contexto: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val gestor = contexto.applicationContext
            .getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (gestor.getNotificationChannel(CANAL) != null) return
        val canal = NotificationChannel(
            CANAL,
            contexto.getString(R.string.aviso_favorito_canal),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = contexto.getString(R.string.aviso_favorito_canal_descripcion)
            enableVibration(false)
            enableLights(false)
            setShowBadge(false)
            setBypassDnd(false)
        }
        gestor.createNotificationChannel(canal)
    }

    private fun leerRegistros(contexto: Context): Map<String, Long> {
        val texto = preferencias(contexto).getString(CLAVE_ULTIMOS_AVISOS, null)
        if (texto.isNullOrEmpty()) return emptyMap()
        return try {
            val objeto = JSONObject(texto)
            objeto.keys().asSequence()
                .associateWith { objeto.optLong(it) }
                .filterValues { it > 0L }
        } catch (_: Exception) {
            emptyMap()
        }
    }

    private fun huellaTema(tema: TemaReconocido): String {
        val clave = HistorialTemas.claveNormalizada(tema.artista, tema.titulo)
        val huella = MessageDigest.getInstance("SHA-256")
            .digest(clave.toByteArray(Charsets.UTF_8))
        return huella.joinToString("") { "%02x".format(it) }
    }
}
