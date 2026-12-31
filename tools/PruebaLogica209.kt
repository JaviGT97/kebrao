package com.kebrao.radio

fun comprobar209(condicion: Boolean, mensaje: String) {
    if (!condicion) throw AssertionError(mensaje)
    println("OK $mensaje")
}

fun main() {
    val diaMs = 86_400_000L
    val ahora = 1_800_000_000_000L
    val diasSemana = listOf(
        "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28",
        "2026-12-29", "2026-12-30", "2026-12-31"
    )
    val clavesRecientes = diasSemana.reversed() + listOf("2026-12-24", "2026-12-23")
    val escuchaPorDia = mapOf(
        "2026-12-23" to 3_600_000L,
        "2026-12-29" to 1_800_000L,
        "2026-12-30" to 3_600_000L,
        "2026-12-31" to 900_000L
    )
    val identificacionesPorDia = mapOf("2026-12-30" to 2, "2026-12-31" to 3)
    val meGustaPorDia = mapOf("2026-12-29" to 1, "2026-12-31" to 2)
    val temas = listOf(
        TemaResumen("Artista Uno", "Tema A", ahora - diaMs, 5, true),
        TemaResumen("Artista Uno", "Tema B", ahora - 30 * diaMs, 4, false),
        TemaResumen("Artista Dos", "Tema C", ahora - 2 * diaMs, 7, true),
        TemaResumen("Artista Tres", "Tema D", ahora - 40 * diaMs, 20, false)
    )
    val desdeSemana = ahora - 6 * diaMs

    val semana = ReglasResumen.calcular(
        PeriodoResumen.SEMANA, escuchaPorDia, identificacionesPorDia, meGustaPorDia,
        42, temas, diasSemana, clavesRecientes, desdeSemana, ahora
    )
    comprobar209(semana.escuchaMs == 6_300_000L, "escucha semanal desde el mapa por dia")
    comprobar209(semana.identificaciones == 5, "identificaciones semanales desde el mapa por dia")
    comprobar209(semana.meGusta == 3, "me gusta nuevos de la semana desde el mapa por dia")
    comprobar209(semana.rachaDias == 3, "racha de tres dias seguidos")
    comprobar209(
        semana.artista == "Artista Dos" && semana.artistaVeces == 7,
        "artista semanal solo con temas oidos esta semana"
    )
    comprobar209(
        semana.temaTitulo == "Tema C" && semana.temaArtista == "Artista Dos",
        "tema semanal solo con temas oidos esta semana"
    )
    comprobar209(!semana.vacio, "semana con datos no esta vacia")

    val total = ReglasResumen.calcular(
        PeriodoResumen.TOTAL, escuchaPorDia, identificacionesPorDia, meGustaPorDia,
        42, temas, diasSemana, clavesRecientes, desdeSemana, ahora
    )
    comprobar209(total.escuchaMs == 9_900_000L, "escucha total suma todos los dias")
    comprobar209(total.identificaciones == 42, "identificaciones totales guardadas")
    comprobar209(total.meGusta == 2, "me gusta total cuenta los favoritos actuales")
    comprobar209(
        total.artista == "Artista Tres" && total.artistaVeces == 20,
        "artista total es el mas oido de la biblioteca"
    )
    comprobar209(total.temaTitulo == "Tema D", "tema total es el mas repetido")

    val sinHoy = ReglasResumen.racha(
        mapOf("2026-12-30" to 1L, "2026-12-29" to 1L, "2026-12-27" to 1L),
        clavesRecientes
    )
    comprobar209(sinHoy == 2, "la racha no se rompe por no haber escuchado aun hoy")
    comprobar209(
        ReglasResumen.racha(emptyMap(), clavesRecientes) == 0,
        "sin escucha no hay racha"
    )

    val vacio = ReglasResumen.calcular(
        PeriodoResumen.TOTAL, emptyMap(), emptyMap(), emptyMap(),
        0, emptyList(), diasSemana, clavesRecientes, desdeSemana, ahora
    )
    comprobar209(vacio.vacio, "sin datos el resumen se declara vacio")
    comprobar209(
        vacio.artista == null && vacio.temaTitulo == null,
        "sin biblioteca no se inventa artista ni tema"
    )

    val futuro = ReglasResumen.calcular(
        PeriodoResumen.SEMANA, emptyMap(), emptyMap(), emptyMap(),
        0,
        listOf(TemaResumen("Artista Uno", "Tema A", ahora + diaMs, 3, false)),
        diasSemana, clavesRecientes, desdeSemana, ahora
    )
    comprobar209(futuro.artista == null, "un tema con fecha futura no cuenta esta semana")

    val sinTitulo = ReglasResumen.calcular(
        PeriodoResumen.TOTAL, emptyMap(), emptyMap(), emptyMap(),
        0,
        listOf(TemaResumen("Artista Uno", "", ahora, 2, false)),
        diasSemana, clavesRecientes, desdeSemana, ahora
    )
    comprobar209(
        sinTitulo.temaTitulo == "Artista Uno" && sinTitulo.temaArtista == null,
        "tema sin titulo se muestra con el artista"
    )

    comprobar209(ReglasResumen.formatearDuracion(0L) == "0 min", "cero minutos")
    comprobar209(
        ReglasResumen.formatearDuracion(30_000L) == "menos de 1 min",
        "menos de un minuto se dice tal cual"
    )
    comprobar209(ReglasResumen.formatearDuracion(45 * 60_000L) == "45 min", "minutos")
    comprobar209(
        ReglasResumen.formatearDuracion(150 * 60_000L) == "2 h 30 min",
        "horas y minutos"
    )
    comprobar209(ReglasResumen.formatearDuracion(120 * 60_000L) == "2 h", "horas exactas")
    comprobar209(ReglasResumen.formatearRacha(1) == "1 día", "racha de un dia")
    comprobar209(ReglasResumen.formatearVeces(1) == "1 identificación", "una identificacion")

    val opciones = OpcionesResumen()
    comprobar209(!opciones.incluirNombre, "el nombre no se incluye por defecto")
    comprobar209(!opciones.incluirFoto, "la foto no se incluye por defecto")
    comprobar209(opciones.incluirArtista, "el artista se incluye por defecto")
    comprobar209(opciones.incluirTema, "el tema se incluye por defecto")
    comprobar209(
        ReglasResumen.nombreVisible("Javier", false) == null,
        "sin activar el interruptor el nombre no aparece"
    )
    comprobar209(
        ReglasResumen.nombreVisible("  ", true) == null,
        "sin nombre guardado no aparece ningun nombre"
    )
    comprobar209(
        ReglasResumen.nombreVisible(" Javier ", true) == "Javier",
        "nombre guardado visible solo si se activa"
    )
    comprobar209(!ReglasResumen.fotoVisible(true, false), "foto oculta por defecto")
    comprobar209(!ReglasResumen.fotoVisible(false, true), "sin foto no hay foto que mostrar")
    comprobar209(ReglasResumen.fotoVisible(true, true), "foto visible solo si se activa")

    comprobar209(
        ReglasResumen.etiquetaArtista(PeriodoResumen.SEMANA)
            .contains("oído esta semana"),
        "la etiqueta semanal del artista es honesta"
    )
    comprobar209(
        ReglasResumen.etiquetaTema(PeriodoResumen.SEMANA).contains("oído esta semana"),
        "la etiqueta semanal del tema es honesta"
    )
    comprobar209(
        ReglasResumen.textoCompartir().contains(ReglasResumen.ESLOGAN),
        "el texto al compartir lleva el eslogan"
    )
    println("TODAS LAS PRUEBAS OK")
}
