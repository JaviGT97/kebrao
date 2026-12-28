package com.kebrao.radio

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import java.io.File
import java.io.FileOutputStream

object TarjetaTema {

    fun crear(contexto: Context, tema: TemaReconocido): File? {
        return try {
            val ancho = 1080
            val alto = 1350
            val imagen = Bitmap.createBitmap(ancho, alto, Bitmap.Config.ARGB_8888)
            val lienzo = Canvas(imagen)
            val fondo = Color.parseColor("#070707")
            val hueso = Color.parseColor("#F4F1E8")
            val lima = Color.parseColor("#C8FF2E")
            val gris = Color.parseColor("#8C8B84")
            lienzo.drawColor(fondo)

            val pintura = Paint(Paint.ANTI_ALIAS_FLAG)
            pintura.color = lima
            lienzo.drawRect(RectF(0f, 0f, ancho.toFloat(), 18f), pintura)

            val textoMarca = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = hueso
                textSize = 54f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                letterSpacing = 0.18f
            }
            lienzo.drawText("KEBRAO RADIO", 80f, 130f, textoMarca)
            val textoSubtitulo = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = lima
                textSize = 34f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                letterSpacing = 0.3f
            }
            lienzo.drawText("BREAKBEAT 24/7", 82f, 185f, textoSubtitulo)

            val caratula = descargarCaratula(contexto, tema)
            val destino = RectF(80f, 240f, 1000f, 860f)
            if (caratula != null) {
                val origen = recorteCentrado(caratula, destino.width() / destino.height())
                lienzo.drawBitmap(caratula, origen, destino, Paint(Paint.FILTER_BITMAP_FLAG))
            } else {
                pintura.color = Color.parseColor("#141414")
                lienzo.drawRect(destino, pintura)
                val letra = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = lima
                    textSize = 420f
                    typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                    textAlign = Paint.Align.CENTER
                }
                lienzo.drawText("K", ancho / 2f, 730f, letra)
            }
            pintura.style = Paint.Style.STROKE
            pintura.strokeWidth = 6f
            pintura.color = lima
            lienzo.drawRect(destino, pintura)
            pintura.style = Paint.Style.FILL

            val textoArtista = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = lima
                textSize = 44f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            val disposicionArtista = StaticLayout.Builder
                .obtain(tema.artista, 0, tema.artista.length, textoArtista, 920)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setMaxLines(2)
                .setEllipsize(android.text.TextUtils.TruncateAt.END)
                .build()
            lienzo.save()
            lienzo.translate(80f, 920f)
            disposicionArtista.draw(lienzo)
            lienzo.restore()

            val textoTitulo = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = hueso
                textSize = 64f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            val disposicionTitulo = StaticLayout.Builder
                .obtain(tema.titulo, 0, tema.titulo.length, textoTitulo, 920)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setMaxLines(3)
                .setEllipsize(android.text.TextUtils.TruncateAt.END)
                .build()
            val inicioTitulo = 920f + disposicionArtista.height + 18f
            lienzo.save()
            lienzo.translate(80f, inicioTitulo)
            disposicionTitulo.draw(lienzo)
            lienzo.restore()

            val textoPie = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = gris
                textSize = 32f
                letterSpacing = 0.12f
            }
            lienzo.drawText("KEBRAO RADIO · Breakbeat 24/7", 80f, 1280f, textoPie)
            pintura.color = lima
            lienzo.drawRect(RectF(0f, alto - 18f, ancho.toFloat(), alto.toFloat()), pintura)

            val carpeta = File(contexto.cacheDir, "tarjetas").apply { mkdirs() }
            val archivo = File(carpeta, "tarjeta-tema.png")
            FileOutputStream(archivo).use { salida ->
                imagen.compress(Bitmap.CompressFormat.PNG, 100, salida)
            }
            archivo
        } catch (_: Exception) {
            null
        }
    }

    private fun descargarCaratula(contexto: Context, tema: TemaReconocido): Bitmap? {
        if (tema.caratula.isNotEmpty()) {
            CargadorCaratulas.descargar(contexto, tema.caratula)?.let { return it }
        }
        return try {
            BitmapFactory.decodeResource(contexto.resources, R.drawable.kebrao_cover)
        } catch (_: Exception) {
            null
        }
    }

    private fun recorteCentrado(mapa: Bitmap, proporcion: Float): Rect {
        val proporcionMapa = mapa.width.toFloat() / mapa.height.toFloat()
        return if (proporcionMapa > proporcion) {
            val anchoUtil = (mapa.height * proporcion).toInt()
            val izquierda = (mapa.width - anchoUtil) / 2
            Rect(izquierda, 0, izquierda + anchoUtil, mapa.height)
        } else {
            val altoUtil = (mapa.width / proporcion).toInt()
            val arriba = (mapa.height - altoUtil) / 2
            Rect(0, arriba, mapa.width, arriba + altoUtil)
        }
    }
}
