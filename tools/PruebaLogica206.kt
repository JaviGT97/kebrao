package com.kebrao.radio

fun comprobar206(condicion: Boolean, mensaje: String) {
    if (!condicion) throw AssertionError(mensaje)
    println("OK $mensaje")
}

fun main() {
    comprobar206(
        PlanificacionBateria.esperaVigilanteMs(true) == 30_000L,
        "vigilante sonando bien cada 30 s"
    )
    comprobar206(
        PlanificacionBateria.esperaVigilanteMs(false) == 10_000L,
        "vigilante conectando cada 10 s"
    )
    comprobar206(
        PlanificacionBateria.esperaAutomaticoMs(10_000L, 0L, 180_000L) == 0L,
        "primer escaneo automatico inmediato"
    )
    comprobar206(
        PlanificacionBateria.esperaAutomaticoMs(100_000L, 10_000L, 180_000L) == 90_000L,
        "escaneo automatico programado a su hora exacta"
    )
    comprobar206(
        PlanificacionBateria.esperaAutomaticoMs(500_000L, 10_000L, 180_000L) == 0L,
        "escaneo automatico vencido no espera"
    )
    comprobar206(
        PlanificacionBateria.tocaEscanear(190_000L, 10_000L, 180_000L),
        "toca escanear justo al cumplirse el intervalo"
    )
    comprobar206(
        !PlanificacionBateria.debeRefrescarEstado(100_000L, 60_000L),
        "estado no se refresca antes de 45 s"
    )
    comprobar206(
        PlanificacionBateria.debeRefrescarEstado(105_000L, 60_000L),
        "estado se refresca a los 45 s, dentro de la caducidad de 90 s"
    )
    comprobar206(
        !PlanificacionBateria.debePublicarEstado(
            true, true, "EN DIRECTO", true, true, "EN DIRECTO", 100_000L, 90_000L
        ),
        "mismo estado no republica widget ni baldosa"
    )
    comprobar206(
        PlanificacionBateria.debePublicarEstado(
            false, true, "CONECTANDO", true, true, "EN DIRECTO", 100_000L, 90_000L
        ),
        "cambio de estado si se publica"
    )
    comprobar206(
        PlanificacionBateria.debePublicarEstado(
            true, true, "EN DIRECTO", null, null, null, 100_000L, 0L
        ),
        "primera publicacion siempre sale"
    )
    comprobar206(
        PlanificacionBateria.debePublicarEstado(
            true, true, "EN DIRECTO", true, true, "EN DIRECTO", 200_000L, 100_000L
        ),
        "mismo estado se republica al refrescar la fecha"
    )

    val duracionMs = 12L * 60L * 60L * 1000L + 30L * 60L * 1000L
    val vigilanteAntes = duracionMs / 10_000L
    val vigilanteDespues = duracionMs / PlanificacionBateria.esperaVigilanteMs(true)
    val automaticoAntes = duracionMs / 15_000L
    val automaticoDespues = duracionMs / 180_000L
    val escuchaAntes = duracionMs / 60_000L
    val escuchaDespues = duracionMs / PlanificacionBateria.PUNTO_CONTROL_ESCUCHA_MS
    println("12,5 h sonando: vigilante $vigilanteAntes -> $vigilanteDespues despertares")
    println("12,5 h sonando: automatico $automaticoAntes -> $automaticoDespues despertares")
    println("12,5 h sonando: puntos de escucha $escuchaAntes -> $escuchaDespues escrituras")
    comprobar206(vigilanteDespues * 3L == vigilanteAntes, "vigilante despierta un tercio")
    comprobar206(automaticoDespues * 12L == automaticoAntes, "automatico despierta una doceava parte")
    comprobar206(escuchaDespues * 5L == escuchaAntes, "escucha escribe una quinta parte")
}
