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
    private lateinit var contadorAutomatico: TextView
    private var actividadVisible = false
    private var reproducirPendiente = false
    private var claveSoundCloud: String? = null
    private var claveSoundCloudEn = 0L
    private var aplicandoAjustesRemotos = false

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
        val contador = contadorAutomatico
        if (!prefs.getBoolean(RadioService.PREF_AUTOMATICO, false)) {
            contador.visibility = View.GONE
            return
        }
        contador.visibility = View.VISIBLE
        val ultimoResultado = prefs.getString(RadioService.PREF_ULTIMO_RESULTADO, "") ?: ""
        val sufijo = if (ultimoResultado.isEmpty()) "" else " · Última identificación: $ultimoResultado"
        val nuevoTexto = when {
            prefs.getBoolean(RadioService.PREF_ESCANEANDO, false) -> "Identificando canción…$sufijo"
            controller?.isPlaying != true -> "Identificación automática en espera$sufijo"
            else -> {
                val proximo = prefs.getLong(RadioService.PREF_PROXIMO_ESCANEO, 0L)
                val restante = proximo - System.currentTimeMillis()
                if (proximo <= 0L || restante <= 0L) {
                    "Próxima identificación: ahora$sufijo"
                } else {
                    val minutos = restante / 60_000
                    val segundos = (restante / 1000) % 60
                    String.format("Próxima identificación en %d:%02d%s", minutos, segundos, sufijo)
                }
            }
        }
        if (contador.text.toString() != nuevoTexto) contador.text = nuevoTexto
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Estadisticas.asegurarInicio(this)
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
        contadorAutomatico = findViewById(R.id.contadorAutomatico)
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
                Cuenta.observarAjustes(this)
                Cuenta.sincronizarEnSegundoPlano(this)
            }
        }
        findViewById<Chip>(R.id.presetNormal).setOnClickListener { applyPreset(0) }
        findViewById<Chip>(R.id.presetLoud).setOnClickListener { applyPreset(6) }
        findViewById<Chip>(R.id.presetBluetooth).setOnClickListener { applyPreset(10) }
        findViewById<Chip>(R.id.presetMax).setOnClickListener { applyPreset(15) }

        // Modo de sonido
        val savedEq = prefs.getInt(RadioService.KEY_EQ, RadioService.EQ_NATURAL)
        eqGroup.check(eqChips.entries.firstOrNull { it.value == savedEq }?.key ?: R.id.eqNatural)
        eqGroup.setOnCheckedStateChangeListener { _, _ ->
            sendFx()
            if (!aplicandoAjustesRemotos) {
                Cuenta.observarAjustes(this)
                Cuenta.sincronizarEnSegundoPlano(this)
            }
        }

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
        findViewById<MaterialButton>(R.id.botonModoCoche).setOnClickListener {
            startActivity(Intent(this, ModoCocheActivity::class.java))
        }
        findViewById<MaterialButton>(R.id.botonCuenta).setOnClickListener {
            startActivity(Intent(this, CuentaActivity::class.java))
        }
        findViewById<TextView>(R.id.infoTema).setOnClickListener {
            temaActual?.let { mostrarDetalleTema(it) }
        }
        findViewById<TextView>(R.id.enlaceYoutubeTema).setOnClickListener {
            temaActual?.let { abrirBusqueda(it, baseBusquedaYoutubeMusic) }
        }
        findViewById<TextView>(R.id.enlaceSoundcloudTema).setOnClickListener {
            temaActual?.let { abrirBusqueda(it, baseBusquedaSoundCloud) }
        }
        limpiarRestosCompartir()
        mostrarVersion()
        refrescarUltimoTema()
        actualizarContadorAutomatico()
        Cuenta.sincronizarEnSegundoPlano(this) { exito ->
            if (exito) {
                ui.post {
                    if (!isFinishing && !isDestroyed) {
                        refrescarUltimoTema()
                        refrescarAjustesDesdePreferencias()
                        actualizarContadorAutomatico()
                    }
                }
            }
        }

        // Compartir
        findViewById<ImageButton>(R.id.shareButton).setOnClickListener {
            shareApp()
        }
        procesarAtajo(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        procesarAtajo(intent)
    }

    private fun procesarAtajo(intent: Intent?) {
        when (intent?.getStringExtra("accion_atajo")) {
            "reproducir" -> {
                val c = controller
                if (c != null) {
                    c.prepare()
                    c.play()
                } else {
                    reproducirPendiente = true
                }
            }
            "biblioteca" -> ui.post { mostrarHistorial() }
        }
        intent?.removeExtra("accion_atajo")
    }

    private val sondeoOyentes = object : Runnable {
        override fun run() {
            if (!actividadVisible) return
            cargarOyentes()
            ui.postDelayed(this, 30000)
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
                val cuerpo = conexion.inputStream.bufferedReader().use { it.readText() }
                conexion.disconnect()
                val numero = Regex("\"oyentes\"\\s*:\\s*(\\d+)").find(cuerpo)?.groupValues?.get(1)?.toIntOrNull()
                if (numero != null) {
                    texto = if (numero == 1) "1 oyente" else "$numero oyentes"
                }
            } catch (_: Exception) {
            }
            if (texto.isNotEmpty()) ui.post { if (oyentes.text.toString() != texto) oyentes.text = texto }
        }.start()
    }

    override fun onStart() {
        super.onStart()
        actividadVisible = true
        ui.removeCallbacks(sondeoOyentes)
        ui.post(sondeoOyentes)
        val token = SessionToken(this, ComponentName(this, RadioService::class.java))
        val future = MediaController.Builder(this, token).buildAsync()
        controllerFuture = future
        future.addListener({
            controller = future.get().also {
                it.addListener(playerListener)
                sendFx() // sincroniza ajustes guardados con el servicio
                if (reproducirPendiente) {
                    reproducirPendiente = false
                    it.prepare()
                    it.play()
                }
            }
            refreshUi()
        }, MoreExecutors.directExecutor())
        ui.post(tick)
    }

    override fun onResume() {
        super.onResume()
        refrescarUltimoTema()
        refrescarAjustesDesdePreferencias()
        actualizarContadorAutomatico()
    }

    override fun onPause() {
        Cuenta.observarAjustes(this)
        super.onPause()
    }

    override fun onStop() {
        actividadVisible = false
        ui.removeCallbacks(sondeoOyentes)
        ui.removeCallbacks(tick)
        controller?.removeListener(playerListener)
        controllerFuture?.let { MediaController.releaseFuture(it) }
        controller = null
        super.onStop()
    }

    // ---------- Acciones ----------

    private var reconociendo = false
    private var temaActual: TemaReconocido? = null

    private fun refrescarUltimoTema() {
        val ultimoTema = HistorialTemas.leer(this).firstOrNull()
        if (ultimoTema != null) mostrarTemaReconocido(ultimoTema) else limpiarTemaReconocido()
    }

    private fun refrescarAjustesDesdePreferencias() {
        aplicandoAjustesRemotos = true
        try {
            setGainUi(prefs.getInt(RadioService.KEY_GAIN_DB, RadioService.DEFAULT_GAIN_DB))
            val eqGuardado = prefs.getInt(RadioService.KEY_EQ, RadioService.EQ_NATURAL)
            val identificadorEq =
                eqChips.entries.firstOrNull { it.value == eqGuardado }?.key ?: R.id.eqNatural
            if (eqGroup.checkedChipId != identificadorEq) eqGroup.check(identificadorEq)
        } finally {
            aplicandoAjustesRemotos = false
        }
        sendFx()
    }

    private fun mostrarTemaReconocido(tema: TemaReconocido) {
        temaActual = tema
        val texto = findViewById<TextView>(R.id.temaReconocido)
        texto.text = "${tema.artista} - ${tema.titulo}" +
            if (tema.veces > 1) "  \u00d7${tema.veces}" else ""
        texto.setTextColor(Color.parseColor("#F4F1E8"))
        val caratula = findViewById<ImageView>(R.id.caratulaTema)
        caratula.visibility = View.VISIBLE
        CargadorCaratulas.mostrar(this, caratula, tema.caratula)
        val info = findViewById<TextView>(R.id.infoTema)
        val textoInfo = tema.infoBreve() +
            if (tema.letra.isNotBlank()) (if (tema.infoBreve().isBlank()) "" else "  ·  ") + "Ver letra" else ""
        info.text = textoInfo
        info.visibility = if (textoInfo.isBlank()) View.GONE else View.VISIBLE
        findViewById<View>(R.id.enlacesTema).visibility = View.VISIBLE
    }

    private fun limpiarTemaReconocido() {
        temaActual = null
        val texto = findViewById<TextView>(R.id.temaReconocido)
        texto.text = "Identifica la canción que está sonando"
        texto.setTextColor(Color.parseColor("#8C8B84"))
        findViewById<ImageView>(R.id.caratulaTema).visibility = View.GONE
        findViewById<View>(R.id.infoTema).visibility = View.GONE
        findViewById<View>(R.id.enlacesTema).visibility = View.GONE
    }

    private fun mostrarDetalleTema(tema: TemaReconocido) {
        val lineas = mutableListOf<String>()
        if (tema.genero.isNotBlank()) lineas.add("Género: ${tema.genero}")
        if (tema.album.isNotBlank()) lineas.add("Álbum: ${tema.album}")
        if (tema.lanzamiento.isNotBlank()) lineas.add("Lanzamiento: ${tema.lanzamiento}")
        if (tema.sello.isNotBlank()) lineas.add("Sello: ${tema.sello}")
        if (tema.letra.isNotBlank()) {
            if (lineas.isNotEmpty()) lineas.add("")
            lineas.add(tema.letra)
        }
        if (lineas.isEmpty()) return
        val densidad = resources.displayMetrics.density
        fun dp(valor: Int): Int = (valor * densidad).toInt()
        val contenido = TextView(this).apply {
            text = lineas.joinToString("\n")
            textSize = 15f
            setTextColor(Color.parseColor("#F4F1E8"))
            setPadding(dp(22), dp(8), dp(22), dp(8))
        }
        val desplazamiento = android.widget.ScrollView(this).apply { addView(contenido) }
        androidx.appcompat.app.AlertDialog.Builder(this)
            .setTitle(listOf(tema.artista, tema.titulo).filter { it.isNotBlank() }.joinToString(" - "))
            .setView(desplazamiento)
            .setPositiveButton("Cerrar", null)
            .show()
    }

    private fun limpiarRestosCompartir() {
        Thread {
            try {
                File(filesDir, "clips").deleteRecursively()
                File(cacheDir, "clips-compartir").deleteRecursively()
                File(cacheDir, "tarjetas").deleteRecursively()
            } catch (_: Exception) {
            }
        }.start()
    }

    private fun mostrarVersion() {
        try {
            val version = packageManager.getPackageInfo(packageName, 0).versionName
            findViewById<TextView>(R.id.versionApp).text = "KEBRAO $version"
        } catch (_: Exception) {
        }
    }

    private fun reconocerTema() {
        if (reconociendo) return
        reconociendo = true
        val texto = findViewById<TextView>(R.id.temaReconocido)
        texto.text = "Escuchando la canción…"
        texto.setTextColor(Color.parseColor("#F4F1E8"))
        findViewById<View>(R.id.enlacesTema).visibility = View.GONE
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
                        val argumentos = Bundle().apply {
                            putString(RadioService.KEY_ARTISTA, guardado.artista)
                            putString(RadioService.KEY_TITULO, guardado.titulo)
                            putString(RadioService.KEY_CARATULA, guardado.caratula)
                        }
                        controller?.sendCustomCommand(
                            SessionCommand(RadioService.CMD_TEMA_RECONOCIDO, Bundle.EMPTY), argumentos
                        )
                        Cuenta.sincronizarEnSegundoPlano(this)
                    }
                    EstadoReconocimiento.NO_RECONOCIDO -> {
                        texto.text = "No se ha podido identificar la canción. Inténtalo de nuevo en unos segundos."
                        temaActual?.let { findViewById<View>(R.id.enlacesTema).visibility = View.VISIBLE }
                    }
                    EstadoReconocimiento.ERROR -> {
                        texto.text = "No se ha podido identificar. Comprueba tu conexión e inténtalo de nuevo."
                        temaActual?.let { findViewById<View>(R.id.enlacesTema).visibility = View.VISIBLE }
                    }
                    EstadoReconocimiento.LIMITE_TEMPORAL -> {
                        texto.text = "El identificador ha alcanzado su límite temporal. Espera unos minutos e inténtalo de nuevo."
                        temaActual?.let { findViewById<View>(R.id.enlacesTema).visibility = View.VISIBLE }
                    }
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
            var clavePublica = claveSoundCloud?.takeIf {
                System.currentTimeMillis() - claveSoundCloudEn < 6 * 60 * 60 * 1000L
            }
            if (clavePublica == null) {
                val portada = descargarTexto("https://soundcloud.com/")
                val guiones = Regex("https://a-v2\\.sndcdn\\.com/assets/[^\"]+\\.js")
                    .findAll(portada).map { it.value }.toList()
                for (guion in guiones) {
                    val contenido = try { descargarTexto(guion) } catch (_: Exception) { continue }
                    clavePublica = Regex("""client_id:"([A-Za-z0-9]{20,})""").find(contenido)?.groupValues?.get(1)
                        ?: Regex("client_id=([A-Za-z0-9]{20,})").find(contenido)?.groupValues?.get(1)
                    if (clavePublica != null) break
                }
                if (clavePublica != null) {
                    claveSoundCloud = clavePublica
                    claveSoundCloudEn = System.currentTimeMillis()
                }
            }
            if (clavePublica == null) return Pair(null, "No se ha podido buscar en SoundCloud")
            val consulta = Uri.encode("${tema.artista} ${tema.titulo}")
            val respuesta = descargarTexto(
                "https://api-v2.soundcloud.com/search/tracks?q=$consulta&client_id=$clavePublica&limit=1"
            )
            val enlace = Regex("""["]permalink_url["]\s*:\s*["](https:\\/\\/soundcloud\.com\/[^"]+)["]""")
                .find(respuesta)?.groupValues?.get(1)?.replace("\\/", "/")
                ?: Regex("""["]permalink_url["]\s*:\s*["](https://soundcloud\.com/[^"]+)["]""")
                    .find(respuesta)?.groupValues?.get(1)
            if (enlace != null) Pair(Uri.parse(enlace), null)
            else {
                claveSoundCloud = null
                Pair(null, "Canción no encontrada en SoundCloud")
            }
        } catch (_: Exception) {
            Pair(null, "No se ha podido buscar en SoundCloud")
        }
    }

    private fun enlaceBusqueda(tema: TemaReconocido, base: String): String =
        base + Uri.encode("${tema.artista} ${tema.titulo}")

    private fun abrirBusqueda(tema: TemaReconocido, base: String) {
        val direccion = Uri.parse(enlaceBusqueda(tema, base))
        when {
            base.contains("soundcloud.com") -> {
                android.widget.Toast.makeText(this, "Buscando en SoundCloud…", android.widget.Toast.LENGTH_SHORT).show()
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

    private fun fondoRedondeado(colorFondo: String, radioDp: Int, colorBorde: String? = null): android.graphics.drawable.GradientDrawable {
        val densidad = resources.displayMetrics.density
        return android.graphics.drawable.GradientDrawable().apply {
            shape = android.graphics.drawable.GradientDrawable.RECTANGLE
            cornerRadius = radioDp * densidad
            setColor(Color.parseColor(colorFondo))
            if (colorBorde != null) setStroke((1 * densidad).toInt().coerceAtLeast(1), Color.parseColor(colorBorde))
        }
    }

    private fun mostrarHistorial() {
        val densidad = resources.displayMetrics.density
        fun dp(valor: Int): Int = (valor * densidad).toInt()
        val colorTexto = Color.parseColor("#F4F1E8")
        val colorApagado = Color.parseColor("#9A998F")
        val colorAcento = Color.parseColor("#C8FF2E")
        val colorFondo = Color.parseColor("#070707")
        val colorSuperficie = Color.parseColor("#161616")
        val colorBorde = Color.parseColor("#2B2B2B")
        var textoBusqueda = ""
        var vistaMeGusta = false
        var actualizarCabecera: () -> Unit = {}

        fun estadosColor(activo: Int, inactivo: Int) = android.content.res.ColorStateList(
            arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),
            intArrayOf(activo, inactivo)
        )

        fun botonSegmentado(etiqueta: String): MaterialButton = MaterialButton(
            this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
        ).apply {
            text = etiqueta
            isCheckable = true
            isSingleLine = true
            minWidth = 0
            minimumWidth = 0
            minHeight = dp(40)
            minimumHeight = dp(40)
            insetTop = 0
            insetBottom = 0
            setPadding(dp(2), 0, dp(2), 0)
            textSize = 13f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            backgroundTintList = estadosColor(colorAcento, Color.TRANSPARENT)
            setTextColor(estadosColor(colorFondo, colorApagado))
            strokeColor = estadosColor(colorAcento, colorBorde)
            strokeWidth = dp(1).coerceAtLeast(1)
            cornerRadius = dp(12)
            layoutParams = android.widget.LinearLayout.LayoutParams(0, dp(40), 1f)
        }

        fun grupoSegmentado() = com.google.android.material.button.MaterialButtonToggleGroup(this).apply {
            isSingleSelection = true
            isSelectionRequired = true
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        fun botonContorno(etiqueta: String, colorTextoBoton: Int, colorBordeBoton: String, alto: Int): MaterialButton =
            MaterialButton(this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle).apply {
                text = etiqueta
                isSingleLine = true
                minWidth = 0
                minimumWidth = 0
                minHeight = dp(alto)
                minimumHeight = dp(alto)
                insetTop = 0
                insetBottom = 0
                setPadding(dp(6), 0, dp(6), 0)
                textSize = 13f
                setTypeface(typeface, android.graphics.Typeface.BOLD)
                setTextColor(colorTextoBoton)
                backgroundTintList = android.content.res.ColorStateList.valueOf(Color.TRANSPARENT)
                strokeColor = android.content.res.ColorStateList.valueOf(Color.parseColor(colorBordeBoton))
                strokeWidth = dp(1).coerceAtLeast(1)
                cornerRadius = dp(12)
            }

        fun tarjeta(radio: Int, colorFondoTarjeta: Int): com.google.android.material.card.MaterialCardView =
            com.google.android.material.card.MaterialCardView(this).apply {
                radius = dp(radio).toFloat()
                cardElevation = 0f
                setCardBackgroundColor(colorFondoTarjeta)
                strokeColor = colorBorde
                strokeWidth = dp(1).coerceAtLeast(1)
            }

        val lista = android.widget.ListView(this).apply {
            divider = null
            dividerHeight = 0
            selector = android.graphics.drawable.ColorDrawable(Color.TRANSPARENT)
            isVerticalScrollBarEnabled = false
            clipToPadding = false
            setPadding(0, dp(4), 0, dp(4))
        }
        val adaptador = object : android.widget.BaseAdapter() {
            private var temas: List<TemaReconocido> = emptyList()
            private var totalHistorial = 0
            private var totalMeGusta = 0
            private var totalReproducciones = 0

            fun refrescar() {
                val todos = HistorialTemas.leer(this@MainActivity)
                totalHistorial = todos.count { !it.favorito }
                totalMeGusta = todos.count { it.favorito }
                totalReproducciones = todos.filter { it.favorito == vistaMeGusta }.sumOf { it.veces }
                val filtrados = todos.filter { tema ->
                    tema.favorito == vistaMeGusta &&
                        (textoBusqueda.isEmpty() ||
                            "${tema.artista} ${tema.titulo}".contains(textoBusqueda, ignoreCase = true))
                }
                temas = filtrados.sortedByDescending { it.momento }
                notifyDataSetChanged()
                actualizarCabecera()
            }

            fun visibles(): List<TemaReconocido> = temas
            fun totales(): Triple<Int, Int, Int> = Triple(totalHistorial, totalMeGusta, totalReproducciones)
            override fun getCount(): Int = temas.size
            override fun getItem(posicion: Int): TemaReconocido = temas[posicion]
            override fun getItemId(posicion: Int): Long = posicion.toLong()

            override fun getView(posicion: Int, vistaReciclada: View?, padre: android.view.ViewGroup?): View {
                val tema = temas[posicion]
                fun copiar() {
                    val portapapeles = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                    portapapeles.setPrimaryClip(
                        android.content.ClipData.newPlainText("canción", "${tema.artista} - ${tema.titulo}")
                    )
                    android.widget.Toast.makeText(this@MainActivity, "Canción copiada", android.widget.Toast.LENGTH_SHORT).show()
                }
                val textoTitulo = TextView(this@MainActivity).apply {
                    text = tema.titulo.ifEmpty { tema.artista }
                    textSize = 16f
                    setTextColor(colorTexto)
                    setTypeface(typeface, android.graphics.Typeface.BOLD)
                    maxLines = 2
                    ellipsize = android.text.TextUtils.TruncateAt.END
                }
                val textoArtista = TextView(this@MainActivity).apply {
                    text = tema.artista
                    textSize = 14f
                    setTextColor(colorApagado)
                    maxLines = 1
                    ellipsize = android.text.TextUtils.TruncateAt.END
                }
                val textoMeta = TextView(this@MainActivity).apply {
                    text = formatearMomento(tema.momento) +
                        if (tema.veces > 1) "  ·  \u00d7${tema.veces} reproducciones" else ""
                    textSize = 12f
                    setTextColor(colorApagado)
                    maxLines = 1
                }
                val columnaTexto = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.VERTICAL
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                    )
                    addView(textoTitulo)
                    if (tema.titulo.isNotEmpty()) addView(textoArtista)
                    if (tema.infoBreve().isNotBlank()) {
                        addView(TextView(this@MainActivity).apply {
                            text = tema.infoBreve() +
                                if (tema.letra.isNotBlank()) "  ·  Letra disponible" else ""
                            textSize = 12f
                            setTextColor(colorAcento)
                            maxLines = 1
                            ellipsize = android.text.TextUtils.TruncateAt.END
                            setOnClickListener { mostrarDetalleTema(tema) }
                        })
                    }
                    addView(textoMeta)
                    setOnClickListener { copiar() }
                }
                fun botonIcono(simbolo: String, tamano: Float, color: Int, descripcion: String, accion: () -> Unit): TextView =
                    TextView(this@MainActivity).apply {
                        text = simbolo
                        textSize = tamano
                        gravity = android.view.Gravity.CENTER
                        setTextColor(color)
                        contentDescription = descripcion
                        layoutParams = android.widget.LinearLayout.LayoutParams(dp(44), dp(44))
                        setOnClickListener { accion() }
                    }
                val botonMeGusta = botonIcono(
                    if (tema.favorito) "\u2665" else "\u2661", 23f,
                    if (tema.favorito) Color.parseColor("#E0245E") else colorApagado,
                    if (tema.favorito) "Eliminar de Me gusta" else "Añadir a Me gusta"
                ) {
                    HistorialTemas.alternarFavoritoTema(this@MainActivity, tema)
                    Cuenta.sincronizarEnSegundoPlano(this@MainActivity)
                    refrescar()
                    android.widget.Toast.makeText(
                        this@MainActivity,
                        if (tema.favorito) "Eliminada de Me gusta" else "Añadida a Me gusta",
                        android.widget.Toast.LENGTH_SHORT
                    ).show()
                }
                val botonBorrar = botonIcono("\u2715", 16f, colorApagado, "Eliminar canción") {
                    HistorialTemas.borrarTema(this@MainActivity, tema)
                    Cuenta.sincronizarEnSegundoPlano(this@MainActivity)
                    refrescar()
                    android.widget.Toast.makeText(this@MainActivity, "Canción eliminada", android.widget.Toast.LENGTH_SHORT).show()
                }
                val filaSuperior = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    addView(columnaTexto)
                    addView(botonMeGusta)
                    addView(botonBorrar)
                }
                fun enlace(etiqueta: String, base: String, ultimo: Boolean): MaterialButton =
                    botonContorno(etiqueta, colorAcento, "#33450F", 48).apply {
                        textSize = 12f
                        backgroundTintList = android.content.res.ColorStateList.valueOf(Color.parseColor("#101408"))
                        layoutParams = android.widget.LinearLayout.LayoutParams(0, dp(48), 1f)
                            .apply { if (!ultimo) marginEnd = dp(8) }
                        setOnClickListener { abrirBusqueda(tema, base) }
                    }
                val filaEnlaces = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                        android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { topMargin = dp(8) }
                    addView(enlace("YouTube Music", baseBusquedaYoutubeMusic, false))
                    addView(enlace("SoundCloud", baseBusquedaSoundCloud, true))
                }
                val contenidoFila = android.widget.LinearLayout(this@MainActivity).apply {
                    orientation = android.widget.LinearLayout.VERTICAL
                    setPadding(dp(14), dp(10), dp(6), dp(10))
                    addView(filaSuperior)
                    addView(filaEnlaces)
                }
                val tarjetaFila = tarjeta(16, colorSuperficie).apply {
                    layoutParams = android.widget.FrameLayout.LayoutParams(
                        android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                        android.widget.FrameLayout.LayoutParams.WRAP_CONTENT
                    )
                    addView(contenidoFila)
                }
                return android.widget.FrameLayout(this@MainActivity).apply {
                    setPadding(0, 0, 0, dp(10))
                    addView(tarjetaFila)
                }
            }
        }
        lista.adapter = adaptador

        val tituloHistorial = TextView(this).apply {
            text = "Biblioteca"
            textSize = 22f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(colorTexto)
        }
        val estadisticas = TextView(this).apply {
            textSize = 13f
            setTextColor(colorApagado)
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(2) }
        }
        val botonEstadisticas = botonContorno("Estadísticas", colorAcento, "#33450F", 40).apply {
            textSize = 12f
            setOnClickListener { mostrarEstadisticas() }
        }
        val filaTitulo = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            tituloHistorial.layoutParams = android.widget.LinearLayout.LayoutParams(
                0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
            )
            addView(tituloHistorial)
            addView(botonEstadisticas)
        }
        val cabecera = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            addView(filaTitulo)
            addView(estadisticas)
        }

        val buscador = android.widget.EditText(this).apply {
            hint = "Buscar canciones"
            setHintTextColor(colorApagado)
            setTextColor(colorTexto)
            textSize = 15f
            setSingleLine(true)
            background = fondoRedondeado("#181818", 28, "#2B2B2B")
            setPadding(dp(18), dp(12), dp(18), dp(12))
            layoutParams = android.widget.LinearLayout.LayoutParams(
                0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
            ).apply { marginEnd = dp(8) }
            addTextChangedListener(object : android.text.TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {
                    textoBusqueda = s?.toString()?.trim() ?: ""
                    adaptador.refrescar()
                }
                override fun afterTextChanged(s: android.text.Editable?) {}
            })
        }

        val grupoVistas = grupoSegmentado().apply {
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(12) }
        }
        val botonVistaHistorial = botonSegmentado("Historial").apply { id = View.generateViewId() }
        val botonVistaMeGusta = botonSegmentado("Me gusta").apply { id = View.generateViewId() }
        grupoVistas.addView(botonVistaHistorial)
        grupoVistas.addView(botonVistaMeGusta)
        grupoVistas.check(botonVistaHistorial.id)
        grupoVistas.addOnButtonCheckedListener { _, idMarcado, marcado ->
            if (marcado) {
                vistaMeGusta = idMarcado == botonVistaMeGusta.id
                adaptador.refrescar()
            }
        }
        val botonExportar = botonContorno("Exportar lista", colorAcento, "#33450F", 44).apply {
            setOnClickListener {
                val visibles = adaptador.visibles()
                if (visibles.isEmpty()) {
                    android.widget.Toast.makeText(this@MainActivity, "No hay canciones para exportar", android.widget.Toast.LENGTH_SHORT).show()
                } else {
                    val nombreLista = if (vistaMeGusta) "Me gusta" else "Historial"
                    val texto = buildString {
                        appendLine("$nombreLista · KEBRAO")
                        visibles.forEach { tema ->
                            val contador = if (tema.veces > 1) "  \u00d7${tema.veces}" else ""
                            appendLine("${formatearMomento(tema.momento)}  ${tema.artista} - ${tema.titulo}$contador")
                        }
                    }
                    val enviar = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, "$nombreLista · KEBRAO")
                        putExtra(Intent.EXTRA_TEXT, texto)
                    }
                    startActivity(Intent.createChooser(enviar, "Exportar lista"))
                }
            }
        }
        val filaBuscador = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10) }
            addView(buscador)
            addView(botonExportar)
        }

        val vacio = TextView(this).apply {
            textSize = 15f
            setTextColor(colorApagado)
            gravity = android.view.Gravity.CENTER
            setPadding(dp(28), dp(32), dp(28), dp(32))
            visibility = View.GONE
        }
        val zonaLista = android.widget.FrameLayout(this).apply {
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            ).apply { topMargin = dp(4) }
            addView(lista)
            addView(vacio)
        }

        val etiquetaAutomatico = TextView(this).apply {
            text = "Identificación automática"
            textSize = 15f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(colorTexto)
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
            layoutParams = android.widget.LinearLayout.LayoutParams(
                0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
            )
        }
        val interruptorAutomatico = com.google.android.material.materialswitch.MaterialSwitch(this).apply {
            isChecked = prefs.getBoolean(RadioService.PREF_AUTOMATICO, false)
            setOnCheckedChangeListener { _, marcado ->
                prefs.edit().putBoolean(RadioService.PREF_AUTOMATICO, marcado).apply()
                Cuenta.observarAjustes(this@MainActivity)
                Cuenta.sincronizarEnSegundoPlano(this@MainActivity)
                actualizarContadorAutomatico()
                android.widget.Toast.makeText(
                    this@MainActivity,
                    if (marcado) "Identificación automática activada"
                    else "Identificación automática desactivada",
                    android.widget.Toast.LENGTH_LONG
                ).show()
            }
        }
        val filaAutomatico = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            addView(etiquetaAutomatico)
            addView(interruptorAutomatico)
        }
        val etiquetaIntervalo = TextView(this).apply {
            text = "Identificar cada"
            textSize = 13f
            setTextColor(colorApagado)
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4); bottomMargin = dp(6) }
        }
        val grupoIntervalo = grupoSegmentado()
        val intervaloGuardado = prefs.getInt(RadioService.PREF_INTERVALO, RadioService.INTERVALO_POR_DEFECTO_MIN)
        listOf(1, 2, 3, 5).forEach { minutos ->
            val boton = botonSegmentado("$minutos min").apply {
                id = View.generateViewId()
                tag = minutos
            }
            grupoIntervalo.addView(boton)
            if (minutos == intervaloGuardado) grupoIntervalo.check(boton.id)
        }
        if (grupoIntervalo.checkedButtonId == View.NO_ID) {
            grupoIntervalo.check(grupoIntervalo.getChildAt(2).id)
        }
        grupoIntervalo.addOnButtonCheckedListener { grupo, idMarcado, marcado ->
            if (marcado) {
                val minutos = grupo.findViewById<MaterialButton>(idMarcado)?.tag as? Int
                    ?: RadioService.INTERVALO_POR_DEFECTO_MIN
                if (minutos != prefs.getInt(RadioService.PREF_INTERVALO, RadioService.INTERVALO_POR_DEFECTO_MIN)) {
                    prefs.edit().putInt(RadioService.PREF_INTERVALO, minutos).apply()
                    Cuenta.observarAjustes(this@MainActivity)
                    Cuenta.sincronizarEnSegundoPlano(this@MainActivity)
                    actualizarContadorAutomatico()
                    android.widget.Toast.makeText(
                        this@MainActivity,
                        "Identificación automática cada $minutos min",
                        android.widget.Toast.LENGTH_SHORT
                    ).show()
                }
            }
        }
        val contenidoAutomatico = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(dp(16), dp(10), dp(16), dp(12))
            addView(filaAutomatico)
            addView(etiquetaIntervalo)
            addView(grupoIntervalo)
        }
        val tarjetaAutomatico = tarjeta(16, colorSuperficie).apply {
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10) }
            addView(contenidoAutomatico)
        }

        val botonBorrarLista = botonContorno("Borrar historial", Color.parseColor("#FF5C8A"), "#4A1F2C", 44).apply {
            layoutParams = android.widget.LinearLayout.LayoutParams(0, dp(44), 1f)
                .apply { marginEnd = dp(10) }
            setOnClickListener {
                val (totalHistorial, totalMeGusta, _) = adaptador.totales()
                when {
                    vistaMeGusta && totalMeGusta == 0 -> android.widget.Toast.makeText(
                        this@MainActivity, "Me gusta está vacío", android.widget.Toast.LENGTH_SHORT
                    ).show()
                    vistaMeGusta -> androidx.appcompat.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("¿Borrar Me gusta?")
                        .setMessage("Se eliminarán las $totalMeGusta canciones de Me gusta. El historial no se modificará.")
                        .setPositiveButton("Borrar") { _, _ ->
                            HistorialTemas.vaciarFavoritos(this@MainActivity)
                            Cuenta.sincronizarEnSegundoPlano(this@MainActivity)
                            adaptador.refrescar()
                            android.widget.Toast.makeText(this@MainActivity, "Me gusta borrado", android.widget.Toast.LENGTH_SHORT).show()
                        }
                        .setNegativeButton("Cancelar", null)
                        .show()
                    totalHistorial == 0 -> android.widget.Toast.makeText(
                        this@MainActivity, "El historial está vacío", android.widget.Toast.LENGTH_SHORT
                    ).show()
                    else -> androidx.appcompat.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("¿Borrar el historial?")
                        .setMessage("Se eliminarán las $totalHistorial canciones del historial. Las canciones de Me gusta se conservarán.")
                        .setPositiveButton("Borrar") { _, _ ->
                            HistorialTemas.vaciarSinFavoritos(this@MainActivity)
                            Cuenta.sincronizarEnSegundoPlano(this@MainActivity)
                            adaptador.refrescar()
                            android.widget.Toast.makeText(this@MainActivity, "Historial borrado", android.widget.Toast.LENGTH_SHORT).show()
                        }
                        .setNegativeButton("Cancelar", null)
                        .show()
                }
            }
        }
        val botonCerrar = MaterialButton(this).apply {
            text = "Cerrar"
            isSingleLine = true
            minWidth = 0
            minimumWidth = 0
            minHeight = dp(44)
            minimumHeight = dp(44)
            insetTop = 0
            insetBottom = 0
            textSize = 13f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(colorFondo)
            backgroundTintList = android.content.res.ColorStateList.valueOf(colorAcento)
            cornerRadius = dp(12)
            layoutParams = android.widget.LinearLayout.LayoutParams(0, dp(44), 1f)
        }
        val filaPie = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(12) }
            addView(botonBorrarLista)
            addView(botonCerrar)
        }

        actualizarCabecera = {
            val (totalHistorial, totalMeGusta, reproducciones) = adaptador.totales()
            val totalVista = if (vistaMeGusta) totalMeGusta else totalHistorial
            val visibles = adaptador.count
            val nombreCanciones = if (totalVista == 1) "canción" else "canciones"
            val nombreReproducciones = if (reproducciones == 1) "reproducción" else "reproducciones"
            estadisticas.text = when {
                totalVista == 0 && vistaMeGusta -> "Sin canciones favoritas todavía"
                totalVista == 0 -> "Sin canciones todavía"
                visibles != totalVista -> "$visibles de $totalVista $nombreCanciones"
                else -> "$totalVista $nombreCanciones · $reproducciones $nombreReproducciones"
            }
            vacio.text = when {
                totalVista == 0 && vistaMeGusta -> "Todavía no tienes canciones en Me gusta. Toca el corazón de una canción del historial para guardarla aquí."
                totalVista == 0 -> "Todavía no hay canciones en el historial. Identifica la canción que está sonando para añadirla."
                else -> "No se han encontrado canciones con esa búsqueda."
            }
            botonBorrarLista.text = if (vistaMeGusta) "Borrar Me gusta" else "Borrar historial"
            vacio.visibility = if (visibles == 0) View.VISIBLE else View.GONE
            lista.visibility = if (visibles == 0) View.GONE else View.VISIBLE
        }

        val contenido = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(12))
            addView(cabecera)
            addView(grupoVistas)
            addView(filaBuscador)
            addView(zonaLista)
            addView(tarjetaAutomatico)
            addView(filaPie)
        }
        val contenedor = tarjeta(24, Color.parseColor("#0E0E0E")).apply {
            addView(contenido)
        }

        val dialogo = android.app.Dialog(this)
        dialogo.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialogo.setContentView(contenedor)
        dialogo.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Color.TRANSPARENT))
        val anchoPantalla = resources.displayMetrics.widthPixels
        val altoPantalla = resources.displayMetrics.heightPixels
        dialogo.window?.setLayout((anchoPantalla * 0.97).toInt(), (altoPantalla * 0.96).toInt())
        botonCerrar.setOnClickListener { dialogo.dismiss() }
        dialogo.setOnDismissListener {
            refrescarUltimoTema()
        }
        adaptador.refrescar()
        dialogo.show()
    }

    private fun mostrarEstadisticas() {
        val densidad = resources.displayMetrics.density
        fun dp(valor: Int): Int = (valor * densidad).toInt()
        val colorTexto = Color.parseColor("#F4F1E8")
        val colorApagado = Color.parseColor("#9A998F")
        val colorAcento = Color.parseColor("#C8FF2E")
        val colorFondo = Color.parseColor("#070707")
        val colorSuperficie = Color.parseColor("#161616")
        val colorBorde = Color.parseColor("#2B2B2B")
        val temas = HistorialTemas.leer(this)
        val datos = Estadisticas.leer(this)

        fun formatearDuracion(milisegundos: Long): String {
            val segundosTotales = milisegundos / 1000
            if (segundosTotales < 60) return "$segundosTotales s"
            val minutosTotales = segundosTotales / 60
            if (minutosTotales < 60) return "$minutosTotales min"
            val horas = minutosTotales / 60
            val minutos = minutosTotales % 60
            return if (minutos == 0L) "$horas h" else "$horas h $minutos min"
        }

        fun texto(valor: String, tamano: Float, color: Int, negrita: Boolean = false): TextView =
            TextView(this).apply {
                text = valor
                textSize = tamano
                setTextColor(color)
                if (negrita) setTypeface(typeface, android.graphics.Typeface.BOLD)
            }

        fun filaDato(etiqueta: String, valor: String): View =
            android.widget.LinearLayout(this).apply {
                orientation = android.widget.LinearLayout.HORIZONTAL
                gravity = android.view.Gravity.CENTER_VERTICAL
                setPadding(0, dp(5), 0, dp(5))
                addView(texto(etiqueta, 14f, colorApagado).apply {
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                    )
                })
                addView(texto(valor, 15f, colorTexto, true).apply {
                    gravity = android.view.Gravity.END
                    maxLines = 1
                })
            }

        fun seccion(titulo: String, contenido: View): View {
            val interior = android.widget.LinearLayout(this).apply {
                orientation = android.widget.LinearLayout.VERTICAL
                setPadding(dp(16), dp(14), dp(16), dp(12))
                addView(texto(titulo, 16f, colorTexto, true).apply {
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                        android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = dp(6) }
                })
                addView(contenido)
            }
            return com.google.android.material.card.MaterialCardView(this).apply {
                radius = dp(18).toFloat()
                cardElevation = 0f
                setCardBackgroundColor(colorSuperficie)
                strokeColor = colorBorde
                strokeWidth = dp(1).coerceAtLeast(1)
                layoutParams = android.widget.LinearLayout.LayoutParams(
                    android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                    android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(12) }
                addView(interior)
            }
        }

        fun columna(vararg vistas: View): View = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            vistas.forEach { addView(it) }
        }

        fun listaClasificacion(entradas: List<Pair<String, String>>, vacio: String): View {
            if (entradas.isEmpty()) return texto(vacio, 14f, colorApagado)
            val lista = android.widget.LinearLayout(this).apply {
                orientation = android.widget.LinearLayout.VERTICAL
            }
            entradas.forEachIndexed { indice, entrada ->
                lista.addView(android.widget.LinearLayout(this).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    setPadding(0, dp(5), 0, dp(5))
                    addView(texto("${indice + 1}", 14f, colorAcento, true).apply {
                        gravity = android.view.Gravity.CENTER
                        layoutParams = android.widget.LinearLayout.LayoutParams(dp(28), dp(28))
                    })
                    addView(texto(entrada.first, 14f, colorTexto).apply {
                        maxLines = 2
                        ellipsize = android.text.TextUtils.TruncateAt.END
                        layoutParams = android.widget.LinearLayout.LayoutParams(
                            0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                        )
                    })
                    addView(texto(entrada.second, 13f, colorApagado, true).apply {
                        gravity = android.view.Gravity.END
                        maxLines = 1
                        setPadding(dp(8), 0, 0, 0)
                    })
                })
            }
            return lista
        }

        val calendarioInicio = java.util.Calendar.getInstance().apply {
            timeInMillis = datos.inicio
            set(java.util.Calendar.HOUR_OF_DAY, 0)
            set(java.util.Calendar.MINUTE, 0)
            set(java.util.Calendar.SECOND, 0)
            set(java.util.Calendar.MILLISECOND, 0)
        }
        val calendarioHoy = java.util.Calendar.getInstance().apply {
            set(java.util.Calendar.HOUR_OF_DAY, 0)
            set(java.util.Calendar.MINUTE, 0)
            set(java.util.Calendar.SECOND, 0)
            set(java.util.Calendar.MILLISECOND, 0)
        }
        val diasContando = (((calendarioHoy.timeInMillis - calendarioInicio.timeInMillis) / 86_400_000L) + 1)
            .coerceAtLeast(1)
        val fechaInicio = java.text.SimpleDateFormat("dd/MM/yyyy", java.util.Locale("es", "ES"))
            .format(java.util.Date(datos.inicio))
        val resumen = if (datos.escuchaTotalMs == 0L) {
            columna(
                texto(
                    "El tiempo de escucha empieza a contarse desde la 1.25 ($fechaInicio). Reproduce la radio y vuelve aquí para verlo.",
                    14f, colorApagado
                )
            )
        } else {
            columna(
                filaDato("Tiempo total", formatearDuracion(datos.escuchaTotalMs)),
                filaDato("Media por día", formatearDuracion(datos.escuchaTotalMs / diasContando)),
                filaDato("Contando desde", fechaInicio)
            )
        }

        val diasSemana = Estadisticas.ultimosDias(7)
        val identificadasSemana = diasSemana.sumOf { datos.identificacionesPorDia[it] ?: 0 }
        val meGustaSemana = diasSemana.sumOf { datos.meGustaPorDia[it] ?: 0 }
        val diasEscuchaSemana = diasSemana.count { (datos.escuchaPorDia[it] ?: 0L) > 0L }
        var racha = 0
        val calendarioRacha = java.util.Calendar.getInstance()
        if ((datos.escuchaPorDia[Estadisticas.claveDia(calendarioRacha.timeInMillis)] ?: 0L) == 0L) {
            calendarioRacha.add(java.util.Calendar.DAY_OF_YEAR, -1)
        }
        while ((datos.escuchaPorDia[Estadisticas.claveDia(calendarioRacha.timeInMillis)] ?: 0L) > 0L) {
            racha++
            calendarioRacha.add(java.util.Calendar.DAY_OF_YEAR, -1)
        }
        val semana = columna(
            filaDato("Identificadas", identificadasSemana.toString()),
            filaDato("Me gusta nuevos", meGustaSemana.toString()),
            filaDato("Días con escucha", "$diasEscuchaSemana de 7"),
            filaDato("Racha actual", if (racha == 1) "1 día" else "$racha días"),
            texto(
                "Últimos 7 días. Estos datos se cuentan desde la 1.25.",
                12f, colorApagado
            ).apply { setPadding(0, dp(6), 0, 0) }
        )

        val identificacion = if (datos.intentosIdentificacion == 0) {
            columna(
                texto(
                    "Todavía no hay intentos registrados. El acierto empieza a contarse desde la 1.25.",
                    14f, colorApagado
                )
            )
        } else {
            val porcentaje = (datos.identificacionesCorrectas.toLong()
                .coerceIn(0L, datos.intentosIdentificacion.toLong()) * 100L /
                datos.intentosIdentificacion).toInt()
            columna(
                filaDato("Acierto", "$porcentaje %"),
                filaDato("Identificadas", datos.identificacionesCorrectas.toString()),
                filaDato("Intentos", datos.intentosIdentificacion.toString())
            )
        }

        val artistas = temas.groupBy { it.artista.ifBlank { "Artista desconocido" } }
            .map { (artista, canciones) -> artista to canciones.sumOf { it.veces } }
            .sortedWith(compareByDescending<Pair<String, Int>> { it.second }.thenBy { it.first.lowercase() })
            .take(5)
            .map { it.first to "\u00d7${it.second}" }
        val canciones = temas.sortedWith(
            compareByDescending<TemaReconocido> { it.veces }.thenByDescending { it.momento }
        ).take(5).map {
            val nombre = if (it.titulo.isBlank()) it.artista else "${it.artista} - ${it.titulo}"
            nombre to "\u00d7${it.veces}"
        }

        val franjas = (0 until 8).map { indice ->
            val desde = indice * 3
            val total = (desde until desde + 3).sumOf { datos.escuchaPorHora[it] }
            String.format("%02d–%02d", desde, desde + 3) to total
        }
        val maximoFranja = franjas.maxOfOrNull { it.second } ?: 0L
        val grafica = if (maximoFranja == 0L) {
            columna(
                texto(
                    "Cuando escuches la radio, aquí verás en qué franjas del día suena más KEBRAO.",
                    14f, colorApagado
                )
            )
        } else {
            val filas = android.widget.LinearLayout(this).apply {
                orientation = android.widget.LinearLayout.VERTICAL
            }
            franjas.forEach { (etiqueta, total) ->
                val proporcion = if (maximoFranja > 0L) total.toFloat() / maximoFranja else 0f
                val pista = android.widget.FrameLayout(this).apply {
                    background = fondoRedondeado("#242424", 7)
                    layoutParams = android.widget.LinearLayout.LayoutParams(
                        0, dp(14), 1f
                    ).apply { marginStart = dp(8); marginEnd = dp(8) }
                    addView(View(this@MainActivity).apply {
                        background = fondoRedondeado("#C8FF2E", 7)
                        layoutParams = android.widget.FrameLayout.LayoutParams(
                            0, android.widget.FrameLayout.LayoutParams.MATCH_PARENT
                        )
                        post {
                            layoutParams = android.widget.FrameLayout.LayoutParams(
                                (width * proporcion).toInt().coerceAtLeast(if (total > 0L) dp(4) else 0),
                                android.widget.FrameLayout.LayoutParams.MATCH_PARENT
                            )
                        }
                    })
                }
                filas.addView(android.widget.LinearLayout(this).apply {
                    orientation = android.widget.LinearLayout.HORIZONTAL
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    setPadding(0, dp(4), 0, dp(4))
                    addView(texto(etiqueta, 12f, colorApagado).apply {
                        layoutParams = android.widget.LinearLayout.LayoutParams(dp(52), dp(20))
                    })
                    addView(pista)
                    addView(texto(formatearDuracion(total), 12f, colorTexto).apply {
                        gravity = android.view.Gravity.END
                        maxLines = 1
                        layoutParams = android.widget.LinearLayout.LayoutParams(dp(72), dp(20))
                    })
                })
            }
            filas
        }

        val botonCerrar = MaterialButton(this).apply {
            text = "Cerrar"
            isSingleLine = true
            minWidth = 0
            minimumWidth = 0
            minHeight = dp(44)
            minimumHeight = dp(44)
            insetTop = 0
            insetBottom = 0
            textSize = 13f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(colorFondo)
            backgroundTintList = android.content.res.ColorStateList.valueOf(colorAcento)
            cornerRadius = dp(12)
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT, dp(44)
            ).apply { topMargin = dp(16) }
        }
        val contenido = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
            addView(texto("Estadísticas", 22f, colorTexto, true))
            addView(texto("Tu escucha en KEBRAO, guardada solo en este móvil.", 13f, colorApagado).apply {
                setPadding(0, dp(2), 0, 0)
            })
            addView(seccion("Resumen de escucha", resumen))
            addView(seccion("Esta semana", semana))
            addView(seccion("Identificación de canciones", identificacion))
            addView(seccion("Artistas más oídos", listaClasificacion(
                artistas,
                "Identifica canciones para descubrir tus artistas más oídos."
            )))
            addView(seccion("Canciones más repetidas", listaClasificacion(
                canciones,
                "Identifica canciones para ver cuáles se repiten más."
            )))
            addView(seccion("Horas de escucha", grafica))
            addView(botonCerrar)
        }
        val desplazamiento = android.widget.ScrollView(this).apply {
            isFillViewport = true
            addView(contenido)
        }
        val contenedor = com.google.android.material.card.MaterialCardView(this).apply {
            radius = dp(24).toFloat()
            cardElevation = 0f
            setCardBackgroundColor(Color.parseColor("#0E0E0E"))
            strokeColor = colorBorde
            strokeWidth = dp(1).coerceAtLeast(1)
            addView(desplazamiento)
        }
        val dialogo = android.app.Dialog(this)
        dialogo.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialogo.setContentView(contenedor)
        dialogo.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Color.TRANSPARENT))
        dialogo.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.97).toInt(),
            (resources.displayMetrics.heightPixels * 0.96).toInt()
        )
        botonCerrar.setOnClickListener { dialogo.dismiss() }
        dialogo.show()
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
                        putExtra(Intent.EXTRA_TEXT, "KEBRAO · Breakbeat 24/7. Descarga la aplicación de la radio.")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(send, "Compartir KEBRAO"))
                }
            } catch (e: Exception) {
                runOnUiThread {
                    android.widget.Toast.makeText(this, "No se ha podido compartir la aplicación", android.widget.Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
    }

    private fun applyPreset(db: Int) {
        gainSlider.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK)
        setGainUi(db)
        sendFx()
        Cuenta.observarAjustes(this)
        Cuenta.sincronizarEnSegundoPlano(this)
    }

    private fun setGainUi(db: Int) {
        gainSlider.value = db.coerceIn(0, RadioService.MAX_GAIN_DB).toFloat()
        gainValue.text = "+${db} dB"
    }

    private fun sendFx() {
        val ganancia = gainSlider.value.toInt()
        val eq = eqChips[eqGroup.checkedChipId] ?: RadioService.EQ_NATURAL
        prefs.edit().putInt(RadioService.KEY_GAIN_DB, ganancia).putInt(RadioService.KEY_EQ, eq).apply()
        val args = Bundle().apply {
            putInt(RadioService.KEY_GAIN_DB, ganancia)
            putInt(RadioService.KEY_EQ, eq)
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
            sleepRemaining.text = String.format("Apagado en %d:%02d", m, s)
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
            else -> { label = "EN ESPERA"; dotColor = Color.parseColor("#8C8B84") }
        }
        status.text = label
        liveDot.background.mutate().setTint(dotColor)
        playButton.text = if (wants) "Detener" else "Reproducir"
        playButton.setIconResource(if (wants) R.drawable.ic_pause else R.drawable.ic_play)
        equalizerView.active = c.isPlaying

        val title = c.mediaMetadata.title?.toString().orEmpty()
        nowPlaying.text = if (title.isBlank() || title == "KEBRAO") "Breakbeat 24/7" else title
    }
}
