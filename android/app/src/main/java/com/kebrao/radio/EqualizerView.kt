package com.kebrao.radio

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.sin

/**
 * Barras animadas decorativas (no leen el audio real). Cada barra es crema y lleva
 * encima un bloque lima que cae despacio ("peak hold"), como los bloques del logo.
 */
class EqualizerView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : View(context, attrs) {

    private val barCount = 24
    private val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFF4F1E8.toInt() }
    private val peakPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFC8FF2E.toInt() }
    private val dimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF262626.toInt() }
    private val rect = RectF()
    private val levels = FloatArray(barCount) { 0.04f }
    private val peaks = FloatArray(barCount) { 0.04f }
    private val speeds = FloatArray(barCount) { 1.3f + (it * 37 % 11) / 5f }
    private val phases = FloatArray(barCount) { (it * 53 % 17) / 2f }
    private var ultimoDibujoNs = 0L

    var active: Boolean = false
        set(value) {
            if (field == value) return
            field = value
            ultimoDibujoNs = 0L
            if (isShown) postInvalidate()
        }

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        super.onVisibilityChanged(changedView, visibility)
        if (visibility == VISIBLE && active) {
            ultimoDibujoNs = 0L
            postInvalidate()
        }
    }

    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        if (visibility == VISIBLE && active) {
            ultimoDibujoNs = 0L
            postInvalidate()
        }
    }

    override fun onDraw(canvas: Canvas) {
        val ahoraNs = System.nanoTime()
        val t = ahoraNs / 1_000_000_000f
        val pasoMs = if (ultimoDibujoNs == 0L) {
            16.667f
        } else {
            ((ahoraNs - ultimoDibujoNs) / 1_000_000f).coerceIn(1f, 100f)
        }
        ultimoDibujoNs = ahoraNs
        val suavizado = 1f - 0.72f.pow(pasoMs / 16.667f)
        val caidaPico = 0.012f * pasoMs / 16.667f
        var settled = true

        val w = width.toFloat()
        val h = height.toFloat()
        val gap = w / (barCount * 4.5f)
        val barW = (w - gap * (barCount - 1)) / barCount
        val block = barW * 0.7f

        for (i in 0 until barCount) {
            val target = if (active) {
                0.10f + 0.85f * abs(sin(t * speeds[i] + phases[i])) *
                    (0.55f + 0.45f * abs(sin(t * 0.7f + i * 0.4f)))
            } else 0.04f

            levels[i] += (target - levels[i]) * suavizado
            // El pico sube al instante y cae despacio
            peaks[i] = if (levels[i] > peaks[i]) levels[i] else (peaks[i] - caidaPico).coerceAtLeast(levels[i])
            val barSettled = abs(target - levels[i]) <= 0.004f && peaks[i] - levels[i] <= 0.004f
            if (!barSettled) settled = false

            val left = i * (barW + gap)
            val maxTop = h - h * 0.04f
            if (!active && barSettled) {
                rect.set(left, maxTop, left + barW, h)
                canvas.drawRect(rect, dimPaint)
                continue
            }
            val barH = (h * levels[i]).coerceAtLeast(h * 0.04f)
            rect.set(left, h - barH, left + barW, h)
            canvas.drawRect(rect, barPaint)

            val peakY = (h - h * peaks[i] - block - gap).coerceAtLeast(0f)
            rect.set(left, peakY, left + barW, peakY + block)
            canvas.drawRect(rect, peakPaint)
        }

        if ((active || !settled) && isShown && windowVisibility == VISIBLE) {
            postInvalidateDelayed(33L)
        }
    }
}
