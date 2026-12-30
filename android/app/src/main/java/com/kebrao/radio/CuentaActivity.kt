package com.kebrao.radio

import android.content.Context
import androidx.appcompat.view.ContextThemeWrapper
import android.content.Intent
import android.os.Bundle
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
import androidx.core.widget.doAfterTextChanged
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.card.MaterialCardView
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class CuentaActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_CREAR_CUENTA = "crear_cuenta"
        const val EXTRA_DESDE_BIENVENIDA = "desde_bienvenida"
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
    private lateinit var textoPrivacidad: TextView
    private lateinit var botonPrivacidad: MaterialButton
    private var operando = false
    private var creandoCuenta = false
    private var desdeBienvenida = false
    private var pendienteEntrarALaRadio = false
    private var intentoAcceso = false
    private var intentoCambioContrasena = false
    private var intentoBorrarCuenta = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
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
        textoPrivacidad = findViewById(R.id.textoPrivacidad)
        botonPrivacidad = findViewById(R.id.botonPrivacidad)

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
        findViewById<MaterialButton>(R.id.botonSincronizar).setOnClickListener {
            sincronizarAhora()
        }
        findViewById<MaterialButton>(R.id.botonMostrarCambiarContrasena).setOnClickListener {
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
        findViewById<MaterialButton>(R.id.botonCerrarSesion).setOnClickListener {
            confirmarCerrarSesion()
        }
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
        prepararValidaciones()
        prepararTeclado()
        aplicarModoAcceso()
        Cuenta.observarAjustes(this)
        refrescarPantalla()
        if (Cuenta.haySesion(this)) cargarPerfil()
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
        val mostrarInvitado = modo == ModoCuenta.SIN_SESION
        botonInvitado.visibility = if (mostrarInvitado) View.VISIBLE else View.GONE
        textoSeparadorInvitado.visibility = if (mostrarInvitado) View.VISIBLE else View.GONE
        textoNotaInvitado.visibility = if (mostrarInvitado) View.VISIBLE else View.GONE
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
        excepcion.codigo == 429 || excepcion.codigo >= 500 || excepcion.codigo == 0 ->
            excepcion.message ?: "No se ha podido completar la operación. Inténtalo de nuevo."
        crear ->
            "No se ha podido crear la cuenta con esos datos. Si ya tienes una cuenta, " +
                "inicia sesión; si no, revisa el correo y la contraseña e inténtalo de nuevo."
        else -> "Correo o contraseña incorrectos. Revísalos e inténtalo de nuevo."
    }

    private fun trasAcceso(cuentaNueva: Boolean) {
        refrescarPantalla()
        pendienteEntrarALaRadio = desdeBienvenida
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
                if (pendienteEntrarALaRadio) {
                    pendienteEntrarALaRadio = false
                    entrarALaRadio()
                } else {
                    mostrarMensaje(
                        "Sesión iniciada. Tu biblioteca se pasará a tu cuenta en la próxima sincronización."
                    )
                    refrescarPantalla()
                }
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
                        if (pendienteEntrarALaRadio) {
                            pendienteEntrarALaRadio = false
                            entrarALaRadio()
                        } else if (exito) {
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
                if (pendienteEntrarALaRadio) {
                    pendienteEntrarALaRadio = false
                    entrarALaRadio()
                } else {
                    mostrarMensaje(
                        "No se ha borrado nada. Tu biblioteca se pasará a tu cuenta en la próxima sincronización."
                    )
                }
            }
            .show()
    }

    private fun sincronizarAhora(mensajePrevio: String? = null) {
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
                            "Sesión iniciada. La sincronización se reintentará más tarde.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                    entrarALaRadio()
                } else if (exito) {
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
        operar(
            accion = { Cuenta.cambiarContrasena(this, actual, nueva) },
            exito = {
                campoContrasenaActual.text?.clear()
                campoContrasenaNueva.text?.clear()
                campoContrasenaNuevaRepetida.text?.clear()
                intentoCambioContrasena = false
                seccionCambiarContrasena.visibility = View.GONE
                mostrarMensaje("Contraseña cambiada.")
                refrescarPantalla()
            },
            mensajeError = { excepcion ->
                if (excepcion.codigo == 400 || excepcion.codigo == 401) {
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
            R.id.botonPrivacidad
        ).forEach { identificador ->
            findViewById<MaterialButton>(identificador).isEnabled = activos
        }
        listOf(
            campoCorreo,
            campoContrasena,
            campoNombre,
            campoContrasenaActual,
            campoContrasenaNueva,
            campoContrasenaNuevaRepetida,
            campoContrasenaBorrar
        ).forEach { campo -> campo.isEnabled = activos }
        listOf(
            contenedorCorreo,
            contenedorContrasena,
            contenedorNombre,
            contenedorContrasenaActual,
            contenedorContrasenaNueva,
            contenedorContrasenaNuevaRepetida,
            contenedorContrasenaBorrar
        ).forEach { contenedor -> contenedor.isEnabled = activos }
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
