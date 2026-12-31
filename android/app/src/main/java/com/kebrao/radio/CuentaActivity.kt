package com.kebrao.radio

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.graphics.Color
import androidx.appcompat.view.ContextThemeWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Patterns
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationManagerCompat
import androidx.core.widget.doAfterTextChanged
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.card.MaterialCardView
import com.google.android.material.materialswitch.MaterialSwitch
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class CuentaActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_CREAR_CUENTA = "crear_cuenta"
        const val EXTRA_DESDE_BIENVENIDA = "desde_bienvenida"
        private const val CODIGO_PERMISO_AVISO = 207
    }

    private lateinit var desplazamiento: ScrollView
    private lateinit var subtitulo: TextView
    private lateinit var textoError: TextView
    private lateinit var textoMensaje: TextView
    private lateinit var progreso: ProgressBar
    private lateinit var seccionInvitado: MaterialCardView
    private lateinit var seccionAcceso: MaterialCardView
    private lateinit var seccionSesion: MaterialCardView
    private lateinit var tituloAcceso: TextView
    private lateinit var descripcionAcceso: TextView
    private lateinit var grupoModoAcceso: MaterialButtonToggleGroup
    private lateinit var contenedorCorreo: TextInputLayout
    private lateinit var contenedorContrasena: TextInputLayout
    private lateinit var contenedorNombre: TextInputLayout
    private lateinit var campoCorreo: TextInputEditText
    private lateinit var campoContrasena: TextInputEditText
    private lateinit var campoNombre: TextInputEditText
    private lateinit var botonAccesoPrincipal: MaterialButton
    private lateinit var botonOlvidasteContrasena: MaterialButton
    private lateinit var botonInvitado: MaterialButton
    private lateinit var textoSeparadorInvitado: TextView
    private lateinit var textoNotaInvitado: TextView
    private lateinit var textoNombreCuenta: TextView
    private lateinit var textoCorreoCuenta: TextView
    private lateinit var textoUltimaSincronizacion: TextView
    private lateinit var textoErrorSincronizacion: TextView
    private lateinit var seccionCambiarContrasena: View
    private lateinit var contenedorContrasenaActual: TextInputLayout
    private lateinit var contenedorContrasenaNueva: TextInputLayout
    private lateinit var contenedorContrasenaNuevaRepetida: TextInputLayout
    private lateinit var campoContrasenaActual: TextInputEditText
    private lateinit var campoContrasenaNueva: TextInputEditText
    private lateinit var campoContrasenaNuevaRepetida: TextInputEditText
    private lateinit var seccionBorrarCuenta: View
    private lateinit var contenedorContrasenaBorrar: TextInputLayout
    private lateinit var campoContrasenaBorrar: TextInputEditText
    private lateinit var avisoCambioObligatorio: View
    private lateinit var textoPrivacidad: TextView
    private lateinit var interruptorRanking: MaterialSwitch
    private lateinit var botonCerrarSesion: MaterialButton
    private lateinit var filaRankingCuenta: View
    private lateinit var botonPrivacidad: MaterialButton
    private var operando = false
    private var creandoCuenta = false
    private var desdeBienvenida = false
    private var pendienteEntrarALaRadio = false
    private var dialogoEleccionVisible = false
    private var eleccionCuentaNueva = false
    private var intentoAcceso = false
    private var intentoCambioContrasena = false
    private var intentoBorrarCuenta = false
    private lateinit var avatarPerfil: TextView
    private lateinit var fotoPerfil: android.widget.ImageView
    private lateinit var botonCambiarFoto: MaterialButton
    private lateinit var botonQuitarFoto: MaterialButton
    private lateinit var ayudaFotoPerfil: TextView
    private lateinit var avisoConexionCuenta: TextView
    private var cancelarOyenteConexion: (() -> Unit)? = null
    private lateinit var nombrePerfil: TextView
    private lateinit var correoPerfil: TextView
    private lateinit var estadoPerfil: TextView
    private lateinit var contenedorNombrePerfil: TextInputLayout
    private lateinit var campoNombrePerfil: TextInputEditText
    private lateinit var botonCrearCuentaPerfil: MaterialButton
    private lateinit var resumenPerfil: TextView
    private lateinit var preferenciasPerfil: TextView
    private lateinit var sincronizacionPerfil: TextView
    private lateinit var interruptorAvisoFavorito: MaterialSwitch
    private lateinit var textoPermisoAvisoFavorito: TextView
    private lateinit var botonPermisoAvisoFavorito: MaterialButton
    private lateinit var textoEstadoCopia: TextView
    private var aplicandoAvisoFavorito = false
    private var controladorFuturo: ListenableFuture<MediaController>? = null
    private var controlador: MediaController? = null

    private val lanzadorExportarCopia = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) exportarCopia(uri)
    }

    private val lanzadorImportarCopia = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) leerCopiaParaImportar(uri)
    }

    private val lanzadorFoto = registerForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) prepararRecorteFoto(uri)
    }

    private val oyenteReproductor = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) = refrescarMini()
        override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) = refrescarMini()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Conexion.iniciar(this)
        setContentView(R.layout.activity_cuenta)
        creandoCuenta = intent.getBooleanExtra(EXTRA_CREAR_CUENTA, false)
        desdeBienvenida = intent.getBooleanExtra(EXTRA_DESDE_BIENVENIDA, false)
        desplazamiento = findViewById(R.id.desplazamientoCuenta)
        subtitulo = findViewById(R.id.subtituloCuenta)
        textoError = findViewById(R.id.textoErrorCuenta)
        textoMensaje = findViewById(R.id.textoMensajeCuenta)
        progreso = findViewById(R.id.progresoCuenta)
        seccionInvitado = findViewById(R.id.seccionInvitado)
        seccionAcceso = findViewById(R.id.seccionAcceso)
        seccionSesion = findViewById(R.id.seccionSesion)
        tituloAcceso = findViewById(R.id.tituloAcceso)
        descripcionAcceso = findViewById(R.id.descripcionAcceso)
        grupoModoAcceso = findViewById(R.id.grupoModoAcceso)
        contenedorCorreo = findViewById(R.id.contenedorCorreo)
        contenedorContrasena = findViewById(R.id.contenedorContrasena)
        contenedorNombre = findViewById(R.id.contenedorNombre)
        campoCorreo = findViewById(R.id.campoCorreo)
        campoContrasena = findViewById(R.id.campoContrasena)
        campoNombre = findViewById(R.id.campoNombre)
        botonAccesoPrincipal = findViewById(R.id.botonAccesoPrincipal)
        botonOlvidasteContrasena = findViewById(R.id.botonOlvidasteContrasena)
        botonInvitado = findViewById(R.id.botonInvitado)
        textoSeparadorInvitado = findViewById(R.id.textoSeparadorInvitado)
        textoNotaInvitado = findViewById(R.id.textoNotaInvitado)
        textoNombreCuenta = findViewById(R.id.textoNombreCuenta)
        textoCorreoCuenta = findViewById(R.id.textoCorreoCuenta)
        textoUltimaSincronizacion = findViewById(R.id.textoUltimaSincronizacion)
        textoErrorSincronizacion = findViewById(R.id.textoErrorSincronizacion)
        seccionCambiarContrasena = findViewById(R.id.seccionCambiarContrasena)
        contenedorContrasenaActual = findViewById(R.id.contenedorContrasenaActual)
        contenedorContrasenaNueva = findViewById(R.id.contenedorContrasenaNueva)
        contenedorContrasenaNuevaRepetida = findViewById(R.id.contenedorContrasenaNuevaRepetida)
        campoContrasenaActual = findViewById(R.id.campoContrasenaActual)
        campoContrasenaNueva = findViewById(R.id.campoContrasenaNueva)
        campoContrasenaNuevaRepetida = findViewById(R.id.campoContrasenaNuevaRepetida)
        seccionBorrarCuenta = findViewById(R.id.seccionBorrarCuenta)
        contenedorContrasenaBorrar = findViewById(R.id.contenedorContrasenaBorrar)
        campoContrasenaBorrar = findViewById(R.id.campoContrasenaBorrar)
        avisoCambioObligatorio = findViewById(R.id.avisoCambioObligatorio)
        textoPrivacidad = findViewById(R.id.textoPrivacidad)
        interruptorRanking = findViewById(R.id.interruptorRanking)
        botonCerrarSesion = findViewById(R.id.botonCerrarSesion)
        filaRankingCuenta = findViewById(R.id.filaRankingCuenta)
        botonPrivacidad = findViewById(R.id.botonPrivacidad)
        avatarPerfil = findViewById(R.id.avatarPerfil)
        fotoPerfil = findViewById(R.id.fotoPerfil)
        botonCambiarFoto = findViewById(R.id.botonCambiarFoto)
        botonQuitarFoto = findViewById(R.id.botonQuitarFoto)
        ayudaFotoPerfil = findViewById(R.id.ayudaFotoPerfil)
        avisoConexionCuenta = findViewById(R.id.avisoConexionCuenta)
        nombrePerfil = findViewById(R.id.nombrePerfil)
        correoPerfil = findViewById(R.id.correoPerfil)
        estadoPerfil = findViewById(R.id.estadoPerfil)
        contenedorNombrePerfil = findViewById(R.id.contenedorNombrePerfil)
        campoNombrePerfil = findViewById(R.id.campoNombrePerfil)
        botonCrearCuentaPerfil = findViewById(R.id.botonCrearCuentaPerfil)
        resumenPerfil = findViewById(R.id.resumenPerfil)
        preferenciasPerfil = findViewById(R.id.preferenciasPerfil)
        sincronizacionPerfil = findViewById(R.id.sincronizacionPerfil)
        interruptorAvisoFavorito = findViewById(R.id.interruptorAvisoFavorito)
        textoPermisoAvisoFavorito = findViewById(R.id.textoPermisoAvisoFavorito)
        botonPermisoAvisoFavorito = findViewById(R.id.botonPermisoAvisoFavorito)
        textoEstadoCopia = findViewById(R.id.textoEstadoCopia)
        prepararAvisosYCopia()
        botonCambiarFoto.setOnClickListener {
            if (Cuenta.debeCambiarContrasena(this)) {
                mostrarCambioObligatorio()
                mostrarError(EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO)
            } else {
                lanzadorFoto.launch(
                    androidx.activity.result.PickVisualMediaRequest(
                        ActivityResultContracts.PickVisualMedia.ImageOnly
                    )
                )
            }
        }
        botonQuitarFoto.setOnClickListener { confirmarQuitarFoto() }
        findViewById<MaterialButton>(R.id.botonGuardarNombre).setOnClickListener {
            guardarNombrePerfil()
        }
        campoNombrePerfil.setOnEditorActionListener { _, accion, _ ->
            if (accion == EditorInfo.IME_ACTION_DONE) {
                guardarNombrePerfil()
                true
            } else {
                false
            }
        }
        botonCrearCuentaPerfil.setOnClickListener {
            creandoCuenta = true
            intentoAcceso = false
            aplicarModoAcceso()
            desplazamiento.post {
                desplazamiento.smoothScrollTo(0, seccionAcceso.top)
                campoCorreo.requestFocus()
            }
        }
        prepararNavegacionCuenta()

        findViewById<MaterialButton>(R.id.botonVolverCuenta).setOnClickListener { finish() }
        grupoModoAcceso.addOnButtonCheckedListener { _, identificador, marcado ->
            if (marcado) {
                creandoCuenta = identificador == R.id.botonModoCrearCuenta
                intentoAcceso = false
                aplicarModoAcceso()
            }
        }
        botonAccesoPrincipal.setOnClickListener { acceder() }
        botonInvitado.setOnClickListener {
            Cuenta.entrarComoInvitado(this)
            if (desdeBienvenida) {
                entrarALaRadio()
            } else {
                Toast.makeText(
                    this,
                    "Estás como invitado. Tu biblioteca quedará solo en este móvil.",
                    Toast.LENGTH_LONG
                ).show()
                finish()
            }
        }
        findViewById<MaterialButton>(R.id.botonSalirInvitado).setOnClickListener {
            Cuenta.salirDeInvitado(this)
            startActivity(
                Intent(this, BienvenidaActivity::class.java).addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
                )
            )
            finish()
        }
        findViewById<MaterialButton>(R.id.botonCambioObligatorio).setOnClickListener {
            mostrarCambioObligatorio()
        }
        findViewById<MaterialButton>(R.id.botonSincronizar).setOnClickListener {
            if (Cuenta.debeCambiarContrasena(this)) {
                mostrarCambioObligatorio()
                mostrarError(EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO)
            } else if (Cuenta.hayEleccionPendiente(this)) {
                mostrarEleccionFusion(eleccionCuentaNueva)
            } else {
                sincronizarAhora()
            }
        }
        interruptorRanking.setOnCheckedChangeListener { _, marcado ->
            if (marcado != Cuenta.aparecerEnRanking(this)) {
                Cuenta.guardarAparecerEnRanking(this, marcado)
                mostrarMensaje(
                    if (marcado) {
                        "Aparecerás en el ranking con tu nombre visible."
                    } else {
                        "Ya no aparecerás en el ranking."
                    }
                )
            }
        }
        findViewById<MaterialButton>(R.id.botonVerRanking).setOnClickListener {
            startActivity(Intent(this, RankingActivity::class.java))
        }
        findViewById<MaterialButton>(R.id.botonMostrarCambiarContrasena).setOnClickListener {
            if (Cuenta.debeCambiarContrasena(this)) {
                mostrarCambioObligatorio()
                return@setOnClickListener
            }
            seccionCambiarContrasena.visibility =
                if (seccionCambiarContrasena.visibility == View.VISIBLE) View.GONE else View.VISIBLE
            seccionBorrarCuenta.visibility = View.GONE
            if (seccionCambiarContrasena.visibility == View.VISIBLE) {
                campoContrasenaActual.requestFocus()
            }
        }
        findViewById<MaterialButton>(R.id.botonGuardarContrasena).setOnClickListener {
            cambiarContrasena()
        }
        findViewById<MaterialButton>(R.id.botonCambiarCuenta).setOnClickListener {
            confirmarCambiarCuenta()
        }
        botonCerrarSesion.setOnClickListener {
            confirmarCerrarSesion()
        }
        prepararAjustesSonido()
        findViewById<MaterialButton>(R.id.botonMostrarBorrarCuenta).setOnClickListener {
            seccionBorrarCuenta.visibility =
                if (seccionBorrarCuenta.visibility == View.VISIBLE) View.GONE else View.VISIBLE
            seccionCambiarContrasena.visibility = View.GONE
            if (seccionBorrarCuenta.visibility == View.VISIBLE) {
                campoContrasenaBorrar.requestFocus()
            }
        }
        findViewById<MaterialButton>(R.id.botonBorrarCuenta).setOnClickListener {
            confirmarBorrarCuenta()
        }
        botonOlvidasteContrasena.setOnClickListener { pedirCorreoRecuperacion() }
        botonPrivacidad.setOnClickListener {
            val mostrar = textoPrivacidad.visibility != View.VISIBLE
            textoPrivacidad.visibility = if (mostrar) View.VISIBLE else View.GONE
            botonPrivacidad.text = if (mostrar) "Ocultar privacidad" else "Ver privacidad"
        }
        if (intent.getBooleanExtra("ir_a_ajustes", false)) {
            desplazamiento.post {
                desplazamiento.scrollTo(0, findViewById<View>(R.id.tituloAjustes).top)
            }
        }
        prepararValidaciones()
        prepararTeclado()
        aplicarModoAcceso()
        Cuenta.observarAjustes(this)
        refrescarPantalla()
        if (Cuenta.consumirAvisoBloqueo(this)) {
            mostrarError(
                EstadoCuenta.MENSAJE_BLOQUEADA +
                    " Tu biblioteca sigue en este móvil.",
                desplazarAlPrincipio = true
            )
        }
        if (Cuenta.haySesion(this)) cargarPerfil()
        if (savedInstanceState != null) {
            pendienteEntrarALaRadio =
                savedInstanceState.getBoolean("pendiente_entrar_radio", false)
            eleccionCuentaNueva =
                savedInstanceState.getBoolean("eleccion_cuenta_nueva", false)
            if (savedInstanceState.getBoolean("dialogo_eleccion_visible", false) &&
                Cuenta.hayEleccionPendiente(this)
            ) {
                mostrarEleccionFusion(eleccionCuentaNueva)
            }
        }
    }

    override fun onSaveInstanceState(estadoGuardado: Bundle) {
        super.onSaveInstanceState(estadoGuardado)
        estadoGuardado.putBoolean("pendiente_entrar_radio", pendienteEntrarALaRadio)
        estadoGuardado.putBoolean("eleccion_cuenta_nueva", eleccionCuentaNueva)
        estadoGuardado.putBoolean("dialogo_eleccion_visible", dialogoEleccionVisible)
    }

    private fun prepararAjustesSonido() {
        fun irAVentana(nombre: String) {
            startActivity(
                Intent(this, MainActivity::class.java)
                    .putExtra("ventana", nombre)
                    .putExtra("ventana_desde_bienvenida", desdeBienvenida)
                    .addFlags(
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    )
            )
            finish()
        }
        findViewById<View>(R.id.accesoEcualizador).setOnClickListener { irAVentana("ecualizador") }
        findViewById<View>(R.id.accesoAudio).setOnClickListener { irAVentana("audio") }
        findViewById<View>(R.id.accesoApagado).setOnClickListener { irAVentana("apagado") }
        findViewById<View>(R.id.accesoEstadisticas).setOnClickListener { irAVentana("estadisticas") }
        try {
            val version = packageManager.getPackageInfo(packageName, 0).versionName
            findViewById<TextView>(R.id.versionCuenta).text = "KEBRAO $version"
        } catch (_: Exception) {
        }
    }

    private fun refrescarResumenesAjustes() {
        val preferenciasRadio = getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
        findViewById<TextView>(R.id.resumenEcualizador).text =
            when (preferenciasRadio.getInt(RadioService.KEY_EQ, RadioService.EQ_NATURAL)) {
                RadioService.EQ_CLARITY -> "Nitidez"
                RadioService.EQ_BASS -> "Graves"
                RadioService.EQ_VOICE -> "Voz"
                else -> "Natural"
            }
        val ganancia = preferenciasRadio.getInt(
            RadioService.KEY_GAIN_DB, RadioService.DEFAULT_GAIN_DB
        )
        findViewById<TextView>(R.id.resumenAudio).text = "Ganancia +$ganancia dB"
        val finApagado = preferenciasRadio.getLong(RadioService.PREF_SLEEP_END, 0L)
        val restanteApagado = finApagado - System.currentTimeMillis()
        findViewById<TextView>(R.id.resumenApagado).text =
            if (finApagado > 0 && restanteApagado > 0) {
                String.format(
                    "Se detiene en %d:%02d",
                    restanteApagado / 60_000,
                    (restanteApagado / 1000) % 60
                )
            } else {
                "Desactivado"
            }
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
        val textoEscucha = when {
            minutosTotales < 60 -> "$minutosTotales min de escucha"
            minutosTotales % 60L == 0L -> "${minutosTotales / 60} h de escucha"
            else -> "${minutosTotales / 60} h ${minutosTotales % 60} min de escucha"
        }
        findViewById<TextView>(R.id.resumenEstadisticas).text = when {
            datos.escuchaTotalMs == 0L -> "Tu escucha y tus canciones"
            racha > 0 -> "Racha de ${if (racha == 1) "1 día" else "$racha días"} · $textoEscucha"
            else -> textoEscucha
        }
    }

    private fun prepararNavegacionCuenta() {
        val barra = findViewById<View>(R.id.barraNavegacion)
        val mini = findViewById<View>(R.id.miniReproductor)
        if (desdeBienvenida) {
            barra.visibility = View.GONE
            mini.visibility = View.GONE
            return
        }
        val destinoCuenta = findViewById<android.widget.LinearLayout>(R.id.navCuenta)
        destinoCuenta.background = android.graphics.drawable.GradientDrawable().apply {
            shape = android.graphics.drawable.GradientDrawable.RECTANGLE
            cornerRadii = floatArrayOf(
                dp(16).toFloat(), dp(16).toFloat(), dp(16).toFloat(), dp(16).toFloat(),
                dp(5).toFloat(), dp(5).toFloat(), dp(16).toFloat(), dp(16).toFloat()
            )
            setColor(Color.parseColor("#1C260A"))
        }
        destinoCuenta.isSelected = true
        fun irASeccion(nombre: String) {
            startActivity(
                Intent(this, MainActivity::class.java)
                    .putExtra("seccion", nombre)
                    .addFlags(
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    )
            )
            finish()
        }
        findViewById<View>(R.id.navInicio).setOnClickListener { irASeccion("inicio") }
        findViewById<View>(R.id.navBiblioteca).setOnClickListener { irASeccion("biblioteca") }
        findViewById<View>(R.id.navIdentificar).setOnClickListener { irASeccion("identificar") }
        findViewById<View>(R.id.navCuenta).setOnClickListener { }
        mini.setOnClickListener { irASeccion("inicio") }
        findViewById<MaterialButton>(R.id.miniBoton).setOnClickListener {
            val reproductor = controlador ?: return@setOnClickListener
            if (reproductor.playWhenReady) {
                reproductor.pause()
            } else {
                reproductor.prepare()
                reproductor.play()
            }
        }
    }

    override fun onStart() {
        super.onStart()
        Conexion.iniciar(this)
        cancelarOyenteConexion = Conexion.registrarOyente {
            runOnUiThread {
                if (!isFinishing && !isDestroyed) refrescarPantalla()
            }
        }
        refrescarAvisoConexion()
        if (desdeBienvenida) return
        val ficha = SessionToken(this, ComponentName(this, RadioService::class.java))
        val futuro = MediaController.Builder(this, ficha).buildAsync()
        controladorFuturo = futuro
        futuro.addListener({
            try {
                controlador = futuro.get().also { it.addListener(oyenteReproductor) }
                refrescarMini()
            } catch (_: Exception) {
            }
        }, MoreExecutors.directExecutor())
    }

    override fun onStop() {
        cancelarOyenteConexion?.invoke()
        cancelarOyenteConexion = null
        controlador?.removeListener(oyenteReproductor)
        controladorFuturo?.let { MediaController.releaseFuture(it) }
        controlador = null
        controladorFuturo = null
        super.onStop()
    }

    private fun refrescarMini() {
        val reproductor = controlador ?: return
        val quiereSonar = reproductor.playWhenReady
        val etiqueta: String
        val colorPunto: Int
        when {
            quiereSonar && !Conexion.hayConexion(this) && !reproductor.isPlaying -> {
                etiqueta = "SIN CONEXIÓN"
                colorPunto = Color.parseColor("#FBBF24")
            }
            reproductor.playerError != null && reproductor.playWhenReady -> {
                etiqueta = "RECONECTANDO"
                colorPunto = Color.parseColor("#FBBF24")
            }
            quiereSonar && reproductor.playbackState == Player.STATE_BUFFERING -> {
                etiqueta = "CONECTANDO"
                colorPunto = Color.parseColor("#FBBF24")
            }
            !reproductor.playWhenReady &&
                reproductor.playbackState != Player.STATE_IDLE -> {
                etiqueta = "EN PAUSA"
                colorPunto = Color.parseColor("#ABA596")
            }
            reproductor.isPlaying -> {
                etiqueta = "EN DIRECTO"
                colorPunto = Color.parseColor("#C8FF2E")
            }
            else -> {
                etiqueta = "EN ESPERA"
                colorPunto = Color.parseColor("#ABA596")
            }
        }
        findViewById<TextView>(R.id.miniEstado).text = etiqueta
        val titulo = reproductor.mediaMetadata.title?.toString().orEmpty()
        findViewById<TextView>(R.id.miniTitulo).text =
            if (titulo.isBlank() || titulo == "KEBRAO") "Breakbeat 24/7" else titulo
        findViewById<View>(R.id.miniPunto).background.mutate().setTint(colorPunto)
        findViewById<MaterialButton>(R.id.miniBoton).setIconResource(
            if (quiereSonar) R.drawable.ic_pause_negro else R.drawable.ic_play_negro
        )
    }

    private fun refrescarAvisoConexion() {
        if (!::avisoConexionCuenta.isInitialized) return
        val pendientes = Cuenta.pendientes(this)
        val texto = when (Conexion.estado(this)) {
            EstadoConexion.SIN_CONEXION ->
                "Sin conexión. Puedes seguir usando tu biblioteca y tus " +
                    "estadísticas en este móvil; los cambios se sincronizarán " +
                    "solos al volver la conexión." +
                    if (pendientes > 0) {
                        " Hay $pendientes " +
                            if (pendientes == 1) {
                                "cambio esperando."
                            } else {
                                "cambios esperando."
                            }
                    } else {
                        ""
                    }
            EstadoConexion.RECONECTANDO ->
                "Reconectando… La sincronización volverá sola en cuanto la " +
                    "conexión responda."
            EstadoConexion.CONECTADO ->
                if (pendientes > 0) {
                    "Sincronizando tus cambios con tu cuenta…"
                } else {
                    ""
                }
        }
        avisoConexionCuenta.text = texto
        avisoConexionCuenta.visibility =
            if (texto.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun prepararRecorteFoto(uri: Uri) {
        Thread {
            val mapa = try {
                FotoPerfil.prepararParaRecorte(this, uri)
            } catch (_: Exception) {
                null
            }
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (mapa == null) {
                    mostrarError("No se ha podido leer esa imagen. Elige otra foto.")
                } else {
                    mostrarDialogoRecorte(mapa)
                }
            }
        }.start()
    }

    private fun mostrarDialogoRecorte(mapa: android.graphics.Bitmap) {
        val vistaRecorte = VistaRecorte(this).apply {
            this.mapa = mapa
            contentDescription =
                "Recorte de tu foto. Arrastra para encuadrarla dentro del círculo."
        }
        val ampliacion = android.widget.SeekBar(this).apply {
            max = 200
            progress = 0
            contentDescription = "Ampliar la foto"
            setOnSeekBarChangeListener(object : android.widget.SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(
                    barra: android.widget.SeekBar?,
                    progreso: Int,
                    desdeUsuario: Boolean
                ) {
                    vistaRecorte.ampliacion = 1f + progreso / 100f
                }

                override fun onStartTrackingTouch(barra: android.widget.SeekBar?) = Unit
                override fun onStopTrackingTouch(barra: android.widget.SeekBar?) = Unit
            })
        }
        val ayuda = TextView(this).apply {
            text = "Arrastra la foto para encuadrarla y ajusta la ampliación si lo necesitas."
            textSize = 13f
            setTextColor(Color.parseColor("#ABA596"))
            setPadding(0, dp(10), 0, dp(4))
        }
        val contenido = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(4))
            addView(vistaRecorte)
            addView(ayuda)
            addView(ampliacion)
        }
        AlertDialog.Builder(this)
            .setTitle("Tu foto de perfil")
            .setView(contenido)
            .setPositiveButton("Usar esta foto") { _, _ ->
                val recorte = vistaRecorte.recorteCuadrado()
                if (recorte == null) {
                    mostrarError("No se ha podido preparar la foto. Inténtalo de nuevo.")
                } else {
                    guardarFotoRecortada(recorte)
                }
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun guardarFotoRecortada(recorte: android.graphics.Bitmap) {
        if (operando) return
        if (!Cuenta.haySesion(this)) {
            Thread {
                val datosUrl = FotoPerfil.datosUrlDe(FotoPerfil.comprimir(recorte))
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    Cuenta.guardarFotoLocal(this, datosUrl)
                    refrescarPantalla()
                    mostrarMensaje(
                        "Foto guardada solo en este móvil. Con una cuenta se " +
                            "guardará en tu perfil y se verá en el ranking."
                    )
                }
            }.start()
            return
        }
        operar(
            accion = {
                val datosUrl = FotoPerfil.datosUrlDe(FotoPerfil.comprimir(recorte))
                Cuenta.subirFoto(this, datosUrl)
            },
            exito = { subida ->
                refrescarPantalla()
                mostrarMensaje(
                    if (subida) {
                        "Foto guardada en tu cuenta. Se verá en tu perfil y, " +
                            "si apareces en él, también en el ranking."
                    } else {
                        "Sin conexión: tu foto se ha guardado en este móvil y " +
                            "se subirá sola al volver la conexión."
                    }
                )
            },
            textoCarga = "Guardando tu foto…"
        )
    }

    private fun confirmarQuitarFoto() {
        if (operando || Cuenta.fotoActual(this) == null) return
        AlertDialog.Builder(this)
            .setTitle("Quitar tu foto")
            .setMessage(
                if (Cuenta.haySesion(this)) {
                    "Tu perfil volverá a mostrar tu inicial y tu foto dejará " +
                        "de verse en el ranking."
                } else {
                    "Tu perfil volverá a mostrar tu inicial en este móvil."
                }
            )
            .setPositiveButton("Quitar foto") { _, _ -> quitarFotoPerfil() }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun quitarFotoPerfil() {
        if (!Cuenta.haySesion(this)) {
            Cuenta.guardarFotoLocal(this, null)
            refrescarPantalla()
            mostrarMensaje("Foto quitada. Tu perfil muestra tu inicial.")
            return
        }
        operar(
            accion = { Cuenta.quitarFoto(this) },
            exito = { quitada ->
                refrescarPantalla()
                mostrarMensaje(
                    if (quitada) {
                        "Foto quitada. Tu perfil muestra tu inicial."
                    } else {
                        "Sin conexión: la foto se quitará de tu cuenta sola " +
                            "al volver la conexión."
                    }
                )
            },
            textoCarga = "Quitando tu foto…"
        )
    }

    private fun guardarNombrePerfil() {
        if (operando) return
        val nombre = campoNombrePerfil.text?.toString()?.trim() ?: ""
        if (nombre.length > 60) {
            mostrarErrorCampo(
                contenedorNombrePerfil,
                "El nombre es demasiado largo: máximo 60 caracteres."
            )
            return
        }
        mostrarErrorCampo(contenedorNombrePerfil, null)
        ocultarTeclado()
        if (Cuenta.debeCambiarContrasena(this)) {
            mostrarCambioObligatorio()
            mostrarError(EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO)
            return
        }
        if (Cuenta.haySesion(this)) {
            operar(
                accion = { Cuenta.actualizarNombre(this, nombre) },
                exito = {
                    refrescarPantalla()
                    mostrarMensaje(
                        if (Conexion.estado(this) == EstadoConexion.CONECTADO &&
                            Cuenta.pendientes(this) == 0
                        ) {
                            "Nombre guardado en tu cuenta."
                        } else {
                            "Nombre guardado en este móvil. Se sincronizará " +
                                "solo al volver la conexión."
                        }
                    )
                },
                textoCarga = "Guardando tu nombre…"
            )
        } else {
            Cuenta.guardarNombreLocal(this, nombre)
            refrescarPantalla()
            mostrarMensaje(
                "Nombre guardado en este móvil. Con una cuenta se sincronizará " +
                    "en tus dispositivos."
            )
        }
    }

    private fun refrescarPerfil() {
        val modo = Cuenta.estado(this)
        val usuario = Cuenta.usuarioActual(this)
        val nombreGuardado = when (modo) {
            ModoCuenta.CON_SESION -> usuario?.nombre?.trim() ?: ""
            else -> Cuenta.nombreLocal(this)
        }
        val nombreMostrado = when {
            nombreGuardado.isNotBlank() -> nombreGuardado
            modo == ModoCuenta.CON_SESION ->
                usuario?.correo?.substringBefore("@")?.ifBlank { "Tu cuenta" } ?: "Tu cuenta"
            modo == ModoCuenta.INVITADO -> "Invitado"
            else -> "Sin cuenta"
        }
        nombrePerfil.text = nombreMostrado
        avatarPerfil.text = nombreMostrado.firstOrNull()?.uppercase() ?: "K"
        val mapaFoto = FotoPerfil.mapaDesdeDatosUrl(Cuenta.fotoActual(this))
        if (mapaFoto != null) {
            fotoPerfil.setImageBitmap(mapaFoto)
            fotoPerfil.visibility = View.VISIBLE
        } else {
            fotoPerfil.setImageBitmap(null)
            fotoPerfil.visibility = View.GONE
        }
        botonCambiarFoto.text = if (mapaFoto != null) "Cambiar foto" else "Poner foto"
        botonQuitarFoto.visibility = if (mapaFoto != null) View.VISIBLE else View.GONE
        ayudaFotoPerfil.text = when (modo) {
            ModoCuenta.CON_SESION ->
                "Tu foto se guarda en tu cuenta y se ve en tu perfil y, si " +
                    "apareces en él, también en el ranking."
            ModoCuenta.INVITADO ->
                "Como invitado, tu foto se guarda solo en este móvil."
            ModoCuenta.SIN_SESION ->
                "Tu foto se guarda solo en este móvil hasta que crees una cuenta."
        }
        correoPerfil.text = when (modo) {
            ModoCuenta.CON_SESION -> usuario?.correo ?: ""
            ModoCuenta.INVITADO -> "Perfil local, solo en este móvil"
            ModoCuenta.SIN_SESION -> "Tu escucha se guarda solo en este móvil"
        }
        estadoPerfil.text = when {
            modo == ModoCuenta.CON_SESION && Cuenta.debeCambiarContrasena(this) ->
                "Cambio de contraseña obligatorio"
            modo == ModoCuenta.CON_SESION && Cuenta.hayEleccionPendiente(this) ->
                "Sesión iniciada · elección de datos pendiente"
            modo == ModoCuenta.CON_SESION -> "Sesión iniciada · sincronización activada"
            modo == ModoCuenta.INVITADO -> "Modo invitado"
            else -> "Sin sesión"
        }
        if (!campoNombrePerfil.hasFocus() &&
            campoNombrePerfil.text?.toString() != nombreGuardado
        ) {
            campoNombrePerfil.setText(nombreGuardado)
        }
        contenedorNombrePerfil.helperText = if (modo == ModoCuenta.CON_SESION) {
            "Se guarda en tu cuenta."
        } else {
            "Solo se guarda en este móvil."
        }
        botonCrearCuentaPerfil.visibility =
            if (modo == ModoCuenta.CON_SESION) View.GONE else View.VISIBLE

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
        val textoEscucha = when {
            datos.escuchaTotalMs == 0L -> "todavía sin escucha registrada"
            minutosTotales < 60 -> "$minutosTotales min de escucha"
            minutosTotales % 60L == 0L -> "${minutosTotales / 60} h de escucha"
            else -> "${minutosTotales / 60} h ${minutosTotales % 60} min de escucha"
        }
        val temas = HistorialTemas.leer(this)
        val totalMeGusta = temas.count { it.favorito }
        resumenPerfil.text = buildString {
            append("Racha: ")
            append(if (racha == 1) "1 día" else "$racha días")
            append(" · ")
            append(textoEscucha)
            append("\nBiblioteca: ")
            append(if (temas.size == 1) "1 canción" else "${temas.size} canciones")
            append(" · ")
            append(if (totalMeGusta == 1) "1 en Me gusta" else "$totalMeGusta en Me gusta")
            append(" · ")
            append(
                if (datos.identificacionesCorrectas == 1) "1 identificada"
                else "${datos.identificacionesCorrectas} identificadas"
            )
        }

        val preferenciasRadio = getSharedPreferences(RadioService.PREFS, Context.MODE_PRIVATE)
        val nombreEq = when (preferenciasRadio.getInt(RadioService.KEY_EQ, RadioService.EQ_NATURAL)) {
            RadioService.EQ_CLARITY -> "Nitidez"
            RadioService.EQ_BASS -> "Graves"
            RadioService.EQ_VOICE -> "Voz"
            else -> "Natural"
        }
        val ganancia = preferenciasRadio.getInt(
            RadioService.KEY_GAIN_DB, RadioService.DEFAULT_GAIN_DB
        )
        val automatico = preferenciasRadio.getBoolean(RadioService.PREF_AUTOMATICO, false)
        val intervalo = preferenciasRadio.getInt(
            RadioService.PREF_INTERVALO, RadioService.INTERVALO_POR_DEFECTO_MIN
        )
        preferenciasPerfil.text = "Preferencias: ecualizador $nombreEq · ganancia +$ganancia dB · " +
            if (automatico) {
                "identificación automática cada $intervalo min"
            } else {
                "identificación automática desactivada"
            }

        sincronizacionPerfil.text = when (modo) {
            ModoCuenta.CON_SESION -> {
                val ultima = Cuenta.ultimaSincronizacion(this)
                val error = Cuenta.ultimoErrorSincronizacion(this)
                when {
                    Cuenta.debeCambiarContrasena(this) ->
                        "Sincronización en pausa: cambia tu contraseña para " +
                            "volver a sincronizar. Tu biblioteca sigue en este móvil."
                    Cuenta.hayEleccionPendiente(this) ->
                        "Sincronización en pausa: no se subirá nada de este móvil " +
                            "hasta que elijas. Pulsa «Sincronizar ahora» para elegir."
                    Conexion.estado(this) == EstadoConexion.SIN_CONEXION ->
                        "Sincronización: sin conexión. Tu biblioteca y tus " +
                            "estadísticas siguen en este móvil y se sincronizarán " +
                            "solas al volver la conexión."
                    Conexion.estado(this) == EstadoConexion.RECONECTANDO ->
                        "Sincronización: reconectando… Volverá sola en cuanto " +
                            "la conexión responda."
                    Cuenta.pendientes(this) > 0 ->
                        "Sincronización: guardando tus cambios en tu cuenta…"
                    error.isNotBlank() -> "Sincronización: última vez falló ($error). " +
                        "Se reintentará más tarde."
                    ultima in 1L..253_402_300_799_999L ->
                        "Sincronización: sincronizado · última el " +
                            SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("es", "ES"))
                                .format(Date(ultima))
                    else -> "Sincronización: todavía no se ha sincronizado."
                }
            }
            ModoCuenta.INVITADO ->
                "Sincronización: desactivada como invitado. Crea una cuenta cuando " +
                    "quieras llevar tu biblioteca a otros dispositivos."
            ModoCuenta.SIN_SESION ->
                "Sincronización: desactivada. Inicia sesión o crea una cuenta para activarla."
        }
    }

    private fun aplicarModoAcceso() {
        grupoModoAcceso.check(
            if (creandoCuenta) R.id.botonModoCrearCuenta else R.id.botonModoIniciarSesion
        )
        tituloAcceso.text = if (creandoCuenta) "Crea tu cuenta" else "Bienvenido de nuevo"
        descripcionAcceso.text = if (creandoCuenta) {
            "Tu biblioteca, tus estadísticas y tus ajustes se sincronizarán en tus dispositivos."
        } else {
            "Inicia sesión para sincronizar tu biblioteca, tus estadísticas y tus ajustes."
        }
        botonAccesoPrincipal.text = if (creandoCuenta) "Crear cuenta" else "Iniciar sesión"
        contenedorNombre.visibility = if (creandoCuenta) View.VISIBLE else View.GONE
        botonOlvidasteContrasena.visibility = if (creandoCuenta) View.GONE else View.VISIBLE
        contenedorCorreo.helperText = if (creandoCuenta) {
            "Será el correo con el que entrarás en KEBRAO."
        } else {
            "El correo de tu cuenta de KEBRAO."
        }
        campoContrasena.setAutofillHints(
            if (creandoCuenta) "newPassword" else "password"
        )
        campoContrasena.imeOptions =
            if (creandoCuenta) EditorInfo.IME_ACTION_NEXT else EditorInfo.IME_ACTION_DONE
        actualizarAyudaContrasena()
        if (intentoAcceso) {
            validarAcceso(mostrarErrores = true, enfocarPrimero = false)
        } else {
            mostrarErrorCampo(contenedorCorreo, null)
            mostrarErrorCampo(contenedorContrasena, null)
            mostrarErrorCampo(contenedorNombre, null)
        }
    }

    private fun refrescarPantalla() {
        val modo = Cuenta.estado(this)
        seccionInvitado.visibility = if (modo == ModoCuenta.INVITADO) View.VISIBLE else View.GONE
        seccionAcceso.visibility = if (modo == ModoCuenta.CON_SESION) View.GONE else View.VISIBLE
        seccionSesion.visibility = if (modo == ModoCuenta.CON_SESION) View.VISIBLE else View.GONE
        botonCerrarSesion.visibility =
            if (modo == ModoCuenta.CON_SESION) View.VISIBLE else View.GONE
        filaRankingCuenta.visibility =
            if (modo == ModoCuenta.CON_SESION) View.VISIBLE else View.GONE
        refrescarResumenesAjustes()
        val mostrarInvitado = modo == ModoCuenta.SIN_SESION
        botonInvitado.visibility = if (mostrarInvitado) View.VISIBLE else View.GONE
        textoSeparadorInvitado.visibility = if (mostrarInvitado) View.VISIBLE else View.GONE
        textoNotaInvitado.visibility = if (mostrarInvitado) View.VISIBLE else View.GONE
        subtitulo.text = when {
            modo == ModoCuenta.CON_SESION && Cuenta.debeCambiarContrasena(this) ->
                "Cambia tu contraseña para seguir usando tu cuenta. " +
                    "Tu biblioteca de este móvil no se pierde."
            modo == ModoCuenta.CON_SESION ->
                "Tu biblioteca, tus estadísticas y tus ajustes se sincronizan con tu cuenta."
            modo == ModoCuenta.INVITADO ->
                "Estás como invitado. Crea una cuenta o inicia sesión cuando quieras sincronizar."
            else ->
                "Sincroniza tu biblioteca, tus estadísticas y tus ajustes, o entra como invitado."
        }
        if (modo == ModoCuenta.CON_SESION) {
            interruptorRanking.isChecked = Cuenta.aparecerEnRanking(this)
            val usuario = Cuenta.usuarioActual(this)
            textoNombreCuenta.text = usuario?.nombre?.ifBlank { usuario.correo } ?: ""
            textoCorreoCuenta.text = usuario?.correo ?: ""
            val ultima = Cuenta.ultimaSincronizacion(this)
            textoUltimaSincronizacion.text = if (ultima in 1L..253_402_300_799_999L) {
                "Última sincronización: " +
                    SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("es", "ES")).format(Date(ultima))
            } else {
                "Todavía no se ha sincronizado."
            }
            val error = Cuenta.ultimoErrorSincronizacion(this)
            textoErrorSincronizacion.text = when {
                Cuenta.debeCambiarContrasena(this) ->
                    EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO
                Cuenta.hayEleccionPendiente(this) ->
                    "Elección pendiente: no se subirá nada de este móvil hasta que " +
                        "elijas pasarlo a tu cuenta o empezar solo con la cuenta."
                error.isBlank() -> ""
                else -> "Última sincronización fallida: $error"
            }
            textoErrorSincronizacion.visibility =
                if (textoErrorSincronizacion.text.isBlank()) View.GONE else View.VISIBLE
        }
        refrescarPerfil()
        refrescarAvisoConexion()
        aplicarRestriccionesCambioObligatorio()
    }

    private fun aplicarRestriccionesCambioObligatorio() {
        val obligatorio = Cuenta.debeCambiarContrasena(this)
        avisoCambioObligatorio.visibility = if (obligatorio) View.VISIBLE else View.GONE
        interruptorRanking.isEnabled = !obligatorio
        if (!obligatorio) return
        seccionCambiarContrasena.visibility = View.VISIBLE
        seccionBorrarCuenta.visibility = View.GONE
        listOf(
            R.id.botonSincronizar,
            R.id.botonCambiarCuenta,
            R.id.botonGuardarNombre,
            R.id.botonCambiarFoto,
            R.id.botonQuitarFoto
        ).forEach { identificador ->
            findViewById<MaterialButton>(identificador).isEnabled = false
        }
        campoNombrePerfil.isEnabled = false
        contenedorNombrePerfil.isEnabled = false
    }

    private fun mostrarCambioObligatorio() {
        refrescarPantalla()
        desplazamiento.post {
            desplazamiento.smoothScrollTo(0, seccionSesion.top + avisoCambioObligatorio.top)
            campoContrasenaActual.requestFocus()
        }
    }

    private fun cargarPerfil() {
        Thread {
            var sesionCaducada = false
            var cuentaBloqueada = false
            try {
                Cuenta.perfil(this)
            } catch (excepcion: ExcepcionCuenta) {
                sesionCaducada = excepcion.codigo == 401
                cuentaBloqueada = EstadoCuenta.esBloqueada(excepcion.codigoApi)
            } catch (_: Exception) {
            }
            runOnUiThread {
                if (!isFinishing && !isDestroyed) {
                    refrescarPantalla()
                    when {
                        cuentaBloqueada -> {
                            campoContrasena.text?.clear()
                            mostrarError(
                                EstadoCuenta.MENSAJE_BLOQUEADA +
                                    " Tu biblioteca sigue en este móvil.",
                                desplazarAlPrincipio = true
                            )
                        }
                        sesionCaducada ->
                            mostrarError("Tu sesión ha caducado. Inicia sesión de nuevo.")
                        Cuenta.debeCambiarContrasena(this) -> {
                            mostrarCambioObligatorio()
                            mostrarError(EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO)
                        }
                    }
                }
            }
        }.start()
    }

    private fun prepararValidaciones() {
        registrarValidacion(campoCorreo, contenedorCorreo, { intentoAcceso }) {
            errorCorreo(campoCorreo.text?.toString()?.trim() ?: "")
        }
        registrarValidacion(campoContrasena, contenedorContrasena, { intentoAcceso }) {
            actualizarAyudaContrasena()
            errorContrasenaAcceso(campoContrasena.text?.toString() ?: "")
        }
        registrarValidacion(campoNombre, contenedorNombre, { intentoAcceso }) {
            errorNombre(campoNombre.text?.toString()?.trim() ?: "")
        }
        registrarValidacion(
            campoContrasenaActual, contenedorContrasenaActual, { intentoCambioContrasena }
        ) {
            if ((campoContrasenaActual.text?.length ?: 0) == 0) {
                "Escribe tu contraseña actual."
            } else {
                null
            }
        }
        registrarValidacion(
            campoContrasenaNueva, contenedorContrasenaNueva, { intentoCambioContrasena }
        ) {
            if (contenedorContrasenaNuevaRepetida.error != null) {
                mostrarErrorCampo(
                    contenedorContrasenaNuevaRepetida,
                    errorContrasenaRepetida()
                )
            }
            errorContrasenaNueva(
                campoContrasenaActual.text?.toString() ?: "",
                campoContrasenaNueva.text?.toString() ?: ""
            )
        }
        registrarValidacion(
            campoContrasenaNuevaRepetida,
            contenedorContrasenaNuevaRepetida,
            { intentoCambioContrasena }
        ) {
            errorContrasenaRepetida()
        }
        registrarValidacion(
            campoContrasenaBorrar, contenedorContrasenaBorrar, { intentoBorrarCuenta }
        ) {
            if ((campoContrasenaBorrar.text?.length ?: 0) == 0) {
                "Escribe tu contraseña para borrar la cuenta."
            } else {
                null
            }
        }
    }

    private fun registrarValidacion(
        campo: TextInputEditText,
        contenedor: TextInputLayout,
        intentoRealizado: () -> Boolean,
        validador: () -> String?
    ) {
        campo.doAfterTextChanged {
            if (contenedor.error != null || intentoRealizado()) {
                mostrarErrorCampo(contenedor, validador())
            } else {
                validador()
            }
        }
        campo.setOnFocusChangeListener { _, tieneFoco ->
            if (!tieneFoco && ((campo.text?.length ?: 0) > 0 || intentoRealizado())) {
                mostrarErrorCampo(contenedor, validador())
            }
        }
    }

    private fun mostrarErrorCampo(contenedor: TextInputLayout, error: String?) {
        contenedor.error = error
        contenedor.isErrorEnabled = error != null
    }

    private fun errorCorreo(correo: String): String? = when {
        correo.isBlank() -> "Escribe tu correo electrónico."
        !Patterns.EMAIL_ADDRESS.matcher(correo).matches() ->
            "Revisa el correo: parece que le falta algo, como la arroba o el dominio."
        else -> null
    }

    private fun errorContrasenaAcceso(contrasena: String): String? = when {
        contrasena.isEmpty() -> "Escribe tu contraseña."
        creandoCuenta && contrasena.length < 8 ->
            "La contraseña necesita al menos 8 caracteres."
        else -> null
    }

    private fun errorNombre(nombre: String): String? =
        if (nombre.length > 60) "El nombre es demasiado largo: máximo 60 caracteres." else null

    private fun errorContrasenaNueva(actual: String, nueva: String): String? = when {
        nueva.isEmpty() -> "Escribe la contraseña nueva."
        nueva.length < 8 -> "La contraseña nueva necesita al menos 8 caracteres."
        actual.isNotEmpty() && nueva == actual ->
            "La contraseña nueva debe ser distinta de la actual."
        else -> null
    }

    private fun errorContrasenaRepetida(): String? {
        val nueva = campoContrasenaNueva.text?.toString() ?: ""
        val repetida = campoContrasenaNuevaRepetida.text?.toString() ?: ""
        return when {
            repetida.isEmpty() -> "Repite la contraseña nueva."
            nueva != repetida -> "Las contraseñas no coinciden. Revísalas."
            else -> null
        }
    }

    private fun actualizarAyudaContrasena() {
        if (!creandoCuenta) {
            contenedorContrasena.helperText = null
            return
        }
        val longitud = campoContrasena.text?.length ?: 0
        contenedorContrasena.helperText = when {
            longitud == 0 -> "Mínimo 8 caracteres."
            longitud < 8 -> {
                val faltan = 8 - longitud
                if (faltan == 1) "Te falta 1 carácter." else "Te faltan $faltan caracteres."
            }
            else -> "Contraseña válida."
        }
    }

    private fun prepararTeclado() {
        campoContrasena.setOnEditorActionListener { _, accion, _ ->
            if (!creandoCuenta && accion == EditorInfo.IME_ACTION_DONE) {
                acceder()
                true
            } else {
                false
            }
        }
        campoNombre.setOnEditorActionListener { _, accion, _ ->
            if (accion == EditorInfo.IME_ACTION_DONE) {
                acceder()
                true
            } else {
                false
            }
        }
        campoContrasenaNuevaRepetida.setOnEditorActionListener { _, accion, _ ->
            if (accion == EditorInfo.IME_ACTION_DONE) {
                cambiarContrasena()
                true
            } else {
                false
            }
        }
        campoContrasenaBorrar.setOnEditorActionListener { _, accion, _ ->
            if (accion == EditorInfo.IME_ACTION_DONE) {
                confirmarBorrarCuenta()
                true
            } else {
                false
            }
        }
    }

    private fun ocultarTeclado() {
        val teclado = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        teclado?.hideSoftInputFromWindow(currentFocus?.windowToken, 0)
    }

    private fun validarAcceso(mostrarErrores: Boolean, enfocarPrimero: Boolean): Boolean {
        val correo = campoCorreo.text?.toString()?.trim() ?: ""
        val contrasena = campoContrasena.text?.toString() ?: ""
        val nombre = campoNombre.text?.toString()?.trim() ?: ""
        val errores = listOf(
            contenedorCorreo to errorCorreo(correo),
            contenedorContrasena to errorContrasenaAcceso(contrasena),
            contenedorNombre to if (creandoCuenta) errorNombre(nombre) else null
        )
        if (mostrarErrores) {
            errores.forEach { (contenedor, error) -> mostrarErrorCampo(contenedor, error) }
        }
        val primerError = errores.firstOrNull { it.second != null }
        if (primerError != null && enfocarPrimero) {
            primerError.first.editText?.requestFocus()
            primerError.second?.let { primerError.first.announceForAccessibility(it) }
        }
        return primerError == null
    }

    private fun acceder() {
        if (operando) return
        intentoAcceso = true
        if (!validarAcceso(mostrarErrores = true, enfocarPrimero = true)) return
        ocultarTeclado()
        val correo = campoCorreo.text?.toString()?.trim() ?: ""
        val contrasena = campoContrasena.text?.toString() ?: ""
        val nombre = campoNombre.text?.toString()?.trim() ?: ""
        val crear = creandoCuenta
        operar(
            accion = {
                if (crear) {
                    Cuenta.registrar(this, correo, contrasena, nombre)
                } else {
                    Cuenta.iniciarSesion(this, correo, contrasena)
                }
            },
            exito = {
                campoContrasena.text?.clear()
                intentoAcceso = false
                trasAcceso(crear)
            },
            textoCarga = if (crear) "Creando tu cuenta…" else "Iniciando sesión…",
            mensajeError = { excepcion -> mensajeErrorAcceso(excepcion, crear) }
        )
    }

    private fun mensajeErrorAcceso(excepcion: ExcepcionCuenta, crear: Boolean): String = when {
        EstadoCuenta.esBloqueada(excepcion.codigoApi) -> {
            campoContrasena.text?.clear()
            EstadoCuenta.MENSAJE_BLOQUEADA
        }
        excepcion.codigo == 429 || excepcion.codigo >= 500 || excepcion.codigo == 0 ->
            excepcion.message ?: "No se ha podido completar la operación. Inténtalo de nuevo."
        crear ->
            "No se ha podido crear la cuenta con esos datos. Si ya tienes una cuenta, " +
                "inicia sesión; si no, revisa el correo y la contraseña e inténtalo de nuevo."
        else -> "Correo o contraseña incorrectos. Revísalos e inténtalo de nuevo."
    }

    private fun trasAcceso(cuentaNueva: Boolean) {
        refrescarPantalla()
        eleccionCuentaNueva = cuentaNueva
        if (Cuenta.debeCambiarContrasena(this)) {
            pendienteEntrarALaRadio = false
            mostrarCambioObligatorio()
            mostrarError(EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO)
            return
        }
        pendienteEntrarALaRadio = desdeBienvenida
        if (!Cuenta.hayDatosLocalesPrevios(this)) {
            Cuenta.autorizarPasarLocal(this)
            sincronizarAhora(
                if (cuentaNueva) "Cuenta creada. Sincronizando…" else "Sesión iniciada. Sincronizando…"
            )
            return
        }
        mostrarEleccionFusion(cuentaNueva)
    }

    private fun mostrarEleccionFusion(cuentaNueva: Boolean) {
        if (dialogoEleccionVisible || isFinishing || isDestroyed) return
        eleccionCuentaNueva = cuentaNueva
        val totalLocal = HistorialTemas.leer(this).size
        val nombreCanciones = if (totalLocal == 1) "canción guardada" else "canciones guardadas"
        val descripcionLocal = if (totalLocal > 0) {
            "En este móvil hay $totalLocal $nombreCanciones, además de tus " +
                "estadísticas y ajustes. "
        } else {
            "En este móvil hay datos locales (estadísticas, ajustes o canciones " +
                "borradas). "
        }
        dialogoEleccionVisible = true
        val dialogo = AlertDialog.Builder(this)
            .setTitle(if (cuentaNueva) "Cuenta creada" else "Sesión iniciada")
            .setMessage(
                descripcionLocal +
                    "¿Los pasamos a tu cuenta o empiezas solo con lo que haya en la cuenta? " +
                    "Si eliges «Ahora no», no se subirá nada hasta que lo decidas."
            )
            .setPositiveButton("Pasar a mi cuenta") { _, _ ->
                Cuenta.autorizarPasarLocal(this)
                sincronizarAhora("Pasando tus datos a tu cuenta…")
            }
            .setNegativeButton("Solo la cuenta") { _, _ ->
                confirmarDescartarLocal(totalLocal)
            }
            .setNeutralButton("Ahora no") { _, _ ->
                if (pendienteEntrarALaRadio) {
                    pendienteEntrarALaRadio = false
                    entrarALaRadio()
                } else {
                    mostrarMensaje(
                        "Sesión iniciada. No se subirá nada de este móvil hasta que " +
                            "elijas; puedes hacerlo con «Sincronizar ahora»."
                    )
                    refrescarPantalla()
                }
            }
            .setCancelable(false)
            .create()
        dialogo.setOnDismissListener { dialogoEleccionVisible = false }
        dialogo.show()
    }

    private fun confirmarDescartarLocal(totalLocal: Int) {
        val nombreCanciones = if (totalLocal == 1) "la canción" else "las $totalLocal canciones"
        val descripcionBorrado = if (totalLocal > 0) {
            "Se borrarán $nombreCanciones, las estadísticas y los ajustes de este " +
                "móvil y se cargará lo de tu cuenta. "
        } else {
            "Se borrarán las estadísticas, los ajustes y demás datos locales de " +
                "este móvil y se cargará lo de tu cuenta. "
        }
        dialogoEleccionVisible = true
        val dialogo = AlertDialog.Builder(this)
            .setTitle("¿Empezar solo con la cuenta?")
            .setMessage(descripcionBorrado + "Esto no se puede deshacer.")
            .setPositiveButton("Borrar y cargar la cuenta") { _, _ ->
                operar(
                    accion = { Cuenta.descargarSoloCuenta(this) },
                    exito = { exito ->
                        refrescarPantalla()
                        if (pendienteEntrarALaRadio) {
                            pendienteEntrarALaRadio = false
                            entrarALaRadio()
                        } else if (exito) {
                            mostrarMensaje("Datos de tu cuenta cargados en este móvil.")
                        } else {
                            mostrarError(
                                Cuenta.ultimoErrorSincronizacion(this).ifBlank {
                                    "No se ha podido cargar tu cuenta. No se subirá nada " +
                                        "local; se reintentará solo la descarga."
                                }
                            )
                        }
                    }
                )
            }
            .setNegativeButton("Cancelar") { _, _ ->
                if (pendienteEntrarALaRadio) {
                    pendienteEntrarALaRadio = false
                    entrarALaRadio()
                } else {
                    mostrarMensaje(
                        "No se ha borrado ni subido nada. La elección queda pendiente; " +
                            "puedes hacerla con «Sincronizar ahora»."
                    )
                    refrescarPantalla()
                }
            }
            .setCancelable(false)
            .create()
        dialogo.setOnDismissListener { dialogoEleccionVisible = false }
        dialogo.show()
    }

    private fun sincronizarAhora(mensajePrevio: String? = null) {
        if (Cuenta.debeCambiarContrasena(this)) {
            mostrarCambioObligatorio()
            mostrarError(EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO)
            return
        }
        if (Cuenta.hayEleccionPendiente(this)) {
            mostrarEleccionFusion(eleccionCuentaNueva)
            return
        }
        if (mensajePrevio != null) mostrarMensaje(mensajePrevio)
        operar(
            accion = { Cuenta.sincronizar(this, true) },
            exito = { exito ->
                refrescarPantalla()
                if (pendienteEntrarALaRadio) {
                    pendienteEntrarALaRadio = false
                    if (!exito) {
                        Toast.makeText(
                            this,
                            if (!Cuenta.haySesion(this)) {
                                EstadoCuenta.MENSAJE_BLOQUEADA
                            } else {
                                "Sesión iniciada. La sincronización se reintentará más tarde."
                            },
                            Toast.LENGTH_LONG
                        ).show()
                    }
                    entrarALaRadio()
                } else if (exito) {
                    mostrarMensaje("Sincronizado con tu cuenta.")
                } else if (!Cuenta.haySesion(this)) {
                    Cuenta.consumirAvisoBloqueo(this)
                    mostrarError(
                        EstadoCuenta.MENSAJE_BLOQUEADA +
                            " Tu biblioteca sigue en este móvil.",
                        desplazarAlPrincipio = true
                    )
                } else if (Cuenta.debeCambiarContrasena(this)) {
                    mostrarCambioObligatorio()
                    mostrarError(EstadoCuenta.MENSAJE_CAMBIO_OBLIGATORIO)
                } else {
                    mostrarError(
                        Cuenta.ultimoErrorSincronizacion(this).ifBlank {
                            "No se ha podido sincronizar. Se reintentará más tarde."
                        }
                    )
                }
            }
        )
    }

    private fun entrarALaRadio() {
        startActivity(
            Intent(this, MainActivity::class.java).addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
            )
        )
        finish()
    }

    private fun cambiarContrasena() {
        if (operando) return
        intentoCambioContrasena = true
        val actual = campoContrasenaActual.text?.toString() ?: ""
        val nueva = campoContrasenaNueva.text?.toString() ?: ""
        val errores = listOf(
            contenedorContrasenaActual to
                if (actual.isEmpty()) "Escribe tu contraseña actual." else null,
            contenedorContrasenaNueva to errorContrasenaNueva(actual, nueva),
            contenedorContrasenaNuevaRepetida to errorContrasenaRepetida()
        )
        errores.forEach { (contenedor, error) -> mostrarErrorCampo(contenedor, error) }
        val primerError = errores.firstOrNull { it.second != null }
        if (primerError != null) {
            primerError.first.editText?.requestFocus()
            primerError.second?.let { primerError.first.announceForAccessibility(it) }
            return
        }
        ocultarTeclado()
        val eraObligatorio = Cuenta.debeCambiarContrasena(this)
        operar(
            accion = { Cuenta.cambiarContrasena(this, actual, nueva) },
            exito = {
                campoContrasenaActual.text?.clear()
                campoContrasenaNueva.text?.clear()
                campoContrasenaNuevaRepetida.text?.clear()
                intentoCambioContrasena = false
                seccionCambiarContrasena.visibility = View.GONE
                refrescarPantalla()
                if (eraObligatorio) {
                    mostrarMensaje(
                        "Contraseña cambiada. Ya puedes usar tu cuenta y sincronizar."
                    )
                    trasAcceso(eleccionCuentaNueva)
                } else {
                    mostrarMensaje("Contraseña cambiada.")
                }
            },
            mensajeError = { excepcion ->
                if (EstadoCuenta.esBloqueada(excepcion.codigoApi)) {
                    campoContrasenaActual.text?.clear()
                    campoContrasenaNueva.text?.clear()
                    campoContrasenaNuevaRepetida.text?.clear()
                    EstadoCuenta.MENSAJE_BLOQUEADA +
                        " Tu biblioteca sigue en este móvil."
                } else if (excepcion.codigo == 400 || excepcion.codigo == 401) {
                    "No se ha podido cambiar la contraseña. Revisa la actual y que la " +
                        "nueva tenga al menos 8 caracteres."
                } else {
                    excepcion.message ?: "No se ha podido cambiar la contraseña."
                }
            }
        )
    }

    private fun confirmarCambiarCuenta() {
        AlertDialog.Builder(this)
            .setTitle("¿Cambiar de cuenta?")
            .setMessage(
                "Cerraremos la sesión de esta cuenta en este móvil para que inicies " +
                    "sesión con otra. Tu biblioteca seguirá guardada aquí."
            )
            .setPositiveButton("Cambiar de cuenta") { _, _ ->
                operar(
                    accion = { Cuenta.cerrarSesion(this) },
                    exito = {
                        campoCorreo.text?.clear()
                        campoContrasena.text?.clear()
                        campoNombre.text?.clear()
                        intentoAcceso = false
                        creandoCuenta = false
                        aplicarModoAcceso()
                        seccionCambiarContrasena.visibility = View.GONE
                        seccionBorrarCuenta.visibility = View.GONE
                        refrescarPantalla()
                        mostrarMensaje(
                            "Sesión cerrada. Inicia sesión con otra cuenta o entra como invitado."
                        )
                        campoCorreo.requestFocus()
                    }
                )
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun confirmarCerrarSesion() {
        AlertDialog.Builder(this)
            .setTitle("¿Cerrar sesión?")
            .setMessage(
                "Dejarás de sincronizar en este móvil. Tu biblioteca seguirá guardada aquí. " +
                    "Podrás volver a iniciar sesión, crear otra cuenta o entrar como invitado."
            )
            .setPositiveButton("Cerrar sesión") { _, _ ->
                operar(
                    accion = { Cuenta.cerrarSesion(this) },
                    exito = { avisado ->
                        campoContrasena.text?.clear()
                        seccionCambiarContrasena.visibility = View.GONE
                        seccionBorrarCuenta.visibility = View.GONE
                        refrescarPantalla()
                        mostrarMensaje(
                            if (avisado) {
                                "Sesión cerrada."
                            } else {
                                "Sesión cerrada en este móvil. No se ha podido avisar al servidor."
                            }
                        )
                    }
                )
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun confirmarBorrarCuenta() {
        if (operando) return
        intentoBorrarCuenta = true
        val contrasena = campoContrasenaBorrar.text?.toString() ?: ""
        if (contrasena.isEmpty()) {
            mostrarErrorCampo(
                contenedorContrasenaBorrar,
                "Escribe tu contraseña para borrar la cuenta."
            )
            campoContrasenaBorrar.requestFocus()
            return
        }
        mostrarErrorCampo(contenedorContrasenaBorrar, null)
        AlertDialog.Builder(this)
            .setTitle("¿Borrar tu cuenta?")
            .setMessage(
                "Se borrará tu cuenta y los datos sincronizados en el servidor. " +
                    "La biblioteca de este móvil se conservará. Esto no se puede deshacer."
            )
            .setPositiveButton("Borrar cuenta") { _, _ ->
                ocultarTeclado()
                operar(
                    accion = { Cuenta.borrarCuenta(this, contrasena) },
                    exito = {
                        campoContrasenaBorrar.text?.clear()
                        campoContrasena.text?.clear()
                        intentoBorrarCuenta = false
                        seccionBorrarCuenta.visibility = View.GONE
                        refrescarPantalla()
                        mostrarMensaje(
                            "Cuenta borrada. Tu biblioteca sigue guardada en este móvil."
                        )
                    },
                    mensajeError = { excepcion ->
                        if (excepcion.codigo == 400 || excepcion.codigo == 401) {
                            "La contraseña no es correcta. Tu cuenta no se ha borrado."
                        } else {
                            excepcion.message ?: "No se ha podido borrar la cuenta."
                        }
                    }
                )
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun pedirCorreoRecuperacion() {
        val contenedor = TextInputLayout(ContextThemeWrapper(this, R.style.Widget_Kebrao_Campo)).apply {
            hint = "Correo electrónico"
            boxBackgroundMode = TextInputLayout.BOX_BACKGROUND_OUTLINE
            setBoxCornerRadii(dp(14).toFloat(), dp(14).toFloat(), dp(14).toFloat(), dp(14).toFloat())
            helperText = "Si ese correo tiene cuenta, la recuperación quedará preparada."
        }
        val campo = TextInputEditText(contenedor.context).apply {
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            imeOptions = EditorInfo.IME_ACTION_DONE
            setAutofillHints("emailAddress")
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_YES
            setText(campoCorreo.text?.toString()?.trim() ?: "")
            setSelection(text?.length ?: 0)
        }
        contenedor.addView(campo)
        val marco = FrameLayout(this).apply {
            setPadding(dp(24), dp(8), dp(24), 0)
            addView(contenedor)
        }
        campo.doAfterTextChanged {
            if (contenedor.error != null) {
                mostrarErrorCampo(contenedor, errorCorreo(campo.text?.toString()?.trim() ?: ""))
            }
        }
        val dialogo = AlertDialog.Builder(this)
            .setTitle("¿Olvidaste tu contraseña?")
            .setMessage(
                "Escribe el correo de tu cuenta. Ojo: el envío de correos de recuperación " +
                    "todavía no está activado, así que de momento no te llegará ningún mensaje."
            )
            .setView(marco)
            .setPositiveButton("Solicitar recuperación", null)
            .setNegativeButton("Cancelar", null)
            .create()
        dialogo.setOnShowListener {
            campo.requestFocus()
            campo.setOnEditorActionListener { _, accion, _ ->
                if (accion == EditorInfo.IME_ACTION_DONE) {
                    dialogo.getButton(AlertDialog.BUTTON_POSITIVE).performClick()
                    true
                } else {
                    false
                }
            }
            dialogo.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val correo = campo.text?.toString()?.trim() ?: ""
                val error = errorCorreo(correo)
                if (error != null) {
                    mostrarErrorCampo(contenedor, error)
                    campo.requestFocus()
                    return@setOnClickListener
                }
                dialogo.dismiss()
                operar(
                    accion = { Cuenta.solicitarRecuperacion(this, correo) },
                    exito = {
                        mostrarMensaje(
                            "Solicitud registrada. Si ese correo tiene cuenta, la recuperación " +
                                "quedará preparada, pero el envío de correos todavía no está " +
                                "activado y aún no te llegará ningún mensaje. Si necesitas " +
                                "entrar ya, escribe a garridoterronjavier@gmail.com."
                        )
                    }
                )
            }
        }
        dialogo.show()
    }

    private fun dp(valor: Int): Int =
        (valor * resources.displayMetrics.density).toInt()

    private fun <T> operar(
        accion: () -> T,
        exito: (T) -> Unit,
        textoCarga: String? = null,
        mensajeError: ((ExcepcionCuenta) -> String)? = null
    ) {
        if (operando) return
        operando = true
        textoError.visibility = View.GONE
        progreso.visibility = View.VISIBLE
        progreso.announceForAccessibility(textoCarga ?: "Trabajando, un momento.")
        if (textoCarga != null) botonAccesoPrincipal.text = textoCarga
        cambiarControlesActivos(false)
        Thread {
            try {
                val resultado = accion()
                runOnUiThread {
                    terminarOperacion()
                    if (!isFinishing && !isDestroyed) exito(resultado)
                }
            } catch (excepcion: ExcepcionCuenta) {
                runOnUiThread {
                    terminarOperacion()
                    if (!isFinishing && !isDestroyed) {
                        refrescarPantalla()
                        if (Cuenta.debeCambiarContrasena(this) &&
                            !EstadoCuenta.esBloqueada(excepcion.codigoApi)
                        ) {
                            seccionCambiarContrasena.visibility = View.VISIBLE
                        }
                        mostrarError(
                            mensajeError?.invoke(excepcion)
                                ?: excepcion.message
                                ?: "No se ha podido completar la operación.",
                            desplazarAlPrincipio = true
                        )
                    }
                }
            } catch (_: Exception) {
                runOnUiThread {
                    terminarOperacion()
                    if (!isFinishing && !isDestroyed) {
                        refrescarPantalla()
                        mostrarError(
                            "No se ha podido completar la operación. Comprueba tu conexión e inténtalo de nuevo.",
                            desplazarAlPrincipio = true
                        )
                    }
                }
            }
        }.start()
    }

    private fun terminarOperacion() {
        operando = false
        progreso.visibility = View.GONE
        botonAccesoPrincipal.text = if (creandoCuenta) "Crear cuenta" else "Iniciar sesión"
        cambiarControlesActivos(true)
        aplicarRestriccionesCambioObligatorio()
    }

    private fun cambiarControlesActivos(activos: Boolean) {
        listOf(
            R.id.botonVolverCuenta,
            R.id.botonModoIniciarSesion,
            R.id.botonModoCrearCuenta,
            R.id.botonAccesoPrincipal,
            R.id.botonInvitado,
            R.id.botonSalirInvitado,
            R.id.botonSincronizar,
            R.id.botonMostrarCambiarContrasena,
            R.id.botonGuardarContrasena,
            R.id.botonCambiarCuenta,
            R.id.botonCerrarSesion,
            R.id.botonMostrarBorrarCuenta,
            R.id.botonBorrarCuenta,
            R.id.botonOlvidasteContrasena,
            R.id.botonPrivacidad,
            R.id.botonCambioObligatorio,
            R.id.botonGuardarNombre,
            R.id.botonCambiarFoto,
            R.id.botonQuitarFoto,
            R.id.botonCrearCuentaPerfil,
            R.id.botonExportarCopia,
            R.id.botonImportarCopia,
            R.id.botonPermisoAvisoFavorito
        ).forEach { identificador ->
            findViewById<MaterialButton>(identificador).isEnabled = activos
        }
        interruptorAvisoFavorito.isEnabled = activos
        listOf(
            campoCorreo,
            campoContrasena,
            campoNombre,
            campoContrasenaActual,
            campoContrasenaNueva,
            campoContrasenaNuevaRepetida,
            campoContrasenaBorrar,
            campoNombrePerfil
        ).forEach { campo -> campo.isEnabled = activos }
        listOf(
            contenedorCorreo,
            contenedorContrasena,
            contenedorNombre,
            contenedorContrasenaActual,
            contenedorContrasenaNueva,
            contenedorContrasenaNuevaRepetida,
            contenedorContrasenaBorrar,
            contenedorNombrePerfil
        ).forEach { contenedor -> contenedor.isEnabled = activos }
    }

    override fun onResume() {
        super.onResume()
        if (::interruptorAvisoFavorito.isInitialized) refrescarAvisoFavoritoUi()
    }

    override fun onRequestPermissionsResult(
        codigo: Int,
        permisos: Array<out String>,
        resultados: IntArray
    ) {
        super.onRequestPermissionsResult(codigo, permisos, resultados)
        if (codigo != CODIGO_PERMISO_AVISO) return
        refrescarAvisoFavoritoUi()
        val concedido = resultados.isNotEmpty() &&
            resultados[0] == PackageManager.PERMISSION_GRANTED
        Toast.makeText(
            this,
            if (concedido) {
                "Avisos de favoritos activados."
            } else {
                "Sin permiso de notificaciones no podrán llegar los avisos. " +
                    "Puedes permitirlo cuando quieras desde esta pantalla."
            },
            Toast.LENGTH_LONG
        ).show()
    }

    private fun prepararAvisosYCopia() {
        interruptorAvisoFavorito.setOnCheckedChangeListener { _, marcado ->
            if (aplicandoAvisoFavorito) return@setOnCheckedChangeListener
            AvisosFavorito.guardarActivado(this, marcado)
            refrescarAvisoFavoritoUi()
            if (marcado && !AvisosFavorito.permisoConcedido(this)) {
                pedirPermisoAviso(permitirAjustes = false)
            } else {
                Toast.makeText(
                    this,
                    if (marcado) "Avisos de favoritos activados."
                    else "Avisos de favoritos desactivados.",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
        botonPermisoAvisoFavorito.setOnClickListener {
            pedirPermisoAviso(permitirAjustes = true)
        }
        findViewById<MaterialButton>(R.id.botonExportarCopia).setOnClickListener {
            if (operando) return@setOnClickListener
            try {
                lanzadorExportarCopia.launch(
                    CopiaSeguridad.nombreArchivoSugerido(System.currentTimeMillis())
                )
            } catch (_: ActivityNotFoundException) {
                mostrarEstadoCopia(
                    "No se ha encontrado una app para guardar el archivo.",
                    esError = true
                )
            }
        }
        findViewById<MaterialButton>(R.id.botonImportarCopia).setOnClickListener {
            if (operando) return@setOnClickListener
            try {
                lanzadorImportarCopia.launch(
                    arrayOf(
                        "application/json",
                        "text/json",
                        "text/plain",
                        "application/octet-stream"
                    )
                )
            } catch (_: ActivityNotFoundException) {
                mostrarEstadoCopia(
                    "No se ha encontrado una app para elegir el archivo.",
                    esError = true
                )
            }
        }
        refrescarAvisoFavoritoUi()
    }

    private fun refrescarAvisoFavoritoUi() {
        aplicandoAvisoFavorito = true
        try {
            interruptorAvisoFavorito.isChecked = AvisosFavorito.activado(this)
        } finally {
            aplicandoAvisoFavorito = false
        }
        val activado = AvisosFavorito.activado(this)
        val permiso = AvisosFavorito.permisoConcedido(this)
        val notificacionesActivas = NotificationManagerCompat.from(this)
            .areNotificationsEnabled()
        val falta = activado && (!permiso || !notificacionesActivas)
        textoPermisoAvisoFavorito.text = if (!permiso) {
            "Falta el permiso de notificaciones de Android, así que estos avisos " +
                "no podrán llegar."
        } else {
            "Las notificaciones de KEBRAO están desactivadas en los ajustes de " +
                "Android, así que estos avisos no podrán llegar."
        }
        textoPermisoAvisoFavorito.visibility = if (falta) View.VISIBLE else View.GONE
        botonPermisoAvisoFavorito.visibility = if (falta) View.VISIBLE else View.GONE
    }

    private fun pedirPermisoAviso(permitirAjustes: Boolean) {
        val permiso = AvisosFavorito.permisoConcedido(this)
        val notificacionesActivas = NotificationManagerCompat.from(this)
            .areNotificationsEnabled()
        if (permiso && notificacionesActivas) {
            refrescarAvisoFavoritoUi()
            return
        }
        if (Build.VERSION.SDK_INT < 33 || permiso ||
            (AvisosFavorito.permisoYaPedido(this) &&
                !shouldShowRequestPermissionRationale(
                    Manifest.permission.POST_NOTIFICATIONS
                ))
        ) {
            if (permitirAjustes) abrirAjustesNotificaciones()
            refrescarAvisoFavoritoUi()
            return
        }
        AvisosFavorito.marcarPermisoPedido(this)
        requestPermissions(
            arrayOf(Manifest.permission.POST_NOTIFICATIONS),
            CODIGO_PERMISO_AVISO
        )
    }

    private fun abrirAjustesNotificaciones() {
        try {
            startActivity(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
            )
        } catch (_: Exception) {
            try {
                startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:$packageName")
                    )
                )
            } catch (_: Exception) {
                Toast.makeText(
                    this,
                    "Abre los ajustes de Android para permitir las notificaciones de KEBRAO.",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
    }

    private fun mostrarEstadoCopia(mensaje: String, esError: Boolean = false) {
        textoEstadoCopia.text = mensaje
        textoEstadoCopia.setTextColor(
            Color.parseColor(if (esError) "#FF8FA3" else "#ABA596")
        )
        textoEstadoCopia.visibility = View.VISIBLE
        textoEstadoCopia.announceForAccessibility(mensaje)
    }

    private fun exportarCopia(uri: Uri) {
        if (operando) return
        operando = true
        cambiarControlesActivos(false)
        mostrarEstadoCopia("Creando la copia…")
        Thread {
            try {
                val copia = CopiaSeguridad.crearTexto(this)
                val salida = contentResolver.openOutputStream(uri, "wt")
                    ?: throw IllegalStateException("sin salida")
                salida.use { it.write(copia.texto.toByteArray(Charsets.UTF_8)) }
                runOnUiThread {
                    operando = false
                    cambiarControlesActivos(true)
                    aplicarRestriccionesCambioObligatorio()
                    if (!isFinishing && !isDestroyed) {
                        val resumen = copia.resumen
                        mostrarEstadoCopia(
                            "Copia exportada: ${resumen.canciones} canciones " +
                                "(${resumen.favoritos} en Me gusta) y " +
                                "${resumen.borradas} borradas registradas."
                        )
                        Toast.makeText(this, "Copia exportada.", Toast.LENGTH_SHORT).show()
                    }
                }
            } catch (_: Exception) {
                runOnUiThread {
                    operando = false
                    cambiarControlesActivos(true)
                    aplicarRestriccionesCambioObligatorio()
                    if (!isFinishing && !isDestroyed) {
                        mostrarEstadoCopia(
                            "No se ha podido exportar la copia. Prueba con otra carpeta.",
                            esError = true
                        )
                    }
                }
            }
        }.start()
    }

    private fun leerCopiaParaImportar(uri: Uri) {
        if (operando) return
        operando = true
        cambiarControlesActivos(false)
        mostrarEstadoCopia("Leyendo la copia…")
        Thread {
            try {
                val entrada = contentResolver.openInputStream(uri)
                    ?: throw IllegalStateException("sin entrada")
                val texto = entrada.use { CopiaSeguridad.leerTextoLimitado(it) }
                val copia = CopiaSeguridad.leerYValidar(texto)
                runOnUiThread {
                    operando = false
                    cambiarControlesActivos(true)
                    aplicarRestriccionesCambioObligatorio()
                    if (!isFinishing && !isDestroyed) confirmarImportacion(copia)
                }
            } catch (excepcion: ExcepcionCopia) {
                runOnUiThread {
                    operando = false
                    cambiarControlesActivos(true)
                    aplicarRestriccionesCambioObligatorio()
                    if (!isFinishing && !isDestroyed) {
                        mostrarEstadoCopia(
                            excepcion.message ?: "La copia no es válida.",
                            esError = true
                        )
                    }
                }
            } catch (_: Exception) {
                runOnUiThread {
                    operando = false
                    cambiarControlesActivos(true)
                    aplicarRestriccionesCambioObligatorio()
                    if (!isFinishing && !isDestroyed) {
                        mostrarEstadoCopia(
                            "No se ha podido leer el archivo elegido.",
                            esError = true
                        )
                    }
                }
            }
        }.start()
    }

    private fun confirmarImportacion(copia: CopiaValidada) {
        val claves = copia.canciones.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val favoritos = copia.canciones.filter { it.favorito }.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val borradas = copia.borradas.map {
            HistorialTemas.claveNormalizada(it.artista, it.titulo)
        }.toSet()
        val fecha = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("es", "ES"))
            .format(Date(copia.creadoEn))
        AlertDialog.Builder(this)
            .setTitle("Importar copia de seguridad")
            .setMessage(
                "Archivo del $fecha.\n\n" +
                    "Contiene ${claves.size} canciones (${favoritos.size} en Me gusta), " +
                    "${borradas.size} canciones borradas registradas, estadísticas y " +
                    "${copia.ajustes.size} ajustes.\n\n" +
                    "Se fusionará con tu biblioteca actual sin duplicados. Una canción " +
                    "borrada más recientemente que su última actualización se quitará " +
                    "también aquí. En las estadísticas se conservará el valor mayor " +
                    "de cada día."
            )
            .setPositiveButton("Importar") { _, _ -> aplicarCopia(copia) }
            .setNegativeButton("Cancelar") { _, _ ->
                mostrarEstadoCopia("Importación cancelada. No se ha cambiado nada.")
            }
            .show()
    }

    private fun aplicarCopia(copia: CopiaValidada) {
        if (operando) return
        operando = true
        cambiarControlesActivos(false)
        mostrarEstadoCopia("Importando la copia…")
        Thread {
            try {
                val resumen = CopiaSeguridad.aplicar(this, copia)
                runOnUiThread {
                    operando = false
                    cambiarControlesActivos(true)
                    aplicarRestriccionesCambioObligatorio()
                    if (!isFinishing && !isDestroyed) {
                        refrescarPantalla()
                        refrescarAvisoFavoritoUi()
                        val faltaPermiso = AvisosFavorito.activado(this) &&
                            !AvisosFavorito.permisoConcedido(this)
                        val mensaje = "Canciones nuevas: ${resumen.cancionesNuevas} " +
                            "(${resumen.favoritosNuevos} en Me gusta).\n" +
                            "Biblioteca ahora: ${resumen.totalCanciones} canciones, " +
                            "${resumen.totalFavoritos} en Me gusta.\n" +
                            "Días de escucha actualizados: " +
                            "${resumen.diasEscuchaActualizados}.\n" +
                            "Ajustes actualizados: ${resumen.ajustesActualizados} " +
                            "de ${resumen.ajustesArchivo}." +
                            if (faltaPermiso) {
                                "\n\nLos avisos de favoritos están activados, pero " +
                                    "falta el permiso de notificaciones."
                            } else {
                                ""
                            }
                        mostrarEstadoCopia("Copia importada. $mensaje")
                        AlertDialog.Builder(this)
                            .setTitle("Copia importada")
                            .setMessage(mensaje)
                            .setPositiveButton("Vale", null)
                            .show()
                    }
                }
            } catch (_: Exception) {
                runOnUiThread {
                    operando = false
                    cambiarControlesActivos(true)
                    aplicarRestriccionesCambioObligatorio()
                    if (!isFinishing && !isDestroyed) {
                        refrescarPantalla()
                        refrescarAvisoFavoritoUi()
                        mostrarEstadoCopia(
                            "No se ha podido completar la importación.",
                            esError = true
                        )
                    }
                }
            }
        }.start()
    }

    private fun mostrarError(mensaje: String, desplazarAlPrincipio: Boolean = false) {
        textoMensaje.visibility = View.GONE
        textoError.text = mensaje
        textoError.visibility = View.VISIBLE
        textoError.announceForAccessibility(mensaje)
        if (desplazarAlPrincipio) {
            desplazamiento.post { desplazamiento.smoothScrollTo(0, 0) }
        }
    }

    private fun mostrarMensaje(mensaje: String) {
        textoError.visibility = View.GONE
        textoMensaje.text = mensaje
        textoMensaje.visibility = View.VISIBLE
        textoMensaje.announceForAccessibility(mensaje)
    }
}
