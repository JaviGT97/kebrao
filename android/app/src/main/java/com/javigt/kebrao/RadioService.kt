package com.javigt.kebrao

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes as AtributosAudioSistema
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

class RadioService : MediaSessionService() {

    companion object {
        const val URL_EMISION = "https://kebrao-stream.pages.dev/stream"
        const val ORDEN_GANANCIA = "com.javigt.kebrao.GANANCIA"
        const val ORDEN_MODO = "com.javigt.kebrao.MODO"
        const val ORDEN_TEMPORIZADOR = "com.javigt.kebrao.TEMPORIZADOR"
        const val CLAVE_MODO = "modo"
        const val CLAVE_MINUTOS = "minutos"
        const val CLAVE_GANANCIA_DB = "ganancia_db"
        const val PREFERENCIAS = "kebrao_prefs"
        const val GANANCIA_DEFECTO_DB = 9
        const val GANANCIA_MAXIMA_DB = 15
        const val ESPERA_NOTIFICACION_MS = 60L * 60L * 1000L
        const val ESPERA_REINTENTO_MS = 3000L
    }

    private var sesion: MediaSession? = null
    private lateinit var reproductor: ExoPlayer
    private lateinit var gestorAudio: AudioManager
    private var solicitudFoco: AudioFocusRequest? = null
    private var potenciador: LoudnessEnhancer? = null
    private var limitador: DynamicsProcessing? = null
    private var ecualizador: Equalizer? = null
    private var modoSonido = 0
    private var gananciaDb = GANANCIA_DEFECTO_DB
    private var pausadoPorFoco = false
    private var bajadoPorFoco = false
    private var quiereSonar = false
    private val manejador = Handler(Looper.getMainLooper())

    private val cierrePorPausa = Runnable {
        if (!reproductor.playWhenReady) {
            quiereSonar = false
            pausadoPorFoco = false
            reproductor.stop()
            stopSelf()
        }
    }

    private val apagadoTemporizador = Runnable {
        quiereSonar = false
        pausadoPorFoco = false
        reproductor.pause()
        reproductor.stop()
        stopSelf()
    }

    private val reintento = Runnable {
        if (quiereSonar && !pausadoPorFoco) {
            reproductor.prepare()
            reproductor.play()
        }
    }

    private val oyenteFoco = AudioManager.OnAudioFocusChangeListener { cambio ->
        when (cambio) {
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                if (reproductor.playWhenReady) {
                    pausadoPorFoco = true
                    reproductor.pause()
                }
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                if (reproductor.playWhenReady) {
                    bajadoPorFoco = true
                    reproductor.volume = 0.15f
                }
            }
            AudioManager.AUDIOFOCUS_LOSS -> {
                pausadoPorFoco = false
                quiereSonar = false
                reproductor.pause()
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                if (bajadoPorFoco) {
                    bajadoPorFoco = false
                    reproductor.volume = 1f
                }
                if (pausadoPorFoco) {
                    pausadoPorFoco = false
                    manejador.removeCallbacks(cierrePorPausa)
                    reproductor.prepare()
                    reproductor.play()
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        gestorAudio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        gananciaDb = getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE)
            .getInt(CLAVE_GANANCIA_DB, GANANCIA_DEFECTO_DB)
        modoSonido = getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE)
            .getInt(CLAVE_MODO, 0)

        val atributos = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        reproductor = ExoPlayer.Builder(this)
            .setAudioAttributes(atributos, false)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()

        reproductor.setMediaItem(
            MediaItem.Builder()
                .setUri(URL_EMISION)
                .setMediaMetadata(
                    MediaMetadata.Builder()
                        .setTitle("KEBRAO")
                        .setArtist("Breakbeat radio 24/7")
                        .build()
                )
                .build()
        )

        reproductor.addListener(object : Player.Listener {
            override fun onAudioSessionIdChanged(audioSessionId: Int) {
                conectarEfectos(audioSessionId)
            }

            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                if (playWhenReady) {
                    quiereSonar = true
                    manejador.removeCallbacks(cierrePorPausa)
                    if (!pausadoPorFoco && !pedirFoco()) {
                        pausadoPorFoco = true
                        reproductor.pause()
                    }
                } else {
                    manejador.removeCallbacks(cierrePorPausa)
                    manejador.postDelayed(cierrePorPausa, ESPERA_NOTIFICACION_MS)
                    if (!pausadoPorFoco) {
                        quiereSonar = false
                        soltarFoco()
                    }
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                if (quiereSonar) {
                    manejador.removeCallbacks(reintento)
        manejador.removeCallbacks(apagadoTemporizador)
                    manejador.postDelayed(reintento, ESPERA_REINTENTO_MS)
                }
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED && quiereSonar && !pausadoPorFoco) {
                    manejador.removeCallbacks(reintento)
        manejador.removeCallbacks(apagadoTemporizador)
                    manejador.postDelayed(reintento, ESPERA_REINTENTO_MS)
                }
            }
        })
        conectarEfectos(reproductor.audioSessionId)

        val ordenGanancia = SessionCommand(ORDEN_GANANCIA, Bundle.EMPTY)
        val ordenModo = SessionCommand(ORDEN_MODO, Bundle.EMPTY)
        val ordenTemporizador = SessionCommand(ORDEN_TEMPORIZADOR, Bundle.EMPTY)
        val intencionActividad = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        sesion = MediaSession.Builder(this, reproductor)
            .setSessionActivity(intencionActividad)
            .setCallback(object : MediaSession.Callback {
                override fun onConnect(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo
                ): MediaSession.ConnectionResult {
                    val ordenes = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS
                        .buildUpon().add(ordenGanancia).add(ordenModo).add(ordenTemporizador).build()
                    return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
                        .setAvailableSessionCommands(ordenes)
                        .build()
                }

                override fun onCustomCommand(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo,
                    customCommand: SessionCommand,
                    args: Bundle
                ): ListenableFuture<SessionResult> {
                    when (customCommand.customAction) {
                        ORDEN_GANANCIA -> fijarGanancia(
                            args.getInt(CLAVE_GANANCIA_DB, GANANCIA_DEFECTO_DB)
                        )
                        ORDEN_MODO -> fijarModo(args.getInt(CLAVE_MODO, 0))
                        ORDEN_TEMPORIZADOR -> fijarTemporizador(args.getInt(CLAVE_MINUTOS, 0))
                    }
                    return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
                }
            })
            .build()
    }

    private fun pedirFoco(): Boolean {
        val atributosSistema = AtributosAudioSistema.Builder()
            .setUsage(AtributosAudioSistema.USAGE_MEDIA)
            .setContentType(AtributosAudioSistema.CONTENT_TYPE_MUSIC)
            .build()
        val solicitud = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(atributosSistema)
            .setOnAudioFocusChangeListener(oyenteFoco, manejador)
            .setWillPauseWhenDucked(false)
            .build()
        solicitudFoco = solicitud
        return gestorAudio.requestAudioFocus(solicitud) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    }

    private fun soltarFoco() {
        solicitudFoco?.let { gestorAudio.abandonAudioFocusRequest(it) }
        solicitudFoco = null
    }

    private fun fijarGanancia(db: Int) {
        gananciaDb = db.coerceIn(0, GANANCIA_MAXIMA_DB)
        getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE)
            .edit().putInt(CLAVE_GANANCIA_DB, gananciaDb).apply()
        try {
            potenciador?.setTargetGain(gananciaDb * 100)
        } catch (_: Exception) {
        }
    }

    private fun fijarModo(modo: Int) {
        modoSonido = modo.coerceIn(0, 3)
        getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE)
            .edit().putInt(CLAVE_MODO, modoSonido).apply()
        aplicarModo()
    }

    private fun aplicarModo() {
        val eq = ecualizador ?: return
        val ajustes = when (modoSonido) {
            1 -> Triple(-2f, 1.5f, 4.5f)
            2 -> Triple(6f, 0f, -1f)
            3 -> Triple(-4f, 4f, -1f)
            else -> Triple(0f, 0f, 0f)
        }
        try {
            val bandas = eq.numberOfBands.toInt()
            val rango = eq.bandLevelRange
            for (banda in 0 until bandas) {
                val frecuencia = eq.getCenterFreq(banda.toShort()) / 1000
                val db = when {
                    frecuencia < 250 -> ajustes.first
                    frecuencia > 4000 -> ajustes.third
                    else -> ajustes.second
                }
                val nivel = (db * 100).toInt().coerceIn(rango[0].toInt(), rango[1].toInt())
                eq.setBandLevel(banda.toShort(), nivel.toShort())
            }
            eq.enabled = modoSonido != 0
        } catch (_: Exception) {
        }
    }

    private fun fijarTemporizador(minutos: Int) {
        manejador.removeCallbacks(apagadoTemporizador)
        if (minutos > 0) {
            manejador.postDelayed(apagadoTemporizador, minutos * 60L * 1000L)
        }
    }

    private fun conectarEfectos(idSesionAudio: Int) {
        soltarEfectos()
        if (idSesionAudio == C.AUDIO_SESSION_ID_UNSET || idSesionAudio == 0) return
        try {
            potenciador = LoudnessEnhancer(idSesionAudio).apply {
                setTargetGain(gananciaDb * 100)
                enabled = true
            }
        } catch (_: Exception) {
            potenciador = null
        }
        try {
            ecualizador = Equalizer(0, idSesionAudio)
            aplicarModo()
        } catch (_: Exception) {
            ecualizador = null
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                val configuracion = DynamicsProcessing.Config.Builder(
                    DynamicsProcessing.VARIANT_FAVOR_TIME_RESOLUTION,
                    2, false, 0, false, 0, false, 0, true
                ).build()
                val proceso = DynamicsProcessing(0, idSesionAudio, configuracion)
                val limite = DynamicsProcessing.Limiter(
                    true, true, 0, 1f, 80f, 20f, -1.5f, 0f
                )
                for (canal in 0 until 2) proceso.setLimiterByChannelIndex(canal, limite)
                proceso.enabled = true
                limitador = proceso
            } catch (_: Exception) {
                limitador = null
            }
        }
    }

    private fun soltarEfectos() {
        try { potenciador?.release() } catch (_: Exception) {}
        try { limitador?.release() } catch (_: Exception) {}
        try { ecualizador?.release() } catch (_: Exception) {}
        potenciador = null
        limitador = null
        ecualizador = null
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = sesion

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (reproductor.playbackState == Player.STATE_IDLE) stopSelf()
    }

    override fun onDestroy() {
        manejador.removeCallbacks(cierrePorPausa)
        manejador.removeCallbacks(reintento)
        manejador.removeCallbacks(apagadoTemporizador)
        soltarFoco()
        soltarEfectos()
        sesion?.release()
        sesion = null
        reproductor.release()
        super.onDestroy()
    }
}
