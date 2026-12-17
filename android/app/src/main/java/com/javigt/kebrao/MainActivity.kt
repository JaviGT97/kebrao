package com.javigt.kebrao

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Spannable
import android.text.SpannableString
import android.text.style.ForegroundColorSpan
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors
import kotlin.math.sin
import kotlin.random.Random

class MainActivity : AppCompatActivity() {

    private var futuroControlador: ListenableFuture<MediaController>? = null
    private var controlador: MediaController? = null

    private lateinit var estado: TextView
    private lateinit var ahoraSuena: TextView
    private lateinit var botonReproducir: Button
    private lateinit var etiquetaGanancia: TextView
    private lateinit var etiquetaVolumen: TextView
    private lateinit var barraGanancia: SeekBar
    private lateinit var barraVolumen: SeekBar
    private lateinit var visualizador: LinearLayout
    private val barras = mutableListOf<View>()
    private val manejador = Handler(Looper.getMainLooper())
    private var sonando = false
    private var fase = 0.0

    private val animacion = object : Runnable {
        override fun run() {
            fase += 0.35
            barras.forEachIndexed { indice, barra ->
                val altura = if (sonando) {
                    val onda = (sin(fase + indice * 0.55) + 1) / 2
                    (6 + onda * 30 + Random.nextInt(0, 8)).toInt()
                } else {
                    3
                }
                val parametros = barra.layoutParams
                parametros.height = (altura * resources.displayMetrics.density).toInt()
                barra.layoutParams = parametros
                barra.setBackgroundColor(
                    if (sonando && indice % 5 == 2) Color.parseColor("#C8FF2E")
                    else Color.parseColor("#3A3F2E")
                )
            }
            manejador.postDelayed(this, 120)
        }
    }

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
        etiquetaVolumen = findViewById(R.id.etiquetaVolumen)
        barraGanancia = findViewById(R.id.gainBar)
        barraVolumen = findViewById(R.id.volumeBar)
        visualizador = findViewById(R.id.visualizador)

        val titulo = findViewById<TextView>(R.id.titulo)
        val textoTitulo = SpannableString("KEBRAO")
        textoTitulo.setSpan(
            ForegroundColorSpan(Color.parseColor("#C8FF2E")),
            4, 5, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE
        )
        titulo.text = textoTitulo

        repeat(28) {
            val barra = View(this)
            val parametros = LinearLayout.LayoutParams(0, 8, 1f)
            parametros.marginEnd = (3 * resources.displayMetrics.density).toInt()
            barra.layoutParams = parametros
            barra.setBackgroundColor(Color.parseColor("#3A3F2E"))
            visualizador.addView(barra)
            barras.add(barra)
        }

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        findViewById<TextView>(R.id.botonCompartir).setOnClickListener {
            val intencion = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, "KEBRAO · Breakbeat radio 24/7\nhttps://javigt97.github.io/kebrao/")
            }
            startActivity(Intent.createChooser(intencion, "Compartir KEBRAO"))
        }

        val gestorAudio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        barraVolumen.max = gestorAudio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        barraVolumen.progress = gestorAudio.getStreamVolume(AudioManager.STREAM_MUSIC)
        actualizarEtiquetaVolumen()
        barraVolumen.setOnSeekBarChangeListener(oyenteSimple { valor ->
            gestorAudio.setStreamVolume(AudioManager.STREAM_MUSIC, valor, 0)
            actualizarEtiquetaVolumen()
        })

        val preferencias = getSharedPreferences(RadioService.PREFERENCIAS, Context.MODE_PRIVATE)
        barraGanancia.max = RadioService.GANANCIA_MAXIMA_DB
        barraGanancia.progress = preferencias.getInt(
            RadioService.CLAVE_GANANCIA_DB,
            RadioService.GANANCIA_DEFECTO_DB
        )
        actualizarEtiquetaGanancia(barraGanancia.progress)
        barraGanancia.setOnSeekBarChangeListener(oyenteSimple { valor ->
            actualizarEtiquetaGanancia(valor)
            enviarOrden(RadioService.ORDEN_GANANCIA, RadioService.CLAVE_GANANCIA_DB, valor)
            marcarPotencia(valor)
        })

        val modos = listOf("Natural", "Nitidez", "Graves", "Voz")
        val modoGuardado = preferencias.getInt(RadioService.CLAVE_MODO, 0)
        crearChips(findViewById(R.id.filaModos), modos, modoGuardado) { indice ->
            enviarOrden(RadioService.ORDEN_MODO, RadioService.CLAVE_MODO, indice)
        }

        val potencias = listOf("Normal" to 0, "Fuerte" to 6, "Bluetooth" to 10, "Máximo" to 15)
        crearChips(
            findViewById(R.id.filaPotencias),
            potencias.map { it.first },
            potencias.indexOfFirst { it.second == barraGanancia.progress }
        ) { indice ->
            val valor = potencias[indice].second
            barraGanancia.progress = valor
            actualizarEtiquetaGanancia(valor)
            enviarOrden(RadioService.ORDEN_GANANCIA, RadioService.CLAVE_GANANCIA_DB, valor)
        }

        val temporizadores = listOf("Off" to 0, "15 min" to 15, "30 min" to 30, "60 min" to 60, "90 min" to 90)
        crearChips(findViewById(R.id.filaTemporizador), temporizadores.map { it.first }, 0) { indice ->
            enviarOrden(
                RadioService.ORDEN_TEMPORIZADOR,
                RadioService.CLAVE_MINUTOS,
                temporizadores[indice].second
            )
        }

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

    private fun crearChips(
        fila: LinearLayout,
        textos: List<String>,
        seleccionado: Int,
        alElegir: (Int) -> Unit
    ) {
        val botones = mutableListOf<Button>()
        textos.forEachIndexed { indice, texto ->
            val boton = Button(this).apply {
                this.text = texto
                textSize = 13f
                isAllCaps = false
                gravity = Gravity.CENTER
                minWidth = 0
                minimumWidth = 0
                setPadding(8, 0, 8, 0)
            }
            val parametros = LinearLayout.LayoutParams(0, (44 * resources.displayMetrics.density).toInt(), 1f)
            if (indice > 0) parametros.marginStart = (8 * resources.displayMetrics.density).toInt()
            boton.layoutParams = parametros
            boton.setOnClickListener {
                pintarChips(botones, indice)
                alElegir(indice)
            }
            fila.addView(boton)
            botones.add(boton)
        }
        pintarChips(botones, seleccionado)
        fila.tag = botones
    }

    private fun pintarChips(botones: List<Button>, seleccionado: Int) {
        botones.forEachIndexed { indice, boton ->
            if (indice == seleccionado) {
                boton.background = ContextCompat.getDrawable(this, R.drawable.chip_activo)
                boton.setTextColor(Color.parseColor("#070707"))
            } else {
                boton.background = ContextCompat.getDrawable(this, R.drawable.chip)
                boton.setTextColor(Color.parseColor("#F4F1E8"))
            }
        }
    }

    private fun marcarPotencia(valor: Int) {
        val fila = findViewById<LinearLayout>(R.id.filaPotencias)
        @Suppress("UNCHECKED_CAST")
        val botones = fila.tag as? List<Button> ?: return
        val valores = listOf(0, 6, 10, 15)
        pintarChips(botones, valores.indexOf(valor))
    }

    override fun onStart() {
        super.onStart()
        manejador.post(animacion)
        val testigo = SessionToken(this, ComponentName(this, RadioService::class.java))
        val futuro = MediaController.Builder(this, testigo).buildAsync()
        futuroControlador = futuro
        futuro.addListener({
            controlador = futuro.get().also {
                it.addListener(oyenteReproductor)
                enviarOrden(RadioService.ORDEN_GANANCIA, RadioService.CLAVE_GANANCIA_DB, barraGanancia.progress)
            }
            refrescarPantalla()
        }, MoreExecutors.directExecutor())
    }

    override fun onStop() {
        manejador.removeCallbacks(animacion)
        controlador?.removeListener(oyenteReproductor)
        futuroControlador?.let { MediaController.releaseFuture(it) }
        controlador = null
        super.onStop()
    }

    private fun enviarOrden(orden: String, clave: String, valor: Int) {
        val argumentos = Bundle().apply { putInt(clave, valor) }
        controlador?.sendCustomCommand(SessionCommand(orden, Bundle.EMPTY), argumentos)
    }

    private fun actualizarEtiquetaGanancia(db: Int) {
        etiquetaGanancia.text = "+$db dB"
    }

    private fun actualizarEtiquetaVolumen() {
        etiquetaVolumen.text = "${barraVolumen.progress}/${barraVolumen.max}"
    }

    private fun refrescarPantalla() {
        val c = controlador ?: return
        val enMarcha = c.playWhenReady && c.playbackState != Player.STATE_IDLE
        sonando = c.isPlaying
        estado.text = when {
            c.playerError != null -> "●  RECONECTANDO"
            enMarcha && c.playbackState == Player.STATE_BUFFERING -> "●  CONECTANDO"
            c.isPlaying -> "●  EN DIRECTO"
            c.playbackState == Player.STATE_IDLE -> "●  DETENIDA"
            else -> "●  PAUSADA"
        }
        estado.setTextColor(
            if (c.isPlaying) Color.parseColor("#C8FF2E") else Color.parseColor("#B8B2A4")
        )
        botonReproducir.text = if (enMarcha) "❚❚  PAUSAR" else "▶  ESCUCHAR"
        val titulo = c.mediaMetadata.title?.toString().orEmpty()
        ahoraSuena.text = if (titulo.isBlank() || titulo == "KEBRAO") "Breakbeat 24/7" else titulo
    }

    private fun oyenteSimple(alCambiar: (Int) -> Unit) = object : SeekBar.OnSeekBarChangeListener {
        override fun onProgressChanged(s: SeekBar, p: Int, fromUser: Boolean) {
            if (fromUser) alCambiar(p)
        }
        override fun onStartTrackingTouch(s: SeekBar) {}
        override fun onStopTrackingTouch(s: SeekBar) {}
    }
}
