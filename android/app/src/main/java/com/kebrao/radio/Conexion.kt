package com.kebrao.radio

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper

enum class EstadoConexion { CONECTADO, SIN_CONEXION, RECONECTANDO }

object Conexion {
    private val principal = Handler(Looper.getMainLooper())
    private val oyentes = mutableSetOf<(EstadoConexion) -> Unit>()
    private var iniciado = false
    private var habiaRed: Boolean? = null
    private var ultimoFalloEn = 0L
    private var ultimoExitoEn = 0L
    private var contextoAplicacion: Context? = null

    fun iniciar(contexto: Context) {
        val aplicacion = contexto.applicationContext
        synchronized(oyentes) {
            contextoAplicacion = aplicacion
            if (iniciado) return
            iniciado = true
        }
        habiaRed = hayConexion(aplicacion)
        val gestor = aplicacion.getSystemService(Context.CONNECTIVITY_SERVICE)
            as? ConnectivityManager ?: return
        try {
            gestor.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(red: Network) = alCambiarRed()
                override fun onLost(red: Network) = alCambiarRed()
                override fun onCapabilitiesChanged(
                    red: Network,
                    capacidades: NetworkCapabilities
                ) = alCambiarRed()
            })
        } catch (_: Exception) {
        }
    }

    private fun alCambiarRed() {
        val aplicacion = contextoAplicacion ?: return
        val hayRed = hayConexion(aplicacion)
        val antes = habiaRed
        habiaRed = hayRed
        if (hayRed && antes == false) {
            ultimoFalloEn = 0L
            Cuenta.alRecuperarConexion(aplicacion)
        }
        avisar()
    }

    fun hayConexion(contexto: Context): Boolean {
        val gestor = contexto.applicationContext
            .getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return true
        val red = gestor.activeNetwork ?: return false
        val capacidades = gestor.getNetworkCapabilities(red) ?: return false
        return capacidades.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun estado(contexto: Context): EstadoConexion = when {
        !hayConexion(contexto) -> EstadoConexion.SIN_CONEXION
        ultimoFalloEn > ultimoExitoEn && ultimoFalloEn > 0L &&
            System.currentTimeMillis() - ultimoFalloEn < 120_000L ->
            EstadoConexion.RECONECTANDO
        else -> EstadoConexion.CONECTADO
    }

    fun registrarFalloRed() {
        val cambio = ultimoFalloEn <= ultimoExitoEn
        ultimoFalloEn = System.currentTimeMillis()
        if (cambio) avisar()
    }

    fun registrarExitoRed() {
        val cambio = ultimoFalloEn > ultimoExitoEn && ultimoFalloEn > 0L
        ultimoExitoEn = System.currentTimeMillis()
        if (cambio) avisar()
    }

    fun registrarOyente(oyente: (EstadoConexion) -> Unit): () -> Unit {
        synchronized(oyentes) { oyentes.add(oyente) }
        return { synchronized(oyentes) { oyentes.remove(oyente) } }
    }

    private fun avisar() {
        val aplicacion = contextoAplicacion ?: return
        val estadoActual = estado(aplicacion)
        val copia = synchronized(oyentes) { oyentes.toList() }
        principal.post {
            copia.forEach { oyente ->
                try {
                    oyente(estadoActual)
                } catch (_: Exception) {
                }
            }
        }
    }
}
