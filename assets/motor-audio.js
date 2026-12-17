const MODOS_DB = [
  [0.0, 0.0, 0.0, 0.0],
  [-2.0, 0.0, 2.5, 4.5],
  [5.5, 1.5, 0.0, 0.0],
  [-4.0, 0.0, 3.0, -1.0]
];
const EQ_HZ = [180, 600, 2000, 6000];
const EQ_Q = [0, 0.8, 0.8, 0];
const SECCIONES = 4;
const BLOQUE = 32;
const GANANCIA_MAXIMA_DB = 15.0;
const TECHO_DB = -1.0;

class MotorKebrao {
  constructor(frecuenciaMuestreo, canales) {
    this.frecuenciaMuestreo = frecuenciaMuestreo;
    this.canales = canales;
    this.temporal = new Float64Array(canales);
    this.estado = [];
    for (let c = 0; c < canales; c++) {
      const porCanal = [];
      for (let s = 0; s < SECCIONES; s++) porCanal.push(new Float64Array(2));
      this.estado.push(porCanal);
    }
    this.coeficientes = [];
    for (let s = 0; s < SECCIONES; s++) this.coeficientes.push(new Float64Array(5));
    this.objetivoGananciaDb = 0;
    this.objetivoModo = 0;
    this.gananciaDb = 0;
    this.eqDb = new Float64Array(SECCIONES);
    this.eqObjetivoDb = new Float64Array(SECCIONES);
    this.eqSucio = true;
    const bloqueSegundos = BLOQUE / frecuenciaMuestreo;
    this.kRampa = 1.0 - Math.exp(-bloqueSegundos / 0.030);
    this.ataqueCompresor = Math.exp(-1.0 / (0.005 * frecuenciaMuestreo));
    this.relajacionCompresor = Math.exp(-1.0 / (0.100 * frecuenciaMuestreo));
    this.decaimientoDetector = Math.exp(-1.0 / (0.040 * frecuenciaMuestreo));
    this.reduccionDb = 0;
    this.envolventeDetector = 0;
    this.gananciaLineal = 1;
    this.anticipacion = Math.round(0.005 * frecuenciaMuestreo);
    this.ventana = this.anticipacion + 1;
    this.retardo = [];
    for (let c = 0; c < canales; c++) this.retardo.push(new Float32Array(this.anticipacion));
    this.posicionRetardo = 0;
    this.valorMinimo = new Float64Array(this.ventana + 1);
    this.indiceMinimo = new Float64Array(this.ventana + 1);
    this.colaInicio = 0;
    this.colaFin = 0;
    this.contador = 0;
    this.caja = new Float64Array(this.ventana).fill(1.0);
    this.sumaCaja = this.ventana;
    this.posicionCaja = 0;
    this.envolvente = 1.0;
    this.coeficienteRelajacion = 1.0 - Math.exp(-1.0 / (0.080 * frecuenciaMuestreo));
    this.techoLineal = Math.pow(10.0, TECHO_DB / 20.0);
    this.techoObjetivo = this.techoLineal * (1.0 - 1e-6);
    this.posicionBloque = 0;
  }

  fijarObjetivo(gananciaDb, modo, inmediato) {
    this.objetivoGananciaDb = Math.max(0.0, Math.min(GANANCIA_MAXIMA_DB, gananciaDb));
    this.objetivoModo = (modo >= 0 && modo < MODOS_DB.length) ? modo : 0;
    this.eqObjetivoDb.set(MODOS_DB[this.objetivoModo]);
    if (inmediato) {
      this.gananciaDb = this.objetivoGananciaDb;
      this.eqDb.set(this.eqObjetivoDb);
      this.eqSucio = true;
      this.gananciaLineal = Math.pow(10.0, this.gananciaDb / 20.0);
    }
  }

  procesar(entrada, salida) {
    const canales = this.canales;
    const tramas = salida[0].length;
    for (let f = 0; f < tramas; f++) {
      if (this.posicionBloque === 0) this.actualizarBloque();
      this.posicionBloque = (this.posicionBloque + 1) % BLOQUE;
      let pico = 0;
      for (let c = 0; c < canales; c++) {
        let x = entrada[c] ? entrada[c][f] : 0;
        if (!(x > -4.0 && x < 4.0)) x = Number.isNaN(x) ? 0.0 : (x > 0 ? 4.0 : -4.0);
        const estadoCanal = this.estado[c];
        for (let s = 0; s < SECCIONES; s++) {
          const k = this.coeficientes[s];
          const z = estadoCanal[s];
          const y = k[0] * x + z[0];
          z[0] = k[1] * x - k[3] * y + z[1];
          z[1] = k[2] * x - k[4] * y;
          x = y;
        }
        if (Number.isNaN(x) || x > 1e6 || x < -1e6) {
          for (let s = 0; s < SECCIONES; s++) { estadoCanal[s][0] = 0; estadoCanal[s][1] = 0; }
          x = 0;
        }
        x *= this.gananciaLineal;
        this.temporal[c] = x;
        const absoluto = x < 0 ? -x : x;
        if (absoluto > pico) pico = absoluto;
      }
      this.envolventeDetector = pico > this.envolventeDetector * this.decaimientoDetector
        ? pico : this.envolventeDetector * this.decaimientoDetector;
      const ratio = 1.0 + 2.5 * (this.gananciaDb / GANANCIA_MAXIMA_DB);
      let gananciaCompresor = 1.0;
      if (ratio > 1.01) {
        const nivel = 20.0 * Math.log10(this.envolventeDetector > 1e-9 ? this.envolventeDetector : 1e-9);
        const exceso = nivel - (-12.0);
        const rodilla = 6.0;
        let objetivo;
        if (2.0 * exceso <= -rodilla) {
          objetivo = 0.0;
        } else if (2.0 * Math.abs(exceso) < rodilla) {
          const t = exceso + rodilla / 2.0;
          objetivo = (1.0 / ratio - 1.0) * t * t / (2.0 * rodilla);
        } else {
          objetivo = (1.0 / ratio - 1.0) * exceso;
        }
        const coeficiente = objetivo < this.reduccionDb ? this.ataqueCompresor : this.relajacionCompresor;
        this.reduccionDb = coeficiente * this.reduccionDb + (1.0 - coeficiente) * objetivo;
        gananciaCompresor = Math.exp(this.reduccionDb * 0.11512925464970229);
      } else {
        this.reduccionDb *= this.relajacionCompresor;
        if (this.reduccionDb > -1e-6) this.reduccionDb = 0;
        if (this.reduccionDb !== 0) gananciaCompresor = Math.exp(this.reduccionDb * 0.11512925464970229);
      }
      let picoLimitador = 0;
      for (let c = 0; c < canales; c++) {
        this.temporal[c] *= gananciaCompresor;
        const absoluto = this.temporal[c] < 0 ? -this.temporal[c] : this.temporal[c];
        if (absoluto > picoLimitador) picoLimitador = absoluto;
      }
      const g = picoLimitador > this.techoObjetivo ? this.techoObjetivo / picoLimitador : 1.0;
      const longitudCola = this.valorMinimo.length;
      while (this.colaFin !== this.colaInicio &&
             this.valorMinimo[(this.colaFin - 1 + longitudCola) % longitudCola] >= g) {
        this.colaFin = (this.colaFin - 1 + longitudCola) % longitudCola;
      }
      this.valorMinimo[this.colaFin] = g;
      this.indiceMinimo[this.colaFin] = this.contador;
      this.colaFin = (this.colaFin + 1) % longitudCola;
      while (this.indiceMinimo[this.colaInicio] <= this.contador - this.ventana) {
        this.colaInicio = (this.colaInicio + 1) % longitudCola;
      }
      const minimo = this.valorMinimo[this.colaInicio];
      const relajacion = this.envolvente + (1.0 - this.envolvente) * this.coeficienteRelajacion;
      this.envolvente = minimo < relajacion ? minimo : relajacion;
      this.sumaCaja += this.envolvente - this.caja[this.posicionCaja];
      this.caja[this.posicionCaja] = this.envolvente;
      this.posicionCaja = (this.posicionCaja + 1) % this.ventana;
      let suavizada = this.sumaCaja / this.ventana;
      if (suavizada > 1.0) suavizada = 1.0;
      for (let c = 0; c < canales; c++) {
        const anterior = this.retardo[c][this.posicionRetardo];
        this.retardo[c][this.posicionRetardo] = this.temporal[c];
        let salidaMuestra = anterior * suavizada;
        if (salidaMuestra > this.techoLineal) salidaMuestra = this.techoLineal;
        else if (salidaMuestra < -this.techoLineal) salidaMuestra = -this.techoLineal;
        salida[c][f] = salidaMuestra;
      }
      this.posicionRetardo = (this.posicionRetardo + 1) % this.anticipacion;
      this.contador++;
    }
  }

  actualizarBloque() {
    const diferenciaGanancia = this.objetivoGananciaDb - this.gananciaDb;
    if (diferenciaGanancia !== 0) {
      this.gananciaDb = Math.abs(diferenciaGanancia) < 0.005
        ? this.objetivoGananciaDb
        : this.gananciaDb + diferenciaGanancia * this.kRampa;
      this.gananciaLineal = Math.pow(10.0, this.gananciaDb / 20.0);
    }
    for (let s = 0; s < SECCIONES; s++) {
      const diferencia = this.eqObjetivoDb[s] - this.eqDb[s];
      if (diferencia !== 0) {
        this.eqDb[s] = Math.abs(diferencia) < 0.005
          ? this.eqObjetivoDb[s]
          : this.eqDb[s] + diferencia * this.kRampa;
        this.eqSucio = true;
      }
    }
    if (this.eqSucio) {
      for (let s = 0; s < SECCIONES; s++) this.disenarSeccion(s, this.eqDb[s]);
      this.eqSucio = false;
    }
  }

  disenarSeccion(seccion, db) {
    const k = this.coeficientes[seccion];
    if (Math.abs(db) < 1e-9 || EQ_HZ[seccion] >= 0.45 * this.frecuenciaMuestreo) {
      k[0] = 1; k[1] = 0; k[2] = 0; k[3] = 0; k[4] = 0;
      return;
    }
    const w0 = 2.0 * Math.PI * EQ_HZ[seccion] / this.frecuenciaMuestreo;
    const coseno = Math.cos(w0);
    const seno = Math.sin(w0);
    const A = Math.pow(10.0, db / 40.0);
    let b0, b1, b2, a0, a1, a2;
    if (seccion === 0 || seccion === SECCIONES - 1) {
      const alfa = seno / 2.0 * Math.sqrt(2.0);
      const tsa = 2.0 * Math.sqrt(A) * alfa;
      if (seccion === 0) {
        b0 = A * ((A + 1) - (A - 1) * coseno + tsa);
        b1 = 2 * A * ((A - 1) - (A + 1) * coseno);
        b2 = A * ((A + 1) - (A - 1) * coseno - tsa);
        a0 = (A + 1) + (A - 1) * coseno + tsa;
        a1 = -2 * ((A - 1) + (A + 1) * coseno);
        a2 = (A + 1) + (A - 1) * coseno - tsa;
      } else {
        b0 = A * ((A + 1) + (A - 1) * coseno + tsa);
        b1 = -2 * A * ((A - 1) + (A + 1) * coseno);
        b2 = A * ((A + 1) + (A - 1) * coseno - tsa);
        a0 = (A + 1) - (A - 1) * coseno + tsa;
        a1 = 2 * ((A - 1) - (A + 1) * coseno);
        a2 = (A + 1) - (A - 1) * coseno - tsa;
      }
    } else {
      const alfa = seno / (2.0 * EQ_Q[seccion]);
      b0 = 1 + alfa * A;
      b1 = -2 * coseno;
      b2 = 1 - alfa * A;
      a0 = 1 + alfa / A;
      a1 = -2 * coseno;
      a2 = 1 - alfa / A;
    }
    k[0] = b0 / a0; k[1] = b1 / a0; k[2] = b2 / a0; k[3] = a1 / a0; k[4] = a2 / a0;
  }
}

class ProcesadorKebrao extends AudioWorkletProcessor {
  constructor(opciones) {
    super();
    const ajustes = (opciones && opciones.processorOptions) || {};
    this.motor = new MotorKebrao(sampleRate, 2);
    this.motor.fijarObjetivo(ajustes.gananciaDb || 0, ajustes.modo || 0, true);
    this.port.onmessage = evento => {
      const datos = evento.data || {};
      this.motor.fijarObjetivo(datos.gananciaDb || 0, datos.modo || 0, false);
    };
  }

  process(entradas, salidas) {
    const entrada = entradas[0];
    const salida = salidas[0];
    if (!entrada || entrada.length === 0) {
      for (const canal of salida) canal.fill(0);
      return true;
    }
    const canalesEntrada = entrada.length === 1 ? [entrada[0], entrada[0]] : entrada;
    this.motor.procesar(canalesEntrada, salida);
    return true;
  }
}

registerProcessor("motor-kebrao", ProcesadorKebrao);
