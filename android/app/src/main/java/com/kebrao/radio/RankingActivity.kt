package com.kebrao.radio

import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.card.MaterialCardView
import com.google.android.material.chip.Chip
import com.google.android.material.chip.ChipGroup

class RankingActivity : AppCompatActivity() {

    private lateinit var grupoPeriodo: MaterialButtonToggleGroup
    private lateinit var grupoCategorias: ChipGroup
    private lateinit var progreso: ProgressBar
    private lateinit var textoEstado: TextView
    private lateinit var botonReintentar: MaterialButton
    private lateinit var tarjeta: MaterialCardView
    private lateinit var tituloCategoria: TextView
    private lateinit var descripcionCategoria: TextView
    private lateinit var podio: LinearLayout
    private lateinit var lista: LinearLayout
    private lateinit var textoNota: TextView

    private var periodo = "7dias"
    private var categorias: List<CategoriaRanking> = emptyList()
    private var claveCategoriaElegida: String? = null
    private var generacionCarga = 0
    private var cargaFallida = false
    private var cancelarOyenteConexion: (() -> Unit)? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Conexion.iniciar(this)
        setContentView(R.layout.activity_ranking)
        grupoPeriodo = findViewById(R.id.grupoPeriodoRanking)
        grupoCategorias = findViewById(R.id.grupoCategoriasRanking)
        progreso = findViewById(R.id.progresoRanking)
        textoEstado = findViewById(R.id.textoEstadoRanking)
        textoEstado.setCompoundDrawablesWithIntrinsicBounds(0, R.drawable.barras_rotas, 0, 0)
        textoEstado.compoundDrawablePadding =
            (16 * resources.displayMetrics.density).toInt()
        botonReintentar = findViewById(R.id.botonReintentarRanking)
        tarjeta = findViewById(R.id.tarjetaRanking)
        tituloCategoria = findViewById(R.id.tituloCategoriaRanking)
        descripcionCategoria = findViewById(R.id.descripcionCategoriaRanking)
        podio = findViewById(R.id.podioRanking)
        lista = findViewById(R.id.listaRanking)
        textoNota = findViewById(R.id.textoNotaRanking)

        findViewById<MaterialButton>(R.id.botonVolverRanking)
            .setOnClickListener { finish() }
        botonReintentar.setOnClickListener { cargar() }
        grupoPeriodo.check(R.id.botonPeriodoSemana)
        grupoPeriodo.addOnButtonCheckedListener { _, idComprobado, comprobado ->
            if (!comprobado) return@addOnButtonCheckedListener
            val nuevoPeriodo =
                if (idComprobado == R.id.botonPeriodoTotal) "total" else "7dias"
            if (nuevoPeriodo != periodo) {
                periodo = nuevoPeriodo
                cargar()
            }
        }
        actualizarNota()
        cargar()
    }

    override fun onStart() {
        super.onStart()
        Conexion.iniciar(this)
        cancelarOyenteConexion = Conexion.registrarOyente { estadoConexion ->
            runOnUiThread {
                if (!isFinishing && !isDestroyed &&
                    estadoConexion == EstadoConexion.CONECTADO && cargaFallida
                ) {
                    cargar()
                }
            }
        }
    }

    override fun onStop() {
        cancelarOyenteConexion?.invoke()
        cancelarOyenteConexion = null
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        if (::textoNota.isInitialized) actualizarNota()
    }

    private fun actualizarNota() {
        textoNota.text = when {
            !Cuenta.haySesion(this) ->
                "Estás navegando como invitado: puedes consultar el ranking, " +
                    "pero tu actividad no forma parte de él. En el ranking solo " +
                    "aparecen el nombre visible y la foto de cada cuenta, nunca su correo."
            Cuenta.aparecerEnRanking(this) ->
                "En el ranking solo aparecen tu nombre visible y tu foto si " +
                    "la has puesto, nunca tu correo. Puedes dejar de aparecer " +
                    "cuando quieras desde tu cuenta."
            else ->
                "Has elegido no aparecer en el ranking. Puedes cambiarlo " +
                    "cuando quieras desde tu cuenta."
        }
    }

    private fun cargar() {
        val generacion = ++generacionCarga
        val periodoPedido = periodo
        progreso.visibility = View.VISIBLE
        textoEstado.visibility = View.VISIBLE
        textoEstado.text = "Cargando el ranking…"
        botonReintentar.visibility = View.GONE
        tarjeta.visibility = View.GONE
        Thread {
            val resultado = try {
                Ranking.obtener(periodoPedido, this)
            } catch (_: Exception) {
                null
            }
            runOnUiThread {
                if (isFinishing || isDestroyed || generacion != generacionCarga) {
                    return@runOnUiThread
                }
                progreso.visibility = View.GONE
                if (resultado == null) {
                    cargaFallida = true
                    categorias = emptyList()
                    grupoCategorias.removeAllViews()
                    textoEstado.visibility = View.VISIBLE
                    textoEstado.text =
                        if (!Conexion.hayConexion(this)) {
                            "Sin conexión. El ranking se cargará solo cuando " +
                                "vuelva la conexión."
                        } else {
                            "No hemos podido cargar el ranking. Comprueba tu " +
                                "conexión y vuelve a intentarlo en un momento."
                        }
                    botonReintentar.visibility = View.VISIBLE
                    tarjeta.visibility = View.GONE
                } else {
                    cargaFallida = false
                    categorias = resultado
                    mostrarCategorias()
                }
            }
        }.start()
    }

    private fun mostrarCategorias() {
        grupoCategorias.removeAllViews()
        if (categorias.isEmpty()) {
            textoEstado.visibility = View.VISIBLE
            textoEstado.text =
                "El ranking todavía está vacío. En cuanto la comunidad empiece " +
                    "a sumar escucha e identificaciones, el podio aparecerá aquí."
            tarjeta.visibility = View.GONE
            return
        }
        if (categorias.none { it.clave == claveCategoriaElegida }) {
            claveCategoriaElegida =
                categorias.firstOrNull { it.entradas.isNotEmpty() }?.clave
                    ?: categorias.first().clave
        }
        categorias.forEach { categoria ->
            val chip = Chip(this)
            chip.text = categoria.titulo
            chip.isCheckable = true
            chip.isCheckedIconVisible = false
            chip.chipMinHeight = dp(48).toFloat()
            chip.chipStrokeWidth = dp(1).toFloat()
            chip.chipBackgroundColor = ColorStateList(
                arrayOf(
                    intArrayOf(android.R.attr.state_checked),
                    intArrayOf()
                ),
                intArrayOf(
                    ContextCompat.getColor(this, R.color.accent),
                    android.graphics.Color.TRANSPARENT
                )
            )
            chip.chipStrokeColor = ColorStateList(
                arrayOf(
                    intArrayOf(android.R.attr.state_checked),
                    intArrayOf()
                ),
                intArrayOf(
                    ContextCompat.getColor(this, R.color.accent),
                    android.graphics.Color.parseColor("#3A3A3A")
                )
            )
            chip.setTextColor(
                ColorStateList(
                    arrayOf(
                        intArrayOf(android.R.attr.state_checked),
                        intArrayOf()
                    ),
                    intArrayOf(
                        ContextCompat.getColor(this, R.color.bg),
                        ContextCompat.getColor(this, R.color.text)
                    )
                )
            )
            chip.textSize = 14f
            chip.typeface = Typeface.DEFAULT_BOLD
            chip.isChecked = categoria.clave == claveCategoriaElegida
            chip.setOnClickListener {
                claveCategoriaElegida = categoria.clave
                mostrarCategoriaElegida()
            }
            grupoCategorias.addView(chip)
        }
        mostrarCategoriaElegida()
    }

    private fun mostrarCategoriaElegida() {
        val categoria = categorias.firstOrNull { it.clave == claveCategoriaElegida }
            ?: categorias.firstOrNull()
            ?: return
        if (categoria.entradas.isEmpty()) {
            textoEstado.visibility = View.VISIBLE
            textoEstado.text =
                "Todavía no hay datos en «${categoria.titulo}» para este periodo. " +
                    "Prueba con otra categoría o vuelve dentro de unos días."
            tarjeta.visibility = View.GONE
            return
        }
        textoEstado.visibility = View.GONE
        botonReintentar.visibility = View.GONE
        tarjeta.visibility = View.VISIBLE
        tituloCategoria.text = categoria.titulo
        descripcionCategoria.text = categoria.descripcion
        construirPodio(categoria)
        construirLista(categoria)
    }

    private fun construirPodio(categoria: CategoriaRanking) {
        podio.removeAllViews()
        val primeras = categoria.entradas.take(3)
        val orden = when (primeras.size) {
            3 -> listOf(primeras[1], primeras[0], primeras[2])
            2 -> listOf(primeras[1], primeras[0])
            else -> primeras
        }
        orden.forEach { entrada ->
            podio.addView(columnaPodio(categoria, entrada))
        }
    }

    private fun columnaPodio(
        categoria: CategoriaRanking,
        entrada: EntradaRanking
    ): LinearLayout {
        val columna = LinearLayout(this)
        columna.orientation = LinearLayout.VERTICAL
        columna.gravity = Gravity.CENTER_HORIZONTAL or Gravity.BOTTOM
        columna.layoutParams = LinearLayout.LayoutParams(
            0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f
        ).apply {
            marginStart = dp(4)
            marginEnd = dp(4)
        }
        val tamanoAvatar = if (entrada.posicion == 1) 56 else 44
        columna.addView(
            FotoPerfil.vistaAvatar(
                this, entrada.nombre, entrada.foto, tamanoAvatar,
                if (entrada.posicion == 1) 22f else 18f
            ),
            LinearLayout.LayoutParams(dp(tamanoAvatar), dp(tamanoAvatar)).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                bottomMargin = dp(6)
            }
        )
        val nombre = TextView(this)
        nombre.text = entrada.nombre
        nombre.gravity = Gravity.CENTER
        nombre.maxLines = 2
        nombre.ellipsize = android.text.TextUtils.TruncateAt.END
        nombre.textSize = 13f
        nombre.typeface = Typeface.DEFAULT_BOLD
        nombre.setTextColor(ContextCompat.getColor(this, R.color.text))
        columna.addView(
            nombre,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        val valor = TextView(this)
        valor.text = valorCorto(categoria.clave, entrada)
        valor.gravity = Gravity.CENTER
        valor.maxLines = 1
        valor.ellipsize = android.text.TextUtils.TruncateAt.END
        valor.textSize = 12f
        valor.typeface = Typeface.MONOSPACE
        valor.setTextColor(ContextCompat.getColor(this, R.color.accent))
        valor.setPadding(0, dp(2), 0, dp(8))
        columna.addView(
            valor,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        val altura = when (entrada.posicion) {
            1 -> 72
            2 -> 52
            else -> 38
        }
        val bloque = TextView(this)
        bloque.text = entrada.posicion.toString()
        bloque.gravity = Gravity.CENTER
        bloque.textSize = 20f
        bloque.typeface = Typeface.DEFAULT_BOLD
        bloque.setTextColor(
            ContextCompat.getColor(
                this,
                if (entrada.posicion == 1) R.color.bg else R.color.text
            )
        )
        bloque.background = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadii = floatArrayOf(
                dp(12).toFloat(), dp(12).toFloat(),
                dp(12).toFloat(), dp(12).toFloat(),
                0f, 0f, 0f, 0f
            )
            setColor(
                if (entrada.posicion == 1) {
                    ContextCompat.getColor(this@RankingActivity, R.color.accent)
                } else {
                    android.graphics.Color.parseColor("#2C2921")
                }
            )
        }
        bloque.contentDescription =
            "Puesto ${entrada.posicion}: ${entrada.nombre}, ${entrada.valorTexto}"
        columna.addView(
            bloque,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(altura)
            )
        )
        return columna
    }

    private fun construirLista(categoria: CategoriaRanking) {
        lista.removeAllViews()
        categoria.entradas.drop(3).forEach { entrada ->
            val fila = LinearLayout(this)
            fila.orientation = LinearLayout.HORIZONTAL
            fila.gravity = Gravity.CENTER_VERTICAL
            fila.setPadding(dp(4), dp(10), dp(4), dp(10))
            val posicion = TextView(this)
            posicion.text = entrada.posicion.toString()
            posicion.gravity = Gravity.CENTER
            posicion.textSize = 14f
            posicion.typeface = Typeface.MONOSPACE
            posicion.setTextColor(ContextCompat.getColor(this, R.color.muted))
            fila.addView(posicion, LinearLayout.LayoutParams(dp(36), dp(36)))
            fila.addView(
                FotoPerfil.vistaAvatar(this, entrada.nombre, entrada.foto, 36, 15f),
                LinearLayout.LayoutParams(dp(36), dp(36)).apply {
                    marginStart = dp(2)
                }
            )
            val nombre = TextView(this)
            nombre.text = entrada.nombre
            nombre.maxLines = 2
            nombre.ellipsize = android.text.TextUtils.TruncateAt.END
            nombre.textSize = 14f
            nombre.setTextColor(ContextCompat.getColor(this, R.color.text))
            fila.addView(
                nombre,
                LinearLayout.LayoutParams(
                    0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                ).apply {
                    marginStart = dp(8)
                    marginEnd = dp(8)
                }
            )
            val valor = TextView(this)
            valor.text = valorCorto(categoria.clave, entrada)
            valor.contentDescription = entrada.valorTexto
            valor.gravity = Gravity.END
            valor.maxLines = 1
            valor.textSize = 13f
            valor.typeface = Typeface.MONOSPACE
            valor.setTextColor(ContextCompat.getColor(this, R.color.accent))
            fila.addView(
                valor,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            lista.addView(
                fila,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            val separador = View(this)
            separador.setBackgroundColor(
                ContextCompat.getColor(this, R.color.stroke)
            )
            lista.addView(
                separador,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, dp(1)
                )
            )
        }
    }

    private fun valorCorto(claveCategoria: String, entrada: EntradaRanking): String =
        if (claveCategoria == "escucha") {
            entrada.valorTexto
        } else {
            entrada.valorTexto.substringBefore(" ")
        }

    private fun dp(valor: Int): Int =
        (valor * resources.displayMetrics.density).toInt()

    override fun finish() {
        super.finish()
        Transiciones.aplicarFundido(this)
    }
}
