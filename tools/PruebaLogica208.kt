package com.kebrao.radio

fun comprobar208(condicion: Boolean, mensaje: String) {
    if (!condicion) throw AssertionError(mensaje)
    println("OK $mensaje")
}

fun main() {
    val planificador = PlanificadorReintentos()
    comprobar208(planificador.programar() == 3_000L, "primer reintento a los 3 s")
    comprobar208(planificador.programar() == null, "no se apilan reintentos")
    comprobar208(planificador.ejecutar(), "reintento ejecutado")
    comprobar208(planificador.programar() == 6_000L, "segundo reintento a los 6 s")
    planificador.ejecutar()
    comprobar208(planificador.programar() == 12_000L, "tercer reintento a los 12 s")
    planificador.ejecutar()
    comprobar208(planificador.programar() == 24_000L, "cuarto reintento a los 24 s")
    planificador.ejecutar()
    comprobar208(planificador.programar() == 30_000L, "espera máxima de 30 s")
    planificador.ejecutar()
    comprobar208(planificador.programar() == 30_000L, "la espera no crece sin límite")
    planificador.cancelar()
    comprobar208(planificador.programar() == 3_000L, "al cancelar vuelve a 3 s")

    comprobar208(
        ReglasConexion.debeReanudarRadio(true, false, true),
        "al volver la red la radio reanuda sola"
    )
    comprobar208(
        !ReglasConexion.debeReanudarRadio(false, false, true),
        "la pausa del usuario nunca se pisa"
    )
    comprobar208(
        !ReglasConexion.debeReanudarRadio(true, true, true),
        "la pausa por foco no se pisa"
    )
    comprobar208(
        !ReglasConexion.debeReanudarRadio(true, false, false),
        "sin red no se intenta reanudar"
    )

    comprobar208(ReglasFoto.LADO_DESTINO == 256, "foto cuadrada de 256 px")
    comprobar208(
        ReglasFoto.siguienteCalidad(85, 40_000) == null,
        "foto bajo 60 KB se acepta tal cual"
    )
    comprobar208(
        ReglasFoto.siguienteCalidad(85, 80_000) == 75,
        "foto pesada baja la calidad JPEG"
    )
    comprobar208(
        ReglasFoto.siguienteCalidad(50, 80_000) == null,
        "la calidad no baja del mínimo prudente"
    )
    comprobar208(
        ReglasFoto.datosUrlValidos("data:image/jpeg;base64,abcd"),
        "data URL JPEG válida"
    )
    comprobar208(
        !ReglasFoto.datosUrlValidos("https://ejemplo.es/foto.jpg"),
        "una dirección externa no vale como foto"
    )
    comprobar208(!ReglasFoto.datosUrlValidos(null), "sin foto es válido")
    comprobar208(
        !ReglasFoto.datosUrlValidos("data:image/jpeg;base64," + "a".repeat(200_000)),
        "data URL enorme rechazada"
    )

    val escala = ReglasFoto.escalaParaCubrir(300f, 1200, 800, 1f)
    comprobar208(escala == 0.375f, "la foto cubre el cuadrado de recorte")
    comprobar208(
        ReglasFoto.limitarDesplazamiento(500f, 300f, 450f) == 75f,
        "el arrastre no deja huecos en el recorte"
    )
    comprobar208(
        ReglasFoto.limitarDesplazamiento(-500f, 300f, 450f) == -75f,
        "el arrastre se limita también al otro lado"
    )
    comprobar208(
        ReglasFoto.ladoRecorte(300f, escala) == 800,
        "lado del recorte en píxeles de la foto original"
    )
    comprobar208(
        ReglasFoto.origenRecorte(300f, 450f, 0f, escala) == 200,
        "recorte centrado por defecto"
    )
    comprobar208(
        ReglasFoto.origenRecorte(300f, 450f, 75f, escala) == 0,
        "arrastrar a un extremo lleva el recorte a ese extremo"
    )

    val ahora = 1_800_000_000_000L
    comprobar208(
        !ReglasCola.deteccionCaducada(ahora - 60_000L, ahora),
        "detección reciente se guarda en cola"
    )
    comprobar208(
        ReglasCola.deteccionCaducada(ahora - 7L * 24 * 60 * 60 * 1000, ahora),
        "detección de hace una semana ya no se envía"
    )
    comprobar208(ReglasCola.esErrorDeRed(0), "sin respuesta es error de red")
    comprobar208(!ReglasCola.esErrorDeRed(400), "un 400 no es error de red")
    comprobar208(
        ReglasCola.debeDescartarTrasError(400),
        "una operación rechazada no bloquea la cola"
    )
    comprobar208(
        !ReglasCola.debeDescartarTrasError(429),
        "un límite temporal conserva la operación"
    )
    comprobar208(
        !ReglasCola.debeDescartarTrasError(500),
        "un fallo del servidor conserva la operación"
    )
    comprobar208(
        "foto_subir" in ReglasCola.TIPOS_UNICOS &&
            "foto_quitar" in ReglasCola.TIPOS_UNICOS &&
            "nombre" in ReglasCola.TIPOS_UNICOS,
        "foto y nombre en cola se quedan con el último cambio"
    )
    println("TODAS LAS PRUEBAS OK")
}
