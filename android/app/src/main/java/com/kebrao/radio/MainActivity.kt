package com.kebrao.radio

import android.Manifest
import android.content.ActivityNotFoundException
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
import android.net.Uri
import android.view.View
import android.widget.ImageButton
import android.widget.ImageView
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

    private val baseBusquedaYoutubeMusic = "https://music.youtube.com/search?q="
    private val baseBusquedaSoundCloud = "https://soundcloud.com/search?q="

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
            actualizarContadorAutomatico()
            ui.postDelayed(this, 1000)
        }
    }

    private fun actualizarContadorAutomatico() {
        val contador = findViewById<TextView>(R.id.contadorAutomatico)
        if (!prefs.getBoolean(RadioService.PREF_AUTOMATICO, false)) {
            contador.visibility = View.GONE
            return
        }
        contador.visibility = View.VISIBLE
        val ultimoResultado = prefs.getString(RadioService.PREF_ULTIMO_RESULTADO, "") ?: ""
        val sufijo = if (ultimoResultado.isEmpty()) "" else " · último: $ultimoResultado"
        contador.text = when {
            prefs.getBoolean(RadioService.PREF_ESCANEANDO, false) -> "Escaneando tema…$sufijo"
            controller?.isPlaying != true -> "Automático: esperando a que suene$sufijo"
            else -> {
                val proximo = prefs.getLong(RadioService.PREF_PROXIMO_ESCANEO, 0L)
                val restante = proximo - System.currentTimeMillis()
                if (proximo <= 0L || restante <= 0L) {
                    "Siguiente escaneo: ahora$sufijo"
                } else {
                    val minutos = restante / 60_000
                    val segundos = (restante / 1000) % 60
                    String.format("Siguiente escaneo en %d:%02d%s", minutos, segundos, sufijo)
                }
            }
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
        findViewById<ImageButton>(R.id.botonCompartirTema).setOnClickListener {
            temaActual?.let { compartirTarjeta(it) }
        }
        HistorialTemas.leer(this).firstOrNull()?.let { mostrarTemaReconocido(it) }
        actualizarContadorAutomatico()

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
    private var temaActual: TemaReconocido? = null

    private fun mostrarTemaReconocido(tema: TemaReconocido) {
        temaActual = tema
        findViewById<TextView>(R.id.temaReconocido).text = "${tema.artista} - ${tema.titulo}" +
            if (tema.veces > 1) "  \u00d7${tema.veces}" else ""
        val caratula = findViewById<ImageView>(R.id.caratulaTema)
        caratula.visibility = View.VISIBLE
        CargadorCaratulas.mostrar(this, caratula, tema.caratula)
        findViewById<ImageButton>(R.id.botonCompartirTema).visibility = View.VISIBLE
    }

    private fun compartirTarjeta(tema: TemaReconocido) {
        android.widget.Toast.makeText(this, "Preparando tarjeta…", android.widget.Toast.LENGTH_SHORT).show()
        Thread {
            val archivo = TarjetaTema.crear(this, tema)
            val clipGuardado = ClipsTemas.obtener(this, tema)
            val clip = try {
                clipGuardado?.let { origen ->
                    val carpeta = File(cacheDir, "clips-compartir").apply { mkdirs() }
                    val destino = File(carpeta, "clip-tema.mp3")
                    origen.copyTo(destino, overwrite = true)
                    destino
                }
            } catch (_: Exception) {
                null
            }
            runOnUiThread {
                if (archivo == null) {
                    android.widget.Toast.makeText(this, "No se pudo crear la tarjeta", android.widget.Toast.LENGTH_SHORT).show()
                } else {
                    try {
                        val uriTarjeta = FileProvider.getUriForFile(this, "$packageName.fileprovider", archivo)
                        val textoCompartir = "${tema.artista} - ${tema.titulo} · KEBRAO Radio\n" +
                            "YouTube Music: ${enlaceBusqueda(tema, baseBusquedaYoutubeMusic)}\n" +
                            "SoundCloud: ${enlaceBusqueda(tema, baseBusquedaSoundCloud)}"
                        val enviar = if (clip != null) {
                            val uriClip = FileProvider.getUriForFile(this, "$packageName.fileprovider", clip)
                            Intent(Intent.ACTION_SEND_MULTIPLE).apply {
                                type = "*/*"
                                putParcelableArrayListExtra(
                                    Intent.EXTRA_STREAM,
                                    arrayListOf(uriTarjeta, uriClip)
                                )
                                clipData = android.content.ClipData.newUri(contentResolver, "tema", uriTarjeta).apply {
                                    addItem(android.content.ClipData.Item(uriClip))
                                }
                            }
                        } else {
                            Intent(Intent.ACTION_SEND).apply {
                                type = "image/png"
                                putExtra(Intent.EXTRA_STREAM, uriTarjeta)
                            }
                        }
                        enviar.putExtra(Intent.EXTRA_TEXT, textoCompartir)
                        enviar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        if (clip == null) {
                            android.widget.Toast.makeText(
                                this,
                                "Sin clip guardado de este tema: se comparte tarjeta y enlace",
                                android.widget.Toast.LENGTH_LONG
                            ).show()
                        }
                        startActivity(Intent.createChooser(enviar, "Compartir tema"))
                    } catch (_: Exception) {
                        android.widget.Toast.makeText(this, "No se pudo compartir la tarjeta", android.widget.Toast.LENGTH_SHORT).show()
                    }
                }
            }
        }.start()
    }

    private fun reconocerTema() {
        if (reconociendo) return
        reconociendo = true
        val texto = findViewById<TextView>(R.id.temaReconocido)
        texto.text = "Escuchando 15 segundos…"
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
                        val guardado = HistorialTemas.leer(this).firstOrNull {
                            it.artista == tema.artista && it.titulo == tema.titulo
                        } ?: tema
                        mostrarTemaReconocido(guardado)
                    }
                    EstadoReconocimiento.NO_RECONOCIDO ->
                        texto.text = "No reconocido. Prueba otra vez en unos segundos."
                    EstadoReconocimiento.ERROR ->
                        texto.text = "Error de red o de captura. Comprueba la conexión y prueba otra vez."
                }
            }
        }.start()
    }

    private fun abrirEnPaquete(direccion: Uri, paquete: String): Boolean {
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, direccion).setPackage(paquete))
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    private fun abrirEnNavegador(direccion: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, direccion))
        } catch (_: Exception) {
            android.widget.Toast.makeText(this, "No se pudo abrir el enlace", android.widget.Toast.LENGTH_SHORT).show()
        }
    }

    private fun descargarTexto(direccion: String): String {
        val conexion = java.net.URL(direccion).openConnection() as java.net.HttpURLConnection
        conexion.connectTimeout = 6000
        conexion.readTimeout = 6000
        conexion.setRequestProperty("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36")
        return conexion.inputStream.bufferedReader().readText()
    }

    private fun resolverTemaSoundCloud(tema: TemaReconocido): Pair<Uri?, String?> {
        return try {
            val portada = descargarTexto("https://soundcloud.com/")
            val guiones = Regex("https://a-v2\\.sndcdn\\.com/assets/[^\"]+\\.js")
                .findAll(portada).map { it.value }.toList()
            var clavePublica: String? = null
            for (guion in guiones) {
                val contenido = try { descargarTexto(guion) } catch (_: Exception) { continue }
                clavePublica = Regex("""client_id:"([A-Za-z0-9]{20,})"""").find(contenido)?.groupValues?.get(1)
                    ?: Regex("client_id=([A-Za-z0-9]{20,})").find(contenido)?.groupValues?.get(1)
                if (clavePublica != null) break
            }
            if (clavePublica == null) return Pair(null, "Error de red buscando en SoundCloud")
            val consulta = Uri.encode("${tema.artista} ${tema.titulo}")
            val respuesta = descargarTexto(
                "https://api-v2.soundcloud.com/search/tracks?q=$consulta&client_id=$clavePublica&limit=1"
            )
            val enlace = Regex("""["]permalink_url["]\s*:\s*["](https:\\/\\/soundcloud\.com\/[^"]+)["]""")
                .find(respuesta)?.groupValues?.get(1)?.replace("\\/", "/")
                ?: Regex("""["]permalink_url["]\s*:\s*["](https://soundcloud\.com/[^"]+)["]""")
                    .find(respuesta)?.groupValues?.get(1)
            if (enlace != null) Pair(Uri.parse(enlace), null)
            else Pair(null, "No se encontró en SoundCloud")
        } catch (_: Exception) {
            Pair(null, "Error de red buscando en SoundCloud")
        }
    }

    private fun enlaceBusqueda(tema: TemaReconocido, base: String): String =
        base + Uri.encode("${tema.artista} ${tema.titulo}")

    private fun abrirBusqueda(tema: TemaReconocido, base: String) {
        val direccion = Uri.parse(enlaceBusqueda(tema, base))
        when {
            base.contains("soundcloud.com") -> {
                android.widget.Toast.makeText(this, "Buscando en SoundCloud...", android.widget.Toast.LENGTH_SHORT).show()
                Thread {
                    val (destino, aviso) = resolverTemaSoundCloud(tema)
                    ui.post {
                        val abierto = destino != null && abrirEnPaquete(destino, "com.soundcloud.android")
                        if (!abierto) {
                            if (aviso != null) {
                                android.widget.Toast.makeText(this, aviso, android.widget.Toast.LENGTH_SHORT).show()
                            }
                            abrirEnNavegador(destino ?: direccion)
                        }
                    }
                }.start()
            }
            base.contains("music.youtube.com") -> {
                if (!abrirEnPaquete(direccion, "anddea.youtube.music") &&
                    !abrirEnPaquete(direccion, "com.google.android.apps.youtube.music")
                ) {
                    abrirEnNavegador(direccion)
                }
            }
            else -> abrirEnNavegador(direccion)
        }
    }

    private fun mostrarHistorial() {
        val automatico = prefs.getBoolean(RadioService.PREF_AUTOMATICO, false)
        var textoBusqueda = ""
        var soloMeGusta = false

        val lista = android.widget.ListView(this)
        val adaptador = object : android.widget.BaseAdapter() {
            private var temas: List<TemaReconocido> = emptyList()

            fun refrescar() {
                val todos = HistorialTemas.leer(this@MainActivity)
                temas = todos.filter { tema ->
                    (!soloMeGusta || tema.favorito) &&
                        (textoBusqueda.isEmpty() ||
                            "${tema.artista} ${tema.titulo}".contains(textoBusqueda, ignoreCase = true))
                }
                notifyDataSetChanged()
            }

            fun visibles(): List<TemaReconocido> = temas

            override fun getCount(): Int = temas.size
            override fun getItem(posicion: Int): TemaReconocido = temas[posicion]
            override fun getItemId(posicion: Int): Long = posicion.toLong()

            override fun getView(posicion: Int, vistaReciclada: View?, padre: android.view.ViewGroup?): View {
                val tema = temas[posicion]
                val densidad = resources.displayMetrics.density
                fun dp(valor: Int): Int = (valor * densidad).toInt()

                val textoTema = TextView(this@MainActivity).apply {
                    text = "${tema.artista} - ${tema.titulo}"
                    textSize = 15f
                    maxLines = 2
                    ellipsize = android.text.TextUtils.TruncateAt.END
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                        android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
                    )
                }
                val textoFecha = TextView(this@MainActivity).apply {
                    text = formatearMomento(tema.momento) +
                        if (tema.veces > 1) "  ·  \u00d7${tema.veces}" else ""
                    textSize = 12f
                    setTextColor(Color.parseColor("#8C8B84"))
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                        android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
                    )
                }
                val columnaTexto = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.VERTICAL
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                    )
                    addView(textoTema)
                    addView(textoFecha)
                    setOnClickListener {
                        val portapapeles = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                        portapapeles.setPrimaryClip(
                            android.content.ClipData.newPlainText("tema", "${tema.artista} - ${tema.titulo}")
                        )
                        android.widget.Toast.makeText(this@MainActivity, "Copiado", android.widget.Toast.LENGTH_SHORT).show()
                    }
                }
                fun botonIcono(simbolo: String, tamano: Float, color: String, descripcion: String, accion: () -> Unit): TextView =
                    TextView(this@MainActivity).apply {
                        text = simbolo
                        textSize = tamano
                        gravity = android.view.Gravity.CENTER
                        setTextColor(Color.parseColor(color))
                        contentDescription = descripcion
                        layoutParams = android.widget.LinearLayout.LayoutParams(dp(44), dp(44))
                        setOnClickListener { accion() }
                    }
                val botonMeGusta = botonIcono(
                    if (tema.favorito) "\u2665" else "\u2661", 22f,
                    if (tema.favorito) "#E0245E" else "#8C8B84",
                    if (tema.favorito) "Quitar me gusta" else "Me gusta"
                ) {
                    HistorialTemas.alternarFavoritoTema(this@MainActivity, tema)
                    refrescar()
                }
                val botonBorrar = botonIcono("\u2715", 17f, "#8C8B84", "Borrar tema") {
                    HistorialTemas.borrarTema(this@MainActivity, tema)
                    refrescar()
                    android.widget.Toast.makeText(this@MainActivity, "Tema borrado", android.widget.Toast.LENGTH_SHORT).show()
                }
                val filaSuperior = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    addView(columnaTexto)
                    addView(botonMeGusta)
                    addView(botonBorrar)
                }
                fun enlace(etiqueta: String, base: String): TextView =
                    TextView(this@MainActivity).apply {
                        text = etiqueta
                        textSize = 13f
                        setTextColor(Color.parseColor("#7A9A12"))
                        setPadding(0, dp(6), dp(20), dp(8))
                        setOnClickListener { abrirBusqueda(tema, base) }
                    }
                val filaEnlaces = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL
                    addView(enlace("YouTube Music", baseBusquedaYoutubeMusic))
                    addView(enlace("SoundCloud", baseBusquedaSoundCloud))
                    addView(TextView(this@MainActivity).apply {
                        text = "Compartir"
                        textSize = 13f
                        setTextColor(Color.parseColor("#7A9A12"))
                        setPadding(0, dp(6), dp(20), dp(8))
                        setOnClickListener { compartirTarjeta(tema) }
                    })
                }
                return android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.VERTICAL
                    setPadding(dp(16), dp(10), dp(8), dp(2))
                    addView(filaSuperior)
                    addView(filaEnlaces)
                }
            }
        }
        lista.adapter = adaptador

        val buscador = android.widget.EditText(this).apply {
            hint = "Buscar por artista o título"
            setSingleLine(true)
            addTextChangedListener(object : android.text.TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {
                    textoBusqueda = s?.toString()?.trim() ?: ""
                    adaptador.refrescar()
                }
                override fun afterTextChanged(s: android.text.Editable?) {}
            })
        }
        val filtroMeGusta = android.widget.CheckBox(this).apply {
            text = "Solo mg \u2665"
            setOnCheckedChangeListener { _, marcado ->
                soloMeGusta = marcado
                adaptador.refrescar()
            }
        }
        val botonExportar = android.widget.Button(this).apply {
            text = "Exportar"
            isAllCaps = false
            setOnClickListener {
                val visibles = adaptador.visibles()
                if (visibles.isEmpty()) {
                    android.widget.Toast.makeText(this@MainActivity, "Nada que exportar", android.widget.Toast.LENGTH_SHORT).show()
                } else {
                    val texto = buildString {
                        appendLine("Historial de temas KEBRAO")
                        visibles.forEach { tema ->
                            val marca = if (tema.favorito) "\u2665 " else ""
                            val contador = if (tema.veces > 1) "  \u00d7${tema.veces}" else ""
                            appendLine("$marca${formatearMomento(tema.momento)}  ${tema.artista} - ${tema.titulo}$contador")
                        }
                    }
                    val enviar = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, "Historial de temas KEBRAO")
                        putExtra(Intent.EXTRA_TEXT, texto)
                    }
                    startActivity(Intent.createChooser(enviar, "Exportar historial"))
                }
            }
        }
        val filaControles = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            addView(filtroMeGusta)
            addView(android.widget.Space(this@MainActivity).apply {
                layoutParams = android.widget.LinearLayout.LayoutParams(
                    0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                )
            })
            addView(botonExportar)
        }

        val vacio = TextView(this).apply {
            text = "Todavía no hay temas con ese filtro. Pulsa ¿QUÉ SUENA? cuando suene uno que te guste."
            setPadding(48, 32, 48, 32)
        }
        val zonaLista = android.widget.FrameLayout(this).apply {
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            )
            addView(lista)
            addView(vacio)
        }
        fun actualizarVacio() {
            vacio.visibility = if (adaptador.count == 0) View.VISIBLE else View.GONE
        }
        val observador = object : android.database.DataSetObserver() {
            override fun onChanged() = actualizarVacio()
        }
        adaptador.registerDataSetObserver(observador)
        adaptador.refrescar()
        actualizarVacio()

        val interruptorAutomatico = android.widget.Switch(this).apply {
            text = "Reconocimiento automático"
            isChecked = automatico
            setOnCheckedChangeListener { _, marcado ->
                prefs.edit().putBoolean(RadioService.PREF_AUTOMATICO, marcado).apply()
                actualizarContadorAutomatico()
                android.widget.Toast.makeText(
                    this@MainActivity,
                    if (marcado) "Reconocimiento automático activado: reconoce al empezar y en el intervalo elegido mientras suena, también en segundo plano"
                    else "Reconocimiento automático desactivado",
                    android.widget.Toast.LENGTH_LONG
                ).show()
            }
        }
        val etiquetaIntervalo = TextView(this).apply {
            text = "Escanear cada"
            textSize = 13f
            setTextColor(Color.parseColor("#8C8B84"))
        }
        val grupoIntervalo = android.widget.RadioGroup(this).apply {
            orientation = android.widget.RadioGroup.HORIZONTAL
        }
        val intervaloGuardado = prefs.getInt(RadioService.PREF_INTERVALO, RadioService.INTERVALO_POR_DEFECTO_MIN)
        listOf(1, 2, 3, 5).forEach { minutos ->
            val opcion = android.widget.RadioButton(this).apply {
                id = View.generateViewId()
                text = "$minutos min"
                tag = minutos
                isChecked = minutos == intervaloGuardado
            }
            grupoIntervalo.addView(opcion)
        }
        grupoIntervalo.setOnCheckedChangeListener { grupo, idMarcado ->
            val minutos = grupo.findViewById<android.widget.RadioButton>(idMarcado)?.tag as? Int
                ?: RadioService.INTERVALO_POR_DEFECTO_MIN
            prefs.edit().putInt(RadioService.PREF_INTERVALO, minutos).apply()
            actualizarContadorAutomatico()
            android.widget.Toast.makeText(
                this@MainActivity,
                "Escaneo automático cada $minutos min",
                android.widget.Toast.LENGTH_SHORT
            ).show()
        }
        val filaIntervalo = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            addView(etiquetaIntervalo)
            addView(grupoIntervalo)
        }
        val densidad = resources.displayMetrics.density
        val contenedor = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding((16 * densidad).toInt(), (8 * densidad).toInt(), (16 * densidad).toInt(), 0)
            layoutParams = android.view.ViewGroup.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, (540 * densidad).toInt()
            )
            addView(buscador)
            addView(interruptorAutomatico)
            addView(filaIntervalo)
            addView(filaControles)
            addView(zonaLista)
        }

        androidx.appcompat.app.AlertDialog.Builder(this)
            .setTitle("Historial de temas")
            .setView(contenedor)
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
