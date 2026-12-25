package io.github.ccaannozturk.regenboogland;

import org.json.JSONObject;

/** Receives events that end up in the page as window 'native' CustomEvents. Thread-safe implementations only. */
public interface EventSink {
    void emit(JSONObject detail);
}
