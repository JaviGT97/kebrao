package com.kebrao.radio

import android.app.Activity
import android.content.Context
import android.provider.Settings
import android.view.animation.PathInterpolator

object Transiciones {

    val interpoladorSuave = PathInterpolator(0.2f, 0f, 0f, 1f)

    fun movimientoReducido(contexto: Context): Boolean =
        Settings.Global.getFloat(
            contexto.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f
        ) == 0f

    fun aplicarFundido(actividad: Activity) {
        if (movimientoReducido(actividad)) {
            actividad.overridePendingTransition(0, 0)
        } else {
            actividad.overridePendingTransition(R.anim.fundido_entrada, R.anim.fundido_salida)
        }
    }
}
