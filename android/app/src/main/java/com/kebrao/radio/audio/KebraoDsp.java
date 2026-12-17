package com.kebrao.radio.audio;

/**
 * Motor de audio de KEBRAO. Java puro, sin dependencias de Android, para poder probarlo
 * en un ordenador con señales reales (ver tools/audiotest).
 *
 * Cadena por muestra:
 *   ecualizador (4 secciones biquad) -> ganancia -> compresor suave -> limitador con anticipación
 *
 * - El ecualizador y la ganancia cambian con rampas (sin chasquidos).
 * - El compresor se acopla a la ganancia: a +0 dB no actúa (modo Natural transparente);
 *   a +15 dB comprime 3,5:1 para ganar volumen sin aplastar los transitorios.
 * - El limitador mira 5 ms al futuro y garantiza que ninguna muestra pasa de -1 dBFS.
 *
 * Un objeto no es seguro entre hilos: lo usa solo el hilo de audio.
 * El audio entra y sale intercalado por canales, en coma flotante (-1..1).
 */
public final class KebraoDsp {

    public static final int MODE_NATURAL = 0;
    public static final int MODE_CLARITY = 1;
    public static final int MODE_BASS = 2;
    public static final int MODE_VOICE = 3;

    public static final double MAX_GAIN_DB = 15.0;
    public static final double CEILING_DB = -1.0;
    /** Latencia fija del limitador, en segundos. */
    public static final double LOOKAHEAD_S = 0.005;

    /** Cada cuántas muestras se actualizan rampas y coeficientes. */
    static final int BLOCK = 32;

    // ---- Ecualizador: 4 secciones con frecuencia fija y ganancia (dB) según el modo ----
    // 0: shelf de graves 180 Hz | 1: campana 600 Hz | 2: campana 2 kHz | 3: shelf de agudos 6 kHz
    static final double[] EQ_HZ = {180, 600, 2000, 6000};
    static final double[] EQ_Q = {0, 0.8, 0.8, 0};
    static final double[][] EQ_DB = {
            /* Natural  */ {0.0, 0.0, 0.0, 0.0},
            /* Nitidez  */ {-2.0, 0.0, 2.5, 4.5},
            /* Graves   */ {5.5, 1.5, 0.0, 0.0},
            /* Voz      */ {-4.0, 0.0, 3.0, -1.0},
    };
    static final int SECTIONS = 4;

    // ---- Compresor ----
    static final double COMP_THRESHOLD_DB = -12.0;
    static final double COMP_KNEE_DB = 6.0;
    static final double COMP_MAX_EXTRA_RATIO = 2.5;   // ratio = 1 + 2.5 * ganancia/15
    static final double COMP_ATTACK_S = 0.005;
    static final double COMP_RELEASE_S = 0.100;
    /** Retención del detector: evita que el compresor siga cada semiciclo de un bajo. */
    static final double COMP_DETECTOR_HOLD_S = 0.040;

    // ---- Limitador ----
    static final double LIMIT_RELEASE_S = 0.080;

    private final int sampleRate;
    private final int channels;

    // Objetivos (los fija quien llama) y valores suavizados
    private double targetGainDb = 0;
    private int targetMode = MODE_NATURAL;
    private double gainDb = 0;
    private final double[] eqDb = new double[SECTIONS];
    private final double[] eqTargetDb = new double[SECTIONS];

    // Biquads: coeficientes normalizados por sección, estado por canal y sección
    private final double[][] coef = new double[SECTIONS][5];   // b0 b1 b2 a1 a2
    private final double[][][] z;
    private boolean eqDirty = true;

    private final double kRamp;        // suavizado de ganancia/EQ por bloque (~30 ms)
    private final double compAttack, compRelease;
    private double grDb = 0;           // reducción del compresor, suavizada (<= 0)
    private double detEnv = 0;         // envolvente de pico del detector (lineal)
    private final double detDecay;
    private double gainLin = 1;

    // Limitador con anticipación
    private final int look;            // D: muestras de anticipación
    private final int win;             // N = D + 1
    private final float[][] delay;     // retardo de audio por canal
    private int dpos = 0;
    private final double[] minVal;     // cola monótona para el mínimo deslizante
    private final long[] minIdx;       // índice absoluto de cada elemento de la cola
    private int qHead = 0, qTail = 0;  // [qHead, qTail) con índice circular
    private long n = 0;                // contador de muestras (índice absoluto)
    private final double[] boxBuf;     // últimas N ganancias suavizadas
    private double boxSum = 0;
    private int bpos = 0;
    private double env = 1.0;
    private final double relCoef;
    private final double ceilLin;
    private final double ceilTarget;   // techo con 1e-6 de margen: absorbe el redondeo a float

    private int blockPos = 0;          // posición en el bloque, persiste entre llamadas
    private final double[] tmp;

    /** Estadísticas para pruebas y diagnóstico. */
    public double maxGainReductionLimiterDb = 0;
    public long clampCount = 0;

    private static int channels_max() { return 8; }

    public KebraoDsp(int sampleRate, int channels) {
        if (sampleRate < 8000 || sampleRate > 192000) throw new IllegalArgumentException("sampleRate");
        if (channels < 1 || channels > channels_max()) throw new IllegalArgumentException("channels");
        this.sampleRate = sampleRate;
        this.channels = channels;
        this.tmp = new double[channels];
        this.z = new double[channels][SECTIONS][2];

        double blockS = BLOCK / (double) sampleRate;
        this.kRamp = 1.0 - Math.exp(-blockS / 0.030);
        this.compAttack = Math.exp(-1.0 / (COMP_ATTACK_S * sampleRate));
        this.compRelease = Math.exp(-1.0 / (COMP_RELEASE_S * sampleRate));
        this.detDecay = Math.exp(-1.0 / (COMP_DETECTOR_HOLD_S * sampleRate));

        this.look = (int) Math.round(LOOKAHEAD_S * sampleRate);
        this.win = look + 1;
        this.delay = new float[channels][look];   // la salida sale exactamente 'look' muestras tarde
        this.minVal = new double[win + 1];
        this.minIdx = new long[win + 1];
        this.boxBuf = new double[win];
        java.util.Arrays.fill(boxBuf, 1.0);
        this.boxSum = win;
        this.relCoef = 1.0 - Math.exp(-1.0 / (LIMIT_RELEASE_S * sampleRate));
        this.ceilLin = Math.pow(10.0, CEILING_DB / 20.0);
        this.ceilTarget = ceilLin * (1.0 - 1e-6);
    }

    public int latencyFrames() { return look; }

    /**
     * Fija ganancia y modo. Con {@code immediate} salta al valor sin rampa
     * (útil al crear el motor); sin él, la transición dura ~30 ms.
     */
    public void setTarget(double gainDb, int mode, boolean immediate) {
        targetGainDb = Math.max(0.0, Math.min(MAX_GAIN_DB, gainDb));
        targetMode = (mode >= 0 && mode < EQ_DB.length) ? mode : MODE_NATURAL;
        System.arraycopy(EQ_DB[targetMode], 0, eqTargetDb, 0, SECTIONS);
        if (immediate) {
            this.gainDb = targetGainDb;
            System.arraycopy(eqTargetDb, 0, eqDb, 0, SECTIONS);
            eqDirty = true;
            gainLin = Math.pow(10.0, this.gainDb / 20.0);
        }
    }

    /** Procesa {@code frames} tramas intercaladas, en el sitio. La salida va retrasada {@link #latencyFrames()}. */
    public void process(float[] buf, int frames) {
        final int ch = channels;
        int idx = 0;
        for (int f = 0; f < frames; f++) {
            if (blockPos == 0) updateBlock();
            blockPos = (blockPos + 1) % BLOCK;

            // 1) EQ + ganancia
            double peak = 0;
            for (int c = 0; c < ch; c++) {
                double x = buf[idx + c];
                if (!(x > -4.0 && x < 4.0)) x = (x != x) ? 0.0 : (x > 0 ? 4.0 : -4.0); // anti-NaN/desborde
                double[][] zc = z[c];
                for (int s = 0; s < SECTIONS; s++) {
                    double[] k = coef[s];
                    double[] zs = zc[s];
                    double y = k[0] * x + zs[0];
                    zs[0] = k[1] * x - k[3] * y + zs[1];
                    zs[1] = k[2] * x - k[4] * y;
                    x = y;
                }
                if (x != x || x > 1e6 || x < -1e6) {      // filtro divergido: reinicio de seguridad
                    for (int s = 0; s < SECTIONS; s++) { zc[s][0] = 0; zc[s][1] = 0; }
                    x = 0;
                }
                x *= gainLin;
                tmp[c] = x;
                double a = x < 0 ? -x : x;
                if (a > peak) peak = a;
            }

            // 2) Compresor suave (detector enlazado entre canales, suavizado en dB)
            detEnv = peak > detEnv * detDecay ? peak : detEnv * detDecay;
            double ratio = 1.0 + COMP_MAX_EXTRA_RATIO * (gainDb / MAX_GAIN_DB);
            double compGain = 1.0;
            if (ratio > 1.01) {
                double lvl = 20.0 * Math.log10(detEnv > 1e-9 ? detEnv : 1e-9);
                double over = lvl - COMP_THRESHOLD_DB;
                double target;                       // reducción objetivo (<= 0 dB)
                double w = COMP_KNEE_DB;
                if (2.0 * over <= -w) {
                    target = 0.0;
                } else if (2.0 * Math.abs(over) < w) {
                    double t = over + w / 2.0;
                    target = (1.0 / ratio - 1.0) * t * t / (2.0 * w);
                } else {
                    target = (1.0 / ratio - 1.0) * over;
                }
                double coefS = (target < grDb) ? compAttack : compRelease;
                grDb = coefS * grDb + (1.0 - coefS) * target;
                compGain = Math.exp(grDb * 0.11512925464970229);   // 10^(dB/20)
            } else {
                grDb *= compRelease;               // vuelve a 0 con suavidad
                if (grDb > -1e-6) grDb = 0;
                if (grDb != 0) compGain = Math.exp(grDb * 0.11512925464970229);
            }

            // 3) Limitador con anticipación
            double pk = 0;
            for (int c = 0; c < ch; c++) {
                tmp[c] *= compGain;
                double a = tmp[c] < 0 ? -tmp[c] : tmp[c];
                if (a > pk) pk = a;
            }
            double g = pk > ceilTarget ? ceilTarget / pk : 1.0;

            // mínimo deslizante sobre las últimas N ganancias requeridas (cola monótona)
            while (qTail != qHead && minVal[(qTail - 1 + minVal.length) % minVal.length] >= g) {
                qTail = (qTail - 1 + minVal.length) % minVal.length;
            }
            minVal[qTail] = g;
            minIdx[qTail] = n;
            qTail = (qTail + 1) % minVal.length;
            while (minIdx[qHead] <= n - win) {
                qHead = (qHead + 1) % minVal.length;
            }
            double m = minVal[qHead];

            // la reducción cae de golpe y se recupera con la relajación
            double rel = env + (1.0 - env) * relCoef;
            env = m < rel ? m : rel;

            // media móvil de N muestras: suaviza el ataque dentro de la anticipación
            boxSum += env - boxBuf[bpos];
            boxBuf[bpos] = env;
            bpos = (bpos + 1) % win;
            double s = boxSum / win;
            if (s > 1.0) s = 1.0;
            if (s < 1.0) {
                double db = -20.0 * Math.log10(s);
                if (db > maxGainReductionLimiterDb) maxGainReductionLimiterDb = db;
            }

            for (int c = 0; c < ch; c++) {
                float old = delay[c][dpos];
                delay[c][dpos] = (float) tmp[c];
                double o = old * s;
                if (o > ceilLin) { o = ceilLin; clampCount++; }
                else if (o < -ceilLin) { o = -ceilLin; clampCount++; }
                buf[idx + c] = (float) o;
            }
            dpos = (dpos + 1) % look;
            n++;
            idx += ch;
        }
    }

    // ---------- Control por bloques ----------

    private void updateBlock() {
        // ganancia
        double dg = targetGainDb - gainDb;
        if (dg != 0) {
            gainDb = Math.abs(dg) < 0.005 ? targetGainDb : gainDb + dg * kRamp;
            gainLin = Math.pow(10.0, gainDb / 20.0);
        }
        // EQ
        for (int s = 0; s < SECTIONS; s++) {
            double d = eqTargetDb[s] - eqDb[s];
            if (d != 0) {
                eqDb[s] = Math.abs(d) < 0.005 ? eqTargetDb[s] : eqDb[s] + d * kRamp;
                eqDirty = true;
            }
        }
        if (eqDirty) {
            for (int s = 0; s < SECTIONS; s++) designSection(s, eqDb[s]);
            eqDirty = false;
        }
    }

    /** Receta RBJ (Audio EQ Cookbook). Sección identidad exacta si la ganancia es 0. */
    private void designSection(int s, double db) {
        double[] k = coef[s];
        // Identidad si no hay ganancia o si la sección no cabe bajo Nyquist (p. ej. 6 kHz a 8 kHz de muestreo)
        if (Math.abs(db) < 1e-9 || EQ_HZ[s] >= 0.45 * sampleRate) {
            k[0] = 1; k[1] = 0; k[2] = 0; k[3] = 0; k[4] = 0;
            return;
        }
        double w0 = 2.0 * Math.PI * EQ_HZ[s] / sampleRate;
        double cos = Math.cos(w0), sin = Math.sin(w0);
        double A = Math.pow(10.0, db / 40.0);
        double b0, b1, b2, a0, a1, a2;
        if (s == 0 || s == SECTIONS - 1) {
            double alpha = sin / 2.0 * Math.sqrt(2.0); // pendiente de shelf S = 1
            double tsa = 2.0 * Math.sqrt(A) * alpha;
            if (s == 0) {   // shelf de graves
                b0 = A * ((A + 1) - (A - 1) * cos + tsa);
                b1 = 2 * A * ((A - 1) - (A + 1) * cos);
                b2 = A * ((A + 1) - (A - 1) * cos - tsa);
                a0 = (A + 1) + (A - 1) * cos + tsa;
                a1 = -2 * ((A - 1) + (A + 1) * cos);
                a2 = (A + 1) + (A - 1) * cos - tsa;
            } else {        // shelf de agudos
                b0 = A * ((A + 1) + (A - 1) * cos + tsa);
                b1 = -2 * A * ((A - 1) + (A + 1) * cos);
                b2 = A * ((A + 1) + (A - 1) * cos - tsa);
                a0 = (A + 1) - (A - 1) * cos + tsa;
                a1 = 2 * ((A - 1) - (A + 1) * cos);
                a2 = (A + 1) - (A - 1) * cos - tsa;
            }
        } else {            // campana
            double alpha = sin / (2.0 * EQ_Q[s]);
            b0 = 1 + alpha * A;
            b1 = -2 * cos;
            b2 = 1 - alpha * A;
            a0 = 1 + alpha / A;
            a1 = -2 * cos;
            a2 = 1 - alpha / A;
        }
        k[0] = b0 / a0; k[1] = b1 / a0; k[2] = b2 / a0; k[3] = a1 / a0; k[4] = a2 / a0;
    }

    /** Respuesta en frecuencia teórica del EQ para un modo (para las pruebas). */
    public static double eqResponseDb(int mode, double hz, int sampleRate) {
        KebraoDsp d = new KebraoDsp(sampleRate, 1);
        d.setTarget(0, mode, true);
        for (int s = 0; s < SECTIONS; s++) d.designSection(s, d.eqDb[s]);
        double w = 2.0 * Math.PI * hz / sampleRate;
        double re1 = Math.cos(-w), im1 = Math.sin(-w), re2 = Math.cos(-2 * w), im2 = Math.sin(-2 * w);
        double totDb = 0;
        for (int s = 0; s < SECTIONS; s++) {
            double[] k = d.coef[s];
            double nr = k[0] + k[1] * re1 + k[2] * re2, ni = k[1] * im1 + k[2] * im2;
            double dr = 1 + k[3] * re1 + k[4] * re2, di = k[3] * im1 + k[4] * im2;
            totDb += 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
        }
        return totDb;
    }
}
