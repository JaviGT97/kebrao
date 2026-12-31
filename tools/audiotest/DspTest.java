import com.kebrao.radio.audio.KebraoDsp;
import java.util.Random;

/**
 * Pruebas medidas del motor de audio de KEBRAO. Sin frameworks: se compila y se ejecuta con
 *   javac -d out android/app/src/main/java/com/kebrao/radio/audio/KebraoDsp.java tools/audiotest/DspTest.java
 *   java -cp out DspTest
 * Sale con código 1 si alguna comprobación falla.
 */
public class DspTest {
    static final int SR = 48000;
    static final double CEIL = Math.pow(10, KebraoDsp.CEILING_DB / 20.0);
    static int fails = 0, checks = 0;

    static void check(String name, boolean ok, String detail) {
        checks++;
        if (!ok) fails++;
        System.out.printf("  [%s] %s  %s%n", ok ? "OK " : "FALLO", name, detail);
    }
    static double db(double lin) { return 20 * Math.log10(Math.max(lin, 1e-12)); }
    static double lin(double db) { return Math.pow(10, db / 20); }

    // ---------- Señales ----------
    static float[] sine(double hz, double ampDb, double secs, int ch) {
        int n = (int) (secs * SR);
        float[] b = new float[n * ch];
        double a = lin(ampDb);
        for (int i = 0; i < n; i++) {
            float v = (float) (a * Math.sin(2 * Math.PI * hz * i / SR));
            for (int c = 0; c < ch; c++) b[i * ch + c] = v;
        }
        return b;
    }

    /** Procesa todo y descuenta la latencia: devuelve la salida alineada con la entrada. */
    static float[] run(KebraoDsp d, float[] in, int ch) {
        int D = d.latencyFrames();
        int frames = in.length / ch;
        float[] padded = new float[(frames + D) * ch];
        System.arraycopy(in, 0, padded, 0, in.length);
        d.process(padded, frames + D);
        float[] out = new float[in.length];
        System.arraycopy(padded, D * ch, out, 0, in.length);
        return out;
    }

    static KebraoDsp dsp(double gainDb, int mode, int ch) {
        KebraoDsp d = new KebraoDsp(SR, ch);
        d.setTarget(gainDb, mode, true);
        return d;
    }

    /** Amplitud y residuo de un seno de frecuencia conocida (mínimos cuadrados) en [from, to). Canal 0. */
    static double[] fit(float[] x, int ch, double hz, int from, int to) {
        double sa = 0, sb = 0; int n = to - from;
        for (int i = from; i < to; i++) {
            double w = 2 * Math.PI * hz * i / SR;
            sa += x[i * ch] * Math.sin(w);
            sb += x[i * ch] * Math.cos(w);
        }
        double a = 2 * sa / n, b = 2 * sb / n;
        double amp = Math.hypot(a, b), res = 0;
        for (int i = from; i < to; i++) {
            double w = 2 * Math.PI * hz * i / SR;
            double e = x[i * ch] - (a * Math.sin(w) + b * Math.cos(w));
            res += e * e;
        }
        return new double[]{amp, Math.sqrt(res / n)};
    }

    static double peakAbs(float[] x) { double p = 0; for (float v : x) p = Math.max(p, Math.abs(v)); return p; }

    // ---------- Pruebas ----------
    static void testEq() {
        System.out.println("\n1) Ecualizador: respuesta medida vs diseño (señal a -30 dBFS, ganancia 0)");
        double[] freqs = {50, 100, 180, 300, 600, 1000, 2000, 4000, 6000, 10000, 15000};
        String[] names = {"Natural", "Nitidez", "Graves", "Voz"};
        double worst = 0;
        for (int mode = 0; mode < 4; mode++) {
            StringBuilder sb = new StringBuilder();
            for (double hz : freqs) {
                float[] in = sine(hz, -30, 1.0, 1);
                float[] out = run(dsp(0, mode, 1), in, 1);
                double[] f = fit(out, 1, hz, SR / 2, SR);
                double meas = db(f[0]) - (-30);
                double theo = KebraoDsp.eqResponseDb(mode, hz, SR);
                worst = Math.max(worst, Math.abs(meas - theo));
                sb.append(String.format("%6.0fHz:%+5.1f ", hz, meas));
            }
            System.out.println("  " + String.format("%-8s", names[mode]) + sb);
        }
        check("Respuesta medida = respuesta teórica", worst < 0.1, String.format("error máx %.3f dB", worst));
    }

    static void testGainAccuracy() {
        System.out.println("\n2) Exactitud de la ganancia (1 kHz a -40 dBFS, modo Natural)");
        double worst = 0;
        for (int g = 0; g <= 15; g += 3) {
            float[] out = run(dsp(g, 0, 2), sine(1000, -40, 1.0, 2), 2);
            double[] f = fit(out, 2, 1000, SR / 2, SR);
            double err = db(f[0]) - (-40 + g);
            worst = Math.max(worst, Math.abs(err));
            System.out.printf("  +%2d dB pedidos -> salida %.3f dBFS (error %+.4f dB)%n", g, db(f[0]), err);
        }
        check("Ganancia exacta (<0,05 dB)", worst < 0.05, String.format("error máx %.4f dB", worst));
    }

    static void testCompressorCurve() {
        System.out.println("\n3) Curva del compresor (1 kHz, modo Natural): entrada -> salida en dBFS");
        for (int g : new int[]{0, 9, 15}) {
            StringBuilder sb = new StringBuilder(String.format("  +%2d dB: ", g));
            double prevIn = Double.NaN, prevOut = Double.NaN, slopeHi = Double.NaN;
            for (int inDb = -40; inDb <= 0; inDb += 5) {
                float[] out = run(dsp(g, 0, 1), sine(1000, inDb, 1.5, 1), 1);
                double[] f = fit(out, 1, 1000, SR, SR + SR / 4);
                double o = db(f[0]);
                sb.append(String.format("%d→%.1f  ", inDb, o));
                if (inDb == -10) { prevIn = inDb; prevOut = o; }
                if (inDb == -5 && g == 15) slopeHi = (o - prevOut) / (inDb - prevIn);
            }
            System.out.println(sb);
            if (g == 15) {
                double expectSlope = 1.0 / 3.5;
                check("Pendiente por encima del umbral ≈ 1/3,5 a +15 dB",
                        Math.abs(slopeHi - expectSlope) < 0.12, String.format("pendiente %.3f (teórica %.3f)", slopeHi, expectSlope));
            }
        }
        // transparencia a 0 dB
        float[] in = sine(1000, -3, 1.0, 1);
        double[] f = fit(run(dsp(0, 0, 1), in, 1), 1, 1000, SR / 2, SR);
        check("A +0 dB no comprime (-3 dBFS sale a -3 dBFS)", Math.abs(db(f[0]) + 3) < 0.02, String.format("sale a %.3f dBFS", db(f[0])));
    }

    static float[] kickPattern(double secs, double amp) {
        int n = (int) (secs * SR);
        float[] b = new float[n];
        Random r = new Random(7);
        for (int i = 0; i < n; i++) {
            double t = (i % (SR / 2)) / (double) SR;                 // bombo cada 0,5 s
            double kick = amp * Math.sin(2 * Math.PI * (45 + 120 * Math.exp(-t * 30)) * t) * Math.exp(-t * 9);
            double hat = ((i % (SR / 4)) < 400) ? 0.4 * (r.nextDouble() * 2 - 1) : 0; // hi-hat
            b[i] = (float) (kick * 1.8 + hat);                       // sobrecargado a propósito
        }
        return b;
    }

    static void testCeiling() {
        System.out.printf("%n4) Techo del limitador (%.1f dBFS = %.5f). Peor caso de cada señal, 4 modos x 3 ganancias%n", KebraoDsp.CEILING_DB, CEIL);
        Random r = new Random(1);
        int n = SR * 2;
        float[][] sigs = new float[8][];
        String[] names = {"seno 1k a 0 dBFS", "cuadrada 100 Hz", "ruido gaussiano", "bombo+hat saturados", "ráfaga 3 ms tras silencio", "continua a 1,0 (DC)", "barrido 20 Hz-20 kHz", "mono 4 canales"};
        sigs[0] = sine(1000, 0, 2, 1);
        sigs[1] = new float[n]; for (int i = 0; i < n; i++) sigs[1][i] = ((i * 100L / SR) % 2 == 0) ? 1f : -1f;
        sigs[2] = new float[n]; for (int i = 0; i < n; i++) sigs[2][i] = (float) Math.max(-1, Math.min(1, r.nextGaussian() * 0.5));
        sigs[3] = kickPattern(2, 1.0);
        sigs[4] = new float[n]; for (int i = SR; i < SR + 144; i++) sigs[4][i] = (float) Math.sin(2 * Math.PI * 800 * i / SR);
        sigs[5] = new float[n]; for (int i = SR / 2; i < SR / 2 + 2400; i++) sigs[5][i] = 1f;
        sigs[6] = new float[n]; { double ph = 0; for (int i = 0; i < n; i++) { double f = 20 * Math.pow(1000, i / (double) n); ph += 2 * Math.PI * f / SR; sigs[6][i] = (float) Math.sin(ph); } }
        sigs[7] = null;
        double worstPeak = 0; long totalClamps = 0;
        for (int s = 0; s < 7; s++) {
            double sp = 0; long cl = 0; double maxGr = 0;
            for (int mode = 0; mode < 4; mode++) for (int g : new int[]{0, 9, 15}) {
                KebraoDsp d = dsp(g, mode, 1);
                float[] out = run(d, sigs[s], 1);
                sp = Math.max(sp, peakAbs(out)); cl += d.clampCount; maxGr = Math.max(maxGr, d.maxGainReductionLimiterDb);
            }
            worstPeak = Math.max(worstPeak, sp); totalClamps += cl;
            System.out.printf("  %-28s pico máx %.5f (%.2f dBFS)  limitador actuó hasta -%.1f dB  recortes de seguridad: %d%n", names[s], sp, db(sp), maxGr, cl);
        }
        // 4 canales
        { float[] four = new float[SR * 4]; Random q = new Random(3); for (int i = 0; i < four.length; i++) four[i] = (float) Math.max(-1, Math.min(1, q.nextGaussian() * 0.6));
          KebraoDsp d = dsp(15, 2, 4); float[] out = run(d, four, 4);
          worstPeak = Math.max(worstPeak, peakAbs(out)); totalClamps += d.clampCount;
          System.out.printf("  %-28s pico máx %.5f (%.2f dBFS)  recortes de seguridad: %d%n", names[7], peakAbs(out), db(peakAbs(out)), d.clampCount); }
        check("Ninguna muestra supera el techo", worstPeak <= CEIL + 1e-6, String.format("pico global %.6f (techo %.6f)", worstPeak, CEIL));
        check("La red de seguridad nunca tuvo que recortar (garantía matemática)", totalClamps == 0, "recortes: " + totalClamps);
        int to16 = (int) Math.round(worstPeak * 32768);
        check("Tras pasar a 16 bits no hay saturación", to16 <= 32767, "máximo entero " + to16 + " de 32767");
    }

    static void testTimeResponse() {
        System.out.println("\n5) Respuesta temporal");
        // Ataque: silencio y de golpe seno a plena escala con +15 dB
        float[] in = new float[SR];
        for (int i = SR / 4; i < SR; i++) in[i] = (float) Math.sin(2 * Math.PI * 1000 * i / SR);
        KebraoDsp d = dsp(15, 0, 1);
        float[] out = run(d, in, 1);
        double first5ms = 0; for (int i = SR / 4; i < SR / 4 + 240; i++) first5ms = Math.max(first5ms, Math.abs(out[i]));
        double steady = 0; for (int i = SR - 4800; i < SR; i++) steady = Math.max(steady, Math.abs(out[i]));
        System.out.printf("  Entrada plena escala con +15 dB: pico en los primeros 5 ms %.2f dBFS, pico estable %.2f dBFS%n", db(first5ms), db(steady));
        check("Sin sobrepico en el ataque", first5ms <= CEIL + 1e-6, String.format("%.2f dBFS", db(first5ms)));

        // Relajación: 1 s fuerte, luego -30 dBFS. Mide cuánto tarda en recuperar el nivel del tono bajo
        float[] loud = sine(1000, 0, 1.0, 1), quiet = sine(1000, -30, 1.5, 1);
        float[] mix = new float[loud.length + quiet.length];
        System.arraycopy(loud, 0, mix, 0, loud.length); System.arraycopy(quiet, 0, mix, loud.length, quiet.length);
        float[] o2 = run(dsp(12, 0, 1), mix, 1);
        double target = -30 + 12, t63 = -1;
        double start = 0;
        for (int k = 0; k < 90; k++) {
            int a = loud.length + k * 480, b = a + 480;
            double[] f = fit(o2, 1, 1000, a, b);
            double lvl = db(f[0]);
            if (k == 0) start = lvl;
            if (t63 < 0 && lvl > target - (target - start) * 0.37 && lvl > start) t63 = (k + 0.5) * 10;
            if (k % 15 == 0) System.out.printf("  t=%4d ms tras el golpe fuerte: %.1f dBFS (objetivo %.1f)%n", k * 10, lvl, target);
        }
        double[] fe = fit(o2, 1, 1000, o2.length - 4800, o2.length);
        check("Recupera el nivel tras el pasaje fuerte (<0,5 dB)", Math.abs(db(fe[0]) - target) < 0.5, String.format("final %.2f dBFS, objetivo %.1f", db(fe[0]), target));
    }

    static void testDistortion() {
        System.out.println("\n6) Distorsión + ruido (THD+N, relativo al tono)");
        double[][] cases = {{0, 1000, -20}, {0, 60, -20}, {7, 60, -8}, {9, 60, -8}, {9, 1000, -20}, {15, 1000, -20}, {15, 60, -15}, {15, 100, -10}};
        double thd0 = 0, thdGrave = 0;
        for (double[] c : cases) {
            float[] out = run(dsp(c[0], 0, 1), sine(c[1], c[2], 2.0, 1), 1);
            double[] f = fit(out, 1, c[1], SR, SR + SR);
            double thd = db(f[1] / f[0]);
            if (c[0] == 0 && c[1] == 1000) thd0 = thd;
            if (c[0] == 9 && c[1] == 60) thdGrave = thd;
            System.out.printf("  +%2.0f dB, %4.0f Hz a %.0f dBFS: THD+N = %.1f dB%n", c[0], c[1], c[2], thd);
        }
        check("Camino transparente (+0 dB) < -110 dB en coma flotante", thd0 < -110, String.format("%.1f dB", thd0));
        check("Grave sostenido sin rizo excesivo (+9 dB, 60 Hz) < -68 dB", thdGrave < -68, String.format("%.1f dB", thdGrave));
        // camino real con 16 bits entrada/salida
        float[] in = sine(1000, -20, 2.0, 1);
        for (int i = 0; i < in.length; i++) in[i] = Math.round(in[i] * 32768f) / 32768f;
        float[] out = run(dsp(0, 0, 1), in, 1);
        for (int i = 0; i < out.length; i++) out[i] = Math.round(out[i] * 32768f) / 32768f;
        double[] f = fit(out, 1, 1000, SR, SR + SR);
        System.out.printf("  Camino real 16 bits (+0 dB, -20 dBFS): THD+N = %.1f dB (límite teórico de 16 bits ≈ -78 dB)%n", db(f[1] / f[0]));
    }

    static void testInvarianceAndLatency() {
        System.out.println("\n7) Invariancia al tamaño de bloque, latencia y fin de señal");
        Random r = new Random(11);
        int n = SR * 3;
        float[] in = new float[n * 2];
        for (int i = 0; i < in.length; i++) in[i] = (float) (0.9 * Math.sin(i * 0.0113) + 0.3 * r.nextGaussian());
        KebraoDsp a = dsp(11, 1, 2), b = dsp(11, 1, 2);
        float[] ref = in.clone(); a.process(ref, n);
        float[] chunked = in.clone();
        int pos = 0;
        while (pos < n) { int len = Math.min(n - pos, 1 + r.nextInt(3000)); float[] part = new float[len * 2]; System.arraycopy(chunked, pos * 2, part, 0, len * 2); b.process(part, len); System.arraycopy(part, 0, chunked, pos * 2, len * 2); pos += len; }
        boolean same = java.util.Arrays.equals(ref, chunked);
        check("Troceando en bloques aleatorios la salida es idéntica bit a bit", same, "3 s estéreo, bloques de 1 a 3000 tramas");

        // Cambios de parámetros a mitad de señal también deben ser idénticos
        KebraoDsp c1 = dsp(0, 0, 1), c2 = dsp(0, 0, 1);
        float[] x = sine(500, -10, 2, 1), y1 = x.clone(), y2 = x.clone();
        c1.process(y1, 24000); c1.setTarget(13, 2, false); { float[] t = new float[x.length - 24000]; System.arraycopy(y1, 24000, t, 0, t.length); System.arraycopy(x, 24000, t, 0, t.length); c1.process(t, t.length); System.arraycopy(t, 0, y1, 24000, t.length); }
        c2.process(y2, 24000); c2.setTarget(13, 2, false);
        for (int pp = 24000; pp < x.length; ) { int len = Math.min(x.length - pp, 777); float[] t = new float[len]; System.arraycopy(x, pp, t, 0, len); c2.process(t, len); System.arraycopy(t, 0, y2, pp, len); pp += len; }
        check("Con cambio de modo y ganancia a mitad, también idéntica", java.util.Arrays.equals(y1, y2), "");

        // Latencia exacta
        KebraoDsp d = dsp(0, 0, 1);
        float[] imp = new float[SR / 2]; imp[1000] = 0.5f;
        d.process(imp, imp.length);
        int at = -1; for (int i = 0; i < imp.length; i++) if (Math.abs(imp[i]) > 0.25f) { at = i; break; }
        check("Latencia = anticipación (" + d.latencyFrames() + " tramas = " + (1000.0 * d.latencyFrames() / SR) + " ms)", at == 1000 + d.latencyFrames(), "impulso salió en " + at);

        // Fin de señal: lo que entra sale entero
        KebraoDsp e = dsp(6, 3, 1);
        float[] tone = sine(440, -6, 0.2, 1);
        float[] all = new float[tone.length + e.latencyFrames()];
        System.arraycopy(tone, 0, all, 0, tone.length);
        e.process(all, all.length);
        double tailEnergy = 0; for (int i = tone.length; i < all.length; i++) tailEnergy += all[i] * all[i];
        check("Al terminar, el limitador suelta las últimas muestras (cola con señal)", tailEnergy > 1e-6, String.format("energía de cola %.4f", tailEnergy));
    }

    static void testIdentityAndRobustness() {
        System.out.println("\n8) Identidad, canales y robustez");
        float[] in = sine(1234, -12, 1.0, 2);
        for (int i = 0; i < in.length; i++) in[i] = Math.round(in[i] * 32768f) / 32768f;
        float[] out = run(dsp(0, 0, 2), in, 2);
        int diff = 0;
        for (int i = 0; i < in.length; i++) if (Math.round(out[i] * 32768f) != Math.round(in[i] * 32768f)) diff++;
        check("Natural a +0 dB devuelve las mismas muestras de 16 bits", diff == 0, "muestras distintas: " + diff);

        // estéreo enlazado: un canal fuerte no debe cambiar el balance
        float[] st = new float[SR * 2];
        for (int i = 0; i < SR; i++) { st[2 * i] = (float) (0.9 * Math.sin(2 * Math.PI * 300 * i / SR)); st[2 * i + 1] = (float) (0.1 * Math.sin(2 * Math.PI * 300 * i / SR)); }
        float[] so = run(dsp(15, 0, 2), st, 2);
        double l = fit(so, 2, 300, SR / 2, SR)[0];
        float[] r = new float[SR]; for (int i = 0; i < SR; i++) r[i] = so[2 * i + 1];
        double rr = fit(r, 1, 300, SR / 2, SR)[0];
        double inBal = db(0.9 / 0.1), outBal = db(l / rr);
        check("Balance estéreo conservado (compresión enlazada)", Math.abs(inBal - outBal) < 0.1, String.format("entrada %.2f dB, salida %.2f dB", inBal, outBal));

        // entradas absurdas
        float[] bad = new float[4800];
        for (int i = 0; i < bad.length; i++) bad[i] = (i % 97 == 0) ? Float.NaN : (i % 89 == 0 ? Float.POSITIVE_INFINITY : (i % 53 == 0 ? 1e9f : 0.2f));
        KebraoDsp d = dsp(15, 2, 1); d.process(bad, bad.length);
        boolean fin = true; for (float v : bad) if (Float.isNaN(v) || Float.isInfinite(v) || Math.abs(v) > CEIL + 1e-6) fin = false;
        check("NaN, infinitos y valores enormes salen acotados", fin, "");

        // todas las frecuencias de muestreo habituales
        boolean ok = true;
        for (int sr : new int[]{8000, 22050, 32000, 44100, 48000, 96000}) {
            KebraoDsp k = new KebraoDsp(sr, 2); k.setTarget(15, 1, true);
            float[] x = new float[sr * 2]; Random q = new Random(sr);
            for (int i = 0; i < x.length; i++) x[i] = (float) Math.max(-1, Math.min(1, q.nextGaussian() * 0.7));
            k.process(x, sr); if (peakAbs(x) > CEIL + 1e-6 || k.clampCount != 0) ok = false;
        }
        check("Techo respetado a 8, 22,05, 32, 44,1, 48 y 96 kHz", ok, "");
    }

    static void testSpeed() {
        System.out.println("\n9) Velocidad");
        KebraoDsp d = dsp(12, 1, 2);
        float[] buf = new float[SR * 2 * 10]; Random r = new Random(5);
        for (int i = 0; i < buf.length; i++) buf[i] = (float) (r.nextGaussian() * 0.4);
        d.process(buf.clone(), SR); // calentar JIT
        long t0 = System.nanoTime();
        d.process(buf, SR * 10);
        double ms = (System.nanoTime() - t0) / 1e6;
        double cpuPct = ms / 10000.0 * 100;
        System.out.printf("  10 s de audio estéreo 48 kHz procesados en %.0f ms  (%.0fx tiempo real, %.2f %% de un núcleo en este PC)%n", ms, 10000.0 / ms, cpuPct);
        check("Muy por debajo del tiempo real (>50x)", 10000.0 / ms > 50, String.format("%.0fx", 10000.0 / ms));
    }

    public static void main(String[] a) {
        testEq(); testGainAccuracy(); testCompressorCurve(); testCeiling(); testTimeResponse();
        testDistortion(); testInvarianceAndLatency(); testIdentityAndRobustness(); testSpeed();
        System.out.printf("%n%d comprobaciones, %d fallos%n", checks, fails);
        System.exit(fails == 0 ? 0 : 1);
    }
}
