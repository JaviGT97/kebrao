package com.kebrao.radio

import android.content.Context
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

class BaldosaKebrao : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        actualizarBaldosa()
    }

    override fun onClick() {
        super.onClick()
        if (isLocked) {
            unlockAndRun { alternar() }
        } else {
            alternar()
        }
    }

    private fun alternar() {
        ControlRadio.alternar(this) {
            actualizarBaldosa()
            WidgetKebrao.actualizarTodos(this)
        }
    }

    private fun actualizarBaldosa() {
        val baldosa = qsTile ?: return
        val preferencias = getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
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
        baldosa.label = "KEBRAO"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            baldosa.subtitle = tema.ifBlank { textoEstado }
        }
        baldosa.icon = Icon.createWithResource(this, R.drawable.ic_stat_kebrao)
        baldosa.state = if (quiereSonar) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        baldosa.updateTile()
    }
}
