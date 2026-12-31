package com.kebrao.radio

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import android.util.LruCache
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import java.io.ByteArrayOutputStream

object FotoPerfil {
    private val memoria = object : LruCache<String, Bitmap>(2 * 1024) {
        override fun sizeOf(clave: String, mapa: Bitmap): Int = mapa.byteCount / 1024
    }

    fun prepararParaRecorte(contexto: Context, uri: Uri): Bitmap? {
        val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contexto.contentResolver.openInputStream(uri)?.use { entrada ->
            BitmapFactory.decodeStream(entrada, null, limites)
        } ?: return null
        if (limites.outWidth <= 0 || limites.outHeight <= 0) return null
        var reduccion = 1
        while (limites.outWidth / (reduccion * 2) >= 1024 &&
            limites.outHeight / (reduccion * 2) >= 1024
        ) {
            reduccion *= 2
        }
        var mapa = contexto.contentResolver.openInputStream(uri)?.use { entrada ->
            BitmapFactory.decodeStream(
                entrada, null,
                BitmapFactory.Options().apply { inSampleSize = reduccion }
            )
        } ?: return null
        val orientacion = try {
            contexto.contentResolver.openInputStream(uri)?.use { entrada ->
                ExifInterface(entrada).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL
                )
            } ?: ExifInterface.ORIENTATION_NORMAL
        } catch (_: Exception) {
            ExifInterface.ORIENTATION_NORMAL
        }
        val matriz = Matrix()
        when (orientacion) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matriz.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matriz.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matriz.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matriz.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matriz.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matriz.postRotate(90f)
                matriz.postScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matriz.postRotate(270f)
                matriz.postScale(-1f, 1f)
            }
        }
        if (!matriz.isIdentity) {
            val girado = Bitmap.createBitmap(mapa, 0, 0, mapa.width, mapa.height, matriz, true)
            if (girado !== mapa) mapa = girado
        }
        return mapa
    }

    fun comprimir(mapaCuadrado: Bitmap): ByteArray {
        val destino = if (mapaCuadrado.width == ReglasFoto.LADO_DESTINO &&
            mapaCuadrado.height == ReglasFoto.LADO_DESTINO
        ) {
            mapaCuadrado
        } else {
            Bitmap.createScaledBitmap(
                mapaCuadrado, ReglasFoto.LADO_DESTINO, ReglasFoto.LADO_DESTINO, true
            )
        }
        var calidad = ReglasFoto.CALIDAD_INICIAL
        while (true) {
            val salida = ByteArrayOutputStream()
            destino.compress(Bitmap.CompressFormat.JPEG, calidad, salida)
            val bytes = salida.toByteArray()
            val siguiente = ReglasFoto.siguienteCalidad(calidad, bytes.size)
                ?: return bytes
            calidad = siguiente
        }
    }

    fun datosUrlDe(bytes: ByteArray): String =
        "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)

    fun mapaDesdeDatosUrl(datos: String?): Bitmap? {
        if (!ReglasFoto.datosUrlValidos(datos)) return null
        memoria.get(datos!!)?.let { return it }
        val mapa = try {
            val bytes = Base64.decode(datos.substringAfter(","), Base64.DEFAULT)
            if (bytes.size > 200_000) return null
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (_: Exception) {
            null
        } ?: return null
        memoria.put(datos, mapa)
        return mapa
    }

    fun vistaAvatar(
        contexto: Context,
        nombre: String,
        foto: String?,
        tamanoDp: Int,
        tamanoLetra: Float
    ): FrameLayout {
        val densidad = contexto.resources.displayMetrics.density
        val tamano = (tamanoDp * densidad).toInt()
        val marco = FrameLayout(contexto)
        marco.layoutParams = FrameLayout.LayoutParams(tamano, tamano)
        val inicial = TextView(contexto).apply {
            text = nombre.trim().firstOrNull()?.uppercase() ?: "K"
            gravity = Gravity.CENTER
            textSize = tamanoLetra
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(Color.parseColor("#060605"))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#C8FF2E"))
                setStroke((densidad).toInt().coerceAtLeast(1), Color.parseColor("#3A4D10"))
            }
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        marco.addView(
            inicial,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        val mapa = mapaDesdeDatosUrl(foto)
        if (mapa != null) {
            val imagen = ImageView(contexto).apply {
                setImageBitmap(mapa)
                scaleType = ImageView.ScaleType.CENTER_CROP
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL }
                clipToOutline = true
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            marco.addView(
                imagen,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
        }
        return marco
    }
}

class VistaRecorte(contexto: Context) : View(contexto) {
    var mapa: Bitmap? = null
        set(valor) {
            field = valor
            desplazamientoX = 0f
            desplazamientoY = 0f
            ampliacion = 1f
            invalidate()
        }
    var ampliacion: Float = 1f
        set(valor) {
            field = valor.coerceIn(1f, 3f)
            limitar()
            invalidate()
        }
    private var desplazamientoX = 0f
    private var desplazamientoY = 0f
    private var ultimoX = 0f
    private var ultimoY = 0f
    private val pintura = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val pinturaVelo = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(150, 0, 0, 0)
    }
    private val pinturaBorde = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#C8FF2E")
        style = Paint.Style.STROKE
        strokeWidth = 2f * resources.displayMetrics.density
    }

    override fun onMeasure(ancho: Int, alto: Int) {
        val lado = MeasureSpec.getSize(ancho).coerceAtLeast(1)
        setMeasuredDimension(lado, lado)
    }

    private fun escalaActual(): Float {
        val imagen = mapa ?: return 1f
        return ReglasFoto.escalaParaCubrir(
            width.toFloat(), imagen.width, imagen.height, ampliacion
        )
    }

    private fun limitar() {
        val imagen = mapa ?: return
        val escala = escalaActual()
        desplazamientoX = ReglasFoto.limitarDesplazamiento(
            desplazamientoX, width.toFloat(), imagen.width * escala
        )
        desplazamientoY = ReglasFoto.limitarDesplazamiento(
            desplazamientoY, height.toFloat(), imagen.height * escala
        )
    }

    override fun onDraw(lienzo: Canvas) {
        super.onDraw(lienzo)
        val imagen = mapa ?: return
        limitar()
        val escala = escalaActual()
        val anchoEscalado = imagen.width * escala
        val altoEscalado = imagen.height * escala
        val izquierda = (width - anchoEscalado) / 2f + desplazamientoX
        val arriba = (height - altoEscalado) / 2f + desplazamientoY
        lienzo.drawBitmap(
            imagen, null,
            RectF(izquierda, arriba, izquierda + anchoEscalado, arriba + altoEscalado),
            pintura
        )
        val camino = Path().apply {
            addRect(0f, 0f, width.toFloat(), height.toFloat(), Path.Direction.CW)
            addCircle(
                width / 2f, height / 2f, width / 2f - pinturaBorde.strokeWidth,
                Path.Direction.CCW
            )
        }
        lienzo.drawPath(camino, pinturaVelo)
        lienzo.drawCircle(
            width / 2f, height / 2f, width / 2f - pinturaBorde.strokeWidth, pinturaBorde
        )
    }

    override fun onTouchEvent(evento: MotionEvent): Boolean {
        when (evento.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                ultimoX = evento.x
                ultimoY = evento.y
                parent?.requestDisallowInterceptTouchEvent(true)
            }
            MotionEvent.ACTION_MOVE -> {
                desplazamientoX += evento.x - ultimoX
                desplazamientoY += evento.y - ultimoY
                ultimoX = evento.x
                ultimoY = evento.y
                limitar()
                invalidate()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                performClick()
            }
        }
        return true
    }

    override fun performClick(): Boolean {
        super.performClick()
        return true
    }

    fun recorteCuadrado(): Bitmap? {
        val imagen = mapa ?: return null
        limitar()
        val escala = escalaActual()
        val lado = ReglasFoto.ladoRecorte(width.toFloat(), escala)
            .coerceAtMost(minOf(imagen.width, imagen.height))
        val origenX = ReglasFoto.origenRecorte(
            width.toFloat(), imagen.width * escala, desplazamientoX, escala
        ).coerceIn(0, (imagen.width - lado).coerceAtLeast(0))
        val origenY = ReglasFoto.origenRecorte(
            height.toFloat(), imagen.height * escala, desplazamientoY, escala
        ).coerceIn(0, (imagen.height - lado).coerceAtLeast(0))
        val recorte = Bitmap.createBitmap(imagen, origenX, origenY, lado, lado)
        return Bitmap.createScaledBitmap(
            recorte, ReglasFoto.LADO_DESTINO, ReglasFoto.LADO_DESTINO, true
        )
    }
}
