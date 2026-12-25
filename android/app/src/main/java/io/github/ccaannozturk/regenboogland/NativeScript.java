package io.github.ccaannozturk.regenboogland;

import org.json.JSONObject;

/** Builds the script that delivers an event to the page. */
public final class NativeScript {
    private NativeScript() {}

    public static String dispatch(JSONObject detail) {
        String json = detail.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
        return "window.dispatchEvent(new CustomEvent('native',{detail:" + json + "}));";
    }
}
