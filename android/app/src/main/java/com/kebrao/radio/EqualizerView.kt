package com.kebrao.radio

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.provider.Settings
import android.util.AttributeSet
import android.view.View
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.sin

class EqualizerView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : View(context, attrs) {

    private val numeroBarras = 24
    private val pinturaHueso = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFF4F1E8.toInt() }
    private val pinturaLima = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFC8FF2E.toInt() }
    private val pinturaApagada = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF3D392E.toInt() }
    private val pinturaLimaApagada = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF5A6B2A.toInt() }
    private val rectangulo = RectF()
    private val niveles = FloatArray(numeroBarras) { 0.04f }
    private val picos = FloatArray(numeroBarras) { 0.04f }
    private val velocidades = FloatArray(numeroBarras) { 1.3f + (it * 37 % 11) / 5f }
    private val fases = FloatArray(numeroBarras) { (it * 53 % 17) / 2f }
    private val nivelesQuietos = floatArrayOf(
        0.22f, 0.38f, 0.55f, 0.34f, 0.68f, 0.44f, 0.82f, 0.5f,
        0.3f, 0.62f, 0.9f, 0.46f, 0.36f, 0.74f, 0.52f, 0.28f,
        0.66f, 0.42f, 0.86f, 0.58f, 0.32f, 0.48f, 0.7f, 0.4f
    )
    private var ultimoDibujoNs = 0L

    var activo: Boolean = false
        set(value) {
            if (field == value) return
            field = value
            ultimoDibujoNs = 0L
            if (isShown) postInvalidate()
        }

    private fun movimientoReducido(): Boolean =
        Settings.Global.getFloat(
            context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f
        ) == 0f

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        super.onVisibilityChanged(changedView, visibility)
        if (visibility == VISIBLE && activo) {
            ultimoDibujoNs = 0L
            postInvalidate()
        }
    }

    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        if (visibility == VISIBLE && activo) {
            ultimoDibujoNs = 0L
            postInvalidate()
        }
    }

    override fun onDraw(canvas: Canvas) {
        val ancho = width.toFloat()
        val alto = height.toFloat()
        if (ancho <= 0f || alto <= 0f) return
        val hueco = ancho / (numeroBarras * 4.5f)
        val anchoBarra = (ancho - hueco * (numeroBarras - 1)) / numeroBarras
        val bloque = anchoBarra * 0.7f
        val corteY = alto * 0.62f
        val huecoCorte = (alto * 0.045f).coerceAtLeast(2f)
        val desplazamiento = anchoBarra * 0.38f

        if (movimientoReducido()) {
            for (indice in 0 until numeroBarras) {
                val nivel = if (activo) nivelesQuietos[indice] else 0.05f + (indice % 4) * 0.015f
                dibujarBarra(
                    canvas, indice, nivel, anchoBarra, hueco, alto, corteY, huecoCorte,
                    desplazamiento,
                    if (activo) pinturaHueso else pinturaApagada,
                    if (activo) pinturaLima else pinturaLimaApagada
                )
            }
            return
        }

        val ahoraNs = System.nanoTime()
        val tiempo = ahoraNs / 1_000_000_000f
        val pasoMs = if (ultimoDibujoNs == 0L) {
            16.667f
        } else {
            ((ahoraNs - ultimoDibujoNs) / 1_000_000f).coerceIn(1f, 100f)
        }
        ultimoDibujoNs = ahoraNs
        val suavizado = 1f - 0.72f.pow(pasoMs / 16.667f)
        val caidaPico = 0.012f * pasoMs / 16.667f
        var asentado = true

        for (indice in 0 until numeroBarras) {
            val objetivo = if (activo) {
                0.10f + 0.85f * abs(sin(tiempo * velocidades[indice] + fases[indice])) *
                    (0.55f + 0.45f * abs(sin(tiempo * 0.7f + indice * 0.4f)))
            } else 0.04f

            niveles[indice] += (objetivo - niveles[indice]) * suavizado
            picos[indice] = if (niveles[indice] > picos[indice]) {
                niveles[indice]
            } else {
                (picos[indice] - caidaPico).coerceAtLeast(niveles[indice])
            }
            val barraAsentada = abs(objetivo - niveles[indice]) <= 0.004f &&
                picos[indice] - niveles[indice] <= 0.004f
            if (!barraAsentada) asentado = false

            if (!activo && barraAsentada) {
                val nivelQuieto = 0.04f + (indice % 4) * 0.012f
                dibujarBarra(
                    canvas, indice, nivelQuieto, anchoBarra, hueco, alto, corteY, huecoCorte,
                    desplazamiento, pinturaApagada, pinturaLimaApagada
                )
                continue
            }
            dibujarBarra(
                canvas, indice, niveles[indice], anchoBarra, hueco, alto, corteY, huecoCorte,
                desplazamiento, pinturaHueso, pinturaLima
            )
            val izquierda = indice * (anchoBarra + hueco)
            val picoY = (alto - alto * picos[indice] - bloque - hueco).coerceAtLeast(0f)
            rectangulo.set(izquierda, picoY, izquierda + anchoBarra, picoY + bloque)
            canvas.drawRect(rectangulo, pinturaLima)
        }

        if ((activo || !asentado) && isShown && windowVisibility == VISIBLE) {
            postInvalidateDelayed(40L)
        }
    }

    private fun dibujarBarra(
        canvas: Canvas,
        indice: Int,
        nivel: Float,
        anchoBarra: Float,
        hueco: Float,
        alto: Float,
        corteY: Float,
        huecoCorte: Float,
        desplazamiento: Float,
        pinturaBase: Paint,
        pinturaAcento: Paint
    ) {
        val izquierda = indice * (anchoBarra + hueco)
        val alturaBarra = (alto * nivel).coerceAtLeast(alto * 0.04f)
        val arriba = alto - alturaBarra
        val pinturaSuperior = if (indice % 4 == 2) pinturaAcento else pinturaBase
        if (arriba >= corteY) {
            rectangulo.set(izquierda, arriba, izquierda + anchoBarra, alto)
            canvas.drawRect(rectangulo, pinturaSuperior)
            return
        }
        rectangulo.set(izquierda, corteY + huecoCorte, izquierda + anchoBarra, alto)
        canvas.drawRect(rectangulo, pinturaBase)
        if (arriba < corteY - huecoCorte) {
            val izquierdaSuperior = izquierda + desplazamiento
            rectangulo.set(
                izquierdaSuperior, arriba,
                izquierdaSuperior + anchoBarra, corteY - huecoCorte
            )
            canvas.drawRect(rectangulo, pinturaSuperior)
        }
    }
}
