package com.kebrao.radio

import android.app.Activity
import android.content.Context
import android.provider.Settings
import android.view.animation.DecelerateInterpolator

object Transiciones {

    val interpoladorSuave = DecelerateInterpolator(1.6f)

    fun movimientoReducido(contexto: Context): Boolean =
        Settings.Global.getFloat(
            contexto.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f
        ) == 0f

    fun aplicarFundido(actividad: Activity) {
        try {
            if (movimientoReducido(actividad)) {
                actividad.overridePendingTransition(0, 0)
            } else {
                actividad.overridePendingTransition(R.anim.fundido_entrada, R.anim.fundido_salida)
            }
        } catch (_: Exception) {
        }
    }
}
