package com.kebrao.radio

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.MoreExecutors

object ControlRadio {

    fun alternar(contexto: Context, alTerminar: (Boolean) -> Unit) {
        val aplicacion = contexto.applicationContext
        val token = SessionToken(aplicacion, ComponentName(aplicacion, RadioService::class.java))
        val futuro = MediaController.Builder(aplicacion, token).buildAsync()
        futuro.addListener({
            var sonando = false
            try {
                val controlador = futuro.get()
                if (controlador.playWhenReady && controlador.playbackState != Player.STATE_IDLE) {
                    controlador.pause()
                    sonando = false
                } else {
                    controlador.prepare()
                    controlador.play()
                    sonando = true
                }
            } catch (_: Exception) {
            }
            Handler(Looper.getMainLooper()).postDelayed({
                try {
                    MediaController.releaseFuture(futuro)
                } catch (_: Exception) {
                }
                alTerminar(sonando)
            }, 600L)
        }, MoreExecutors.directExecutor())
    }
}

class ControlReproduccionReceiver : BroadcastReceiver() {
    override fun onReceive(contexto: Context, intencion: Intent?) {
        val resultado = goAsync()
        ControlRadio.alternar(contexto) {
            WidgetKebrao.actualizarTodos(contexto)
            resultado.finish()
        }
    }
}
