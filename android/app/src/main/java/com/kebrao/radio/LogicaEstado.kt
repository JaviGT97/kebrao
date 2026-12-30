package com.kebrao.radio

class PlanificadorReintentos {
    var programado: Boolean = false
        private set
    var intentos: Int = 0
        private set

    fun programar(): Long? {
        if (programado) return null
        programado = true
        val espera = minOf(3_000L * (intentos + 1), 15_000L)
        intentos++
        return espera
    }

    fun ejecutar(): Boolean {
        if (!programado) return false
        programado = false
        return true
    }

    fun cancelar() {
        programado = false
        intentos = 0
    }
}

object EleccionFusion {
    fun mismaCuenta(primera: String, segunda: String): Boolean =
        primera.trim().isNotEmpty() &&
            primera.trim().equals(segunda.trim(), ignoreCase = true)

    fun debeBloquearSubida(
        correoPendiente: String,
        correoActual: String,
        descartarLocal: Boolean
    ): Boolean = !descartarLocal && mismaCuenta(correoPendiente, correoActual)

    fun pendienteAlEntrar(correoDatosLocales: String, correoActual: String): Boolean =
        correoActual.trim().isNotEmpty() && !mismaCuenta(correoDatosLocales, correoActual)
}

object EstadoExterno {
    const val CADUCIDAD_ESTADO_MS = 90_000L
    const val CADUCIDAD_TEMA_MS = 15 * 60_000L

    fun fresco(momento: Long, ahora: Long, caducidadMs: Long): Boolean =
        momento > 0L && ahora - momento in 0..caducidadMs
}

object EstadoCuenta {
    const val CODIGO_BLOQUEADA = "cuenta_bloqueada"
    const val CODIGO_CAMBIO_REQUERIDO = "cambio_contrasena_requerido"
    const val MENSAJE_BLOQUEADA =
        "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO."
    const val MENSAJE_CAMBIO_OBLIGATORIO =
        "Debes cambiar tu contraseña antes de seguir usando tu cuenta. " +
            "Tu biblioteca de este móvil no se pierde."

    fun esBloqueada(codigoApi: String): Boolean = codigoApi == CODIGO_BLOQUEADA

    fun requiereCambio(codigoApi: String): Boolean =
        codigoApi == CODIGO_CAMBIO_REQUERIDO

    fun clasificar(bloqueado: Boolean, debeCambiarContrasena: Boolean): String = when {
        bloqueado -> "bloqueada"
        debeCambiarContrasena -> "debeCambiar"
        else -> "normal"
    }
}
