package com.kebrao.radio

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class WidgetKebrao : AppWidgetProvider() {

    override fun onUpdate(contexto: Context, gestor: AppWidgetManager, ids: IntArray) {
        ultimaFirma = firma(contexto)
        for (id in ids) {
            gestor.updateAppWidget(id, construirVistas(contexto))
        }
    }

    companion object {
        @Volatile
        private var ultimaFirma: String? = null

        fun actualizarTodos(contexto: Context) {
            try {
                val firmaActual = firma(contexto)
                if (firmaActual == ultimaFirma) return
                val gestor = AppWidgetManager.getInstance(contexto)
                val ids = gestor.getAppWidgetIds(ComponentName(contexto, WidgetKebrao::class.java))
                if (ids.isEmpty()) return
                ultimaFirma = firmaActual
                val vistas = construirVistas(contexto)
                for (id in ids) {
                    gestor.updateAppWidget(id, vistas)
                }
            } catch (_: Exception) {
            }
        }

        private fun firma(contexto: Context): String {
            val preferencias = contexto.getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
            val ahora = System.currentTimeMillis()
            val estadoFresco = EstadoExterno.fresco(
                preferencias.getLong(RadioService.PREF_ESTADO_EN, 0L),
                ahora,
                EstadoExterno.CADUCIDAD_ESTADO_MS
            )
            val sonando = estadoFresco &&
                preferencias.getBoolean(RadioService.PREF_SONANDO, false)
            val quiereSonar = estadoFresco &&
                preferencias.getBoolean(RadioService.PREF_QUIERE_SONAR, false)
            val temaFresco = EstadoExterno.fresco(
                preferencias.getLong(RadioService.PREF_TEMA_ACTUAL_EN, 0L),
                ahora,
                EstadoExterno.CADUCIDAD_TEMA_MS
            )
            val tema = if (sonando && temaFresco) {
                preferencias.getString(RadioService.PREF_TEMA_ACTUAL, "") ?: ""
            } else {
                ""
            }
            val textoEstado = if (estadoFresco) {
                preferencias.getString(RadioService.PREF_ESTADO_TEXTO, "EN ESPERA")
                    ?: "EN ESPERA"
            } else {
                "EN ESPERA"
            }
            return "$sonando|$quiereSonar|$textoEstado|$tema"
        }

        private fun construirVistas(contexto: Context): RemoteViews {
            val preferencias = contexto.getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
            val ahora = System.currentTimeMillis()
            val estadoFresco = EstadoExterno.fresco(
                preferencias.getLong(RadioService.PREF_ESTADO_EN, 0L),
                ahora,
                EstadoExterno.CADUCIDAD_ESTADO_MS
            )
            val sonando = estadoFresco &&
                preferencias.getBoolean(RadioService.PREF_SONANDO, false)
            val quiereSonar = estadoFresco &&
                preferencias.getBoolean(RadioService.PREF_QUIERE_SONAR, false)
            val temaFresco = EstadoExterno.fresco(
                preferencias.getLong(RadioService.PREF_TEMA_ACTUAL_EN, 0L),
                ahora,
                EstadoExterno.CADUCIDAD_TEMA_MS
            )
            val tema = if (sonando && temaFresco) {
                preferencias.getString(RadioService.PREF_TEMA_ACTUAL, "") ?: ""
            } else {
                ""
            }
            val textoEstado = if (estadoFresco) {
                preferencias.getString(RadioService.PREF_ESTADO_TEXTO, "EN ESPERA")
                    ?: "EN ESPERA"
            } else {
                "EN ESPERA"
            }
            val vistas = RemoteViews(contexto.packageName, R.layout.widget_kebrao)
            vistas.setTextViewText(
                R.id.temaWidget,
                tema.ifBlank { "Breakbeat 24/7" }
            )
            vistas.setTextViewText(R.id.estadoWidget, textoEstado)
            vistas.setTextColor(
                R.id.estadoWidget,
                if (sonando) 0xFFC8FF2E.toInt() else 0xFFABA596.toInt()
            )
            vistas.setContentDescription(
                R.id.botonWidget,
                if (quiereSonar) "Detener KEBRAO" else "Reproducir KEBRAO"
            )
            vistas.setImageViewResource(
                R.id.botonWidget,
                if (quiereSonar) R.drawable.ic_pause_negro else R.drawable.ic_play_negro
            )
            val abrir = PendingIntent.getActivity(
                contexto,
                1,
                Intent(contexto, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            vistas.setOnClickPendingIntent(R.id.raizWidget, abrir)
            val alternar = PendingIntent.getBroadcast(
                contexto,
                2,
                Intent(contexto, ControlReproduccionReceiver::class.java)
                    .setAction("com.kebrao.radio.ALTERNAR"),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            vistas.setOnClickPendingIntent(R.id.botonWidget, alternar)
            return vistas
        }
    }
}
