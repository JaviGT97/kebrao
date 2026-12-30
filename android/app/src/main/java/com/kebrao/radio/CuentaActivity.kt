package com.kebrao.radio

import android.content.res.ColorStateList
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import com.google.android.material.textfield.TextInputEditText
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class CuentaActivity : AppCompatActivity() {

    private lateinit var subtitulo: TextView
    private lateinit var textoError: TextView
    private lateinit var textoMensaje: TextView
    private lateinit var progreso: ProgressBar
    private lateinit var seccionInvitado: MaterialCardView
    private lateinit var seccionAcceso: MaterialCardView
    private lateinit var seccionSesion: MaterialCardView
    private lateinit var campoCorreo: TextInputEditText
    private lateinit var campoContrasena: TextInputEditText
    private lateinit var campoNombre: TextInputEditText
    private lateinit var botonInvitado: MaterialButton
    private lateinit var textoNombreCuenta: TextView
    private lateinit var textoCorreoCuenta: TextView
    private lateinit var textoRolCuenta: TextView
    private lateinit var textoUltimaSincronizacion: TextView
    private lateinit var textoErrorSincronizacion: TextView
    private lateinit var seccionCambiarContrasena: View
    private lateinit var campoContrasenaActual: TextInputEditText
    private lateinit var campoContrasenaNueva: TextInputEditText
    private lateinit var campoContrasenaNuevaRepetida: TextInputEditText
    private lateinit var seccionBorrarCuenta: View
    private lateinit var campoContrasenaBorrar: TextInputEditText
    private lateinit var seccionAdministrador: MaterialCardView
    private lateinit var textoEstadoAdministrador: TextView
    private lateinit var contenedorUsuarios: LinearLayout
    private lateinit var textoPrivacidad: TextView
    private lateinit var botonPrivacidad: MaterialButton
    private var operando = false
    private var usuariosSolicitados = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_cuenta)
        subtitulo = findViewById(R.id.subtituloCuenta)
        textoError = findViewById(R.id.textoErrorCuenta)
        textoMensaje = findViewById(R.id.textoMensajeCuenta)
        progreso = findViewById(R.id.progresoCuenta)
        seccionInvitado = findViewById(R.id.seccionInvitado)
        seccionAcceso = findViewById(R.id.seccionAcceso)
        seccionSesion = findViewById(R.id.seccionSesion)
        campoCorreo = findViewById(R.id.campoCorreo)
        campoContrasena = findViewById(R.id.campoContrasena)
        campoNombre = findViewById(R.id.campoNombre)
        botonInvitado = findViewById(R.id.botonInvitado)
        textoNombreCuenta = findViewById(R.id.textoNombreCuenta)
        textoCorreoCuenta = findViewById(R.id.textoCorreoCuenta)
        textoRolCuenta = findViewById(R.id.textoRolCuenta)
        textoUltimaSincronizacion = findViewById(R.id.textoUltimaSincronizacion)
        textoErrorSincronizacion = findViewById(R.id.textoErrorSincronizacion)
        seccionCambiarContrasena = findViewById(R.id.seccionCambiarContrasena)
        campoContrasenaActual = findViewById(R.id.campoContrasenaActual)
        campoContrasenaNueva = findViewById(R.id.campoContrasenaNueva)
        campoContrasenaNuevaRepetida = findViewById(R.id.campoContrasenaNuevaRepetida)
        seccionBorrarCuenta = findViewById(R.id.seccionBorrarCuenta)
        campoContrasenaBorrar = findViewById(R.id.campoContrasenaBorrar)
        seccionAdministrador = findViewById(R.id.seccionAdministrador)
        textoEstadoAdministrador = findViewById(R.id.textoEstadoAdministrador)
        contenedorUsuarios = findViewById(R.id.contenedorUsuarios)
        textoPrivacidad = findViewById(R.id.textoPrivacidad)
        botonPrivacidad = findViewById(R.id.botonPrivacidad)

        findViewById<MaterialButton>(R.id.botonVolverCuenta).setOnClickListener { finish() }
        findViewById<MaterialButton>(R.id.botonIniciarSesion).setOnClickListener {
            acceder(false)
        }
        findViewById<MaterialButton>(R.id.botonCrearCuenta).setOnClickListener {
            acceder(true)
        }
        botonInvitado.setOnClickListener {
            Cuenta.entrarComoInvitado(this)
            Toast.makeText(
                this,
                "Estás como invitado. Tu biblioteca quedará solo en este móvil.",
                Toast.LENGTH_LONG
            ).show()
            finish()
        }
        findViewById<MaterialButton>(R.id.botonSincronizar).setOnClickListener {
            sincronizarAhora()
        }
        findViewById<MaterialButton>(R.id.botonMostrarCambiarContrasena).setOnClickListener {
            seccionCambiarContrasena.visibility =
                if (seccionCambiarContrasena.visibility == View.VISIBLE) View.GONE else View.VISIBLE
            seccionBorrarCuenta.visibility = View.GONE
        }
        findViewById<MaterialButton>(R.id.botonGuardarContrasena).setOnClickListener {
            cambiarContrasena()
        }
        findViewById<MaterialButton>(R.id.botonCerrarSesion).setOnClickListener {
            confirmarCerrarSesion()
        }
        findViewById<MaterialButton>(R.id.botonMostrarBorrarCuenta).setOnClickListener {
            seccionBorrarCuenta.visibility =
                if (seccionBorrarCuenta.visibility == View.VISIBLE) View.GONE else View.VISIBLE
            seccionCambiarContrasena.visibility = View.GONE
        }
        findViewById<MaterialButton>(R.id.botonBorrarCuenta).setOnClickListener {
            confirmarBorrarCuenta()
        }
        findViewById<MaterialButton>(R.id.botonOlvidasteContrasena).setOnClickListener {
            pedirCorreoRecuperacion()
        }
        findViewById<MaterialButton>(R.id.botonActualizarUsuarios).setOnClickListener {
            cargarUsuarios()
        }
        botonPrivacidad.setOnClickListener {
            val mostrar = textoPrivacidad.visibility != View.VISIBLE
            textoPrivacidad.visibility = if (mostrar) View.VISIBLE else View.GONE
            botonPrivacidad.text = if (mostrar) "Ocultar privacidad" else "Ver privacidad"
        }
        Cuenta.observarAjustes(this)
        refrescarPantalla()
        if (Cuenta.haySesion(this)) cargarPerfil()
    }

    private fun refrescarPantalla() {
        val modo = Cuenta.estado(this)
        seccionInvitado.visibility = if (modo == ModoCuenta.INVITADO) View.VISIBLE else View.GONE
        seccionAcceso.visibility = if (modo == ModoCuenta.CON_SESION) View.GONE else View.VISIBLE
        seccionSesion.visibility = if (modo == ModoCuenta.CON_SESION) View.VISIBLE else View.GONE
        botonInvitado.visibility = if (modo == ModoCuenta.SIN_SESION) View.VISIBLE else View.GONE
        subtitulo.text = when (modo) {
            ModoCuenta.CON_SESION ->
                "Tu biblioteca, tus estadísticas y tus ajustes se sincronizan con tu cuenta."
            ModoCuenta.INVITADO ->
                "Estás como invitado. Crea una cuenta o inicia sesión cuando quieras sincronizar."
            ModoCuenta.SIN_SESION ->
                "Sincroniza tu biblioteca, tus estadísticas y tus ajustes, o entra como invitado."
        }
        if (modo == ModoCuenta.CON_SESION) {
            val usuario = Cuenta.usuarioActual(this)
            textoNombreCuenta.text = usuario?.nombre?.ifBlank { usuario.correo } ?: ""
            textoCorreoCuenta.text = usuario?.correo ?: ""
            val rol = when (usuario?.rol?.trim()?.lowercase()) {
                "admin", "administrador" -> "ADMINISTRADOR"
                "usuario", "user" -> "USUARIO"
                else -> usuario?.rol?.trim()?.uppercase(Locale("es", "ES")) ?: ""
            }
            textoRolCuenta.text = rol
            textoRolCuenta.visibility = if (rol.isBlank()) View.GONE else View.VISIBLE
            val ultima = Cuenta.ultimaSincronizacion(this)
            textoUltimaSincronizacion.text = if (ultima in 1L..253_402_300_799_999L) {
                "Última sincronización: " +
                    SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("es", "ES")).format(Date(ultima))
            } else {
                "Todavía no se ha sincronizado."
            }
            val error = Cuenta.ultimoErrorSincronizacion(this)
            textoErrorSincronizacion.text =
                if (error.isBlank()) "" else "Última sincronización fallida: $error"
            textoErrorSincronizacion.visibility =
                if (error.isBlank()) View.GONE else View.VISIBLE
        }
        val administrador = modo == ModoCuenta.CON_SESION && Cuenta.esAdministrador(this)
        seccionAdministrador.visibility = if (administrador) View.VISIBLE else View.GONE
        if (!administrador) {
            usuariosSolicitados = false
            contenedorUsuarios.removeAllViews()
        } else if (!usuariosSolicitados && !operando) {
            cargarUsuarios()
        }
    }

    private fun cargarPerfil() {
        Thread {
            var sesionCaducada = false
            try {
                Cuenta.perfil(this)
            } catch (excepcion: ExcepcionCuenta) {
                sesionCaducada = excepcion.codigo == 401
            } catch (_: Exception) {
            }
            runOnUiThread {
                if (!isFinishing && !isDestroyed) {
                    refrescarPantalla()
                    if (sesionCaducada) {
                        mostrarError("Tu sesión ha caducado. Inicia sesión de nuevo.")
                    }
                }
            }
        }.start()
    }

    private fun acceder(crearCuenta: Boolean) {
        val correo = campoCorreo.text?.toString()?.trim() ?: ""
        val contrasena = campoContrasena.text?.toString() ?: ""
        val nombre = campoNombre.text?.toString()?.trim() ?: ""
        when {
            correo.isBlank() || !correo.contains("@") -> {
                mostrarError("Escribe un correo válido.")
                campoCorreo.requestFocus()
                return
            }
            contrasena.isEmpty() -> {
                mostrarError("Escribe tu contraseña.")
                campoContrasena.requestFocus()
                return
            }
        }
        operar(
            accion = {
                if (crearCuenta) {
                    Cuenta.registrar(this, correo, contrasena, nombre)
                } else {
                    Cuenta.iniciarSesion(this, correo, contrasena)
                }
            },
            exito = {
                campoContrasena.text?.clear()
                trasAcceso(crearCuenta)
            }
        )
    }

    private fun trasAcceso(cuentaNueva: Boolean) {
        refrescarPantalla()
        val totalLocal = HistorialTemas.leer(this).size
        if (totalLocal == 0) {
            sincronizarAhora(
                if (cuentaNueva) "Cuenta creada. Sincronizando…" else "Sesión iniciada. Sincronizando…"
            )
            return
        }
        val nombreCanciones = if (totalLocal == 1) "canción guardada" else "canciones guardadas"
        AlertDialog.Builder(this)
            .setTitle(if (cuentaNueva) "Cuenta creada" else "Sesión iniciada")
            .setMessage(
                "En este móvil hay $totalLocal $nombreCanciones. " +
                    "¿Las pasamos a tu cuenta o empiezas solo con lo que haya en la cuenta?"
            )
            .setPositiveButton("Pasar a mi cuenta") { _, _ ->
                sincronizarAhora("Pasando tu biblioteca a tu cuenta…")
            }
            .setNegativeButton("Solo la cuenta") { _, _ ->
                confirmarDescartarLocal(totalLocal)
            }
            .setNeutralButton("Ahora no") { _, _ ->
                mostrarMensaje(
                    "Sesión iniciada. Tu biblioteca se pasará a tu cuenta en la próxima sincronización."
                )
                refrescarPantalla()
            }
            .setCancelable(false)
            .show()
    }

    private fun confirmarDescartarLocal(totalLocal: Int) {
        val nombreCanciones = if (totalLocal == 1) "la canción" else "las $totalLocal canciones"
        AlertDialog.Builder(this)
            .setTitle("¿Empezar solo con la cuenta?")
            .setMessage(
                "Se borrará $nombreCanciones de la biblioteca de este móvil y se cargará la de tu cuenta. " +
                    "Esto no se puede deshacer."
            )
            .setPositiveButton("Borrar y cargar la cuenta") { _, _ ->
                operar(
                    accion = { Cuenta.descargarSoloCuenta(this) },
                    exito = { exito ->
                        refrescarPantalla()
                        if (exito) {
                            mostrarMensaje("Biblioteca de tu cuenta cargada en este móvil.")
                        } else {
                            mostrarError(
                                Cuenta.ultimoErrorSincronizacion(this).ifBlank {
                                    "No se ha podido cargar tu cuenta. Se reintentará en la próxima sincronización."
                                }
                            )
                        }
                    }
                )
            }
            .setNegativeButton("Cancelar") { _, _ ->
                mostrarMensaje(
                    "No se ha borrado nada. Tu biblioteca se pasará a tu cuenta en la próxima sincronización."
                )
            }
            .show()
    }

    private fun sincronizarAhora(mensajePrevio: String? = null) {
        if (mensajePrevio != null) mostrarMensaje(mensajePrevio)
        operar(
            accion = { Cuenta.sincronizar(this, true) },
            exito = { exito ->
                refrescarPantalla()
                if (exito) {
                    mostrarMensaje("Sincronizado con tu cuenta.")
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

    private fun cambiarContrasena() {
        val actual = campoContrasenaActual.text?.toString() ?: ""
        val nueva = campoContrasenaNueva.text?.toString() ?: ""
        val repetida = campoContrasenaNuevaRepetida.text?.toString() ?: ""
        when {
            actual.isEmpty() -> {
                mostrarError("Escribe tu contraseña actual.")
                campoContrasenaActual.requestFocus()
                return
            }
            nueva.isEmpty() -> {
                mostrarError("Escribe la contraseña nueva.")
                campoContrasenaNueva.requestFocus()
                return
            }
            nueva != repetida -> {
                mostrarError("La contraseña nueva no coincide al repetirla.")
                campoContrasenaNuevaRepetida.requestFocus()
                return
            }
        }
        operar(
            accion = { Cuenta.cambiarContrasena(this, actual, nueva) },
            exito = {
                campoContrasenaActual.text?.clear()
                campoContrasenaNueva.text?.clear()
                campoContrasenaNuevaRepetida.text?.clear()
                seccionCambiarContrasena.visibility = View.GONE
                mostrarMensaje("Contraseña cambiada.")
                refrescarPantalla()
            }
        )
    }

    private fun confirmarCerrarSesion() {
        AlertDialog.Builder(this)
            .setTitle("¿Cerrar sesión?")
            .setMessage(
                "Dejarás de sincronizar en este móvil. Tu biblioteca seguirá guardada aquí."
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
        val contrasena = campoContrasenaBorrar.text?.toString() ?: ""
        if (contrasena.isEmpty()) {
            mostrarError("Escribe tu contraseña para borrar la cuenta.")
            campoContrasenaBorrar.requestFocus()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("¿Borrar tu cuenta?")
            .setMessage(
                "Se borrará tu cuenta y los datos sincronizados en el servidor. " +
                    "La biblioteca de este móvil se conservará. Esto no se puede deshacer."
            )
            .setPositiveButton("Borrar cuenta") { _, _ ->
                operar(
                    accion = { Cuenta.borrarCuenta(this, contrasena) },
                    exito = {
                        campoContrasenaBorrar.text?.clear()
                        campoContrasena.text?.clear()
                        seccionBorrarCuenta.visibility = View.GONE
                        refrescarPantalla()
                        mostrarMensaje(
                            "Cuenta borrada. Tu biblioteca sigue guardada en este móvil."
                        )
                    }
                )
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun pedirCorreoRecuperacion() {
        val campo = EditText(this).apply {
            hint = "Correo electrónico"
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            setText(campoCorreo.text?.toString()?.trim() ?: "")
            setSelection(text.length)
            setTextColor(Color.parseColor("#F4F1E8"))
            setHintTextColor(Color.parseColor("#9A998F"))
            setPadding(dp(18), dp(14), dp(18), dp(14))
        }
        AlertDialog.Builder(this)
            .setTitle("¿Olvidaste tu contraseña?")
            .setMessage(
                "Escribe el correo de tu cuenta. Ojo: el envío de correos de recuperación " +
                    "todavía no está activado, así que de momento no te llegará ningún mensaje."
            )
            .setView(campo)
            .setPositiveButton("Solicitar recuperación") { _, _ ->
                val correo = campo.text?.toString()?.trim() ?: ""
                if (correo.isBlank() || !correo.contains("@")) {
                    mostrarError("Escribe un correo válido para pedir la recuperación.")
                    return@setPositiveButton
                }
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
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun cargarUsuarios() {
        if (operando) return
        usuariosSolicitados = true
        textoEstadoAdministrador.text = "Cargando usuarios…"
        operando = true
        textoError.visibility = View.GONE
        progreso.visibility = View.VISIBLE
        cambiarBotonesActivos(false)
        Thread {
            try {
                val usuarios = Cuenta.listarUsuariosAdministrados(this)
                runOnUiThread {
                    terminarOperacion()
                    if (!isFinishing && !isDestroyed) pintarUsuarios(usuarios)
                }
            } catch (excepcion: ExcepcionCuenta) {
                runOnUiThread {
                    terminarOperacion()
                    if (!isFinishing && !isDestroyed) {
                        refrescarPantalla()
                        textoEstadoAdministrador.text =
                            "No se ha podido cargar la lista. Pulsa «Actualizar lista de " +
                                "usuarios» para reintentar."
                        mostrarError(
                            excepcion.message ?: "No se ha podido cargar la lista de usuarios."
                        )
                    }
                }
            } catch (_: Exception) {
                runOnUiThread {
                    terminarOperacion()
                    if (!isFinishing && !isDestroyed) {
                        refrescarPantalla()
                        textoEstadoAdministrador.text =
                            "No se ha podido cargar la lista. Pulsa «Actualizar lista de " +
                                "usuarios» para reintentar."
                        mostrarError(
                            "No se ha podido cargar la lista de usuarios. " +
                                "Comprueba tu conexión e inténtalo de nuevo."
                        )
                    }
                }
            }
        }.start()
    }

    private fun pintarUsuarios(usuarios: List<UsuarioAdministrado>) {
        contenedorUsuarios.removeAllViews()
        textoEstadoAdministrador.text = when (usuarios.size) {
            0 -> "Todavía no hay usuarios registrados."
            1 -> "1 usuario registrado."
            else -> "${usuarios.size} usuarios registrados."
        }
        val correoPropio = Cuenta.usuarioActual(this)?.correo ?: ""
        usuarios.forEach { usuario ->
            contenedorUsuarios.addView(filaUsuario(usuario, correoPropio))
        }
    }

    private fun filaUsuario(usuario: UsuarioAdministrado, correoPropio: String): View {
        val esPropio = correoPropio.isNotBlank() &&
            usuario.correo.equals(correoPropio, ignoreCase = true)
        val esAdministrador = usuario.rol.trim().lowercase() in listOf("admin", "administrador")
        val fila = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(14) }
            setPadding(dp(14), dp(14), dp(14), dp(14))
            setBackgroundColor(Color.parseColor("#1A1A1A"))
        }
        fila.addView(textoFila(
            usuario.nombre.ifBlank { usuario.correo.ifBlank { "Sin nombre" } },
            16f, "#F4F1E8", true
        ))
        if (usuario.correo.isNotBlank()) {
            fila.addView(textoFila(usuario.correo, 14f, "#9A998F", false, 4))
        }
        fila.addView(textoFila(
            when {
                esPropio && esAdministrador -> "ADMINISTRADOR · TU CUENTA"
                esPropio -> "TU CUENTA"
                esAdministrador -> "ADMINISTRADOR"
                else -> "USUARIO"
            },
            12f, "#C8FF2E", true, 8
        ))
        fila.addView(textoFila(
            "Alta: " + formatearFecha(usuario.creadoEn), 13f, "#9A998F", false, 8
        ))
        fila.addView(textoFila(
            "Último acceso: " + formatearFecha(usuario.ultimoAccesoEn),
            13f, "#9A998F", false, 2
        ))
        if (!esPropio) {
            val botonRol = botonFila(
                if (esAdministrador) {
                    "Quitar administrador"
                } else {
                    "Hacer administrador"
                },
                "#C8FF2E", "#C8FF2E"
            )
            botonRol.setOnClickListener {
                confirmarCambiarRol(usuario, !esAdministrador)
            }
            fila.addView(botonRol)
            val botonBorrar = botonFila("Borrar usuario", "#FF5C8A", "#4A1F2C")
            botonBorrar.setOnClickListener { confirmarBorrarUsuario(usuario) }
            fila.addView(botonBorrar)
        }
        return fila
    }

    private fun textoFila(
        texto: String,
        tamano: Float,
        color: String,
        negrita: Boolean,
        margenSuperior: Int = 0
    ): TextView = TextView(this).apply {
        text = texto
        textSize = tamano
        setTextColor(Color.parseColor(color))
        if (negrita) setTypeface(typeface, android.graphics.Typeface.BOLD)
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(margenSuperior) }
    }

    private fun botonFila(texto: String, colorTexto: String, colorBorde: String): MaterialButton =
        MaterialButton(this).apply {
            text = texto
            textSize = 14f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(Color.parseColor(colorTexto))
            backgroundTintList = ColorStateList.valueOf(Color.TRANSPARENT)
            strokeColor = ColorStateList.valueOf(Color.parseColor(colorBorde))
            strokeWidth = dp(1)
            cornerRadius = dp(16)
            minHeight = dp(52)
            maxLines = 2
            ellipsize = null
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10) }
        }

    private fun formatearFecha(momento: Long): String =
        if (momento in 1L..253_402_300_799_999L) {
            SimpleDateFormat("dd/MM/yyyy HH:mm", Locale("es", "ES")).format(Date(momento))
        } else {
            "sin datos"
        }

    private fun confirmarCambiarRol(usuario: UsuarioAdministrado, hacerAdministrador: Boolean) {
        val nombreVisible = usuario.nombre.ifBlank { usuario.correo }
        AlertDialog.Builder(this)
            .setTitle(
                if (hacerAdministrador) {
                    "¿Hacer administrador?"
                } else {
                    "¿Quitar administrador?"
                }
            )
            .setMessage(
                if (hacerAdministrador) {
                    "$nombreVisible (${usuario.correo}) podrá ver la lista de usuarios, " +
                        "cambiar roles y borrar cuentas."
                } else {
                    "$nombreVisible (${usuario.correo}) dejará de ser administrador y " +
                        "volverá a ser un usuario normal."
                }
            )
            .setPositiveButton(
                if (hacerAdministrador) "Hacer administrador" else "Quitar administrador"
            ) { _, _ ->
                operar(
                    accion = {
                        Cuenta.cambiarRolUsuarioAdministrado(
                            this,
                            usuario.identificador,
                            if (hacerAdministrador) "administrador" else "usuario"
                        )
                    },
                    exito = {
                        mostrarMensaje(
                            if (hacerAdministrador) {
                                "$nombreVisible ya es administrador."
                            } else {
                                "$nombreVisible ya no es administrador."
                            }
                        )
                        cargarUsuarios()
                    }
                )
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun confirmarBorrarUsuario(usuario: UsuarioAdministrado) {
        val nombreVisible = usuario.nombre.ifBlank { usuario.correo }
        AlertDialog.Builder(this)
            .setTitle("¿Borrar este usuario?")
            .setMessage(
                "Se borrará la cuenta de $nombreVisible (${usuario.correo}) y sus datos " +
                    "sincronizados en el servidor. Esto no se puede deshacer."
            )
            .setPositiveButton("Borrar usuario") { _, _ ->
                operar(
                    accion = {
                        Cuenta.borrarUsuarioAdministrado(this, usuario.identificador)
                    },
                    exito = {
                        mostrarMensaje("Usuario $nombreVisible borrado.")
                        cargarUsuarios()
                    }
                )
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun dp(valor: Int): Int =
        (valor * resources.displayMetrics.density).toInt()

    private fun <T> operar(accion: () -> T, exito: (T) -> Unit) {
        if (operando) return
        operando = true
        textoError.visibility = View.GONE
        progreso.visibility = View.VISIBLE
        cambiarBotonesActivos(false)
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
                        mostrarError(excepcion.message ?: "No se ha podido completar la operación.")
                    }
                }
            } catch (_: Exception) {
                runOnUiThread {
                    terminarOperacion()
                    if (!isFinishing && !isDestroyed) {
                        refrescarPantalla()
                        mostrarError(
                            "No se ha podido completar la operación. Comprueba tu conexión e inténtalo de nuevo."
                        )
                    }
                }
            }
        }.start()
    }

    private fun terminarOperacion() {
        operando = false
        progreso.visibility = View.GONE
        cambiarBotonesActivos(true)
    }

    private fun cambiarBotonesActivos(activos: Boolean) {
        listOf(
            R.id.botonIniciarSesion,
            R.id.botonCrearCuenta,
            R.id.botonInvitado,
            R.id.botonSincronizar,
            R.id.botonMostrarCambiarContrasena,
            R.id.botonGuardarContrasena,
            R.id.botonCerrarSesion,
            R.id.botonMostrarBorrarCuenta,
            R.id.botonBorrarCuenta,
            R.id.botonOlvidasteContrasena,
            R.id.botonActualizarUsuarios
        ).forEach { identificador ->
            findViewById<MaterialButton>(identificador).isEnabled = activos
        }
    }

    private fun mostrarError(mensaje: String) {
        textoMensaje.visibility = View.GONE
        textoError.text = mensaje
        textoError.visibility = View.VISIBLE
    }

    private fun mostrarMensaje(mensaje: String) {
        textoError.visibility = View.GONE
        textoMensaje.text = mensaje
        textoMensaje.visibility = View.VISIBLE
    }
}
