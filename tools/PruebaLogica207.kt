package com.kebrao.radio

fun comprobar207(condicion: Boolean, mensaje: String) {
    if (!condicion) throw AssertionError(mensaje)
    println("OK $mensaje")
}

fun main() {
    val ahora = 1_800_000_000_000L
    comprobar207(
        ReglasAvisoFavorito.debeAvisar(true, true, 0L, ahora),
        "avisa de un favorito ya guardado sin aviso previo"
    )
    comprobar207(
        !ReglasAvisoFavorito.debeAvisar(false, true, 0L, ahora),
        "no avisa con el interruptor apagado"
    )
    comprobar207(
        !ReglasAvisoFavorito.debeAvisar(true, false, 0L, ahora),
        "no avisa si no era favorito antes de identificarlo"
    )
    comprobar207(
        !ReglasAvisoFavorito.debeAvisar(
            true, true, ahora - 29 * 60_000L, ahora
        ),
        "no repite el mismo tema antes de 30 minutos"
    )
    comprobar207(
        ReglasAvisoFavorito.debeAvisar(
            true, true, ahora - 30 * 60_000L, ahora
        ),
        "vuelve a avisar a los 30 minutos"
    )
    comprobar207(
        !ReglasAvisoFavorito.debeAvisar(true, true, ahora + 60_000L, ahora),
        "un reloj atrasado no dispara avisos repetidos"
    )
    val registros = (0 until 150).associate { indice ->
        "huella$indice" to ahora - indice * 60_000L
    } + ("vieja" to ahora - 25 * 60 * 60_000L)
    val podados = ReglasAvisoFavorito.podarRegistros(registros, ahora)
    comprobar207(podados.size == 100, "registro de avisos limitado a 100 temas")
    comprobar207("vieja" !in podados, "registro de avisos caduca a las 24 horas")
    comprobar207("huella0" in podados, "se conserva el aviso mas reciente")

    comprobar207(ReglasCopiaSeguridad.diaValido("2026-12-31"), "dia valido aceptado")
    comprobar207(ReglasCopiaSeguridad.diaValido("2028-02-29"), "29 de febrero bisiesto aceptado")
    comprobar207(!ReglasCopiaSeguridad.diaValido("2026-02-29"), "29 de febrero no bisiesto rechazado")
    comprobar207(!ReglasCopiaSeguridad.diaValido("2026-13-01"), "mes 13 rechazado")
    comprobar207(!ReglasCopiaSeguridad.diaValido("31/12/2026"), "formato de dia distinto rechazado")
    comprobar207(
        ReglasCopiaSeguridad.momentoValido(ahora, ahora, false),
        "momento actual valido"
    )
    comprobar207(
        !ReglasCopiaSeguridad.momentoValido(ahora + 25 * 60 * 60_000L, ahora, false),
        "momento demasiado futuro rechazado"
    )
    comprobar207(
        !ReglasCopiaSeguridad.momentoValido(0L, ahora, false),
        "cero rechazado donde no se permite"
    )
    comprobar207(
        ReglasCopiaSeguridad.momentoValido(0L, ahora, true),
        "cero aceptado donde se permite"
    )
    comprobar207(
        ReglasCopiaSeguridad.valorAjusteValido("sonido_eq", "3"),
        "ecualizador dentro de rango"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("sonido_eq", "4"),
        "ecualizador fuera de rango rechazado"
    )
    comprobar207(
        ReglasCopiaSeguridad.valorAjusteValido("ganancia_db", "15"),
        "ganancia maxima aceptada"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("ganancia_db", "16"),
        "ganancia excesiva rechazada"
    )
    comprobar207(
        ReglasCopiaSeguridad.valorAjusteValido("intervalo_min", "5"),
        "intervalo permitido aceptado"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("intervalo_min", "4"),
        "intervalo no ofrecido rechazado"
    )
    comprobar207(
        ReglasCopiaSeguridad.valorAjusteValido("aviso_favorito", "true"),
        "aviso de favorito booleano aceptado"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("aviso_favorito", "si"),
        "aviso de favorito no booleano rechazado"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("token", "loquesea"),
        "ajuste desconocido rechazado"
    )
    comprobar207(
        ReglasCopiaSeguridad.valorAjusteCanonico("aviso_favorito", "1") == "true",
        "alias antiguo del aviso normalizado a true"
    )
    comprobar207(
        ReglasCopiaSeguridad.valorAjusteCanonico("aviso_favorito", "0") == "false",
        "alias antiguo del aviso normalizado a false"
    )
    comprobar207(
        ReglasCopiaSeguridad.valorAjusteValido("volumen_web", "100"),
        "volumen web maximo aceptado"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("volumen_web", "101"),
        "volumen web excesivo rechazado"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("sonido_eq", "01"),
        "valor de ajuste no canonico rechazado"
    )
    comprobar207(
        !ReglasCopiaSeguridad.valorAjusteValido("estadisticas_detalle", "{}"),
        "detalle de estadisticas fuera de ajustes"
    )
    comprobar207(
        ReglasCopiaSeguridad.CLAVES_AJUSTES_COPIA == listOf(
            "sonido_eq", "ganancia_db", "automatico", "intervalo_min",
            "aviso_favorito", "volumen_web"
        ),
        "lista cerrada de ajustes de la copia v1"
    )
    comprobar207(
        ReglasCopiaSeguridad.caratulaValida(""),
        "caratula vacia aceptada"
    )
    comprobar207(
        ReglasCopiaSeguridad.caratulaValida("https://ejemplo.test/portada.jpg"),
        "caratula https aceptada"
    )
    comprobar207(
        !ReglasCopiaSeguridad.caratulaValida("javascript:alert(1)"),
        "caratula con esquema peligroso rechazada"
    )
    comprobar207(
        !ReglasCopiaSeguridad.caratulaValida("https://ejemplo.test/con espacio.jpg"),
        "caratula con espacios rechazada"
    )
    comprobar207(
        ReglasCopiaSeguridad.debeAplicarAjuste(200L, 100L),
        "ajuste importado mas reciente se aplica"
    )
    comprobar207(
        !ReglasCopiaSeguridad.debeAplicarAjuste(100L, 200L),
        "ajuste importado antiguo no pisa el local"
    )
    comprobar207(
        ReglasCopiaSeguridad.contarMejoras(
            mapOf("2026-12-30" to 100L, "2026-12-31" to 50L),
            mapOf("2026-12-30" to 100L, "2026-12-31" to 80L, "2027-01-01" to 10L)
        ) == 2,
        "solo cuentan los dias que mejoran al fusionar"
    )
    println("Todas las pruebas 2.0.7 han pasado")
}
