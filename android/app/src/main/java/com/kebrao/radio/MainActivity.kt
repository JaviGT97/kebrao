package com.kebrao.radio

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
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
import androidx.activity.OnBackPressedCallback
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
    private lateinit var avisoConexion: TextView
    private var cancelarOyenteConexion: (() -> Unit)? = null
    private var estabaSinConexion = false
    private var avisoSincronizadoHasta = 0L
    private lateinit var miniEstado: TextView
    private lateinit var miniTitulo: TextView
    private lateinit var miniPunto: View
    private lateinit var miniBoton: MaterialButton
    private var oyentesEnCurso = false
    private var ultimoQuiereMostrado: Boolean? = null
    private var ultimoTituloMini: String? = null
    private var actividadVisible = false
    private var seccionActual = "inicio"
    private var ventanaActual: View? = null
    private var generacionSeccion = 0
    private var generacionVentana = 0
    private var animadorMini: android.animation.ValueAnimator? = null
    private var ventanaDesdeCuenta = false
    private var ventanaDesdeBienvenida = false
    private var aplicandoAutomatico = false
    private var reproducirPendiente = false
    private var claveSoundCloud: String? = null
    private var claveSoundCloudEn = 0L
    private var aplicandoAjustesRemotos = false

    /** Momento en que se armó el temporizador; evita resetear el chip antes de que el servicio confirme. */
    private var sleepArmedAtMs = 0L

    private val prefs by lazy { getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE) }

    private val guardarAjustesRetrasado = Runnable {
        sendFx()
        Cuenta.observarAjustes(this)
        Cuenta.sincronizarEnSegundoPlano(this)
    }

    private val eqChips = mapOf(
        R.id.eqNatural to RadioService.EQ_NATURAL,
        R.id.eqClarity to RadioService.EQ_CLARITY,
        R.id.eqBass to RadioService.EQ_BASS,
        R.id.eqVoice to RadioService.EQ_VOICE
    )

    private val intervaloChips = mapOf(
        R.id.intervalo1 to 1,
        R.id.intervalo2 to 2,
        R.id.intervalo3 to 3,
        R.id.intervalo5 to 5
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

    private val tick = object : Runnable {
        override fun run() {
            updateSleepText()
            actualizarContadorAutomatico()
            refrescarAvisoConexion()
            val apagadoArmado = prefs.getLong(RadioService.PREF_SLEEP_END, 0L) >
                System.currentTimeMillis()
            val cuentaAtras = seccionActual == "identificar" &&
                prefs.getBoolean(RadioService.PREF_AUTOMATICO, false) &&
                controller?.isPlaying == true
            ui.postDelayed(this, if (apagadoArmado || cuentaAtras) 1000L else 5000L)
        }
    }

    private val observadorVolumen = object : android.database.ContentObserver(ui) {
        override fun onChange(selfChange: Boolean) {
            syncVolume()
        }
    }

    private fun actualizarContadorAutomatico() {
        if (seccionActual != "identificar") return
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
        Conexion.iniciar(this)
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
        avisoConexion = findViewById(R.id.avisoConexionInicio)
        miniEstado = findViewById(R.id.miniEstado)
        miniTitulo = findViewById(R.id.miniTitulo)
        miniPunto = findViewById(R.id.miniPunto)
        miniBoton = findViewById(R.id.miniBoton)
        recortarEsquinas(findViewById(R.id.caratulaTema), 12)
        recortarEsquinas(findViewById(R.id.cancionCaratula), 20)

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
                sendFx(guardar = false)
                ui.removeCallbacks(guardarAjustesRetrasado)
                ui.postDelayed(guardarAjustesRetrasado, 800L)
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
            alternarReproduccion()
        }
        findViewById<MaterialButton>(R.id.miniBoton).setOnClickListener {
            it.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP)
            alternarReproduccion()
        }
        findViewById<View>(R.id.miniReproductor).setOnClickListener {
            mostrarCancion(temaActual ?: HistorialTemas.leer(this).firstOrNull())
        }
        nowPlaying.setOnClickListener {
            mostrarCancion(temaActual ?: HistorialTemas.leer(this).firstOrNull())
        }
        findViewById<View>(R.id.volverCancion).setOnClickListener { cerrarVentana() }
        findViewById<MaterialButton>(R.id.cancionMeGusta).setOnClickListener {
            val tema = temaVentana ?: return@setOnClickListener
            HistorialTemas.alternarFavoritoTema(this, tema)
            Cuenta.sincronizarEnSegundoPlano(this)
            val actualizado = HistorialTemas.leer(this).firstOrNull {
                it.artista == tema.artista && it.titulo == tema.titulo
            }
            if (actualizado != null) {
                rellenarVentanaCancion(actualizado)
                android.widget.Toast.makeText(
                    this,
                    if (actualizado.favorito) "Añadida a Me gusta" else "Eliminada de Me gusta",
                    android.widget.Toast.LENGTH_SHORT
                ).show()
            }
            refrescarTarjetasInicio()
        }
        findViewById<MaterialButton>(R.id.cancionYoutube).setOnClickListener {
            temaVentana?.let { abrirBusqueda(it, baseBusquedaYoutubeMusic) }
        }
        findViewById<MaterialButton>(R.id.cancionSoundcloud).setOnClickListener {
            temaVentana?.let { abrirBusqueda(it, baseBusquedaSoundCloud) }
        }
        findViewById<MaterialButton>(R.id.cancionLetra).setOnClickListener {
            temaVentana?.let { mostrarDetalleTema(it) }
        }
        findViewById<MaterialButton>(R.id.cancionIdentificar).setOnClickListener {
            cerrarVentana()
            mostrarSeccion("identificar")
            reconocerTema()
        }

        findViewById<MaterialButton>(R.id.botonQueSuena).setOnClickListener { reconocerTema() }
        findViewById<View>(R.id.botonModoCoche).setOnClickListener {
            startActivity(Intent(this, ModoCocheActivity::class.java))
            Transiciones.aplicarFundido(this)
        }
        findViewById<View>(R.id.tarjetaRankingInicio).setOnClickListener {
            startActivity(Intent(this, RankingActivity::class.java))
            Transiciones.aplicarFundido(this)
        }
        findViewById<View>(R.id.botonVerFavoritos).setOnClickListener {
            mostrarSeccion("biblioteca", true)
        }
        findViewById<View>(R.id.botonVerRecientes).setOnClickListener {
            mostrarSeccion("biblioteca", false)
        }
        findViewById<View>(R.id.volverEcualizador).setOnClickListener { cerrarVentana() }
        findViewById<View>(R.id.volverAudio).setOnClickListener { cerrarVentana() }
        findViewById<View>(R.id.volverApagado).setOnClickListener { cerrarVentana() }
        prepararNavegacion()
        prepararIdentificacionAutomatica()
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
        refrescarTarjetasInicio()
        actualizarResumenes()
        actualizarContadorAutomatico()
        Cuenta.sincronizarEnSegundoPlano(this) { exito ->
            if (exito) {
                ui.post {
                    if (!isFinishing && !isDestroyed) {
                        refrescarUltimoTema()
                        refrescarAjustesDesdePreferencias()
                        actualizarContadorAutomatico()
                        refrescarTarjetasInicio()
                        sincronizarAutomaticoUi()
                        if (seccionActual == "biblioteca") mostrarHistorial()
                    }
                }
            }
        }

        procesarAtajo(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        procesarAtajo(intent)
    }

    private fun procesarAtajo(intent: Intent?) {
        val artistaAviso = intent?.getStringExtra(AvisosFavorito.EXTRA_ARTISTA)
        val tituloAviso = intent?.getStringExtra(AvisosFavorito.EXTRA_TITULO)
        if (artistaAviso != null || tituloAviso != null) {
            intent.removeExtra(AvisosFavorito.EXTRA_ARTISTA)
            intent.removeExtra(AvisosFavorito.EXTRA_TITULO)
            val clave = HistorialTemas.claveNormalizada(
                artistaAviso ?: "",
                tituloAviso ?: ""
            )
            val tema = HistorialTemas.leer(this).firstOrNull {
                HistorialTemas.claveNormalizada(it.artista, it.titulo) == clave
            }
            ui.post {
                if (tema != null) {
                    mostrarCancion(tema)
                } else {
                    mostrarSeccion("biblioteca", true)
                }
            }
        }
        when (intent?.getStringExtra("accion_atajo")) {
            "reproducir" -> {
                pedirPermisoNotificacionesSiProcede()
                val c = controller
                if (c != null) {
                    c.prepare()
                    c.play()
                } else {
                    reproducirPendiente = true
                }
            }
            "biblioteca" -> ui.post { mostrarSeccion("biblioteca") }
        }
        intent?.removeExtra("accion_atajo")
        when (intent?.getStringExtra("seccion")) {
            "inicio" -> ui.post { mostrarSeccion("inicio") }
            "biblioteca" -> ui.post { mostrarSeccion("biblioteca") }
            "identificar" -> ui.post { mostrarSeccion("identificar") }
        }
        intent?.removeExtra("seccion")
        val nombreVentana = intent?.getStringExtra("ventana")
        if (nombreVentana != null) {
            ventanaDesdeCuenta = true
            ventanaDesdeBienvenida =
                intent.getBooleanExtra("ventana_desde_bienvenida", false)
        }
        when (nombreVentana) {
            "ecualizador" -> ui.post {
                mostrarSeccion("inicio")
                abrirVentana(findViewById(R.id.ventanaEcualizador))
            }
            "audio" -> ui.post {
                mostrarSeccion("inicio")
                abrirVentana(findViewById(R.id.ventanaAudio))
            }
            "apagado" -> ui.post {
                mostrarSeccion("inicio")
                abrirVentana(findViewById(R.id.ventanaApagado))
            }
            "estadisticas" -> ui.post {
                mostrarSeccion("inicio")
                mostrarEstadisticas()
            }
            else -> ventanaDesdeCuenta = false
        }
        intent?.removeExtra("ventana")
        intent?.removeExtra("ventana_desde_bienvenida")
    }

    private val sondeoOyentes = object : Runnable {
        override fun run() {
            if (!actividadVisible) return
            if (seccionActual == "inicio" && ventanaActual == null) cargarOyentes()
            ui.postDelayed(this, 60_000L)
        }
    }

    private fun refrescarAvisoConexion() {
        if (!::avisoConexion.isInitialized) return
        val estadoConexion = Conexion.estado(this)
        val pendientes = Cuenta.pendientes(this)
        val ahora = System.currentTimeMillis()
        if (estadoConexion == EstadoConexion.SIN_CONEXION) {
            estabaSinConexion = true
        } else if (estabaSinConexion && pendientes == 0) {
            estabaSinConexion = false
            avisoSincronizadoHasta = ahora + 8_000L
        }
        val texto = when {
            estadoConexion == EstadoConexion.SIN_CONEXION ->
                "Sin conexión. Tu biblioteca y tus estadísticas siguen " +
                    "disponibles en este móvil." +
                    if (pendientes > 0) {
                        " Hay $pendientes " +
                            if (pendientes == 1) {
                                "cambio esperando para sincronizarse."
                            } else {
                                "cambios esperando para sincronizarse."
                            }
                    } else {
                        ""
                    }
            estadoConexion == EstadoConexion.RECONECTANDO ->
                "Reconectando… La radio y la sincronización volverán solas " +
                    "en cuanto la conexión responda."
            pendientes > 0 ->
                "Sincronizando tus cambios con tu cuenta…"
            ahora < avisoSincronizadoHasta ->
                "Conexión recuperada. Todo sincronizado."
            else -> ""
        }
        avisoConexion.text = texto
        avisoConexion.setTextColor(
            Color.parseColor(
                if (texto.startsWith("Conexión recuperada")) "#C8FF2E" else "#FBBF24"
            )
        )
        avisoConexion.visibility = if (texto.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun cargarOyentes() {
        if (oyentesEnCurso || !Conexion.hayConexion(this)) return
        oyentesEnCurso = true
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
            ui.post {
                oyentesEnCurso = false
                if (texto.isNotEmpty() && oyentes.text.toString() != texto) oyentes.text = texto
            }
        }.start()
    }

    override fun onStart() {
        super.onStart()
        actividadVisible = true
        Conexion.iniciar(this)
        cancelarOyenteConexion = Conexion.registrarOyente {
            ui.post {
                refrescarAvisoConexion()
                refreshUi()
            }
        }
        refrescarAvisoConexion()
        contentResolver.registerContentObserver(
            android.provider.Settings.System.CONTENT_URI, true, observadorVolumen
        )
        syncVolume()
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
        refrescarTarjetasInicio()
        sincronizarAutomaticoUi()
        actualizarResumenes()
    }

    override fun onPause() {
        Cuenta.observarAjustes(this)
        super.onPause()
    }

    override fun onStop() {
        actividadVisible = false
        cancelarOyenteConexion?.invoke()
        cancelarOyenteConexion = null
        contentResolver.unregisterContentObserver(observadorVolumen)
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
    private var temaVentana: TemaReconocido? = null
    private var ultimaEtiquetaEstado = ""

    private fun refrescarUltimoTema() {
        val ultimoTema = HistorialTemas.leer(this).firstOrNull()
        if (ultimoTema != null) mostrarTemaReconocido(ultimoTema) else limpiarTemaReconocido()
        findViewById<View>(R.id.pistaCancion).visibility =
            if (ultimoTema == null) View.GONE else View.VISIBLE
        val textoUltimo = findViewById<TextView>(R.id.ultimoResultadoIdentificar)
        textoUltimo.text = if (ultimoTema == null) {
            "Todavía no has identificado ninguna canción."
        } else {
            "Último resultado: ${ultimoTema.artista} - ${ultimoTema.titulo} · " +
                formatearMomento(ultimoTema.momento)
        }
    }

    private fun alternarReproduccion() {
        val c = controller ?: return
        if (c.playWhenReady) {
            c.pause()
        } else {
            pedirPermisoNotificacionesSiProcede()
            c.prepare()
            c.play()
        }
    }

    private fun pedirPermisoNotificacionesSiProcede() {
        if (Build.VERSION.SDK_INT < 33) return
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        if (AvisosFavorito.permisoYaPedido(this)) return
        AvisosFavorito.marcarPermisoPedido(this)
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
    }

    private fun prepararNavegacion() {
        findViewById<View>(R.id.navInicio).setOnClickListener { mostrarSeccion("inicio") }
        findViewById<View>(R.id.navBiblioteca).setOnClickListener { mostrarSeccion("biblioteca") }
        findViewById<View>(R.id.navIdentificar).setOnClickListener { mostrarSeccion("identificar") }
        findViewById<View>(R.id.navCuenta).setOnClickListener {
            startActivity(Intent(this, CuentaActivity::class.java))
            Transiciones.aplicarFundido(this)
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    ventanaActual != null -> cerrarVentana()
                    seccionActual != "inicio" -> mostrarSeccion("inicio")
                    else -> {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        })
        pintarNavegacion()
    }

    private fun movimientoReducido(): Boolean = Transiciones.movimientoReducido(this)

    private fun recortarEsquinas(vista: View, radioDp: Int) {
        val radio = radioDp * resources.displayMetrics.density
        vista.outlineProvider = object : android.view.ViewOutlineProvider() {
            override fun getOutline(vista: View, contorno: android.graphics.Outline) {
                contorno.setRoundRect(0, 0, vista.width, vista.height, radio)
            }
        }
        vista.clipToOutline = true
    }

    private fun vistaSeccion(nombre: String): View = findViewById(
        when (nombre) {
            "biblioteca" -> R.id.seccionBiblioteca
            "identificar" -> R.id.seccionIdentificar
            else -> R.id.seccionInicio
        }
    )

    private fun fundidoEntrada(vista: View, desplazamientoDp: Int = 6, duracionMs: Long = 260L) {
        vista.animate().cancel()
        if (movimientoReducido()) {
            vista.alpha = 1f
            vista.translationY = 0f
            return
        }
        vista.alpha = 0f
        vista.translationY = desplazamientoDp * resources.displayMetrics.density
        vista.animate().alpha(1f).translationY(0f).setDuration(duracionMs)
            .setInterpolator(Transiciones.interpoladorSuave).start()
    }

    private fun animarMini(mostrar: Boolean) {
        val mini = findViewById<View>(R.id.miniReproductor)
        animadorMini?.cancel()
        animadorMini = null
        mini.animate().cancel()
        if (movimientoReducido()) {
            mini.alpha = 1f
            mini.translationY = 0f
            mini.layoutParams.height = android.view.ViewGroup.LayoutParams.WRAP_CONTENT
            mini.visibility = if (mostrar) View.VISIBLE else View.GONE
            mini.requestLayout()
            return
        }
        val alturaActual = if (mini.visibility == View.VISIBLE) mini.height else 0
        if (mostrar && mini.visibility == View.VISIBLE && alturaActual > 0 &&
            mini.layoutParams.height == android.view.ViewGroup.LayoutParams.WRAP_CONTENT
        ) {
            mini.alpha = 1f
            mini.translationY = 0f
            return
        }
        if (!mostrar && mini.visibility != View.VISIBLE) return
        mini.visibility = View.VISIBLE
        val anchoPadre = (mini.parent as? View)?.width ?: 0
        if (anchoPadre <= 0) {
            mini.alpha = 1f
            mini.layoutParams.height = android.view.ViewGroup.LayoutParams.WRAP_CONTENT
            if (!mostrar) mini.visibility = View.GONE
            mini.requestLayout()
            return
        }
        mini.measure(
            View.MeasureSpec.makeMeasureSpec(anchoPadre, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
        )
        val alturaObjetivo = if (mostrar) mini.measuredHeight else 0
        val alfaInicial = if (mostrar && alturaActual == 0) 0f else mini.alpha
        val alfaObjetivo = if (mostrar) 1f else 0f
        mini.alpha = alfaInicial
        mini.layoutParams.height = alturaActual
        mini.requestLayout()
        val animador = android.animation.ValueAnimator.ofInt(alturaActual, alturaObjetivo)
        animador.duration = 240L
        animador.interpolator = Transiciones.interpoladorSuave
        animador.addUpdateListener { valor ->
            val fraccion = valor.animatedFraction
            mini.layoutParams.height = valor.animatedValue as Int
            mini.alpha = alfaInicial + (alfaObjetivo - alfaInicial) * fraccion
            mini.requestLayout()
        }
        animador.addListener(object : android.animation.AnimatorListenerAdapter() {
            override fun onAnimationEnd(animacion: android.animation.Animator) {
                if (animadorMini !== animador) return
                animadorMini = null
                mini.alpha = 1f
                mini.translationY = 0f
                mini.layoutParams.height = android.view.ViewGroup.LayoutParams.WRAP_CONTENT
                mini.visibility = if (mostrar) View.VISIBLE else View.GONE
                mini.requestLayout()
            }
        })
        animadorMini = animador
        animador.start()
    }

    private fun mostrarSeccion(nombre: String, vistaMeGusta: Boolean = false) {
        val cambiada = seccionActual != nombre
        val vistaSaliente = if (cambiada) vistaSeccion(seccionActual) else null
        seccionActual = nombre
        when (nombre) {
            "inicio" -> {
                refrescarTarjetasInicio()
                actualizarResumenes()
            }
            "biblioteca" -> mostrarHistorial(vistaMeGusta)
            "identificar" -> {
                refrescarUltimoTema()
                sincronizarAutomaticoUi()
                actualizarContadorAutomatico()
            }
        }
        pintarNavegacion()
        val vistaDestino = vistaSeccion(nombre)
        if (!cambiada) {
            vistaDestino.visibility = View.VISIBLE
            return
        }
        val generacion = ++generacionSeccion
        for (seccion in listOf("inicio", "biblioteca", "identificar")) {
            val vista = vistaSeccion(seccion)
            vista.animate().cancel()
            if (vista !== vistaDestino && vista !== vistaSaliente) {
                vista.visibility = View.GONE
                vista.alpha = 1f
                vista.translationY = 0f
            }
        }
        vistaDestino.visibility = View.VISIBLE
        vistaDestino.bringToFront()
        if (movimientoReducido() || vistaSaliente == null) {
            vistaSaliente?.visibility = View.GONE
            vistaDestino.alpha = 1f
            vistaDestino.translationY = 0f
        } else {
            vistaSaliente.visibility = View.VISIBLE
            vistaSaliente.alpha = 1f
            vistaSaliente.translationY = 0f
            vistaSaliente.animate().alpha(0f).setDuration(200L)
                .setInterpolator(Transiciones.interpoladorSuave)
                .withEndAction {
                    if (generacion == generacionSeccion && vistaSaliente !== vistaSeccion(seccionActual)) {
                        vistaSaliente.visibility = View.GONE
                        vistaSaliente.alpha = 1f
                    }
                }.start()
            fundidoEntrada(vistaDestino)
        }
        animarMini(nombre != "inicio")
        vistaDestino.announceForAccessibility(
            when (nombre) {
                "biblioteca" -> "Biblioteca"
                "identificar" -> "Identificar"
                else -> "Inicio"
            }
        )
    }

    private fun pintarNavegacion() {
        val destinos = mapOf(
            R.id.navInicio to "inicio",
            R.id.navBiblioteca to "biblioteca",
            R.id.navIdentificar to "identificar",
            R.id.navCuenta to "cuenta"
        )
        val colorActivo = Color.parseColor("#C8FF2E")
        val colorInactivo = Color.parseColor("#ABA596")
        destinos.forEach { (identificador, nombre) ->
            val destino = findViewById<android.widget.LinearLayout>(identificador)
            val activo = nombre == seccionActual
            destino.background = if (activo) fondoRedondeado("#1C260A", 16) else null
            val indicador = findViewById<View>(
                when (nombre) {
                    "inicio" -> R.id.indicadorNavInicio
                    "biblioteca" -> R.id.indicadorNavBiblioteca
                    "identificar" -> R.id.indicadorNavIdentificar
                    else -> R.id.indicadorNavCuenta
                }
            )
            indicador.visibility = if (activo) View.VISIBLE else View.GONE
            destino.isSelected = activo
            destino.contentDescription = when (nombre) {
                "inicio" -> "Inicio"
                "biblioteca" -> "Biblioteca"
                "identificar" -> "Identificar"
                else -> "Cuenta"
            } + if (activo) ", sección actual" else ""
            for (indice in 0 until destino.childCount) {
                when (val hijo = destino.getChildAt(indice)) {
                    is TextView -> hijo.setTextColor(if (activo) colorActivo else colorInactivo)
                    is ImageView -> if (hijo.id != indicador.id) {
                        hijo.setColorFilter(if (activo) colorActivo else colorInactivo)
                    }
                }
            }
        }
    }

    private fun abrirVentana(ventana: View) {
        val ventanaAnterior = ventanaActual
        ventanaActual = ventana
        val generacion = ++generacionVentana
        ventana.animate().cancel()
        ventana.visibility = View.VISIBLE
        ventana.bringToFront()
        fundidoEntrada(ventana, 8)
        if (ventanaAnterior != null && ventanaAnterior !== ventana) {
            ventanaAnterior.animate().cancel()
            if (movimientoReducido()) {
                ventanaAnterior.visibility = View.GONE
                ventanaAnterior.alpha = 1f
                ventanaAnterior.translationY = 0f
            } else {
                ventanaAnterior.animate().alpha(0f).setDuration(180L)
                    .setInterpolator(Transiciones.interpoladorSuave)
                    .withEndAction {
                        if (ventanaActual !== ventanaAnterior) {
                            ventanaAnterior.visibility = View.GONE
                            ventanaAnterior.alpha = 1f
                            ventanaAnterior.translationY = 0f
                        }
                    }.start()
            }
        }
        if (movimientoReducido()) {
            equalizerView.visibility = View.INVISIBLE
        } else {
            ventana.postDelayed({
                if (generacion == generacionVentana && ventanaActual === ventana) {
                    equalizerView.visibility = View.INVISIBLE
                }
            }, 270L)
        }
    }

    private fun volverACuentaSiProcede(): Boolean {
        if (!ventanaDesdeCuenta) return false
        ventanaDesdeCuenta = false
        startActivity(
            Intent(this, CuentaActivity::class.java)
                .putExtra("ir_a_ajustes", true)
                .putExtra(CuentaActivity.EXTRA_DESDE_BIENVENIDA, ventanaDesdeBienvenida)
        )
        Transiciones.aplicarFundido(this)
        ventanaDesdeBienvenida = false
        return true
    }

    private fun cerrarVentana() {
        val ventana = ventanaActual
        val esVentanaDeAjustes = ventana?.id == R.id.ventanaEcualizador ||
            ventana?.id == R.id.ventanaAudio || ventana?.id == R.id.ventanaApagado
        ventanaActual = null
        ++generacionVentana
        equalizerView.visibility = View.VISIBLE
        if (ventana != null && !movimientoReducido()) {
            ventana.animate().cancel()
            ventana.animate().alpha(0f)
                .translationY(8 * resources.displayMetrics.density)
                .setDuration(200L)
                .setInterpolator(Transiciones.interpoladorSuave)
                .withEndAction {
                    if (ventanaActual !== ventana) {
                        ventana.visibility = View.GONE
                        ventana.alpha = 1f
                        ventana.translationY = 0f
                    }
                }.start()
        } else {
            ventana?.visibility = View.GONE
            ventana?.alpha = 1f
            ventana?.translationY = 0f
        }
        actualizarResumenes()
        refrescarTarjetasInicio()
        updateSleepText()
        if (esVentanaDeAjustes) volverACuentaSiProcede()
    }

    private fun mostrarCancion(tema: TemaReconocido?) {
        rellenarVentanaCancion(tema)
        abrirVentana(findViewById(R.id.ventanaCancion))
        findViewById<View>(R.id.ventanaCancion).announceForAccessibility(
            if (tema == null) "Todavía no sabemos qué canción suena"
            else "${tema.titulo}, de ${tema.artista}"
        )
    }

    private fun rellenarVentanaCancion(tema: TemaReconocido?) {
        temaVentana = tema
        val etiqueta = findViewById<TextView>(R.id.cancionEtiqueta)
        val caratula = findViewById<ImageView>(R.id.cancionCaratula)
        val titulo = findViewById<TextView>(R.id.cancionTitulo)
        val artista = findViewById<TextView>(R.id.cancionArtista)
        val meta = findViewById<TextView>(R.id.cancionMeta)
        val info = findViewById<TextView>(R.id.cancionInfo)
        val meGusta = findViewById<MaterialButton>(R.id.cancionMeGusta)
        val enlaces = findViewById<View>(R.id.cancionEnlaces)
        val letra = findViewById<MaterialButton>(R.id.cancionLetra)
        if (tema == null) {
            etiqueta.text = "QUÉ ESTÁ SONANDO"
            caratula.tag = null
            caratula.setImageResource(R.drawable.kebrao_cover)
            caratula.contentDescription = "KEBRAO, breakbeat 24/7"
            titulo.text = "Todavía no sabemos qué suena"
            artista.text = "Identifica la canción y aparecerá aquí con su portada."
            meta.text = "La radio suena igual sin cuenta. Tu biblioteca se guarda en este móvil" +
                " y se sincroniza si inicias sesión."
            info.text = ""
            info.visibility = View.GONE
            meGusta.visibility = View.GONE
            enlaces.visibility = View.GONE
            letra.visibility = View.GONE
            return
        }
        etiqueta.text = "ÚLTIMA CANCIÓN IDENTIFICADA"
        caratula.contentDescription = "Portada de ${tema.titulo}"
        CargadorCaratulas.mostrar(this, caratula, tema.caratula)
        titulo.text = tema.titulo.ifEmpty { tema.artista }
        artista.text = tema.artista
        meta.text = "Identificada " + formatearMomento(tema.momento) +
            if (tema.veces > 1) " · Ha sonado ${tema.veces} veces" else ""
        info.text = tema.infoBreve()
        info.visibility = if (tema.infoBreve().isBlank()) View.GONE else View.VISIBLE
        meGusta.visibility = View.VISIBLE
        meGusta.text = if (tema.favorito) "En Me gusta" else "Añadir a Me gusta"
        meGusta.setIconResource(
            if (tema.favorito) R.drawable.ic_favorito else R.drawable.ic_favorito_borde
        )
        meGusta.iconTint = android.content.res.ColorStateList.valueOf(
            Color.parseColor(if (tema.favorito) "#FF5C8A" else "#F4F1E8")
        )
        meGusta.contentDescription =
            if (tema.favorito) "Quitar ${tema.titulo} de Me gusta"
            else "Añadir ${tema.titulo} a Me gusta"
        enlaces.visibility = View.VISIBLE
        letra.visibility = if (tema.letra.isNotBlank()) View.VISIBLE else View.GONE
    }

    private fun prepararIdentificacionAutomatica() {
        val interruptor = findViewById<com.google.android.material.materialswitch.MaterialSwitch>(
            R.id.interruptorAutomatico
        )
        interruptor.setOnCheckedChangeListener { _, marcado ->
            if (aplicandoAutomatico) return@setOnCheckedChangeListener
            prefs.edit().putBoolean(RadioService.PREF_AUTOMATICO, marcado).apply()
            Cuenta.observarAjustes(this)
            Cuenta.sincronizarEnSegundoPlano(this)
            actualizarContadorAutomatico()
            android.widget.Toast.makeText(
                this,
                if (marcado) "Identificación automática activada"
                else "Identificación automática desactivada",
                android.widget.Toast.LENGTH_LONG
            ).show()
        }
        val grupoIntervalo = findViewById<ChipGroup>(R.id.grupoIntervalo)
        grupoIntervalo.setOnCheckedStateChangeListener { grupo, _ ->
            if (aplicandoAutomatico) return@setOnCheckedStateChangeListener
            val minutos = intervaloChips[grupo.checkedChipId]
                ?: RadioService.INTERVALO_POR_DEFECTO_MIN
            if (minutos != prefs.getInt(
                    RadioService.PREF_INTERVALO, RadioService.INTERVALO_POR_DEFECTO_MIN
                )
            ) {
                prefs.edit().putInt(RadioService.PREF_INTERVALO, minutos).apply()
                Cuenta.observarAjustes(this)
                Cuenta.sincronizarEnSegundoPlano(this)
                actualizarContadorAutomatico()
                android.widget.Toast.makeText(
                    this,
                    "Identificación automática cada $minutos min",
                    android.widget.Toast.LENGTH_SHORT
                ).show()
            }
        }
        sincronizarAutomaticoUi()
    }

    private fun sincronizarAutomaticoUi() {
        aplicandoAutomatico = true
        try {
            findViewById<com.google.android.material.materialswitch.MaterialSwitch>(
                R.id.interruptorAutomatico
            ).isChecked = prefs.getBoolean(RadioService.PREF_AUTOMATICO, false)
            val intervalo = prefs.getInt(
                RadioService.PREF_INTERVALO, RadioService.INTERVALO_POR_DEFECTO_MIN
            )
            val identificador = intervaloChips.entries.firstOrNull { it.value == intervalo }?.key
                ?: R.id.intervalo3
            val grupoIntervalo = findViewById<ChipGroup>(R.id.grupoIntervalo)
            if (grupoIntervalo.checkedChipId != identificador) grupoIntervalo.check(identificador)
        } finally {
            aplicandoAutomatico = false
        }
    }

    private fun actualizarResumenes() {
        val datos = Estadisticas.leer(this)
        var racha = 0
        val calendarioRacha = java.util.Calendar.getInstance()
        if ((datos.escuchaPorDia[Estadisticas.claveDia(calendarioRacha.timeInMillis)] ?: 0L) == 0L) {
            calendarioRacha.add(java.util.Calendar.DAY_OF_YEAR, -1)
        }
        while ((datos.escuchaPorDia[Estadisticas.claveDia(calendarioRacha.timeInMillis)] ?: 0L) > 0L) {
            racha++
            calendarioRacha.add(java.util.Calendar.DAY_OF_YEAR, -1)
        }
        val minutosTotales = datos.escuchaTotalMs / 60_000
        val totalMeGusta = HistorialTemas.leer(this).count { it.favorito }
        val resumenInicio = findViewById<View>(R.id.resumenInicio)
        if (datos.escuchaTotalMs == 0L && totalMeGusta == 0 && racha == 0) {
            resumenInicio.visibility = View.GONE
        } else {
            resumenInicio.visibility = View.VISIBLE
            findViewById<TextView>(R.id.resumenRachaValor).text = racha.toString()
            findViewById<TextView>(R.id.resumenEscuchaValor).text = if (minutosTotales < 60) {
                "$minutosTotales min"
            } else {
                val horas = minutosTotales / 60.0
                if (horas % 1.0 == 0.0) "${horas.toInt()} h"
                else String.format(java.util.Locale("es", "ES"), "%.1f h", horas)
            }
            findViewById<TextView>(R.id.resumenMeGustaValor).text = totalMeGusta.toString()
        }
    }

    private fun refrescarTarjetasInicio() {
        val temas = HistorialTemas.leer(this)
        val totalFavoritos = temas.count { it.favorito }
        findViewById<TextView>(R.id.resumenFavoritos).text = when (totalFavoritos) {
            0 -> "Aún no has guardado favoritos."
            1 -> "1 canción en Me gusta"
            else -> "$totalFavoritos canciones en Me gusta"
        }
        findViewById<TextView>(R.id.resumenRecientes).text = when (temas.size) {
            0 -> "Todavía no hay canciones en tu biblioteca."
            1 -> "1 canción en tu biblioteca"
            else -> "${temas.size} canciones en tu biblioteca"
        }
        val favoritos = temas.filter { it.favorito }.sortedByDescending { it.momento }.take(3)
        val recientes = temas.filter { !it.favorito }.sortedByDescending { it.momento }.take(3)
        rellenarTarjetaInicio(
            findViewById(R.id.listaFavoritos), favoritos,
            "Todavía no tienes favoritos. Toca el corazón de una canción de tu biblioteca para guardarla aquí.",
            true
        )
        rellenarTarjetaInicio(
            findViewById(R.id.listaRecientes), recientes,
            "Todavía no hay canciones recientes. Identifica la que está sonando y aparecerá aquí.",
            false
        )
    }

    private fun rellenarTarjetaInicio(
        lista: android.widget.LinearLayout,
        temas: List<TemaReconocido>,
        textoVacio: String,
        esFavoritos: Boolean
    ) {
        val densidad = resources.displayMetrics.density
        fun dp(valor: Int): Int = (valor * densidad).toInt()
        lista.removeAllViews()
        if (temas.isEmpty()) {
            lista.addView(ImageView(this).apply {
                setImageResource(R.drawable.barras_rotas_tenue)
                contentDescription = null
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                layoutParams = android.widget.LinearLayout.LayoutParams(dp(96), dp(11))
                    .apply { topMargin = dp(8); bottomMargin = dp(4) }
            })
            lista.addView(TextView(this).apply {
                text = textoVacio
                textSize = 13f
                setTextColor(Color.parseColor("#ABA596"))
                setPadding(0, dp(4), 0, dp(4))
            })
            return
        }
        temas.forEach { tema ->
            val columna = android.widget.LinearLayout(this).apply {
                orientation = android.widget.LinearLayout.VERTICAL
                layoutParams = android.widget.LinearLayout.LayoutParams(
                    0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                )
                addView(TextView(this@MainActivity).apply {
                    text = tema.titulo.ifEmpty { tema.artista }
                    textSize = 15f
                    setTypeface(typeface, android.graphics.Typeface.BOLD)
                    setTextColor(Color.parseColor("#F4F1E8"))
                    maxLines = 1
                    ellipsize = android.text.TextUtils.TruncateAt.END
                })
                addView(TextView(this@MainActivity).apply {
                    text = tema.artista + "  ·  " + formatearMomento(tema.momento) +
                        if (tema.veces > 1) "  ·  \u00d7${tema.veces}" else ""
                    textSize = 13f
                    setTextColor(Color.parseColor("#ABA596"))
                    maxLines = 1
                    ellipsize = android.text.TextUtils.TruncateAt.END
                })
            }
            lista.addView(android.widget.LinearLayout(this).apply {
                orientation = android.widget.LinearLayout.HORIZONTAL
                gravity = android.view.Gravity.CENTER_VERTICAL
                minimumHeight = dp(60)
                setPadding(0, dp(6), 0, dp(6))
                isClickable = true
                isFocusable = true
                contentDescription = "Ver ${tema.titulo}, de ${tema.artista}"
                background = android.util.TypedValue().let { valor ->
                    theme.resolveAttribute(
                        android.R.attr.selectableItemBackground, valor, true
                    )
                    androidx.core.content.ContextCompat.getDrawable(
                        this@MainActivity, valor.resourceId
                    )
                }
                addView(ImageView(this@MainActivity).apply {
                    layoutParams = android.widget.LinearLayout.LayoutParams(dp(48), dp(48))
                        .apply { marginEnd = dp(12) }
                    scaleType = ImageView.ScaleType.CENTER_CROP
                    background = androidx.core.content.ContextCompat.getDrawable(
                        this@MainActivity, R.drawable.card_bg
                    )
                    clipToOutline = true
                    contentDescription = null
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    CargadorCaratulas.mostrar(this@MainActivity, this, tema.caratula)
                })
                addView(columna)
                if (tema.favorito) {
                    addView(ImageView(this@MainActivity).apply {
                        setImageResource(R.drawable.ic_favorito)
                        setColorFilter(Color.parseColor("#FF5C8A"))
                        contentDescription = "En Me gusta"
                        layoutParams = android.widget.LinearLayout.LayoutParams(dp(20), dp(20))
                            .apply { marginStart = dp(8) }
                    })
                }
                addView(ImageView(this@MainActivity).apply {
                    setImageResource(R.drawable.ic_chevron)
                    setColorFilter(Color.parseColor("#ABA596"))
                    contentDescription = null
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    layoutParams = android.widget.LinearLayout.LayoutParams(dp(22), dp(22))
                        .apply { marginStart = dp(4) }
                })
                setOnClickListener { mostrarCancion(tema) }
            })
        }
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
        findViewById<TextView>(R.id.etiquetaHero).text = "CANCIÓN IDENTIFICADA"
        nowPlaying.text = tema.titulo.ifBlank { tema.artista }
        val artistaInicio = findViewById<TextView>(R.id.artistaInicio)
        artistaInicio.text = tema.artista
        artistaInicio.visibility =
            if (tema.titulo.isBlank() || tema.artista.isBlank()) View.GONE else View.VISIBLE
        val caratulaInicio = findViewById<ImageView>(R.id.caratulaInicio)
        caratulaInicio.contentDescription =
            "Carátula de " + tema.titulo.ifBlank { tema.artista }
        CargadorCaratulas.mostrar(this, caratulaInicio, tema.caratula)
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
        findViewById<TextView>(R.id.etiquetaHero).text = "EN DIRECTO"
        nowPlaying.text = "Breakbeat 24/7"
        val artistaInicio = findViewById<TextView>(R.id.artistaInicio)
        artistaInicio.text = "Identifica una canción y su carátula aparecerá aquí."
        artistaInicio.visibility = View.VISIBLE
        val caratulaInicio = findViewById<ImageView>(R.id.caratulaInicio)
        caratulaInicio.contentDescription = "Carátula de KEBRAO"
        CargadorCaratulas.mostrar(this, caratulaInicio, "")
        val texto = findViewById<TextView>(R.id.temaReconocido)
        texto.text = "Identifica la canción que está sonando"
        texto.setTextColor(Color.parseColor("#ABA596"))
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
        val boton = findViewById<MaterialButton>(R.id.botonQueSuena)
        boton.isEnabled = false
        boton.text = "Escuchando…"
        val texto = findViewById<TextView>(R.id.temaReconocido)
        texto.text = "Escuchando la canción…"
        texto.setTextColor(Color.parseColor("#F4F1E8"))
        texto.announceForAccessibility("Escuchando la canción")
        findViewById<View>(R.id.enlacesTema).visibility = View.GONE
        Thread {
            val resultado = try {
                Reconocedor.reconocer(this)
            } catch (_: Exception) {
                ResultadoReconocimiento(EstadoReconocimiento.ERROR)
            }
            runOnUiThread {
                reconociendo = false
                boton.isEnabled = true
                boton.text = "Identificar canción"
                when (resultado.estado) {
                    EstadoReconocimiento.RECONOCIDO -> {
                        val tema = resultado.tema!!
                        HistorialTemas.guardar(this, tema)
                        val guardado = HistorialTemas.leer(this).firstOrNull {
                            it.artista == tema.artista && it.titulo == tema.titulo
                        } ?: tema
                        mostrarTemaReconocido(guardado)
                        texto.announceForAccessibility(
                            "Canción identificada: ${guardado.titulo}, de ${guardado.artista}"
                        )
                        refrescarUltimoTema()
                        refrescarTarjetasInicio()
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
                        texto.announceForAccessibility(texto.text)
                        temaActual?.let { findViewById<View>(R.id.enlacesTema).visibility = View.VISIBLE }
                    }
                    EstadoReconocimiento.ERROR -> {
                        texto.text = "No se ha podido identificar. Comprueba tu conexión e inténtalo de nuevo."
                        texto.announceForAccessibility(texto.text)
                        temaActual?.let { findViewById<View>(R.id.enlacesTema).visibility = View.VISIBLE }
                    }
                    EstadoReconocimiento.LIMITE_TEMPORAL -> {
                        texto.text = "El identificador ha alcanzado su límite temporal. Espera unos minutos e inténtalo de nuevo."
                        texto.announceForAccessibility(texto.text)
                        temaActual?.let { findViewById<View>(R.id.enlacesTema).visibility = View.VISIBLE }
                    }
                    EstadoReconocimiento.SIN_CONEXION -> {
                        texto.text = "Sin conexión. Identificar una canción necesita internet; tu biblioteca sigue disponible en este móvil."
                        texto.announceForAccessibility(texto.text)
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
            val radio = radioDp * densidad
            cornerRadius = radio
            setColor(Color.parseColor(colorFondo))
            if (colorBorde != null) setStroke((1 * densidad).toInt().coerceAtLeast(1), Color.parseColor(colorBorde))
        }
    }

    private fun mostrarHistorial(vistaMeGustaInicial: Boolean = false) {
        val densidad = resources.displayMetrics.density
        fun dp(valor: Int): Int = (valor * densidad).toInt()
        val colorTexto = Color.parseColor("#F4F1E8")
        val colorApagado = Color.parseColor("#ABA596")
        val colorAcento = Color.parseColor("#C8FF2E")
        val colorFondo = Color.parseColor("#060605")
        val colorSuperficie = Color.parseColor("#161410")
        val colorBorde = Color.parseColor("#2C2921")
        var textoBusqueda = ""
        var vistaMeGusta = vistaMeGustaInicial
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
            minHeight = dp(48)
            minimumHeight = dp(48)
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
            layoutParams = android.widget.LinearLayout.LayoutParams(0, dp(48), 1f)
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
                refrescarTarjetasInicio()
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
                fun botonIcono(icono: Int, color: Int, descripcion: String, accion: () -> Unit): ImageView =
                    ImageView(this@MainActivity).apply {
                        setImageResource(icono)
                        setColorFilter(color)
                        setPadding(dp(12), dp(12), dp(12), dp(12))
                        isClickable = true
                        isFocusable = true
                        contentDescription = descripcion
                        background = android.util.TypedValue().let { valor ->
                            theme.resolveAttribute(
                                android.R.attr.selectableItemBackgroundBorderless, valor, true
                            )
                            androidx.core.content.ContextCompat.getDrawable(
                                this@MainActivity, valor.resourceId
                            )
                        }
                        layoutParams = android.widget.LinearLayout.LayoutParams(dp(48), dp(48))
                        setOnClickListener { accion() }
                    }
                val botonMeGusta = botonIcono(
                    if (tema.favorito) R.drawable.ic_favorito else R.drawable.ic_favorito_borde,
                    if (tema.favorito) Color.parseColor("#FF5C8A") else colorApagado,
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
                val botonBorrar = botonIcono(R.drawable.ic_borrar, colorApagado, "Eliminar canción") {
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
                    botonContorno(etiqueta, colorAcento, "#3A4D10", 48).apply {
                        textSize = 12f
                        backgroundTintList = android.content.res.ColorStateList.valueOf(Color.parseColor("#141A08"))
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
            textSize = 28f
            typeface = android.graphics.Typeface.create(
                "sans-serif-black", android.graphics.Typeface.NORMAL
            )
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
        val botonEstadisticas = botonContorno("Estadísticas", colorAcento, "#3A4D10", 48).apply {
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
            background = fondoRedondeado("#1B1914", 28, "#2C2921")
            val iconoBuscar = androidx.core.content.ContextCompat.getDrawable(
                this@MainActivity, R.drawable.ic_buscar
            )?.mutate()
            iconoBuscar?.setTint(colorApagado)
            iconoBuscar?.setBounds(0, 0, dp(20), dp(20))
            setCompoundDrawablesRelative(iconoBuscar, null, null, null)
            compoundDrawablePadding = dp(8)
            minHeight = dp(52)
            setPadding(dp(16), dp(12), dp(16), dp(12))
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
        grupoVistas.check(if (vistaMeGusta) botonVistaMeGusta.id else botonVistaHistorial.id)
        grupoVistas.addOnButtonCheckedListener { _, idMarcado, marcado ->
            if (marcado) {
                vistaMeGusta = idMarcado == botonVistaMeGusta.id
                adaptador.refrescar()
            }
        }
        val botonExportar = botonContorno("Exportar lista", colorAcento, "#3A4D10", 48).apply {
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
            setCompoundDrawablesWithIntrinsicBounds(0, R.drawable.barras_rotas, 0, 0)
            compoundDrawablePadding = dp(16)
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

        val botonBorrarLista = botonContorno("Borrar historial", Color.parseColor("#FF5C8A"), "#4A1F2C", 48).apply {
            layoutParams = android.widget.LinearLayout.LayoutParams(0, dp(48), 1f)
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
        val filaPie = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(12) }
            addView(botonBorrarLista)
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
            setPadding(dp(18), dp(18), dp(18), dp(12))
            layoutParams = android.widget.FrameLayout.LayoutParams(
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT
            )
            addView(cabecera)
            addView(grupoVistas)
            addView(filaBuscador)
            addView(zonaLista)
            addView(filaPie)
        }
        val contenedorBiblioteca = findViewById<android.widget.FrameLayout>(R.id.contenedorBiblioteca)
        contenedorBiblioteca.removeAllViews()
        contenedorBiblioteca.addView(contenido)
        adaptador.refrescar()
    }

    private fun mostrarEstadisticas() {
        val densidad = resources.displayMetrics.density
        fun dp(valor: Int): Int = (valor * densidad).toInt()
        val colorTexto = Color.parseColor("#F4F1E8")
        val colorApagado = Color.parseColor("#ABA596")
        val colorAcento = Color.parseColor("#C8FF2E")
        val colorFondo = Color.parseColor("#060605")
        val colorSuperficie = Color.parseColor("#161410")
        val colorBorde = Color.parseColor("#2C2921")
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
                    "Reproduce la radio y vuelve aquí para ver tu tiempo de escucha. Contando desde el $fechaInicio.",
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
                "Últimos 7 días.",
                12f, colorApagado
            ).apply { setPadding(0, dp(6), 0, 0) }
        )

        val identificacion = if (datos.intentosIdentificacion == 0) {
            columna(
                texto(
                    "Todavía no hay intentos registrados. Identifica una canción para empezar.",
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
                    background = fondoRedondeado("#2C2921", 7)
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
            text = "Volver"
            setIconResource(R.drawable.ic_volver)
            iconTint = android.content.res.ColorStateList.valueOf(colorFondo)
            iconSize = dp(18)
            iconPadding = dp(6)
            isSingleLine = true
            minWidth = 0
            minimumWidth = 0
            minHeight = dp(48)
            minimumHeight = dp(48)
            insetTop = 0
            insetBottom = 0
            textSize = 13f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(colorFondo)
            backgroundTintList = android.content.res.ColorStateList.valueOf(colorAcento)
            cornerRadius = dp(12)
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT, dp(48)
            ).apply { topMargin = dp(16) }
        }
        val botonCompartirResumen = MaterialButton(this).apply {
            text = "Compartir mi resumen"
            setIconResource(R.drawable.ic_share)
            iconTint = android.content.res.ColorStateList.valueOf(colorFondo)
            iconSize = dp(18)
            iconPadding = dp(6)
            isSingleLine = true
            minWidth = 0
            minimumWidth = 0
            minHeight = dp(52)
            minimumHeight = dp(52)
            insetTop = 0
            insetBottom = 0
            textSize = 14f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(colorFondo)
            backgroundTintList = android.content.res.ColorStateList.valueOf(colorAcento)
            cornerRadius = dp(12)
            contentDescription = "Compartir mi resumen como imagen"
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT, dp(52)
            ).apply { topMargin = dp(14) }
            setOnClickListener { ResumenCompartible.mostrar(this@MainActivity) }
        }
        val contenido = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
            addView(texto("Estadísticas", 22f, colorTexto, true))
            addView(texto("Tu escucha en KEBRAO. El breakbeat no para. Tú tampoco.", 13f, colorApagado).apply {
                setPadding(0, dp(2), 0, 0)
            })
            addView(botonCompartirResumen)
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
            setCardBackgroundColor(Color.parseColor("#100F0D"))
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
        dialogo.setOnDismissListener { volverACuentaSiProcede() }
        dialogo.show()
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

    private fun sendFx(guardar: Boolean = true) {
        val ganancia = gainSlider.value.toInt()
        val eq = eqChips[eqGroup.checkedChipId] ?: RadioService.EQ_NATURAL
        if (guardar) {
            prefs.edit().putInt(RadioService.KEY_GAIN_DB, ganancia)
                .putInt(RadioService.KEY_EQ, eq).apply()
        }
        val args = Bundle().apply {
            putInt(RadioService.KEY_GAIN_DB, ganancia)
            putInt(RadioService.KEY_EQ, eq)
            putBoolean(RadioService.KEY_GUARDAR, guardar)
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
        val texto = "$cur/$max"
        if (volumeValue.text.toString() != texto) volumeValue.text = texto
    }

    private fun updateSleepText() {
        val end = prefs.getLong(RadioService.PREF_SLEEP_END, 0L)
        val left = end - System.currentTimeMillis()
        if (end > 0 && left > 0) {
            val m = left / 60_000
            val s = (left / 1000) % 60
            val textoApagado = String.format("Apagado en %d:%02d", m, s)
            if (sleepRemaining.text.toString() != textoApagado) {
                sleepRemaining.text = textoApagado
            }
        } else {
            if (sleepRemaining.text.isNotEmpty()) sleepRemaining.text = ""
            // El temporizador terminó (el servicio pone el fin a 0): desmarcar el chip.
            val confirmado = System.currentTimeMillis() - sleepArmedAtMs > 3000
            if ((end > 0 || confirmado) && sleepGroup.checkedChipId != R.id.sleepOff) sleepGroup.check(R.id.sleepOff)
        }
    }

    private fun refreshUi() {
        val c = controller ?: return
        val wants = c.playWhenReady
        val error = c.playerError != null
        val label: String
        val dotColor: Int
        when {
            wants && !Conexion.hayConexion(this) && !c.isPlaying -> {
                label = "SIN CONEXIÓN"; dotColor = Color.parseColor("#FBBF24")
            }
            error && c.playWhenReady -> { label = "RECONECTANDO"; dotColor = Color.parseColor("#FBBF24") }
            wants && c.playbackState == Player.STATE_BUFFERING -> { label = "CONECTANDO"; dotColor = Color.parseColor("#FBBF24") }
            !c.playWhenReady && c.playbackState != Player.STATE_IDLE -> { label = "EN PAUSA"; dotColor = Color.parseColor("#ABA596") }
            c.isPlaying -> { label = "EN DIRECTO"; dotColor = Color.parseColor("#C8FF2E") }
            else -> { label = "EN ESPERA"; dotColor = Color.parseColor("#ABA596") }
        }
        if (label != ultimaEtiquetaEstado) {
            status.text = label
            miniEstado.text = label
            liveDot.background.mutate().setTint(dotColor)
            miniPunto.background.mutate().setTint(dotColor)
            ultimaEtiquetaEstado = label
            status.announceForAccessibility(
                when (label) {
                    "EN DIRECTO" -> "KEBRAO en directo"
                    "CONECTANDO" -> "Conectando con KEBRAO"
                    "RECONECTANDO" -> "Reconectando con KEBRAO"
                    "SIN CONEXIÓN" -> "Sin conexión. La radio volverá sola"
                    "EN PAUSA" -> "Radio en pausa"
                    else -> "Radio en espera"
                }
            )
        }
        if (wants != ultimoQuiereMostrado) {
            ultimoQuiereMostrado = wants
            playButton.text = if (wants) "Detener" else "Reproducir"
            playButton.setIconResource(if (wants) R.drawable.ic_pause else R.drawable.ic_play)
            miniBoton.setIconResource(
                if (wants) R.drawable.ic_pause_negro else R.drawable.ic_play_negro
            )
        }
        equalizerView.activo = c.isPlaying

        val title = c.mediaMetadata.title?.toString().orEmpty()
        val tituloMini = if (title.isBlank() || title == "KEBRAO") "Breakbeat 24/7" else title
        if (tituloMini != ultimoTituloMini) {
            ultimoTituloMini = tituloMini
            miniTitulo.text = tituloMini
        }
    }
}
