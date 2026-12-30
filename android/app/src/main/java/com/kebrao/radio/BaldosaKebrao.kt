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
        ControlRadio.alternar(this) { sonando ->
            getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean(RadioService.PREF_SONANDO, sonando).apply()
            actualizarBaldosa()
            WidgetKebrao.actualizarTodos(this)
        }
    }

    private fun actualizarBaldosa() {
        val baldosa = qsTile ?: return
        val preferencias = getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
        val sonando = preferencias.getBoolean(RadioService.PREF_SONANDO, false)
        val tema = preferencias.getString(RadioService.PREF_TEMA_ACTUAL, "") ?: ""
        baldosa.label = "KEBRAO"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            baldosa.subtitle = tema.ifBlank { "Breakbeat 24/7" }
        }
        baldosa.icon = Icon.createWithResource(this, R.drawable.ic_stat_kebrao)
        baldosa.state = if (sonando) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        baldosa.updateTile()
    }
}
