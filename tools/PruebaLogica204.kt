package com.kebrao.radio

fun comprobar(condicion: Boolean, mensaje: String) {
    if (!condicion) throw AssertionError(mensaje)
    println("OK $mensaje")
}

fun main() {
    val planificador = PlanificadorReintentos()
    comprobar(planificador.programar() == 3_000L, "primer reintento a los 3 s")
    var momento = 0L
    var ejecutadoEn = -1L
    while (momento <= 45_000L) {
        if (momento > 0L && momento % 10_000L == 0L) {
            comprobar(planificador.programar() == null, "vigilante no pospone en $momento ms")
        }
        if (momento == 3_000L) {
            comprobar(planificador.ejecutar(), "reintento se ejecuta a los 3 s")
            ejecutadoEn = momento
            comprobar(planificador.programar() == 6_000L, "segundo reintento a los 6 s")
        }
        if (momento == 9_000L) {
            comprobar(planificador.ejecutar(), "segundo reintento se ejecuta")
            comprobar(planificador.programar() == 9_000L, "tercer reintento a los 9 s")
        }
        if (momento == 18_000L) {
            comprobar(planificador.ejecutar(), "tercer reintento se ejecuta tras caida larga")
            comprobar(planificador.programar() == 12_000L, "cuarto reintento a los 12 s")
        }
        if (momento == 30_000L) {
            comprobar(planificador.ejecutar(), "cuarto reintento se ejecuta a su hora")
            comprobar(planificador.programar() == 15_000L, "espera maxima de 15 s")
        }
        if (momento == 45_000L) {
            comprobar(planificador.ejecutar(), "reintento de 15 s se ejecuta")
        }
        momento += 1_000L
    }
    comprobar(ejecutadoEn == 3_000L, "prepare vuelve sin esperar al vigilante")
    planificador.programar()
    planificador.cancelar()
    comprobar(!planificador.ejecutar(), "detener cancela el reintento pendiente")
    comprobar(planificador.programar() == 3_000L, "tras detener la espera vuelve a 3 s")

    comprobar(
        EleccionFusion.debeBloquearSubida("a@ejemplo.es", "A@ejemplo.es", false),
        "ahora no bloquea la subida local"
    )
    comprobar(
        !EleccionFusion.debeBloquearSubida("a@ejemplo.es", "a@ejemplo.es", true),
        "solo cuenta permite descargar sin subir"
    )
    comprobar(
        !EleccionFusion.debeBloquearSubida("", "a@ejemplo.es", false),
        "pasar a mi cuenta desbloquea"
    )
    comprobar(
        EleccionFusion.pendienteAlEntrar("", "nueva@ejemplo.es"),
        "cuenta nueva queda pendiente con datos locales"
    )
    comprobar(
        EleccionFusion.pendienteAlEntrar("vieja@ejemplo.es", "nueva@ejemplo.es"),
        "cambiar de cuenta queda pendiente y no contamina"
    )
    comprobar(
        !EleccionFusion.pendienteAlEntrar("a@ejemplo.es", "a@ejemplo.es"),
        "misma cuenta ya autorizada no vuelve a preguntar"
    )

    comprobar(
        EstadoExterno.fresco(1_000L, 91_000L, EstadoExterno.CADUCIDAD_ESTADO_MS),
        "estado fresco dentro de 90 s"
    )
    comprobar(
        !EstadoExterno.fresco(1_000L, 200_000L, EstadoExterno.CADUCIDAD_ESTADO_MS),
        "estado caduco tras morir el proceso no dice en directo"
    )
    comprobar(
        !EstadoExterno.fresco(0L, 1_000L, EstadoExterno.CADUCIDAD_TEMA_MS),
        "tema sin fecha no se muestra"
    )
    comprobar(
        EstadoCuenta.esBloqueada("cuenta_bloqueada"),
        "codigo cuenta_bloqueada se reconoce"
    )
    comprobar(
        !EstadoCuenta.esBloqueada("cambio_contrasena_requerido"),
        "cambio requerido no es bloqueo"
    )
    comprobar(
        EstadoCuenta.requiereCambio("cambio_contrasena_requerido"),
        "codigo cambio_contrasena_requerido se reconoce"
    )
    comprobar(
        EstadoCuenta.clasificar(bloqueado = true, debeCambiarContrasena = true) ==
            "bloqueada",
        "bloqueada manda sobre debe cambiar"
    )
    comprobar(
        EstadoCuenta.clasificar(bloqueado = false, debeCambiarContrasena = true) ==
            "debeCambiar",
        "debe cambiar se clasifica"
    )
    comprobar(
        EstadoCuenta.clasificar(bloqueado = false, debeCambiarContrasena = false) ==
            "normal",
        "cuenta normal se clasifica"
    )
    comprobar(
        EstadoCuenta.MENSAJE_BLOQUEADA ==
            "Esta cuenta está bloqueada. Contacta con el administrador de KEBRAO.",
        "mensaje de bloqueada exacto"
    )
    println("TODAS LAS PRUEBAS OK")
}
