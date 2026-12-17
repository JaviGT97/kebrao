package com.kebrao.radio.audio;

import androidx.media3.common.C;
import androidx.media3.common.audio.BaseAudioProcessor;
import androidx.media3.common.util.UnstableApi;
import java.nio.ByteBuffer;

/**
 * Pone {@link KebraoDsp} dentro de la cadena de audio de Media3 (ExoPlayer).
 *
 * El procesado ocurre en la app, antes de entregar el audio al sistema, así que suena igual
 * en cualquier móvil y no depende de los efectos (ecualizador, refuerzo...) del fabricante.
 *
 * Trabaja con PCM de 16 bits, que es lo que entrega ExoPlayer cuando la salida en coma
 * flotante está desactivada (su cadena interna —Sonic, saltar silencios— también exige 16 bits).
 * Con cualquier otro formato se desactiva y el audio pasa sin tocar.
 *
 * {@link #setTarget} se puede llamar desde cualquier hilo.
 */
@UnstableApi
public final class KebraoAudioProcessor extends BaseAudioProcessor {

    private volatile int gainDb = 0;
    private volatile int mode = KebraoDsp.MODE_NATURAL;

    private KebraoDsp dsp;
    private float[] scratch = new float[0];

    /** Ganancia en dB (0..15) y modo de sonido ({@link KebraoDsp#MODE_NATURAL}...). */
    public void setTarget(int gainDb, int mode) {
        this.gainDb = gainDb;
        this.mode = mode;
    }

    @Override
    protected AudioFormat onConfigure(AudioFormat input) {
        if (input.encoding != C.ENCODING_PCM_16BIT
                || input.channelCount < 1 || input.channelCount > 8
                || input.sampleRate < 8000 || input.sampleRate > 192000) {
            return AudioFormat.NOT_SET;   // inactivo: ExoPlayer lo salta y el audio pasa tal cual
        }
        return input;
    }

    @Override
    protected void onFlush() {
        if (inputAudioFormat.encoding == C.ENCODING_PCM_16BIT && isActive()) {
            dsp = new KebraoDsp(inputAudioFormat.sampleRate, inputAudioFormat.channelCount);
            dsp.setTarget(gainDb, mode, true);
        } else {
            dsp = null;
        }
    }

    @Override
    protected void onReset() {
        dsp = null;
        scratch = new float[0];
    }

    @Override
    public void queueInput(ByteBuffer input) {
        final int pos = input.position();
        final int limit = input.limit();
        final KebraoDsp d = dsp;
        final int channels = inputAudioFormat.channelCount;
        final int frameBytes = 2 * channels;
        final int frames = (limit - pos) / frameBytes;
        if (d == null || frames == 0) {
            input.position(limit);
            return;
        }

        d.setTarget(gainDb, mode, false);

        final int samples = frames * channels;
        if (scratch.length < samples) scratch = new float[samples];
        final float[] s = scratch;
        for (int i = 0; i < samples; i++) {
            s[i] = input.getShort(pos + 2 * i) * (1f / 32768f);
        }
        d.process(s, frames);

        final ByteBuffer out = replaceOutputBuffer(frames * frameBytes);
        writeShorts(out, s, samples);
        out.flip();
        input.position(limit);
    }

    @Override
    protected void onQueueEndOfStream() {
        // Suelta las últimas muestras que el limitador tiene retenidas (5 ms).
        final KebraoDsp d = dsp;
        if (d == null || hasPendingOutput()) return;
        final int channels = inputAudioFormat.channelCount;
        final int frames = d.latencyFrames();
        final int samples = frames * channels;
        if (scratch.length < samples) scratch = new float[samples];
        java.util.Arrays.fill(scratch, 0, samples, 0f);
        d.process(scratch, frames);
        final ByteBuffer out = replaceOutputBuffer(samples * 2);
        writeShorts(out, scratch, samples);
        out.flip();
    }

    private static void writeShorts(ByteBuffer out, float[] s, int samples) {
        for (int i = 0; i < samples; i++) {
            int q = Math.round(s[i] * 32768f);
            if (q > 32767) q = 32767;
            else if (q < -32768) q = -32768;
            out.putShort((short) q);
        }
    }
}
