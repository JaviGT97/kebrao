package com.kebrao.radio

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.media.AudioAttributes as AtributosAudioSistema
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.LibraryResult
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.kebrao.radio.audio.KebraoAudioProcessor
import com.kebrao.radio.audio.KebraoDsp

@OptIn(UnstableApi::class)
class RadioService : MediaLibraryService() {

    companion object {
        const val STREAM_URL = "https://kebrao-stream.pages.dev/stream"

        const val CMD_SET_FX = "com.kebrao.radio.SET_FX"
        const val CMD_SLEEP = "com.kebrao.radio.SLEEP"
        const val CMD_TEMA_RECONOCIDO = "com.kebrao.radio.TEMA_RECONOCIDO"
        const val KEY_ARTISTA = "artista"
        const val KEY_TITULO = "titulo"
        const val KEY_CARATULA = "caratula"
        const val KEY_GAIN_DB = "gain_db"
        const val KEY_EQ = "eq_mode"
        const val KEY_MINUTES = "minutes"
        const val KEY_GUARDAR = "guardar"

        const val PREFS = "radio_prefs"
        const val PREF_SLEEP_END = "sleep_end"
        const val PREF_SLEEP_MIN = "sleep_min"
        const val PREF_AUTOMATICO = "reconocimiento_automatico"
        const val PREF_PROXIMO_ESCANEO = "proximo_escaneo"
        const val PREF_ESCANEANDO = "escaneando_automatico"
        const val PREF_ULTIMO_RESULTADO = "ultimo_resultado_automatico"
        const val PREF_INTERVALO = "intervalo_escaneo_min"
        const val PREF_SONANDO = "sonando"
        const val PREF_QUIERE_SONAR = "quiere_sonar"
        const val PREF_ESTADO_TEXTO = "estado_texto"
        const val PREF_ESTADO_EN = "estado_en"
        const val PREF_TEMA_ACTUAL = "tema_actual"
        const val PREF_TEMA_ACTUAL_EN = "tema_actual_en"
        const val PREF_CARATULA_ACTUAL = "caratula_actual"
        const val INTERVALO_POR_DEFECTO_MIN = 3

        const val DEFAULT_GAIN_DB = 7
        const val MAX_GAIN_DB = 15
        /** Si la pausa dura más que esto, al reanudar se vuelve a conectar al directo. */
        const val STALE_AFTER_MS = 20_000L

        const val EQ_NATURAL = KebraoDsp.MODE_NATURAL
        const val EQ_CLARITY = KebraoDsp.MODE_CLARITY
        const val EQ_BASS = KebraoDsp.MODE_BASS
        const val EQ_VOICE = KebraoDsp.MODE_VOICE
    }

    private var session: MediaLibrarySession? = null
    private lateinit var player: ExoPlayer
    private val handler = Handler(Looper.getMainLooper())

    /** Motor de audio propio (EQ + ganancia + compresor + limitador): suena igual en todos los móviles. */
    private val audioFx = KebraoAudioProcessor()

    private var gainDb = DEFAULT_GAIN_DB
    private var eqMode = EQ_NATURAL
    private val planificadorReintentos = PlanificadorReintentos()
    private var ultimoError = false

    // Pausa / foco de audio
    private var pausedAt = 0L
    private var pausedByFocus = false
    private var bajadoPorFoco = false
    private var enSilencioPorFoco = false
    private var quiereSonar = false
    private var inicioEscuchaMs = 0L
    private var solicitudFoco: AudioFocusRequest? = null
    private val gestorAudio get() = getSystemService(Context.AUDIO_SERVICE) as AudioManager

    private val prefs get() = getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private var cancelarOyenteConexion: (() -> Unit)? = null

    private val retryRunnable = object : Runnable {
        override fun run() {
            if (!quiereSonar || pausedByFocus) {
                planificadorReintentos.cancelar()
                return
            }
            if (!Conexion.hayConexion(this@RadioService)) {
                publicarEstadoExterno()
                handler.postDelayed(this, ReglasConexion.ESPERA_SIN_RED_MS)
                return
            }
            if (planificadorReintentos.ejecutar()) {
                ultimoError = false
                player.prepare()
                player.play()
                publicarEstadoExterno()
            }
        }
    }

    private fun cancelarReintento() {
        handler.removeCallbacks(retryRunnable)
        planificadorReintentos.cancelar()
    }

    private var bufferizandoDesde = 0L
    private var ultimoRefrescoEstadoMs = 0L
    private var sonandoPublicado: Boolean? = null
    private var quierePublicado: Boolean? = null
    private var textoPublicado: String? = null
    private val bytesCaratula: ByteArray? by lazy {
        try {
            resources.openRawResource(R.drawable.kebrao_cover).use { it.readBytes() }
        } catch (_: Exception) {
            null
        }
    }
    private val vigilante = object : Runnable {
        override fun run() {
            if (quiereSonar && !pausedByFocus && !Conexion.hayConexion(this@RadioService)) {
                publicarEstadoExterno()
                handler.removeCallbacks(this)
                handler.postDelayed(this, ReglasConexion.ESPERA_SIN_RED_MS)
                return
            }
            if (quiereSonar && !pausedByFocus) {
                when (player.playbackState) {
                    Player.STATE_ENDED, Player.STATE_IDLE -> reconectar()
                    Player.STATE_BUFFERING -> {
                        if (bufferizandoDesde == 0L) {
                            bufferizandoDesde = System.currentTimeMillis()
                        } else if (System.currentTimeMillis() - bufferizandoDesde > 30_000L) {
                            bufferizandoDesde = 0L
                            reconectar()
                        }
                    }
                    Player.STATE_READY -> {
                        bufferizandoDesde = 0L
                        val porDelante = player.bufferedPosition - player.currentPosition
                        if (porDelante > 20_000L) {
                            if (player.isCurrentMediaItemSeekable && player.duration > 0) {
                                player.seekTo(player.duration)
                            } else {
                                player.prepare()
                                player.play()
                            }
                        }
                    }
                    else -> bufferizandoDesde = 0L
                }
            }
            if (quiereSonar && !pausedByFocus) {
                val ahora = System.currentTimeMillis()
                if (PlanificacionBateria.debeRefrescarEstado(ahora, ultimoRefrescoEstadoMs)) {
                    ultimoRefrescoEstadoMs = ahora
                    prefs.edit().putLong(PREF_ESTADO_EN, ahora).apply()
                }
                val sonandoBien = player.playbackState == Player.STATE_READY && player.isPlaying
                handler.removeCallbacks(this)
                handler.postDelayed(this, PlanificacionBateria.esperaVigilanteMs(sonandoBien))
            }
        }
    }

    private fun arrancarVigilante() {
        handler.removeCallbacks(vigilante)
        if (quiereSonar && !pausedByFocus) {
            handler.postDelayed(vigilante, PlanificacionBateria.ESPERA_VIGILANTE_CONECTANDO_MS)
        }
    }

    private fun reconectar() {
        val espera = planificadorReintentos.programar() ?: return
        handler.postDelayed(retryRunnable, espera)
        publicarEstadoExterno()
    }

    private val caducidadSilencio = Runnable {
        if (enSilencioPorFoco && quiereSonar) {
            enSilencioPorFoco = false
            pausedByFocus = true
            player.pause()
            publicarEstadoExterno()
        }
    }

    private val puntoControlEscucha = object : Runnable {
        override fun run() {
            if (inicioEscuchaMs > 0L) {
                cerrarTramoEscucha()
                if (::player.isInitialized && player.isPlaying && !enSilencioPorFoco) {
                    inicioEscuchaMs = System.currentTimeMillis()
                    handler.postDelayed(this, PlanificacionBateria.PUNTO_CONTROL_ESCUCHA_MS)
                }
            }
        }
    }

    private fun abrirTramoEscucha() {
        if (inicioEscuchaMs == 0L && ::player.isInitialized && player.isPlaying && !enSilencioPorFoco) {
            inicioEscuchaMs = System.currentTimeMillis()
            handler.removeCallbacks(puntoControlEscucha)
            handler.postDelayed(puntoControlEscucha, PlanificacionBateria.PUNTO_CONTROL_ESCUCHA_MS)
        }
    }

    private fun cerrarTramoEscucha() {
        handler.removeCallbacks(puntoControlEscucha)
        if (inicioEscuchaMs > 0L) {
            Estadisticas.registrarEscucha(this, inicioEscuchaMs, System.currentTimeMillis())
            inicioEscuchaMs = 0L
        }
    }

    private fun entrarEnSilencioPorFoco() {
        if (!quiereSonar || enSilencioPorFoco) return
        cerrarTramoEscucha()
        enSilencioPorFoco = true
        bajadoPorFoco = false
        player.volume = 0f
        publicarEstadoExterno()
        handler.removeCallbacks(caducidadSilencio)
        handler.postDelayed(caducidadSilencio, 120_000L)
    }

    private fun salirDelSilencioPorFoco() {
        handler.removeCallbacks(caducidadSilencio)
        enSilencioPorFoco = false
        bajadoPorFoco = false
        player.volume = 1f
        publicarEstadoExterno()
        abrirTramoEscucha()
    }

    private val oyenteFoco = AudioManager.OnAudioFocusChangeListener { cambio ->
        when (cambio) {
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
            AudioManager.AUDIOFOCUS_LOSS -> entrarEnSilencioPorFoco()
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                if (quiereSonar && !enSilencioPorFoco) {
                    bajadoPorFoco = true
                    player.volume = 0.2f
                }
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                salirDelSilencioPorFoco()
                if (pausedByFocus && quiereSonar) {
                    pausedByFocus = false
                    arrancarVigilante()
                    handler.removeCallbacks(automatico)
                    handler.post(automatico)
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

    @Volatile
    private var reconociendoAutomatico = false
    private var ultimoAutomatico = 0L

    private fun intervaloEscaneoMs(): Long {
        val minutos = prefs.getInt(PREF_INTERVALO, INTERVALO_POR_DEFECTO_MIN)
        return (if (minutos in listOf(1, 2, 3, 5)) minutos else INTERVALO_POR_DEFECTO_MIN) * 60_000L
    }

    private val oyentePreferencias = SharedPreferences.OnSharedPreferenceChangeListener { _, clave ->
        if (clave == PREF_AUTOMATICO) {
            ultimoAutomatico = 0L
            handler.removeCallbacks(automatico)
            handler.post(automatico)
        }
        if (clave == PREF_INTERVALO) {
            handler.removeCallbacks(automatico)
            handler.post(automatico)
        }
        if (clave == KEY_GAIN_DB || clave == KEY_EQ) {
            val gananciaGuardada = prefs.getInt(KEY_GAIN_DB, DEFAULT_GAIN_DB)
            val eqGuardado = prefs.getInt(KEY_EQ, EQ_NATURAL)
            if (gananciaGuardada != gainDb || eqGuardado != eqMode) {
                setFx(gananciaGuardada, eqGuardado)
            }
        }
    }

    private fun publicarEstadoAutomatico() {
        val activado = prefs.getBoolean(PREF_AUTOMATICO, false)
        val proximo = when {
            !activado -> 0L
            ultimoAutomatico == 0L -> System.currentTimeMillis()
            else -> ultimoAutomatico + intervaloEscaneoMs()
        }
        if (prefs.getLong(PREF_PROXIMO_ESCANEO, -1L) != proximo ||
            prefs.getBoolean(PREF_ESCANEANDO, false) != reconociendoAutomatico
        ) {
            prefs.edit()
                .putLong(PREF_PROXIMO_ESCANEO, proximo)
                .putBoolean(PREF_ESCANEANDO, reconociendoAutomatico)
                .apply()
        }
    }

    private val automatico = object : Runnable {
        override fun run() {
            val activado = prefs.getBoolean(PREF_AUTOMATICO, false)
            if (!activado || !quiereSonar || pausedByFocus) {
                publicarEstadoAutomatico()
                return
            }
            val ahora = System.currentTimeMillis()
            val intervalo = intervaloEscaneoMs()
            val espera = PlanificacionBateria.esperaAutomaticoMs(ahora, ultimoAutomatico, intervalo)
            if (espera > 0L) {
                publicarEstadoAutomatico()
                handler.removeCallbacks(this)
                handler.postDelayed(this, espera)
                return
            }
            if (!Conexion.hayConexion(this@RadioService)) {
                publicarEstadoAutomatico()
                handler.removeCallbacks(this)
                handler.postDelayed(this, intervalo)
                return
            }
            if (!player.isPlaying || reconociendoAutomatico) {
                publicarEstadoAutomatico()
                return
            }
            ultimoAutomatico = ahora
            reconociendoAutomatico = true
            publicarEstadoAutomatico()
            handler.removeCallbacks(this)
            handler.postDelayed(this, intervalo)
            Thread {
                var textoResultado = "error"
                try {
                    val resultado = Reconocedor.reconocer(this@RadioService)
                    textoResultado = when (resultado.estado) {
                        EstadoReconocimiento.RECONOCIDO -> {
                            if (resultado.tema != null) {
                                HistorialTemas.guardar(this@RadioService, resultado.tema)
                                Cuenta.sincronizarEnSegundoPlano(
                                    this@RadioService,
                                    esperaMinimaMs = PlanificacionBateria.ESPERA_SINCRONIZACION_AUTOMATICA_MS
                                )
                                val tema = resultado.tema
                                handler.post {
                                    actualizarTemaReconocido(tema.artista, tema.titulo, tema.caratula)
                                }
                            }
                            "reconocido"
                        }
                        EstadoReconocimiento.NO_RECONOCIDO -> "no reconocido"
                        EstadoReconocimiento.ERROR -> "error"
                        EstadoReconocimiento.LIMITE_TEMPORAL -> "limite temporal"
                        EstadoReconocimiento.SIN_CONEXION -> "sin conexión"
                    }
                } catch (_: Exception) {
                } finally {
                    reconociendoAutomatico = false
                    prefs.edit().putString(PREF_ULTIMO_RESULTADO, textoResultado).apply()
                    handler.post {
                        publicarEstadoAutomatico()
                        if (PlanificacionBateria.tocaEscanear(
                                System.currentTimeMillis(), ultimoAutomatico, intervaloEscaneoMs()
                            )
                        ) {
                            reprogramarAutomatico()
                        }
                    }
                }
            }.start()
        }
    }

    private fun reprogramarAutomatico() {
        handler.removeCallbacks(automatico)
        handler.post(automatico)
    }

    private var bajandoVolumen = false

    private val bajadaSuave = object : Runnable {
        override fun run() {
            if (!quiereSonar || enSilencioPorFoco || bajadoPorFoco) return
            bajandoVolumen = true
            player.volume = (player.volume * 0.82f).coerceAtLeast(0f)
            if (player.volume > 0.01f) handler.postDelayed(this, 500L)
        }
    }

    private fun cancelarBajadaSuave(restaurarVolumen: Boolean) {
        handler.removeCallbacks(bajadaSuave)
        if (bajandoVolumen && restaurarVolumen && !enSilencioPorFoco && !bajadoPorFoco) {
            player.volume = 1f
        }
        bajandoVolumen = false
    }

    private val sleepRunnable = Runnable {
        cancelarBajadaSuave(false)
        cancelarReintento()
        quiereSonar = false
        ultimoError = false
        player.pause()
        player.stop()
        limpiarTemaActual()
        publicarEstadoExterno()
        if (!enSilencioPorFoco && !bajadoPorFoco) player.volume = 1f
        prefs.edit().putLong(PREF_SLEEP_END, 0L).putInt(PREF_SLEEP_MIN, 0)
            .putBoolean(PREF_SONANDO, false)
            .putBoolean(PREF_QUIERE_SONAR, false)
            .putString(PREF_ESTADO_TEXTO, "EN ESPERA")
            .putLong(PREF_ESTADO_EN, System.currentTimeMillis())
            .remove(PREF_TEMA_ACTUAL)
            .remove(PREF_TEMA_ACTUAL_EN)
            .remove(PREF_CARATULA_ACTUAL)
            .apply()
    }

    override fun onCreate() {
        super.onCreate()
        Estadisticas.asegurarInicio(this)
        Conexion.iniciar(this)
        cancelarOyenteConexion = Conexion.registrarOyente { estadoConexion ->
            handler.post {
                if (estadoConexion == EstadoConexion.CONECTADO &&
                    ReglasConexion.debeReanudarRadio(
                        quiereSonar, pausedByFocus, Conexion.hayConexion(this)
                    ) && ::player.isInitialized &&
                    (ultimoError || player.playbackState == Player.STATE_IDLE ||
                        player.playbackState == Player.STATE_ENDED)
                ) {
                    handler.removeCallbacks(retryRunnable)
                    cancelarReintento()
                    ultimoError = false
                    player.prepare()
                    player.play()
                    arrancarVigilante()
                }
                publicarEstadoExterno()
            }
        }
        // Icono propio (monocromo) y canal con nombre en la notificación
        val provider = DefaultMediaNotificationProvider.Builder(this)
            .setChannelName(R.string.notif_channel)
            .build()
        provider.setSmallIcon(R.drawable.ic_stat_kebrao)
        setMediaNotificationProvider(provider)

        gainDb = prefs.getInt(KEY_GAIN_DB, DEFAULT_GAIN_DB)
        eqMode = prefs.getInt(KEY_EQ, EQ_NATURAL)
        audioFx.setTarget(gainDb, eqMode)
        // Un temporizador no sobrevive a que se reinicie el servicio
        prefs.edit().putLong(PREF_SLEEP_END, 0L).putInt(PREF_SLEEP_MIN, 0).apply()

        val attrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        // Más colchón de buffer: menos cortes en móvil y mejor con Bluetooth
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(10_000, 20_000, 1_500, 3_000)
            .build()

        // El audio pasa por nuestro procesador justo antes de salir al sistema. La salida en coma
        // flotante va desactivada a propósito: la cadena de Media3 (Sonic, saltar silencios) exige 16 bits.
        val renderers = object : DefaultRenderersFactory(this) {
            override fun buildAudioSink(
                context: Context,
                enableFloatOutput: Boolean,
                enableAudioTrackPlaybackParams: Boolean
            ): AudioSink = DefaultAudioSink.Builder(context)
                .setAudioProcessors(arrayOf<AudioProcessor>(audioFx))
                .setEnableFloatOutput(false)
                .setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
                .build()
        }

        player = ExoPlayer.Builder(this, renderers)
            .setLoadControl(loadControl)
            .setAudioAttributes(attrs, /* handleAudioFocus = */ false)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()

        player.setMediaItem(
            MediaItem.Builder()
                .setMediaId("kebrao-directo")
                .setUri(STREAM_URL)
                .setMediaMetadata(
                    MediaMetadata.Builder()
                        .setTitle("KEBRAO")
                        .setArtist("Breakbeat 24/7")
                        .apply {
                            bytesCaratula?.let {
                                setArtworkData(it, MediaMetadata.PICTURE_TYPE_FRONT_COVER)
                            }
                        }
                        .build()
                )
                .build()
        )

        player.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (isPlaying) abrirTramoEscucha() else cerrarTramoEscucha()
                publicarEstadoExterno()
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState != Player.STATE_READY) arrancarVigilante()
                if (playbackState == Player.STATE_READY) {
                    ultimoError = false
                    cancelarReintento()
                    handler.removeCallbacks(automatico)
                    handler.post(automatico)
                }
                publicarEstadoExterno()
                if (playbackState == Player.STATE_ENDED && quiereSonar && !pausedByFocus) reconectar()
            }

            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                if (playWhenReady) {
                    quiereSonar = true
                    pausedByFocus = false
                    publicarEstadoExterno()
                    if (bajandoVolumen && prefs.getLong(PREF_SLEEP_END, 0L) <= System.currentTimeMillis()) {
                        cancelarBajadaSuave(true)
                    }
                    arrancarVigilante()
                    handler.removeCallbacks(automatico)
                    handler.post(automatico)
                    if (!pausedByFocus && !pedirFoco()) {
                        entrarEnSilencioPorFoco()
                    } else if (!pausedByFocus) {
                        salirDelSilencioPorFoco()
                    }
                    val stale = pausedAt > 0 && System.currentTimeMillis() - pausedAt > STALE_AFTER_MS
                    pausedAt = 0L
                    if (!stale && !planificadorReintentos.programado &&
                        (player.playbackState == Player.STATE_IDLE ||
                            player.playbackState == Player.STATE_ENDED)
                    ) {
                        ultimoError = false
                        handler.post { if (quiereSonar) player.prepare() }
                    }
                    // Tras una pausa larga, el buffer es antiguo: reconectar al directo
                    if (stale) handler.post { player.stop(); player.prepare() }
                } else {
                    pausedAt = System.currentTimeMillis()
                    cancelarReintento()
                    handler.removeCallbacks(vigilante)
                    if (!pausedByFocus) {
                        quiereSonar = false
                        ultimoError = false
                        handler.removeCallbacks(automatico)
                        salirDelSilencioPorFoco()
                        limpiarTemaActual()
                        publicarEstadoExterno()
                        soltarFoco()
                    } else {
                        publicarEstadoExterno()
                    }
                }
            }

            // Reconexión automática con espera creciente
            override fun onPlayerError(error: PlaybackException) {
                ultimoError = true
                publicarEstadoExterno()
                if (quiereSonar && !pausedByFocus) reconectar()
            }
        })

        val setFx = SessionCommand(CMD_SET_FX, Bundle.EMPTY)
        val sleep = SessionCommand(CMD_SLEEP, Bundle.EMPTY)
        val temaReconocido = SessionCommand(CMD_TEMA_RECONOCIDO, Bundle.EMPTY)
        prefs.registerOnSharedPreferenceChangeListener(oyentePreferencias)
        session = MediaLibrarySession.Builder(this, player, object : MediaLibrarySession.Callback {
                override fun onConnect(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo
                ): MediaSession.ConnectionResult {
                    val commands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS
                        .buildUpon().add(setFx).add(sleep).add(temaReconocido).build()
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
                            args.getInt(KEY_EQ, eqMode),
                            args.getBoolean(KEY_GUARDAR, true)
                        )
                        CMD_SLEEP -> setSleep(args.getInt(KEY_MINUTES, 0))
                        CMD_TEMA_RECONOCIDO -> actualizarTemaReconocido(
                            args.getString(KEY_ARTISTA, "") ?: "",
                            args.getString(KEY_TITULO, "") ?: "",
                            args.getString(KEY_CARATULA, "") ?: ""
                        )
                    }
                    return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
                }

                override fun onGetLibraryRoot(
                    session: MediaLibrarySession,
                    browser: MediaSession.ControllerInfo,
                    params: LibraryParams?
                ): ListenableFuture<LibraryResult<MediaItem>> =
                    Futures.immediateFuture(LibraryResult.ofItem(elementoRaiz(), params))

                override fun onGetChildren(
                    session: MediaLibrarySession,
                    browser: MediaSession.ControllerInfo,
                    parentId: String,
                    page: Int,
                    pageSize: Int,
                    params: LibraryParams?
                ): ListenableFuture<LibraryResult<com.google.common.collect.ImmutableList<MediaItem>>> =
                    Futures.immediateFuture(
                        LibraryResult.ofItemList(
                            if (parentId == "kebrao-raiz") listOf(elementoDirecto()) else emptyList(),
                            params
                        )
                    )

                override fun onGetItem(
                    session: MediaLibrarySession,
                    browser: MediaSession.ControllerInfo,
                    mediaId: String
                ): ListenableFuture<LibraryResult<MediaItem>> =
                    Futures.immediateFuture(
                        if (mediaId == "kebrao-directo") LibraryResult.ofItem(elementoDirecto(), null)
                        else LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE)
                    )

                override fun onAddMediaItems(
                    session: MediaSession,
                    controller: MediaSession.ControllerInfo,
                    mediaItems: List<MediaItem>
                ): ListenableFuture<List<MediaItem>> =
                    Futures.immediateFuture(mediaItems.map { elementoDirecto() })
            })
            .setSessionActivity(
                android.app.PendingIntent.getActivity(
                    this, 0,
                    Intent(this, MainActivity::class.java),
                    android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE
                )
            )
            .build()
    }

    private fun publicarEstadoExterno() {
        val inicializado = ::player.isInitialized
        val sonando = inicializado && player.isPlaying && !enSilencioPorFoco
        val texto = when {
            sonando -> "EN DIRECTO"
            quiereSonar && !Conexion.hayConexion(this) -> "SIN CONEXIÓN"
            quiereSonar && (ultimoError || !inicializado ||
                player.playbackState == Player.STATE_IDLE ||
                player.playbackState == Player.STATE_ENDED) -> "RECONECTANDO"
            quiereSonar -> "CONECTANDO"
            pausedByFocus || (inicializado && player.playbackState != Player.STATE_IDLE) -> "EN PAUSA"
            else -> "EN ESPERA"
        }
        val ahora = System.currentTimeMillis()
        if (!PlanificacionBateria.debePublicarEstado(
                sonando, quiereSonar, texto,
                sonandoPublicado, quierePublicado, textoPublicado,
                ahora, ultimoRefrescoEstadoMs
            )
        ) {
            return
        }
        sonandoPublicado = sonando
        quierePublicado = quiereSonar
        textoPublicado = texto
        ultimoRefrescoEstadoMs = ahora
        prefs.edit()
            .putBoolean(PREF_SONANDO, sonando)
            .putBoolean(PREF_QUIERE_SONAR, quiereSonar)
            .putString(PREF_ESTADO_TEXTO, texto)
            .putLong(PREF_ESTADO_EN, ahora)
            .apply()
        WidgetKebrao.actualizarTodos(this)
        try {
            android.service.quicksettings.TileService.requestListeningState(
                this,
                android.content.ComponentName(this, BaldosaKebrao::class.java)
            )
        } catch (_: Exception) {
        }
    }

    private fun limpiarTemaActual() {
        prefs.edit().remove(PREF_TEMA_ACTUAL).remove(PREF_TEMA_ACTUAL_EN)
            .remove(PREF_CARATULA_ACTUAL).apply()
        if (!::player.isInitialized || player.mediaItemCount == 0) return
        val titulo = player.mediaMetadata.title?.toString().orEmpty()
        if (titulo.isBlank() || titulo == "KEBRAO") return
        val metadatos = MediaMetadata.Builder()
            .setTitle("KEBRAO")
            .setArtist("Breakbeat 24/7")
            .setAlbumTitle("KEBRAO · Breakbeat 24/7")
        bytesCaratula?.let {
            metadatos.setArtworkData(it, MediaMetadata.PICTURE_TYPE_FRONT_COVER)
        }
        player.replaceMediaItem(
            0,
            MediaItem.Builder()
                .setMediaId("kebrao-directo")
                .setUri(STREAM_URL)
                .setMediaMetadata(metadatos.build())
                .build()
        )
    }

    private fun actualizarTemaReconocido(artista: String, titulo: String, caratula: String) {
        if (titulo.isBlank() && artista.isBlank()) return
        val textoTema = listOf(artista, titulo).filter { it.isNotBlank() }.joinToString(" - ")
        val ahora = System.currentTimeMillis()
        val temaGuardadoEn = prefs.getLong(PREF_TEMA_ACTUAL_EN, 0L)
        if (prefs.getString(PREF_TEMA_ACTUAL, "") == textoTema &&
            (prefs.getString(PREF_CARATULA_ACTUAL, "") ?: "") == caratula &&
            player.mediaMetadata.title?.toString().orEmpty() == titulo.ifBlank { artista }
        ) {
            if (ahora - temaGuardadoEn >= 300_000L) {
                prefs.edit().putLong(PREF_TEMA_ACTUAL_EN, ahora).apply()
            }
            publicarEstadoExterno()
            return
        }
        prefs.edit().putString(PREF_TEMA_ACTUAL, textoTema)
            .putString(PREF_CARATULA_ACTUAL, caratula)
            .putLong(PREF_TEMA_ACTUAL_EN, ahora).apply()
        publicarEstadoExterno()
        val metadatos = MediaMetadata.Builder()
            .setTitle(titulo.ifBlank { artista })
            .setArtist(artista)
            .setAlbumTitle("KEBRAO · Breakbeat 24/7")
        if (caratula.startsWith("https://") || caratula.startsWith("http://")) {
            metadatos.setArtworkUri(android.net.Uri.parse(caratula))
        } else {
            bytesCaratula?.let {
                metadatos.setArtworkData(it, MediaMetadata.PICTURE_TYPE_FRONT_COVER)
            }
        }
        val elemento = MediaItem.Builder()
            .setMediaId("kebrao-directo")
            .setUri(STREAM_URL)
            .setMediaMetadata(metadatos.build())
            .build()
        if (player.mediaItemCount > 0) player.replaceMediaItem(0, elemento)
    }

    // ---------- Temporizador ----------

    private fun setSleep(minutes: Int) {
        handler.removeCallbacks(sleepRunnable)
        cancelarBajadaSuave(true)
        if (minutes > 0) {
            handler.postDelayed(bajadaSuave, (minutes * 60_000L - 20_000L).coerceAtLeast(0L))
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

    private fun setFx(db: Int, eq: Int, guardar: Boolean = true) {
        val ganancia = db.coerceIn(0, MAX_GAIN_DB)
        if (ganancia == gainDb && eq == eqMode) return
        gainDb = ganancia
        eqMode = eq
        if (guardar) {
            prefs.edit().putInt(KEY_GAIN_DB, gainDb).putInt(KEY_EQ, eqMode).apply()
        }
        audioFx.setTarget(gainDb, eqMode)
    }

    private fun elementoRaiz(): MediaItem = MediaItem.Builder()
        .setMediaId("kebrao-raiz")
        .setMediaMetadata(
            MediaMetadata.Builder()
                .setTitle("KEBRAO")
                .setIsBrowsable(true)
                .setIsPlayable(false)
                .setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_RADIO_STATIONS)
                .build()
        )
        .build()

    private fun elementoDirecto(): MediaItem {
        val ahora = System.currentTimeMillis()
        val estadoFresco = EstadoExterno.fresco(
            prefs.getLong(PREF_ESTADO_EN, 0L), ahora, EstadoExterno.CADUCIDAD_ESTADO_MS
        )
        val temaFresco = EstadoExterno.fresco(
            prefs.getLong(PREF_TEMA_ACTUAL_EN, 0L), ahora, EstadoExterno.CADUCIDAD_TEMA_MS
        )
        val tema = if (estadoFresco && temaFresco &&
            prefs.getBoolean(PREF_SONANDO, false)
        ) {
            prefs.getString(PREF_TEMA_ACTUAL, "") ?: ""
        } else {
            ""
        }
        val partes = tema.split(" - ", limit = 2)
        val metadatos = MediaMetadata.Builder()
            .setTitle(if (partes.size == 2) partes[1] else "KEBRAO")
            .setArtist(if (partes.size == 2) partes[0] else "Breakbeat 24/7")
            .setAlbumTitle("KEBRAO · Breakbeat 24/7")
            .setIsBrowsable(false)
            .setIsPlayable(true)
            .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
        bytesCaratula?.let {
            metadatos.setArtworkData(it, MediaMetadata.PICTURE_TYPE_FRONT_COVER)
        }
        return MediaItem.Builder()
            .setMediaId("kebrao-directo")
            .setUri(STREAM_URL)
            .setMediaMetadata(metadatos.build())
            .build()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        cerrarTramoEscucha()
        cancelarReintento()
        quiereSonar = false
        ultimoError = false
        pausedByFocus = false
        limpiarTemaActual()
        publicarEstadoExterno()
        player.stop()
        stopSelf()
    }

    override fun onDestroy() {
        cerrarTramoEscucha()
        cancelarOyenteConexion?.invoke()
        cancelarOyenteConexion = null
        cancelarReintento()
        quiereSonar = false
        ultimoError = false
        limpiarTemaActual()
        publicarEstadoExterno()
        prefs.unregisterOnSharedPreferenceChangeListener(oyentePreferencias)
        soltarFoco()
        handler.removeCallbacksAndMessages(null)
        session?.release()
        session = null
        player.release()
        super.onDestroy()
    }
}
