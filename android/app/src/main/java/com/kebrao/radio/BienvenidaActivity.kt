package com.kebrao.radio

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton

class BienvenidaActivity : AppCompatActivity() {

    private var pantallaMostrada = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Cuenta.debeCambiarContrasena(this)) {
            abrirCuenta(crearCuenta = false)
            finish()
            return
        }
        if (Cuenta.estado(this) != ModoCuenta.SIN_SESION) {
            entrarALaRadio()
            return
        }
        setContentView(R.layout.activity_bienvenida)
        pantallaMostrada = true
        findViewById<EqualizerView>(R.id.ecualizadorBienvenida).activo = true
        findViewById<MaterialButton>(R.id.botonIniciarSesionBienvenida).setOnClickListener {
            abrirCuenta(crearCuenta = false)
        }
        findViewById<MaterialButton>(R.id.botonCrearCuentaBienvenida).setOnClickListener {
            abrirCuenta(crearCuenta = true)
        }
        findViewById<MaterialButton>(R.id.botonInvitadoBienvenida).setOnClickListener {
            Cuenta.entrarComoInvitado(this)
            entrarALaRadio()
        }
    }

    override fun onResume() {
        super.onResume()
        if (pantallaMostrada && Cuenta.debeCambiarContrasena(this)) {
            abrirCuenta(crearCuenta = false)
            finish()
            return
        }
        if (pantallaMostrada && Cuenta.estado(this) != ModoCuenta.SIN_SESION) {
            entrarALaRadio()
        }
    }

    private fun abrirCuenta(crearCuenta: Boolean) {
        startActivity(
            Intent(this, CuentaActivity::class.java)
                .putExtra(CuentaActivity.EXTRA_CREAR_CUENTA, crearCuenta)
                .putExtra(CuentaActivity.EXTRA_DESDE_BIENVENIDA, true)
        )
        Transiciones.aplicarFundido(this)
    }

    private fun entrarALaRadio() {
        startActivity(
            Intent(this, MainActivity::class.java).addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
            )
        )
        finish()
    }

    override fun finish() {
        super.finish()
        Transiciones.aplicarFundido(this)
    }
}
