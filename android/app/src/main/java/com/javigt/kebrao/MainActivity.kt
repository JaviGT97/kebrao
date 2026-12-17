package com.javigt.kebrao

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.widget.Button
import android.widget.SeekBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors

class MainActivity : AppCompatActivity() {

    private var futuroControlador: ListenableFuture<MediaController>? = null
    private var controlador: MediaController? = null

    private lateinit var estado: TextView
    private lateinit var ahoraSuena: TextView
    private lateinit var botonReproducir: Button
    private lateinit var etiquetaGanancia: TextView

    private val oyenteReproductor = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) = refrescarPantalla()
        override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) = refrescarPantalla()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        estado = findViewById(R.id.status)
        ahoraSuena = findViewById(R.id.nowPlaying)
        botonReproducir = findViewById(R.id.playButton)
        etiquetaGanancia = findViewById(R.id.gainLabel)

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        val gestorAudio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val barraVolumen = findViewById<SeekBar>(R.id.volumeBar)
        barraVolumen.max = gestorAudio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        barraVolumen.progress = gestorAudio.getStreamVolume(AudioManager.STREAM_MUSIC)
        barraVolumen.setOnSeekBarChangeListener(oyenteSimple { valor ->
            gestorAudio.setStreamVolume(AudioManager.STREAM_MUSIC, valor, 0)
        })

        val preferencias = getSharedPreferences(RadioService.PREFERENCIAS, Context.MODE_PRIVATE)
        val barraGanancia = findViewById<SeekBar>(R.id.gainBar)
        barraGanancia.max = RadioService.GANANCIA_MAXIMA_DB
        barraGanancia.progress = preferencias.getInt(
            RadioService.CLAVE_GANANCIA_DB,
            RadioService.GANANCIA_DEFECTO_DB
        )
        actualizarEtiquetaGanancia(barraGanancia.progress)
        barraGanancia.setOnSeekBarChangeListener(oyenteSimple { valor ->
            actualizarEtiquetaGanancia(valor)
            enviarGanancia(valor)
        })

        botonReproducir.setOnClickListener {
            val c = controlador ?: return@setOnClickListener
            if (c.isPlaying || c.playWhenReady) {
                c.pause()
            } else {
                c.prepare()
                c.play()
            }
        }
    }

    override fun onStart() {
        super.onStart()
        val testigo = SessionToken(this, ComponentName(this, RadioService::class.java))
        val futuro = MediaController.Builder(this, testigo).buildAsync()
        futuroControlador = futuro
        futuro.addListener({
            controlador = futuro.get().also {
                it.addListener(oyenteReproductor)
                enviarGanancia(findViewById<SeekBar>(R.id.gainBar).progress)
            }
            refrescarPantalla()
        }, MoreExecutors.directExecutor())
    }

    override fun onStop() {
        controlador?.removeListener(oyenteReproductor)
        futuroControlador?.let { MediaController.releaseFuture(it) }
        controlador = null
        super.onStop()
    }

    private fun enviarGanancia(db: Int) {
        val argumentos = Bundle().apply { putInt(RadioService.CLAVE_GANANCIA_DB, db) }
        controlador?.sendCustomCommand(
            SessionCommand(RadioService.ORDEN_GANANCIA, Bundle.EMPTY), argumentos
        )
    }

    private fun actualizarEtiquetaGanancia(db: Int) {
        etiquetaGanancia.text = "Amplificación: +$db dB"
    }

    private fun refrescarPantalla() {
        val c = controlador ?: return
        val sonando = c.playWhenReady && c.playbackState != Player.STATE_IDLE
        estado.text = when {
            c.playerError != null -> "Reconectando…"
            sonando && c.playbackState == Player.STATE_BUFFERING -> "Conectando…"
            c.isPlaying -> "En directo"
            else -> "Pausada"
        }
        botonReproducir.text = if (sonando) "Pausar" else "Reproducir"
        ahoraSuena.text = c.mediaMetadata.title?.toString().orEmpty()
    }

    private fun oyenteSimple(alCambiar: (Int) -> Unit) = object : SeekBar.OnSeekBarChangeListener {
        override fun onProgressChanged(s: SeekBar, p: Int, fromUser: Boolean) {
            if (fromUser) alCambiar(p)
        }
        override fun onStartTrackingTouch(s: SeekBar) {}
        override fun onStopTrackingTouch(s: SeekBar) {}
    }
}
