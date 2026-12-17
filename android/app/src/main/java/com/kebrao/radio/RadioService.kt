package com.kebrao.radio

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes as AtributosAudioSistema
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.audiofx.BassBoost
import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

@OptIn(UnstableApi::class)
class RadioService : MediaSessionService() {

    companion object {
        const val STREAM_URL = "https://kebrao-stream.pages.dev/stream"

        const val CMD_SET_FX = "com.kebrao.radio.SET_FX"
        const val CMD_SLEEP = "com.kebrao.radio.SLEEP"
        const val KEY_GAIN_DB = "gain_db"
        const val KEY_EQ = "eq_mode"
        const val KEY_MINUTES = "minutes"

        const val PREFS = "radio_prefs"
        const val PREF_SLEEP_END = "sleep_end"
        const val PREF_SLEEP_MIN = "sleep_min"

        const val DEFAULT_GAIN_DB = 9
        const val MAX_GAIN_DB = 15

        /** Tiempo que la notificación sigue viva tras pausar (1 hora). */
        const val IDLE_TIMEOUT_MS = 60 * 60 * 1000L
        /** Si la pausa dura más que esto, al reanudar se vuelve a conectar al directo. */
        const val STALE_AFTER_MS = 20_000L

        const val EQ_NATURAL = 0
        const val EQ_CLARITY = 1
        const val EQ_BASS = 2
        const val EQ_VOICE = 3
    }

    private var session: MediaSession? = null
    private lateinit var player: ExoPlayer
    private val handler = Handler(Looper.getMainLooper())

    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null
    private var enhancer: LoudnessEnhancer? = null
    private var limiter: DynamicsProcessing? = null

    private var gainDb = DEFAULT_GAIN_DB
    private var eqMode = EQ_NATURAL
    private var retryCount = 0

    // Pausa / foco de audio
    private var holdNotification = false
    private var pausedAt = 0L
    private var pausedByFocus = false
    private var bajadoPorFoco = false
    private var quiereSonar = false
    private var solicitudFoco: AudioFocusRequest? = null
    private val gestorAudio get() = getSystemService(Context.AUDIO_SERVICE) as AudioManager

    private val prefs get() = getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private val retryRunnable = Runnable {
        if (player.playWhenReady) player.prepare()
    }

    /** Pasada 1 hora en pausa sin reproducir nada, se quita la notificación y se cierra el servicio. */
    private val idleRunnable = Runnable {
        holdNotification = false
        player.stop()
        stopSelf()
    }

    private val oyenteFoco = AudioManager.OnAudioFocusChangeListener { cambio ->
        when (cambio) {
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                if (player.playWhenReady) {
                    pausedByFocus = true
                    player.pause()
                }
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                if (player.playWhenReady) {
                    bajadoPorFoco = true
                    player.volume = 0.15f
                }
            }
            AudioManager.AUDIOFOCUS_LOSS -> {
                pausedByFocus = false
                quiereSonar = false
                player.pause()
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                if (bajadoPorFoco) {
                    bajadoPorFoco = false
                    player.volume = 1f
                }
                if (pausedByFocus) {
                    pausedByFocus = false
                    handler.removeCallbacks(idleRunnable)
                    holdNotification = false
                    player.prepare()
                    player.play()
                }
            }
        }
    }

    private fun pedirFoco(): Boolean {
        val atributosSistema = AtributosAudioSistema.Builder()
            .setUsage(AtributosAudioSistema.USAGE_MEDIA)
            .setContentType(AtributosAudioSistema.CONTENT_TYPE_MUSIC)
            .build()
        val solicitud = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(atributosSistema)
            .setOnAudioFocusChangeListener(oyenteFoco, handler)
            .setWillPauseWhenDucked(false)
            .build()
        solicitudFoco = solicitud
        return gestorAudio.requestAudioFocus(solicitud) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    }

    private fun soltarFoco() {
        solicitudFoco?.let { gestorAudio.abandonAudioFocusRequest(it) }
        solicitudFoco = null
    }

    private val sleepRunnable = Runnable {
        player.pause()
        player.stop()
        prefs.edit().putLong(PREF_SLEEP_END, 0L).putInt(PREF_SLEEP_MIN, 0).apply()
    }

    override fun onCreate() {
        super.onCreate()
        // Icono propio (monocromo) y canal con nombre en la notificación
        val provider = DefaultMediaNotificationProvider.Builder(this)
            .setChannelName(R.string.notif_channel)
            .build()
        provider.setSmallIcon(R.drawable.ic_stat_kebrao)
        setMediaNotificationProvider(provider)

        gainDb = prefs.getInt(KEY_GAIN_DB, DEFAULT_GAIN_DB)
        eqMode = prefs.getInt(KEY_EQ, EQ_NATURAL)
        // Un temporizador no sobrevive a que se reinicie el servicio
        prefs.edit().putLong(PREF_SLEEP_END, 0L).putInt(PREF_SLEEP_MIN, 0).apply()

        val attrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        // Más colchón de buffer: menos cortes en móvil y mejor con Bluetooth
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(15_000, 50_000, 2_500, 5_000)
            .build()

        player = ExoPlayer.Builder(this)
            .setLoadControl(loadControl)
            .setAudioAttributes(attrs, /* handleAudioFocus = */ false)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()

        player.setMediaItem(
            MediaItem.Builder()
                .setUri(STREAM_URL)
                .setMediaMetadata(
                    MediaMetadata.Builder()
                        .setTitle("Kebrao")
                        .setArtist("Breakbeat 24/7")
                        .apply {
                            try {
                                val bytes = resources.openRawResource(R.drawable.kebrao_cover).use { it.readBytes() }
                                setArtworkData(bytes, MediaMetadata.PICTURE_TYPE_FRONT_COVER)
                            } catch (_: Exception) {}
                        }
                        .build()
                )
                .build()
        )

        player.addListener(object : Player.Listener {
            override fun onAudioSessionIdChanged(audioSessionId: Int) {
                attachEffects(audioSessionId)
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY) retryCount = 0
            }

            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                if (playWhenReady) {
                    quiereSonar = true
                    handler.removeCallbacks(idleRunnable)
                    holdNotification = false
                    if (!pausedByFocus && !pedirFoco()) {
                        pausedByFocus = true
                        player.pause()
                    }
                    val stale = pausedAt > 0 && System.currentTimeMillis() - pausedAt > STALE_AFTER_MS
                    pausedAt = 0L
                    // Tras una pausa larga, el buffer es antiguo: reconectar al directo
                    if (stale) handler.post { player.stop(); player.prepare() }
                } else {
                    pausedAt = System.currentTimeMillis()
                    if (!pausedByFocus) {
                        quiereSonar = false
                        soltarFoco()
                    }
                    // La notificación se mantiene 1 hora aunque esté en pausa
                    holdNotification = true
                    handler.removeCallbacks(idleRunnable)
                    handler.postDelayed(idleRunnable, IDLE_TIMEOUT_MS)
                }
            }

            // Reconexión automática con espera creciente (3 s, 6 s ... hasta 15 s)
            override fun onPlayerError(error: PlaybackException) {
                handler.removeCallbacks(retryRunnable)
                val delay = minOf(3_000L * (retryCount + 1), 15_000L)
                retryCount++
                handler.postDelayed(retryRunnable, delay)
            }
        })
        attachEffects(player.audioSessionId)

        val setFx = SessionCommand(CMD_SET_FX, Bundle.EMPTY)
        val sleep = SessionCommand(CMD_SLEEP, Bundle.EMPTY)
        session = MediaSession.Builder(this, player)
            .setCallback(object : MediaSession.Callback {
                override fun onConnect(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo
                ): MediaSession.ConnectionResult {
                    val commands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS
                        .buildUpon().add(setFx).add(sleep).build()
                    return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
                        .setAvailableSessionCommands(commands)
                        .build()
                }

                override fun onCustomCommand(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo,
                    customCommand: SessionCommand,
                    args: Bundle
                ): ListenableFuture<SessionResult> {
                    when (customCommand.customAction) {
                        CMD_SET_FX -> setFx(
                            args.getInt(KEY_GAIN_DB, gainDb),
                            args.getInt(KEY_EQ, eqMode)
                        )
                        CMD_SLEEP -> setSleep(args.getInt(KEY_MINUTES, 0))
                    }
                    return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
                }
            })
            .build()
    }

    // ---------- Temporizador ----------

    private fun setSleep(minutes: Int) {
        handler.removeCallbacks(sleepRunnable)
        if (minutes > 0) {
            handler.postDelayed(sleepRunnable, minutes * 60_000L)
            prefs.edit()
                .putLong(PREF_SLEEP_END, System.currentTimeMillis() + minutes * 60_000L)
                .putInt(PREF_SLEEP_MIN, minutes)
                .apply()
        } else {
            prefs.edit().putLong(PREF_SLEEP_END, 0L).putInt(PREF_SLEEP_MIN, 0).apply()
        }
    }

    // ---------- Efectos de audio ----------

    private fun setFx(db: Int, eq: Int) {
        gainDb = db.coerceIn(0, MAX_GAIN_DB)
        eqMode = eq
        prefs.edit().putInt(KEY_GAIN_DB, gainDb).putInt(KEY_EQ, eqMode).apply()
        try { enhancer?.setTargetGain(gainDb * 100) } catch (_: Exception) {}
        applyEq()
    }

    /** Ajuste (en milibelios) por banda según la frecuencia central (Hz). */
    private fun eqOffset(mode: Int, hz: Int): Int = when (mode) {
        EQ_CLARITY -> when {      // más presencia y aire, menos "barro"
            hz < 250 -> -200
            hz < 1000 -> 0
            hz < 3000 -> 250
            else -> 450
        }
        EQ_BASS -> when {         // más cuerpo en graves
            hz < 250 -> 550
            hz < 1000 -> 150
            else -> 0
        }
        EQ_VOICE -> when {        // locución más clara
            hz < 150 -> -400
            hz < 500 -> 0
            hz < 4000 -> 300
            else -> -100
        }
        else -> 0
    }

    private fun applyEq() {
        try {
            equalizer?.let { e ->
                val min = e.bandLevelRange[0].toInt()
                val max = e.bandLevelRange[1].toInt()
                for (b in 0 until e.numberOfBands.toInt()) {
                    val hz = e.getCenterFreq(b.toShort()) / 1000
                    val level = eqOffset(eqMode, hz).coerceIn(min, max)
                    e.setBandLevel(b.toShort(), level.toShort())
                }
                e.enabled = eqMode != EQ_NATURAL
            }
        } catch (_: Exception) {}
        try {
            bassBoost?.let { bb ->
                if (bb.strengthSupported) {
                    bb.setStrength((if (eqMode == EQ_BASS) 600 else 0).toShort())
                    bb.enabled = eqMode == EQ_BASS
                }
            }
        } catch (_: Exception) {}
    }

    private fun attachEffects(audioSessionId: Int) {
        releaseEffects()
        if (audioSessionId == C.AUDIO_SESSION_ID_UNSET || audioSessionId == 0) return

        try { equalizer = Equalizer(0, audioSessionId) } catch (_: Exception) {}
        try { bassBoost = BassBoost(0, audioSessionId) } catch (_: Exception) {}
        applyEq()

        // Ganancia con limitador suave interno
        try {
            enhancer = LoudnessEnhancer(audioSessionId).apply {
                setTargetGain(gainDb * 100)
                enabled = true
            }
        } catch (_: Exception) {
            enhancer = null
        }

        // Limitador final (API 28+): evita el recorte duro, clave para Bluetooth
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                val config = DynamicsProcessing.Config.Builder(
                    DynamicsProcessing.VARIANT_FAVOR_TIME_RESOLUTION,
                    2, false, 0, false, 0, false, 0, true
                ).build()
                val dp = DynamicsProcessing(0, audioSessionId, config)
                val lim = DynamicsProcessing.Limiter(
                    true, true, 0,
                    1f,     // ataque ms
                    80f,    // relajación ms
                    20f,    // ratio
                    -1.5f,  // umbral dB
                    0f      // ganancia posterior
                )
                for (ch in 0 until 2) dp.setLimiterByChannelIndex(ch, lim)
                dp.enabled = true
                limiter = dp
            } catch (_: Exception) {
                limiter = null
            }
        }
    }

    private fun releaseEffects() {
        try { equalizer?.release() } catch (_: Exception) {}
        try { bassBoost?.release() } catch (_: Exception) {}
        try { enhancer?.release() } catch (_: Exception) {}
        try { limiter?.release() } catch (_: Exception) {}
        equalizer = null
        bassBoost = null
        enhancer = null
        limiter = null
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = session

    /** Mientras esté en pausa dentro de la hora, la notificación queda fija (no se cierra al instante). */
    override fun onUpdateNotification(session: MediaSession, startInForegroundRequired: Boolean) {
        val keep = holdNotification && player.playbackState != Player.STATE_IDLE
        super.onUpdateNotification(session, startInForegroundRequired || keep)
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Al cerrar la app desde recientes: seguir si suena o está en pausa dentro de la hora
        if (player.playbackState == Player.STATE_IDLE) stopSelf()
    }

    override fun onDestroy() {
        soltarFoco()
        handler.removeCallbacksAndMessages(null)
        releaseEffects()
        session?.release()
        session = null
        player.release()
        super.onDestroy()
    }
}
