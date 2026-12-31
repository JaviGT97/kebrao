package com.kebrao.radio

import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionToken
import com.google.android.material.button.MaterialButton
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors

class ModoCocheActivity : AppCompatActivity() {

    private var futuroControlador: ListenableFuture<MediaController>? = null
    private var controlador: MediaController? = null
    private val principal = Handler(Looper.getMainLooper())
    private var temaActual: TemaReconocido? = null
    private var claveTemaMostrado: String? = null
    private var estadoMostrado: String? = null
    private var quiereMostrado: Boolean? = null
    private var identificando = false
    private var avisoLimiteHasta = 0L

    private lateinit var estado: TextView
    private lateinit var cancion: TextView
    private lateinit var info: TextView
    private lateinit var caratula: ImageView
    private lateinit var botonReproducir: MaterialButton
    private lateinit var botonMeGusta: MaterialButton

    private val oyente = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) {
            mostrarUltimoTema()
            refrescar()
        }
    }

    private val refresco = object : Runnable {
        override fun run() {
            mostrarUltimoTema()
            refrescar()
            principal.postDelayed(this, 30_000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_modo_coche)
        estado = findViewById(R.id.estadoCoche)
        cancion = findViewById(R.id.cancionCoche)
        info = findViewById(R.id.infoCoche)
        caratula = findViewById(R.id.caratulaCoche)
        val radioCaratula = 20 * resources.displayMetrics.density
        caratula.outlineProvider = object : android.view.ViewOutlineProvider() {
            override fun getOutline(vista: View, contorno: android.graphics.Outline) {
                contorno.setRoundRect(0, 0, vista.width, vista.height, radioCaratula)
            }
        }
        caratula.clipToOutline = true
        botonReproducir = findViewById(R.id.botonReproducirCoche)
        botonMeGusta = findViewById(R.id.botonMeGustaCoche)

        findViewById<MaterialButton>(R.id.botonSalirCoche).setOnClickListener { finish() }
        botonReproducir.setOnClickListener {
            val c = controlador ?: return@setOnClickListener
            if (c.playWhenReady) {
                c.pause()
            } else {
                c.prepare()
                c.play()
            }
        }
        findViewById<MaterialButton>(R.id.botonIdentificarCoche).setOnClickListener { identificar() }
        botonMeGusta.setOnClickListener {
            val tema = temaActual ?: return@setOnClickListener
            HistorialTemas.alternarFavoritoTema(this, tema)
            Cuenta.sincronizarEnSegundoPlano(this)
            mostrarUltimoTema()
        }
        mostrarUltimoTema()
        refrescar()
    }

    override fun onStart() {
        super.onStart()
        val token = SessionToken(this, ComponentName(this, RadioService::class.java))
        val futuro = MediaController.Builder(this, token).buildAsync()
        futuroControlador = futuro
        futuro.addListener({
            controlador = futuro.get().also { it.addListener(oyente) }
            refrescar()
        }, MoreExecutors.directExecutor())
        principal.post(refresco)
    }

    override fun onStop() {
        principal.removeCallbacks(refresco)
        controlador?.removeListener(oyente)
        futuroControlador?.let { MediaController.releaseFuture(it) }
        controlador = null
        super.onStop()
    }

    private fun mostrarUltimoTema() {
        val tema = HistorialTemas.leer(this).firstOrNull()
        temaActual = tema
        val clave = if (tema == null) {
            ""
        } else {
            "${tema.artista}\u0000${tema.titulo}\u0000${tema.caratula}\u0000${tema.favorito}"
        }
        if (clave == claveTemaMostrado) return
        claveTemaMostrado = clave
        if (tema == null) {
            cancion.text = "Breakbeat 24/7"
            info.visibility = View.GONE
            caratula.tag = null
            caratula.setImageResource(R.drawable.kebrao_cover)
            botonMeGusta.isEnabled = false
            botonMeGusta.text = "Me gusta"
            return
        }
        cancion.text = listOf(tema.titulo, tema.artista).filter { it.isNotBlank() }.joinToString("\n")
        val textoInfo = tema.infoBreve()
        info.text = textoInfo
        info.visibility = if (textoInfo.isBlank()) View.GONE else View.VISIBLE
        CargadorCaratulas.mostrar(this, caratula, tema.caratula)
        botonMeGusta.isEnabled = true
        botonMeGusta.text = if (tema.favorito) "♥ Me gusta" else "Me gusta"
    }

    private fun refrescar() {
        val quiereSonar = controlador?.playWhenReady == true
        val sonando = controlador?.isPlaying == true
        val textoEstado = when {
            identificando -> "IDENTIFICANDO…"
            System.currentTimeMillis() < avisoLimiteHasta -> "LÍMITE TEMPORAL, ESPERA UNOS MINUTOS"
            sonando -> "EN DIRECTO"
            quiereSonar && !Conexion.hayConexion(this) -> "SIN CONEXIÓN"
            quiereSonar && controlador?.playerError != null -> "RECONECTANDO"
            quiereSonar -> "CONECTANDO"
            else -> "EN ESPERA"
        }
        if (textoEstado != estadoMostrado) {
            estadoMostrado = textoEstado
            estado.text = textoEstado
        }
        if (quiereSonar != quiereMostrado) {
            quiereMostrado = quiereSonar
            botonReproducir.text = if (quiereSonar) "Detener" else "Reproducir"
            botonReproducir.setIconResource(if (quiereSonar) R.drawable.ic_pause else R.drawable.ic_play)
        }
    }

    private fun identificar() {
        if (identificando) return
        identificando = true
        refrescar()
        Thread {
            val resultado = try {
                Reconocedor.reconocer(this)
            } catch (_: Exception) {
                ResultadoReconocimiento(EstadoReconocimiento.ERROR)
            }
            runOnUiThread {
                identificando = false
                if (resultado.estado == EstadoReconocimiento.LIMITE_TEMPORAL) {
                    avisoLimiteHasta = System.currentTimeMillis() + 60_000L
                }
                if (resultado.estado == EstadoReconocimiento.RECONOCIDO && resultado.tema != null) {
                    HistorialTemas.guardar(this, resultado.tema)
                    val guardado = HistorialTemas.leer(this).firstOrNull {
                        it.artista == resultado.tema.artista && it.titulo == resultado.tema.titulo
                    } ?: resultado.tema
                    val argumentos = Bundle().apply {
                        putString(RadioService.KEY_ARTISTA, guardado.artista)
                        putString(RadioService.KEY_TITULO, guardado.titulo)
                        putString(RadioService.KEY_CARATULA, guardado.caratula)
                    }
                    controlador?.sendCustomCommand(
                        SessionCommand(RadioService.CMD_TEMA_RECONOCIDO, Bundle.EMPTY), argumentos
                    )
                    Cuenta.sincronizarEnSegundoPlano(this)
                }
                mostrarUltimoTema()
                refrescar()
            }
        }.start()
    }

    override fun finish() {
        super.finish()
        Transiciones.aplicarFundido(this)
    }
}
