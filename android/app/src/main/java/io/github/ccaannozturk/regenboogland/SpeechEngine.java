package io.github.ccaannozturk.regenboogland;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Dutch system speech. Prefers an installed (offline) Dutch voice and never picks a voice that needs
 * the network. When there is no usable voice, speak() reports available=false and does nothing.
 */
final class SpeechEngine implements TextToSpeech.OnInitListener {
    private static final int MAX_CHARS = 400;

    private final EventSink sink;
    private final AtomicInteger ids = new AtomicInteger();
    private TextToSpeech tts;
    private volatile boolean ready;
    private volatile boolean available;
    private volatile boolean offline;
    private String pendingText;
    private String pendingId;

    SpeechEngine(Context ctx, EventSink sink) {
        this.sink = sink;
        try {
            tts = new TextToSpeech(ctx.getApplicationContext(), this);
        } catch (RuntimeException e) {
            tts = null;
            ready = true;
        }
    }

    boolean isReady() {
        return ready;
    }

    boolean isAvailable() {
        return available;
    }

    boolean isOffline() {
        return offline;
    }

    @Override
    public void onInit(int status) {
        String queuedText;
        String queuedId;
        synchronized (this) {
            try {
                if (status == TextToSpeech.SUCCESS && tts != null) {
                    chooseVoice();
                    tts.setSpeechRate(0.9f);
                    tts.setPitch(1.05f);
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override public void onStart(String utteranceId) { event("start", utteranceId); }
                        @Override public void onDone(String utteranceId) { event("done", utteranceId); }
                        @Override @SuppressWarnings("deprecation")
                        public void onError(String utteranceId) { event("error", utteranceId); }
                        @Override public void onError(String utteranceId, int errorCode) { event("error", utteranceId); }
                        @Override public void onStop(String utteranceId, boolean interrupted) { event("done", utteranceId); }
                    });
                }
            } catch (RuntimeException e) {
                available = false;
            }
            ready = true;
            queuedText = pendingText;
            queuedId = pendingId;
            pendingText = null;
            pendingId = null;
        }
        if (queuedText != null) {
            if (available) doSpeak(queuedText, queuedId);
            else event("error", queuedId);
        }
    }

    private void chooseVoice() {
        Locale nl = new Locale("nl", "NL");
        Voice best = null;
        int bestScore = Integer.MIN_VALUE;
        try {
            Set<Voice> voices = tts.getVoices();
            if (voices != null) {
                for (Voice v : voices) {
                    Locale l = v.getLocale();
                    if (l == null || !"nl".equals(l.getLanguage())) continue;
                    if (v.isNetworkConnectionRequired()) continue;
                    if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    int score = v.getQuality() * 10 - v.getLatency() + ("NL".equals(l.getCountry()) ? 5 : 0);
                    if (score > bestScore) {
                        bestScore = score;
                        best = v;
                    }
                }
            }
        } catch (RuntimeException ignored) {
            // Some engines throw from getVoices(); fall through to the language check.
        }
        if (best != null && tts.setVoice(best) == TextToSpeech.SUCCESS) {
            available = true;
            offline = true;
            return;
        }
        int r = tts.isLanguageAvailable(nl);
        if (r >= TextToSpeech.LANG_AVAILABLE && tts.setLanguage(nl) >= TextToSpeech.LANG_AVAILABLE) {
            available = true;
            offline = false; // cannot tell whether the engine's default Dutch voice needs the network
        } else {
            available = false;
        }
    }

    /** @return JSON string for the bridge */
    String speak(String text) {
        String t = text == null ? "" : text.trim();
        if (t.length() > MAX_CHARS) t = t.substring(0, MAX_CHARS);
        String id = "u" + ids.incrementAndGet();
        JSONObject o = new JSONObject();
        synchronized (this) {
            if (t.isEmpty()) return json(false, id, "empty");
            if (tts == null) return json(false, id, "no-engine");
            if (!ready) {
                pendingText = t;
                pendingId = id;
                return json(true, id, null);
            }
        }
        if (!available) return json(false, id, "no-dutch-voice");
        doSpeak(t, id);
        return json(true, id, null);
    }

    private void doSpeak(String text, String id) {
        try {
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
        } catch (RuntimeException e) {
            event("error", id);
        }
    }

    void stop() {
        synchronized (this) {
            pendingText = null;
            pendingId = null;
        }
        try {
            if (tts != null && ready) tts.stop();
        } catch (RuntimeException ignored) {
            // engine died
        }
    }

    void shutdown() {
        try {
            if (tts != null) {
                tts.stop();
                tts.shutdown();
            }
        } catch (RuntimeException ignored) {
            // ignore
        }
    }

    private void event(String state, String id) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", "speak");
            o.put("state", state);
            o.put("id", id);
        } catch (JSONException ignored) {
            // constants
        }
        sink.emit(o);
    }

    private String json(boolean ok, String id, String reason) {
        JSONObject o = new JSONObject();
        try {
            o.put("ok", ok);
            o.put("id", id);
            o.put("available", available || !ready);
            if (reason != null) o.put("reason", reason);
        } catch (JSONException ignored) {
            // constants
        }
        return o.toString();
    }
}
