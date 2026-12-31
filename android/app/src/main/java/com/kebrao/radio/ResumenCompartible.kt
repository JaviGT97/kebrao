package com.kebrao.radio

import android.app.Dialog
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.Window
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.card.MaterialCardView
import com.google.android.material.materialswitch.MaterialSwitch
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

object ResumenCompartible {
    private const val ANCHO = 1080
    private const val ALTO = 1350
    private const val MARGEN = 72f
    private val colorFondo = Color.parseColor("#060605")
    private val colorSuperficie = Color.parseColor("#161410")
    private val colorBorde = Color.parseColor("#2C2921")
    private val colorTexto = Color.parseColor("#F4F1E8")
    private val colorApagado = Color.parseColor("#ABA596")
    private val colorAcento = Color.parseColor("#C8FF2E")
    private val colorNegro = Color.parseColor("#060605")

    fun mostrar(actividad: AppCompatActivity) {
        val densidad = actividad.resources.displayMetrics.density
        fun dp(valor: Int): Int = (valor * densidad).toInt()
        var periodo = PeriodoResumen.SEMANA
        val nombreGuardado = nombreGuardado(actividad)
        val foto = FotoPerfil.mapaDesdeDatosUrl(Cuenta.fotoActual(actividad))
        var mapaVistaPrevia: Bitmap? = null
        var trabajando = false

        fun texto(valor: String, tamano: Float, color: Int, negrita: Boolean = false): TextView =
            TextView(actividad).apply {
                text = valor
                textSize = tamano
                setTextColor(color)
                if (negrita) setTypeface(typeface, Typeface.BOLD)
            }

        val vistaPrevia = ImageView(actividad).apply {
            adjustViewBounds = true
            scaleType = ImageView.ScaleType.FIT_CENTER
            background = fondoRedondeado(actividad, "#100F0D", 18, "#2C2921")
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(14) }
        }

        fun estadosColor(activo: Int, inactivo: Int) = android.content.res.ColorStateList(
            arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),
            intArrayOf(activo, inactivo)
        )

        fun botonSegmentado(etiqueta: String): MaterialButton = MaterialButton(
            actividad, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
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
            setTypeface(typeface, Typeface.BOLD)
            backgroundTintList = estadosColor(colorAcento, Color.TRANSPARENT)
            setTextColor(estadosColor(colorNegro, colorApagado))
            strokeColor = estadosColor(colorAcento, colorBorde)
            strokeWidth = dp(1).coerceAtLeast(1)
            cornerRadius = dp(12)
            layoutParams = LinearLayout.LayoutParams(0, dp(48), 1f)
        }

        val botonSemana = botonSegmentado("Últimos 7 días").apply {
            id = View.generateViewId()
            contentDescription = "Periodo: últimos 7 días"
        }
        val botonTotal = botonSegmentado("Total").apply {
            id = View.generateViewId()
            contentDescription = "Periodo: total"
        }
        val grupoPeriodo = MaterialButtonToggleGroup(actividad).apply {
            isSingleSelection = true
            isSelectionRequired = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(8) }
            addView(botonSemana)
            addView(botonTotal)
            check(botonSemana.id)
        }

        val notaSemana = texto(
            "Artista y tema salen de tu biblioteca: son los más repetidos " +
                "entre los oídos esta semana.",
            12f, colorApagado
        ).apply { setPadding(0, dp(8), 0, 0) }

        fun interruptor(
            etiqueta: String,
            marcado: Boolean,
            disponible: Boolean,
            ayuda: String?
        ): Pair<View, MaterialSwitch> {
            val control = MaterialSwitch(actividad).apply {
                text = etiqueta
                isChecked = marcado && disponible
                isEnabled = disponible
                textSize = 15f
                minHeight = dp(56)
                minimumHeight = dp(56)
                gravity = Gravity.CENTER_VERTICAL
                setTextColor(
                    android.content.res.ColorStateList(
                        arrayOf(
                            intArrayOf(android.R.attr.state_enabled),
                            intArrayOf()
                        ),
                        intArrayOf(colorTexto, colorApagado)
                    )
                )
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            }
            val columna = LinearLayout(actividad).apply {
                orientation = LinearLayout.VERTICAL
                addView(control)
                if (ayuda != null) {
                    addView(texto(ayuda, 12f, colorApagado).apply {
                        setPadding(0, 0, 0, dp(8))
                    })
                }
            }
            return columna to control
        }

        val (filaNombre, interruptorNombre) = interruptor(
            "Incluir mi nombre",
            marcado = false,
            disponible = nombreGuardado.isNotBlank(),
            ayuda = if (nombreGuardado.isBlank()) {
                "No tienes un nombre guardado. Puedes ponerlo en tu cuenta."
            } else {
                null
            }
        )
        val (filaFoto, interruptorFoto) = interruptor(
            "Incluir mi foto",
            marcado = false,
            disponible = foto != null,
            ayuda = if (foto == null) {
                "No tienes foto de perfil. Puedes ponerla en tu cuenta."
            } else {
                null
            }
        )
        val (filaArtista, interruptorArtista) = interruptor(
            "Incluir artista más oído", marcado = true, disponible = true, ayuda = null
        )
        val (filaTema, interruptorTema) = interruptor(
            "Incluir tema más repetido", marcado = true, disponible = true, ayuda = null
        )

        fun opciones(): OpcionesResumen = OpcionesResumen(
            incluirNombre = interruptorNombre.isChecked,
            incluirFoto = interruptorFoto.isChecked,
            incluirArtista = interruptorArtista.isChecked,
            incluirTema = interruptorTema.isChecked
        )

        fun refrescar() {
            val datos = datosActuales(actividad, periodo)
            val opcionesActuales = opciones()
            val nombre = ReglasResumen.nombreVisible(
                nombreGuardado, opcionesActuales.incluirNombre
            )
            val fotoVisible = if (ReglasResumen.fotoVisible(
                    foto != null, opcionesActuales.incluirFoto
                )
            ) {
                foto
            } else {
                null
            }
            val nuevo = dibujar(
                datos, nombre, fotoVisible,
                opcionesActuales.incluirArtista, opcionesActuales.incluirTema
            )
            val anterior = mapaVistaPrevia
            mapaVistaPrevia = nuevo
            vistaPrevia.setImageBitmap(nuevo)
            if (anterior != null && anterior !== nuevo) anterior.recycle()
            vistaPrevia.contentDescription = descripcionTarjeta(datos, nombre, opcionesActuales)
            notaSemana.visibility =
                if (periodo == PeriodoResumen.SEMANA) View.VISIBLE else View.GONE
        }

        grupoPeriodo.addOnButtonCheckedListener { _, idMarcado, marcado ->
            if (marcado) {
                periodo = if (idMarcado == botonSemana.id) {
                    PeriodoResumen.SEMANA
                } else {
                    PeriodoResumen.TOTAL
                }
                refrescar()
            }
        }
        listOf(
            interruptorNombre, interruptorFoto, interruptorArtista, interruptorTema
        ).forEach { control ->
            control.setOnCheckedChangeListener { _, _ -> refrescar() }
        }

        fun botonPrincipal(etiqueta: String): MaterialButton = MaterialButton(actividad).apply {
            text = etiqueta
            isSingleLine = true
            minWidth = 0
            minimumWidth = 0
            minHeight = dp(52)
            minimumHeight = dp(52)
            insetTop = 0
            insetBottom = 0
            textSize = 14f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colorNegro)
            backgroundTintList = android.content.res.ColorStateList.valueOf(colorAcento)
            cornerRadius = dp(12)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(52)
            ).apply { topMargin = dp(16) }
        }

        fun botonContorno(etiqueta: String, color: Int, borde: String): MaterialButton =
            MaterialButton(
                actividad, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
            ).apply {
                text = etiqueta
                isSingleLine = true
                minWidth = 0
                minimumWidth = 0
                minHeight = dp(48)
                minimumHeight = dp(48)
                insetTop = 0
                insetBottom = 0
                setPadding(dp(6), 0, dp(6), 0)
                textSize = 13f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(color)
                backgroundTintList =
                    android.content.res.ColorStateList.valueOf(Color.TRANSPARENT)
                strokeColor = android.content.res.ColorStateList.valueOf(
                    Color.parseColor(borde)
                )
                strokeWidth = dp(1).coerceAtLeast(1)
                cornerRadius = dp(12)
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, dp(48)
                ).apply { topMargin = dp(10) }
            }

        val botonCompartir = botonPrincipal("Compartir imagen").apply {
            setIconResource(R.drawable.ic_share)
            iconTint = android.content.res.ColorStateList.valueOf(colorNegro)
            iconSize = dp(18)
            iconPadding = dp(6)
            contentDescription = "Compartir mi resumen como imagen"
        }
        val botonGuardar = botonContorno("Guardar imagen", colorAcento, "#3A4D10").apply {
            contentDescription = "Guardar mi resumen como imagen en el móvil"
        }
        val botonVolver = botonContorno("Volver", colorApagado, "#2C2921")

        fun fijarTrabajando(valor: Boolean) {
            trabajando = valor
            botonCompartir.isEnabled = !valor
            botonGuardar.isEnabled = !valor
        }

        fun mapaParaExportar(): Bitmap {
            val datos = datosActuales(actividad, periodo)
            val opcionesActuales = opciones()
            val nombre = ReglasResumen.nombreVisible(
                nombreGuardado, opcionesActuales.incluirNombre
            )
            val fotoVisible = if (ReglasResumen.fotoVisible(
                    foto != null, opcionesActuales.incluirFoto
                )
            ) {
                foto
            } else {
                null
            }
            return dibujar(
                datos, nombre, fotoVisible,
                opcionesActuales.incluirArtista, opcionesActuales.incluirTema
            )
        }

        botonCompartir.setOnClickListener {
            if (trabajando) return@setOnClickListener
            fijarTrabajando(true)
            Thread {
                var mapa: Bitmap? = null
                try {
                    val mapaExportado = mapaParaExportar()
                    mapa = mapaExportado
                    val archivo = escribirEnCache(actividad, mapaExportado)
                    val direccion = FileProvider.getUriForFile(
                        actividad, actividad.packageName + ".fileprovider", archivo
                    )
                    actividad.runOnUiThread {
                        fijarTrabajando(false)
                        val enviar = Intent(Intent.ACTION_SEND).apply {
                            type = "image/png"
                            putExtra(Intent.EXTRA_STREAM, direccion)
                            putExtra(Intent.EXTRA_SUBJECT, "Mi resumen en KEBRAO")
                            putExtra(Intent.EXTRA_TEXT, ReglasResumen.textoCompartir())
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        try {
                            actividad.startActivity(
                                Intent.createChooser(enviar, "Compartir mi resumen")
                            )
                        } catch (_: ActivityNotFoundException) {
                            Toast.makeText(
                                actividad,
                                "No hay ninguna aplicación para compartir la imagen.",
                                Toast.LENGTH_LONG
                            ).show()
                        }
                    }
                } catch (_: Exception) {
                    actividad.runOnUiThread {
                        fijarTrabajando(false)
                        Toast.makeText(
                            actividad,
                            "No se pudo crear la imagen. Inténtalo de nuevo.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                } finally {
                    mapa?.recycle()
                }
            }.start()
        }

        botonGuardar.setOnClickListener {
            if (trabajando) return@setOnClickListener
            fijarTrabajando(true)
            Thread {
                var mapa: Bitmap? = null
                try {
                    val mapaExportado = mapaParaExportar()
                    mapa = mapaExportado
                    val mensaje = guardarEnGaleria(actividad, mapaExportado)
                    actividad.runOnUiThread {
                        fijarTrabajando(false)
                        Toast.makeText(actividad, mensaje, Toast.LENGTH_LONG).show()
                    }
                } catch (_: Exception) {
                    actividad.runOnUiThread {
                        fijarTrabajando(false)
                        Toast.makeText(
                            actividad,
                            "No se pudo guardar la imagen. Prueba a compartirla.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                } finally {
                    mapa?.recycle()
                }
            }.start()
        }

        val contenido = LinearLayout(actividad).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
            addView(texto("Compartir mi resumen", 22f, colorTexto, true))
            addView(
                texto(
                    "La imagen se crea en tu móvil y no se sube a ningún servidor. " +
                        "Tú eliges con quién compartirla y qué aparece en ella.",
                    13f, colorApagado
                ).apply { setPadding(0, dp(2), 0, 0) }
            )
            addView(vistaPrevia)
            addView(texto("Periodo", 14f, colorTexto, true).apply {
                setPadding(0, dp(18), 0, 0)
            })
            addView(grupoPeriodo)
            addView(notaSemana)
            addView(texto("Qué aparece en la imagen", 14f, colorTexto, true).apply {
                setPadding(0, dp(18), 0, dp(2))
            })
            addView(filaNombre)
            addView(filaFoto)
            addView(filaArtista)
            addView(filaTema)
            addView(botonCompartir)
            addView(botonGuardar)
            addView(botonVolver)
        }
        val desplazamiento = ScrollView(actividad).apply {
            isFillViewport = true
            addView(contenido)
        }
        val contenedor = MaterialCardView(actividad).apply {
            radius = dp(24).toFloat()
            cardElevation = 0f
            setCardBackgroundColor(Color.parseColor("#100F0D"))
            strokeColor = colorBorde
            strokeWidth = dp(1).coerceAtLeast(1)
            addView(desplazamiento)
        }
        val dialogo = Dialog(actividad)
        dialogo.requestWindowFeature(Window.FEATURE_NO_TITLE)
        dialogo.setContentView(contenedor)
        dialogo.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialogo.window?.setLayout(
            (actividad.resources.displayMetrics.widthPixels * 0.97).toInt(),
            (actividad.resources.displayMetrics.heightPixels * 0.96).toInt()
        )
        botonVolver.setOnClickListener { dialogo.dismiss() }
        dialogo.setOnDismissListener {
            vistaPrevia.setImageBitmap(null)
            mapaVistaPrevia?.recycle()
            mapaVistaPrevia = null
        }
        refrescar()
        dialogo.show()
    }

    private fun nombreGuardado(actividad: AppCompatActivity): String =
        if (Cuenta.estado(actividad) == ModoCuenta.CON_SESION) {
            Cuenta.usuarioActual(actividad)?.nombre?.trim() ?: ""
        } else {
            Cuenta.nombreLocal(actividad).trim()
        }

    private fun datosActuales(
        actividad: AppCompatActivity,
        periodo: PeriodoResumen
    ): DatosResumen {
        val datos = Estadisticas.leer(actividad)
        val temas = HistorialTemas.leer(actividad).map { tema ->
            TemaResumen(tema.artista, tema.titulo, tema.momento, tema.veces, tema.favorito)
        }
        val calendario = Calendar.getInstance()
        val clavesRecientes = List(401) {
            val clave = Estadisticas.claveDia(calendario.timeInMillis)
            calendario.add(Calendar.DAY_OF_YEAR, -1)
            clave
        }
        val inicioSemana = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, -6)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return ReglasResumen.calcular(
            periodo = periodo,
            escuchaPorDia = datos.escuchaPorDia,
            identificacionesPorDia = datos.identificacionesPorDia,
            meGustaPorDia = datos.meGustaPorDia,
            identificacionesTotales = datos.identificacionesCorrectas,
            temas = temas,
            diasSemana = Estadisticas.ultimosDias(7),
            clavesRecientes = clavesRecientes,
            desdeSemanaMs = inicioSemana.timeInMillis,
            ahoraMs = System.currentTimeMillis()
        )
    }

    private fun descripcionTarjeta(
        datos: DatosResumen,
        nombre: String?,
        opciones: OpcionesResumen
    ): String {
        val partes = mutableListOf<String>()
        partes.add("Vista previa de tu resumen de KEBRAO")
        partes.add(ReglasResumen.textoPeriodo(datos.periodo).lowercase())
        if (nombre != null) partes.add(nombre)
        if (datos.vacio) {
            partes.add(ReglasResumen.tituloVacio(datos.periodo))
        } else {
            partes.add(
                ReglasResumen.formatearDuracion(datos.escuchaMs) + " " +
                    ReglasResumen.etiquetaEscucha(datos.periodo)
            )
            partes.add("Racha de " + ReglasResumen.formatearRacha(datos.rachaDias))
            partes.add("${datos.identificaciones} identificaciones")
            partes.add("${datos.meGusta} " + ReglasResumen.etiquetaMeGusta(datos.periodo))
            if (opciones.incluirArtista && datos.artista != null) {
                partes.add("Artista más oído: ${datos.artista}")
            }
            if (opciones.incluirTema && datos.temaTitulo != null) {
                partes.add("Tema más repetido: ${datos.temaTitulo}")
            }
        }
        return partes.joinToString(". ")
    }

    private fun escribirEnCache(actividad: AppCompatActivity, mapa: Bitmap): File {
        val carpeta = File(actividad.cacheDir, "tarjetas")
        if (!carpeta.exists()) carpeta.mkdirs()
        val archivo = File(carpeta, "resumen-kebrao.png")
        FileOutputStream(archivo).use { salida ->
            if (!mapa.compress(Bitmap.CompressFormat.PNG, 100, salida)) {
                throw IllegalStateException("No se pudo escribir la imagen")
            }
        }
        return archivo
    }

    private fun guardarEnGaleria(actividad: AppCompatActivity, mapa: Bitmap): String {
        val marca = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date())
        val nombreArchivo = "kebrao-resumen-$marca.png"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val valores = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, nombreArchivo)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(
                    MediaStore.Images.Media.RELATIVE_PATH,
                    Environment.DIRECTORY_PICTURES + "/KEBRAO"
                )
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val resolutor = actividad.contentResolver
            val direccion = resolutor.insert(
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI, valores
            ) ?: throw IllegalStateException("No se pudo crear la imagen")
            try {
                val salida = resolutor.openOutputStream(direccion)
                    ?: throw IllegalStateException("No se pudo abrir la imagen")
                salida.use {
                    if (!mapa.compress(Bitmap.CompressFormat.PNG, 100, it)) {
                        throw IllegalStateException("No se pudo escribir la imagen")
                    }
                }
            } catch (error: Exception) {
                resolutor.delete(direccion, null, null)
                throw error
            }
            valores.clear()
            valores.put(MediaStore.Images.Media.IS_PENDING, 0)
            resolutor.update(direccion, valores, null, null)
            return "Imagen guardada en tu galería, en Pictures/KEBRAO."
        }
        val base = actividad.getExternalFilesDir(Environment.DIRECTORY_PICTURES)
            ?: actividad.filesDir
        val carpeta = File(base, "KEBRAO")
        if (!carpeta.exists()) carpeta.mkdirs()
        val archivo = File(carpeta, nombreArchivo)
        FileOutputStream(archivo).use { salida ->
            if (!mapa.compress(Bitmap.CompressFormat.PNG, 100, salida)) {
                throw IllegalStateException("No se pudo escribir la imagen")
            }
        }
        MediaScannerConnection.scanFile(
            actividad, arrayOf(archivo.absolutePath), arrayOf("image/png"), null
        )
        return "Imagen guardada en la carpeta Pictures/KEBRAO de KEBRAO."
    }

    private fun fondoRedondeado(
        actividad: AppCompatActivity,
        colorFondo: String,
        radioDp: Int,
        colorBorde: String?
    ): GradientDrawable {
        val densidad = actividad.resources.displayMetrics.density
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            val radio = radioDp * densidad
            cornerRadii = floatArrayOf(
                radio, radio, radio, radio, radio * 0.3f, radio * 0.3f, radio, radio
            )
            setColor(Color.parseColor(colorFondo))
            if (colorBorde != null) {
                setStroke((1 * densidad).toInt().coerceAtLeast(1), Color.parseColor(colorBorde))
            }
        }
    }

    private fun pintura(color: Int, tamano: Float, negrita: Boolean = false): Paint =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color
            textSize = tamano
            typeface = if (negrita) {
                Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            } else {
                Typeface.DEFAULT
            }
        }

    private fun ajustar(pintura: Paint, texto: String, anchoMaximo: Float, minimo: Float) {
        while (pintura.measureText(texto) > anchoMaximo && pintura.textSize > minimo) {
            pintura.textSize -= 2f
        }
    }

    private fun disposicion(
        texto: String,
        pintura: Paint,
        ancho: Int,
        maximoLineas: Int
    ): StaticLayout = StaticLayout.Builder
        .obtain(texto, 0, texto.length, TextPaint(pintura), ancho)
        .setAlignment(Layout.Alignment.ALIGN_NORMAL)
        .setLineSpacing(0f, 1.05f)
        .setMaxLines(maximoLineas)
        .setEllipsize(TextUtils.TruncateAt.END)
        .build()

    private fun dibujarDisposicion(
        lienzo: Canvas,
        disposicion: StaticLayout,
        x: Float,
        y: Float
    ): Float {
        lienzo.save()
        lienzo.translate(x, y)
        disposicion.draw(lienzo)
        lienzo.restore()
        return y + disposicion.height
    }

    private fun dibujarBarrasRotas(
        lienzo: Canvas, x: Float, y: Float, ancho: Float, alto: Float
    ) {
        val unidad = ancho / 120f
        val grosor = alto * 5f / 14f
        val segmentos = listOf(
            Triple(0f, 4.5f, 30f) to colorTexto,
            Triple(36f, 9f, 14f) to colorAcento,
            Triple(56f, 4.5f, 22f) to colorTexto,
            Triple(84f, 0f, 9f) to colorAcento,
            Triple(99f, 4.5f, 21f) to colorTexto
        )
        for ((segmento, colorSegmento) in segmentos) {
            lienzo.drawRect(
                x + segmento.first * unidad,
                y + segmento.second * alto / 14f,
                x + (segmento.first + segmento.third) * unidad,
                y + segmento.second * alto / 14f + grosor,
                pintura(colorSegmento, 1f)
            )
        }
    }

    private fun dibujar(
        datos: DatosResumen,
        nombre: String?,
        foto: Bitmap?,
        incluirArtista: Boolean,
        incluirTema: Boolean
    ): Bitmap {
        val mapa = Bitmap.createBitmap(ANCHO, ALTO, Bitmap.Config.ARGB_8888)
        val lienzo = Canvas(mapa)
        val anchoUtil = ANCHO - MARGEN * 2
        lienzo.drawColor(colorFondo)
        dibujarBarrasRotas(lienzo, 0f, 0f, ANCHO.toFloat(), 26f)

        var y = 64f
        val pinturaMarca = pintura(colorTexto, 84f, true).apply { letterSpacing = 0.04f }
        var xMarca = MARGEN
        for ((trozo, colorTrozo) in listOf(
            "KEBR" to colorTexto, "A" to colorAcento, "O" to colorTexto
        )) {
            lienzo.drawText(trozo, xMarca, y + 76f, pintura(colorTrozo, 84f, true).apply {
                letterSpacing = 0.04f
            })
            xMarca += pinturaMarca.measureText(trozo)
        }
        val textoPildora = ReglasResumen.textoPeriodo(datos.periodo)
            .uppercase(Locale("es", "ES"))
        val pinturaPildora = pintura(colorAcento, 29f, true)
        val anchoPildora = pinturaPildora.measureText(textoPildora) + 48f
        val pildora = RectF(ANCHO - MARGEN - anchoPildora, y + 8f, ANCHO - MARGEN, y + 62f)
        lienzo.drawRoundRect(
            pildora, 27f, 27f,
            pintura(colorAcento, 1f).apply {
                style = Paint.Style.STROKE
                strokeWidth = 3f
            }
        )
        lienzo.drawText(
            textoPildora,
            pildora.left + (anchoPildora - pinturaPildora.measureText(textoPildora)) / 2f,
            y + 46f,
            pinturaPildora
        )
        y += 96f
        lienzo.drawText(ReglasResumen.ESLOGAN, MARGEN, y + 40f, pintura(colorApagado, 38f))
        y += 52f
        dibujarBarrasRotas(lienzo, MARGEN, y + 2f, 240f, 22f)
        y += 38f

        if (nombre != null || foto != null) {
            val lado = 112f
            val centroX = MARGEN + lado / 2f
            val centroY = y + lado / 2f
            if (foto != null) {
                val camino = Path().apply {
                    addCircle(centroX, centroY, lado / 2f, Path.Direction.CW)
                }
                lienzo.save()
                lienzo.clipPath(camino)
                val ladoOrigen = minOf(foto.width, foto.height)
                val origen = Rect(
                    (foto.width - ladoOrigen) / 2,
                    (foto.height - ladoOrigen) / 2,
                    (foto.width + ladoOrigen) / 2,
                    (foto.height + ladoOrigen) / 2
                )
                lienzo.drawBitmap(
                    foto, origen,
                    RectF(MARGEN, y, MARGEN + lado, y + lado),
                    Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                )
                lienzo.restore()
            } else if (nombre != null) {
                lienzo.drawCircle(centroX, centroY, lado / 2f, pintura(colorAcento, 1f))
                val inicial = nombre.trim().firstOrNull()?.uppercase() ?: "K"
                val pinturaInicial = pintura(colorNegro, 52f, true)
                lienzo.drawText(
                    inicial,
                    centroX - pinturaInicial.measureText(inicial) / 2f,
                    centroY + 19f,
                    pinturaInicial
                )
            }
            val xTexto = MARGEN + lado + 28f
            val anchoTexto = ANCHO - MARGEN - xTexto
            val titular = nombre ?: "Mi resumen"
            val pinturaTitular = pintura(colorTexto, 52f, true)
            ajustar(pinturaTitular, titular, anchoTexto, 34f)
            val titularVisible = TextUtils.ellipsize(
                titular, TextPaint(pinturaTitular), anchoTexto, TextUtils.TruncateAt.END
            ).toString()
            lienzo.drawText(titularVisible, xTexto, y + 58f, pinturaTitular)
            if (nombre != null) {
                lienzo.drawText(
                    "Mi resumen", xTexto, y + 100f, pintura(colorApagado, 32f)
                )
            }
            y += 128f
        }

        if (datos.vacio) {
            val titulo = disposicion(
                ReglasResumen.tituloVacio(datos.periodo),
                pintura(colorTexto, 52f, true), anchoUtil.toInt(), 3
            )
            y = dibujarDisposicion(lienzo, titulo, MARGEN, y + 24f)
            val texto = disposicion(
                ReglasResumen.textoVacio(datos.periodo),
                pintura(colorApagado, 38f), anchoUtil.toInt(), 3
            )
            y = dibujarDisposicion(lienzo, texto, MARGEN, y + 20f)
        } else {
            val valorEscucha = ReglasResumen.formatearDuracion(datos.escuchaMs)
            val pinturaEscucha = pintura(colorAcento, 120f, true)
            ajustar(pinturaEscucha, valorEscucha, anchoUtil, 64f)
            lienzo.drawText(valorEscucha, MARGEN, y + 108f, pinturaEscucha)
            y += 128f
            lienzo.drawText(
                ReglasResumen.etiquetaEscucha(datos.periodo),
                MARGEN, y + 38f, pintura(colorApagado, 38f)
            )
            y += 56f

            val tarjetas = listOf(
                ReglasResumen.formatearRacha(datos.rachaDias) to "Racha actual",
                datos.identificaciones.toString() to "Identificaciones",
                datos.meGusta.toString() to ReglasResumen.etiquetaMeGusta(datos.periodo)
            )
            val anchoTarjeta = (anchoUtil - 48f) / 3f
            tarjetas.forEachIndexed { indice, tarjeta ->
                val izquierda = MARGEN + indice * (anchoTarjeta + 24f)
                val marco = RectF(izquierda, y, izquierda + anchoTarjeta, y + 140f)
                lienzo.drawRoundRect(marco, 24f, 24f, pintura(colorSuperficie, 1f))
                lienzo.drawRoundRect(
                    marco, 24f, 24f,
                    pintura(colorBorde, 1f).apply {
                        style = Paint.Style.STROKE
                        strokeWidth = 2f
                    }
                )
                val pinturaValor = pintura(colorTexto, 58f, true)
                ajustar(pinturaValor, tarjeta.first, anchoTarjeta - 48f, 36f)
                lienzo.drawText(
                    tarjeta.first, izquierda + 24f, y + 68f, pinturaValor
                )
                val etiqueta = disposicion(
                    tarjeta.second, pintura(colorApagado, 28f),
                    (anchoTarjeta - 48f).toInt(), 2
                )
                dibujarDisposicion(lienzo, etiqueta, izquierda + 24f, y + 82f)
            }
            y += 166f

            if (incluirArtista) {
                y = dibujarDestacado(
                    lienzo, y,
                    ReglasResumen.etiquetaArtista(datos.periodo),
                    datos.artista,
                    null,
                    datos.artistaVeces,
                    "Identifica temas y aquí aparecerá tu artista más repetido."
                )
            }
            if (incluirTema) {
                if (incluirArtista) y += 18f
                y = dibujarDestacado(
                    lienzo, y,
                    ReglasResumen.etiquetaTema(datos.periodo),
                    datos.temaTitulo,
                    datos.temaArtista,
                    datos.temaVeces,
                    "Identifica temas y aquí aparecerá tu tema más repetido."
                )
            }
        }

        dibujarBarras(lienzo, y + 36f, ALTO - 150f)
        lienzo.drawRect(
            MARGEN, ALTO - 118f, ANCHO - MARGEN, ALTO - 116f, pintura(colorBorde, 1f)
        )
        lienzo.drawText(
            "KEBRAO · Breakbeat 24/7", MARGEN, ALTO - 64f, pintura(colorTexto, 34f, true)
        )
        val fecha = SimpleDateFormat("dd/MM/yyyy", Locale("es", "ES")).format(Date())
        val pinturaFecha = pintura(colorApagado, 30f)
        lienzo.drawText(
            fecha,
            ANCHO - MARGEN - pinturaFecha.measureText(fecha),
            ALTO - 64f,
            pinturaFecha
        )
        return mapa
    }

    private fun dibujarDestacado(
        lienzo: Canvas,
        yInicial: Float,
        etiqueta: String,
        titular: String?,
        subtitulo: String?,
        veces: Int,
        textoAusente: String
    ): Float {
        var y = yInicial
        val anchoUtil = ANCHO - MARGEN * 2
        lienzo.drawText(
            etiqueta.uppercase(Locale("es", "ES")),
            MARGEN, y + 28f, pintura(colorAcento, 28f, true)
        )
        y += 44f
        if (titular == null) {
            val disposicion = disposicion(
                textoAusente, pintura(colorApagado, 34f), anchoUtil.toInt(), 2
            )
            return dibujarDisposicion(lienzo, disposicion, MARGEN, y)
        }
        val disposicion = disposicion(
            titular, pintura(colorTexto, 50f, true), anchoUtil.toInt(), 2
        )
        y = dibujarDisposicion(lienzo, disposicion, MARGEN, y) + 8f
        if (subtitulo != null) {
            val pinturaSubtitulo = pintura(colorApagado, 36f)
            ajustar(pinturaSubtitulo, subtitulo, anchoUtil, 28f)
            val visible = TextUtils.ellipsize(
                subtitulo, TextPaint(pinturaSubtitulo), anchoUtil, TextUtils.TruncateAt.END
            ).toString()
            lienzo.drawText(visible, MARGEN, y + 34f, pinturaSubtitulo)
            y += 46f
        }
        lienzo.drawText(
            "×" + veces + " · " + ReglasResumen.formatearVeces(veces),
            MARGEN, y + 34f, pintura(colorApagado, 34f)
        )
        return y + 52f
    }

    private fun dibujarBarras(lienzo: Canvas, arriba: Float, abajo: Float) {
        val alturaDisponible = abajo - arriba
        if (alturaDisponible < 56f) return
        val alturaMaxima = minOf(alturaDisponible, 320f)
        val base = abajo - (alturaDisponible - alturaMaxima) / 2f
        val patron = listOf(
            0.35f, 0.6f, 0.45f, 0.85f, 1f, 0.7f, 0.5f, 0.9f, 0.65f, 0.4f,
            0.75f, 0.55f, 0.95f, 0.6f, 0.8f, 0.45f, 0.7f, 1f, 0.5f, 0.85f,
            0.65f, 0.4f, 0.9f, 0.55f, 0.75f, 0.6f, 0.45f, 0.8f, 0.5f
        )
        val anchoBarra = 14f
        val paso = 32f
        val anchoTotal = patron.size * anchoBarra + (patron.size - 1) * (paso - anchoBarra)
        var x = MARGEN + (ANCHO - MARGEN * 2 - anchoTotal) / 2f
        patron.forEachIndexed { indice, proporcion ->
            val altura = alturaMaxima * proporcion
            val pinturaBarra = pintura(colorAcento, 1f).apply {
                alpha = 70 + (indice % 5) * 32
            }
            lienzo.drawRoundRect(
                RectF(x, base - altura, x + anchoBarra, base),
                7f, 7f, pinturaBarra
            )
            x += paso
        }
    }
}
