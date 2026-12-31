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

    private val numeroBarras = 22
    private val pinturaHueso = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFF4F1E8.toInt() }
    private val pinturaLima = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFC8FF2E.toInt() }
    private val pinturaApagada = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF4A463B.toInt() }
    private val pinturaLimaApagada = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF5A6B2A.toInt() }
    private val rectangulo = RectF()
    private val niveles = FloatArray(numeroBarras) { 0.06f }
    private val velocidades = FloatArray(numeroBarras) { 2.1f + (it * 37 % 13) / 4.5f }
    private val fases = FloatArray(numeroBarras) { (it * 53 % 19) / 2.4f }
    private val nivelesQuietos = floatArrayOf(
        0.24f, 0.42f, 0.6f, 0.36f, 0.72f, 0.48f, 0.86f, 0.54f,
        0.34f, 0.66f, 0.92f, 0.5f, 0.4f, 0.78f, 0.56f, 0.32f,
        0.7f, 0.46f, 0.88f, 0.62f, 0.38f, 0.52f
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
        val anchoBarra = ancho / (numeroBarras + 0.45f * (numeroBarras - 1))
        val hueco = anchoBarra * 0.45f

        if (movimientoReducido()) {
            for (indice in 0 until numeroBarras) {
                val nivel = if (activo) nivelesQuietos[indice] else 0.07f + (indice % 4) * 0.015f
                dibujarBarra(
                    canvas, indice, nivel, anchoBarra, hueco, alto,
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
        val suavizado = 1f - 0.68f.pow(pasoMs / 16.667f)
        val pulso = 0.72f + 0.28f * sin(tiempo * 7.3f)
        var asentado = true

        for (indice in 0 until numeroBarras) {
            val objetivo = if (activo) {
                val onda = abs(sin(tiempo * velocidades[indice] + fases[indice]))
                val contratiempo = abs(sin(tiempo * 1.9f + indice * 0.55f))
                0.1f + 0.86f * onda.pow(1.4f) * (0.55f + 0.45f * contratiempo) * pulso
            } else 0.06f

            niveles[indice] += (objetivo - niveles[indice]) * suavizado
            if (abs(objetivo - niveles[indice]) > 0.004f) asentado = false
            dibujarBarra(
                canvas, indice, niveles[indice], anchoBarra, hueco, alto,
                if (activo) pinturaHueso else pinturaApagada,
                if (activo) pinturaLima else pinturaLimaApagada
            )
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
        pinturaBase: Paint,
        pinturaAcento: Paint
    ) {
        val izquierda = indice * (anchoBarra + hueco)
        val alturaBarra = (alto * nivel).coerceIn(alto * 0.06f, alto)
        val arriba = alto - alturaBarra
        val radio = anchoBarra / 2f
        rectangulo.set(izquierda, arriba, izquierda + anchoBarra, alto)
        canvas.drawRoundRect(rectangulo, radio, radio, pinturaBase)
        val alturaPunta = (alturaBarra * 0.2f)
            .coerceIn(minOf(anchoBarra * 0.55f, alturaBarra), alturaBarra)
        rectangulo.set(izquierda, arriba, izquierda + anchoBarra, arriba + alturaPunta)
        canvas.drawRoundRect(rectangulo, radio, radio, pinturaAcento)
        if (alturaPunta < alturaBarra) {
            rectangulo.set(
                izquierda, arriba + alturaPunta - radio,
                izquierda + anchoBarra, arriba + alturaPunta
            )
            canvas.drawRect(rectangulo, pinturaAcento)
        }
    }
}
