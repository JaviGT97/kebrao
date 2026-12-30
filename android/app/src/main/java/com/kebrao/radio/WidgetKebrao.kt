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
        for (id in ids) {
            gestor.updateAppWidget(id, construirVistas(contexto))
        }
    }

    companion object {
        fun actualizarTodos(contexto: Context) {
            try {
                val gestor = AppWidgetManager.getInstance(contexto)
                val ids = gestor.getAppWidgetIds(ComponentName(contexto, WidgetKebrao::class.java))
                for (id in ids) {
                    gestor.updateAppWidget(id, construirVistas(contexto))
                }
            } catch (_: Exception) {
            }
        }

        private fun construirVistas(contexto: Context): RemoteViews {
            val preferencias = contexto.getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
            val sonando = preferencias.getBoolean(RadioService.PREF_SONANDO, false)
            val tema = preferencias.getString(RadioService.PREF_TEMA_ACTUAL, "") ?: ""
            val vistas = RemoteViews(contexto.packageName, R.layout.widget_kebrao)
            vistas.setTextViewText(
                R.id.temaWidget,
                tema.ifBlank { "Breakbeat 24/7" }
            )
            vistas.setTextViewText(
                R.id.estadoWidget,
                if (sonando) "EN DIRECTO" else "EN ESPERA"
            )
            vistas.setImageViewResource(
                R.id.botonWidget,
                if (sonando) R.drawable.ic_pause_negro else R.drawable.ic_play_negro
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
