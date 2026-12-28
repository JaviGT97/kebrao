package com.kebrao.radio

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.content.FileProvider
import java.io.File
import android.graphics.Color
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.ImageButton
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionToken
import com.google.android.material.chip.Chip
import com.google.android.material.chip.ChipGroup
import com.google.android.material.button.MaterialButton
import com.google.android.material.slider.Slider
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors

class MainActivity : AppCompatActivity() {

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private val ui = Handler(Looper.getMainLooper())

    private lateinit var audioManager: AudioManager
    private lateinit var status: TextView
    private lateinit var liveDot: View
    private lateinit var nowPlaying: TextView
    private lateinit var playButton: MaterialButton
    private lateinit var equalizerView: EqualizerView
    private lateinit var gainSlider: Slider
    private lateinit var gainValue: TextView
    private lateinit var volumeSlider: Slider
    private lateinit var volumeValue: TextView
    private lateinit var eqGroup: ChipGroup
    private lateinit var sleepGroup: ChipGroup
    private lateinit var sleepRemaining: TextView
    private lateinit var oyentes: TextView

    /** Momento en que se armó el temporizador; evita resetear el chip antes de que el servicio confirme. */
    private var sleepArmedAtMs = 0L

    private val prefs by lazy { getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE) }

    private val eqChips = mapOf(
        R.id.eqNatural to RadioService.EQ_NATURAL,
        R.id.eqClarity to RadioService.EQ_CLARITY,
        R.id.eqBass to RadioService.EQ_BASS,
        R.id.eqVoice to RadioService.EQ_VOICE
    )

    private val sleepChips = mapOf(
        R.id.sleepOff to 0,
        R.id.sleep15 to 15,
        R.id.sleep30 to 30,
        R.id.sleep60 to 60,
        R.id.sleep90 to 90
    )

    private val playerListener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) = refreshUi()
        override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) = refreshUi()
    }

    /** Actualiza cada segundo el temporizador y el volumen del sistema (botones físicos). */
    private val tick = object : Runnable {
        override fun run() {
            updateSleepText()
            syncVolume()
            ui.postDelayed(this, 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        status = findViewById(R.id.status)
        liveDot = findViewById(R.id.liveDot)
        nowPlaying = findViewById(R.id.nowPlaying)
        playButton = findViewById(R.id.playButton)
        equalizerView = findViewById(R.id.equalizer)
        gainSlider = findViewById(R.id.gainSlider)
        gainValue = findViewById(R.id.gainValue)
        volumeSlider = findViewById(R.id.volumeSlider)
        volumeValue = findViewById(R.id.volumeValue)
        eqGroup = findViewById(R.id.eqGroup)
        sleepGroup = findViewById(R.id.sleepGroup)
        sleepRemaining = findViewById(R.id.sleepRemaining)
        oyentes = findViewById(R.id.oyentes)
        cargarOyentes()
        nowPlaying.isSelected = true // activa el desplazamiento del título

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        // Volumen del sistema
        val maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        volumeSlider.valueTo = maxVol.toFloat()
        syncVolume()
        volumeSlider.addOnChangeListener { _, value, fromUser ->
            if (fromUser) {
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, value.toInt(), 0)
                volumeValue.text = "${value.toInt()}/$maxVol"
            }
        }

        // Amplificación
        val savedGain = prefs.getInt(RadioService.KEY_GAIN_DB, RadioService.DEFAULT_GAIN_DB)
        setGainUi(savedGain)
        gainSlider.addOnChangeListener { _, value, fromUser ->
            if (fromUser) {
                gainValue.text = "+${value.toInt()} dB"
                sendFx()
            }
        }
        findViewById<Chip>(R.id.presetNormal).setOnClickListener { applyPreset(0) }
        findViewById<Chip>(R.id.presetLoud).setOnClickListener { applyPreset(6) }
        findViewById<Chip>(R.id.presetBluetooth).setOnClickListener { applyPreset(10) }
        findViewById<Chip>(R.id.presetMax).setOnClickListener { applyPreset(15) }

        // Modo de sonido
        val savedEq = prefs.getInt(RadioService.KEY_EQ, RadioService.EQ_NATURAL)
        eqGroup.check(eqChips.entries.firstOrNull { it.value == savedEq }?.key ?: R.id.eqNatural)
        eqGroup.setOnCheckedStateChangeListener { _, _ -> sendFx() }

        // Temporizador
        val savedMin = prefs.getInt(RadioService.PREF_SLEEP_MIN, 0)
        sleepGroup.check(sleepChips.entries.firstOrNull { it.value == savedMin }?.key ?: R.id.sleepOff)
        sleepGroup.setOnCheckedStateChangeListener { group, _ ->
            val minutes = sleepChips[group.checkedChipId] ?: 0
            sendSleep(minutes)
        }

        // Reproducir / detener
        playButton.setOnClickListener {
            it.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP)
            val c = controller ?: return@setOnClickListener
            if (c.playWhenReady && c.playbackState != Player.STATE_IDLE) {
                c.pause()
            } else {
                c.prepare()
                c.play()
            }
        }

        findViewById<MaterialButton>(R.id.botonQueSuena).setOnClickListener { reconocerTema() }
        findViewById<MaterialButton>(R.id.botonHistorial).setOnClickListener { mostrarHistorial() }

        // Compartir
        findViewById<ImageButton>(R.id.shareButton).setOnClickListener {
            shareApp()
        }
    }

    private fun cargarOyentes() {
        Thread {
            var texto = ""
            try {
                val conexion = java.net.URL("https://kebrao-stream.pages.dev/oyentes")
                    .openConnection() as java.net.HttpURLConnection
                conexion.connectTimeout = 5000
                conexion.readTimeout = 5000
                val cuerpo = conexion.inputStream.bufferedReader().readText()
                val numero = Regex("\"oyentes\"\\s*:\\s*(\\d+)").find(cuerpo)?.groupValues?.get(1)?.toIntOrNull()
                if (numero != null) {
                    texto = if (numero == 1) "1 OYENTE EN LÍNEA" else "$numero OYENTES EN LÍNEA"
                }
            } catch (_: Exception) {
            }
            ui.post { oyentes.text = texto }
            ui.postDelayed({ cargarOyentes() }, 30000)
        }.start()
    }

    override fun onStart() {
        super.onStart()
        val token = SessionToken(this, ComponentName(this, RadioService::class.java))
        val future = MediaController.Builder(this, token).buildAsync()
        controllerFuture = future
        future.addListener({
            controller = future.get().also {
                it.addListener(playerListener)
                sendFx() // sincroniza ajustes guardados con el servicio
            }
            refreshUi()
        }, MoreExecutors.directExecutor())
        ui.post(tick)
    }

    override fun onStop() {
        ui.removeCallbacks(tick)
        controller?.removeListener(playerListener)
        controllerFuture?.let { MediaController.releaseFuture(it) }
        controller = null
        super.onStop()
    }

    // ---------- Acciones ----------

    private var reconociendo = false

    private fun reconocerTema() {
        if (reconociendo) return
        reconociendo = true
        val texto = findViewById<TextView>(R.id.temaReconocido)
        texto.text = "Escuchando 12 segundos…"
        Thread {
            val resultado = try {
                Reconocedor.reconocer(this)
            } catch (_: Exception) {
                ResultadoReconocimiento(EstadoReconocimiento.ERROR)
            }
            runOnUiThread {
                reconociendo = false
                when (resultado.estado) {
                    EstadoReconocimiento.RECONOCIDO -> {
                        val tema = resultado.tema!!
                        HistorialTemas.guardar(this, tema)
                        texto.text = "${tema.artista} - ${tema.titulo}"
                    }
                    EstadoReconocimiento.NO_RECONOCIDO ->
                        texto.text = "No reconocido. Prueba otra vez en unos segundos."
                    EstadoReconocimiento.ERROR ->
                        texto.text = "Error de red o de captura. Comprueba la conexión y prueba otra vez."
                }
            }
        }.start()
    }

    private fun mostrarHistorial() {
        val automatico = prefs.getBoolean(RadioService.PREF_AUTOMATICO, false)
        val lista = android.widget.ListView(this)
        val adaptador = object : android.widget.BaseAdapter() {
            private var temas: List<TemaReconocido> = HistorialTemas.leer(this@MainActivity)

            fun refrescar() {
                temas = HistorialTemas.leer(this@MainActivity)
                notifyDataSetChanged()
            }

            override fun getCount(): Int = temas.size
            override fun getItem(posicion: Int): TemaReconocido = temas[posicion]
            override fun getItemId(posicion: Int): Long = posicion.toLong()

            override fun getView(posicion: Int, vistaReciclada: View?, padre: android.view.ViewGroup?): View {
                val tema = temas[posicion]
                val fila = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    setPadding(24, 10, 8, 10)
                }
                val textoTema = TextView(this@MainActivity).apply {
                    text = "${formatearMomento(tema.momento)}  ${tema.artista} - ${tema.titulo}"
                    textSize = 15f
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                    )
                    setOnClickListener {
                        val portapapeles = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                        portapapeles.setPrimaryClip(
                            android.content.ClipData.newPlainText("tema", "${tema.artista} - ${tema.titulo}")
                        )
                        android.widget.Toast.makeText(this@MainActivity, "Copiado", android.widget.Toast.LENGTH_SHORT).show()
                    }
                }
                val botonMeGusta = android.widget.Button(this@MainActivity).apply {
                    text = if (tema.favorito) "\u2665" else "\u2661"
                    textSize = 20f
                    setTextColor(if (tema.favorito) Color.parseColor("#E0245E") else Color.parseColor("#8C8B84"))
                    setBackgroundColor(Color.TRANSPARENT)
                    contentDescription = if (tema.favorito) "Quitar me gusta" else "Me gusta"
                    setOnClickListener {
                        HistorialTemas.alternarFavorito(this@MainActivity, posicion)
                        refrescar()
                    }
                }
                val botonBorrar = android.widget.Button(this@MainActivity).apply {
                    text = "\u2715"
                    textSize = 17f
                    setTextColor(Color.parseColor("#8C8B84"))
                    setBackgroundColor(Color.TRANSPARENT)
                    contentDescription = "Borrar tema"
                    setOnClickListener {
                        HistorialTemas.borrar(this@MainActivity, posicion)
                        refrescar()
                        android.widget.Toast.makeText(this@MainActivity, "Tema borrado", android.widget.Toast.LENGTH_SHORT).show()
                    }
                }
                fila.addView(textoTema)
                fila.addView(botonMeGusta)
                fila.addView(botonBorrar)
                return fila
            }
        }
        lista.adapter = adaptador
        val vacio = TextView(this).apply {
            text = "Todavía no hay temas. Pulsa ¿QUÉ SUENA? cuando suene uno que te guste."
            setPadding(48, 32, 48, 32)
        }
        val contenedor = android.widget.FrameLayout(this).apply {
            addView(lista)
            addView(vacio)
        }
        fun actualizarVacio() {
            vacio.visibility = if (adaptador.count == 0) View.VISIBLE else View.GONE
        }
        actualizarVacio()
        lista.setOnItemClickListener { _, _, _, _ -> }
        val observador = object : android.database.DataSetObserver() {
            override fun onChanged() = actualizarVacio()
        }
        adaptador.registerDataSetObserver(observador)
        androidx.appcompat.app.AlertDialog.Builder(this)
            .setTitle("Historial de temas")
            .setView(contenedor)
            .setPositiveButton(if (automatico) "Automático: activado" else "Automático: desactivado") { _, _ ->
                val nuevo = !automatico
                prefs.edit().putBoolean(RadioService.PREF_AUTOMATICO, nuevo).apply()
                android.widget.Toast.makeText(
                    this,
                    if (nuevo) "Reconocimiento automático activado: reconoce al empezar y cada 3 minutos mientras suena, también en segundo plano"
                    else "Reconocimiento automático desactivado",
                    android.widget.Toast.LENGTH_LONG
                ).show()
            }
            .setNegativeButton("Cerrar", null)
            .setNeutralButton("Vaciar") { _, _ ->
                androidx.appcompat.app.AlertDialog.Builder(this)
                    .setTitle("Vaciar historial")
                    .setMessage("Se borran todos los temas, también los que tienen me gusta. ¿Seguro?")
                    .setPositiveButton("Vaciar todo") { _, _ -> HistorialTemas.vaciar(this) }
                    .setNegativeButton("Cancelar", null)
                    .show()
            }
            .show()
    }

    /** Comparte la propia app (el APK instalado), no la URL del servidor. */
    private fun shareApp() {
        Thread {
            try {
                val dir = File(cacheDir, "apks").apply { mkdirs() }
                val out = File(dir, "Kebrao.apk")
                File(applicationInfo.sourceDir).copyTo(out, overwrite = true)
                val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", out)
                runOnUiThread {
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "application/vnd.android.package-archive"
                        putExtra(Intent.EXTRA_STREAM, uri)
                        putExtra(Intent.EXTRA_TEXT, "Kebrao · Breakbeat 24/7. Instala la app de la radio.")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(send, "Compartir Kebrao"))
                }
            } catch (e: Exception) {
                runOnUiThread {
                    android.widget.Toast.makeText(this, "No se pudo compartir la app", android.widget.Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
    }

    private fun applyPreset(db: Int) {
        gainSlider.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK)
        setGainUi(db)
        sendFx()
    }

    private fun setGainUi(db: Int) {
        gainSlider.value = db.coerceIn(0, RadioService.MAX_GAIN_DB).toFloat()
        gainValue.text = "+${db} dB"
    }

    private fun sendFx() {
        val args = Bundle().apply {
            putInt(RadioService.KEY_GAIN_DB, gainSlider.value.toInt())
            putInt(RadioService.KEY_EQ, eqChips[eqGroup.checkedChipId] ?: RadioService.EQ_NATURAL)
        }
        controller?.sendCustomCommand(SessionCommand(RadioService.CMD_SET_FX, Bundle.EMPTY), args)
    }

    private fun sendSleep(minutes: Int) {
        sleepArmedAtMs = if (minutes > 0) System.currentTimeMillis() else 0L
        val args = Bundle().apply { putInt(RadioService.KEY_MINUTES, minutes) }
        controller?.sendCustomCommand(SessionCommand(RadioService.CMD_SLEEP, Bundle.EMPTY), args)
        // El servicio escribe el fin en las preferencias; mostramos el estado enseguida
        ui.postDelayed({ updateSleepText() }, 200)
    }

    // ---------- Interfaz ----------

    private fun syncVolume() {
        val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val cur = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
        if (volumeSlider.value.toInt() != cur) volumeSlider.value = cur.toFloat()
        volumeValue.text = "$cur/$max"
    }

    private fun updateSleepText() {
        val end = prefs.getLong(RadioService.PREF_SLEEP_END, 0L)
        val left = end - System.currentTimeMillis()
        if (end > 0 && left > 0) {
            val m = left / 60_000
            val s = (left / 1000) % 60
            sleepRemaining.text = String.format("Se apaga en %d:%02d", m, s)
        } else {
            sleepRemaining.text = ""
            // El temporizador terminó (el servicio pone el fin a 0): desmarcar el chip.
            val confirmado = System.currentTimeMillis() - sleepArmedAtMs > 3000
            if ((end > 0 || confirmado) && sleepGroup.checkedChipId != R.id.sleepOff) sleepGroup.check(R.id.sleepOff)
        }
    }

    private fun refreshUi() {
        val c = controller ?: return
        val wants = c.playWhenReady && c.playbackState != Player.STATE_IDLE
        val error = c.playerError != null
        val label: String
        val dotColor: Int
        when {
            error && c.playWhenReady -> { label = "RECONECTANDO"; dotColor = Color.parseColor("#FBBF24") }
            wants && c.playbackState == Player.STATE_BUFFERING -> { label = "CONECTANDO"; dotColor = Color.parseColor("#FBBF24") }
            !c.playWhenReady && c.playbackState != Player.STATE_IDLE -> { label = "EN PAUSA"; dotColor = Color.parseColor("#8C8B84") }
            c.isPlaying -> { label = "EN DIRECTO"; dotColor = Color.parseColor("#C8FF2E") }
            else -> { label = "DETENIDA"; dotColor = Color.parseColor("#8C8B84") }
        }
        status.text = label
        liveDot.background.mutate().setTint(dotColor)
        playButton.text = if (wants) "DETENER" else "ESCUCHAR"
        playButton.setIconResource(if (wants) R.drawable.ic_pause else R.drawable.ic_play)
        equalizerView.active = c.isPlaying

        val title = c.mediaMetadata.title?.toString().orEmpty()
        nowPlaying.text = if (title.isBlank() || title == "Kebrao") "Breakbeat 24/7" else title
    }
}
