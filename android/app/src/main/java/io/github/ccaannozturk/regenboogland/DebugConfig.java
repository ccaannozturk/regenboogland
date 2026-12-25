package io.github.ccaannozturk.regenboogland;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/**
 * Test hooks. Everything here is switched off by BuildConfig.ALLOW_OVERRIDES, which is false in
 * release builds: the update URL then always is the GitHub one.
 */
final class DebugConfig {
    static final String EXTRA_UPDATE_URL = "update_url";
    static final String EXTRA_AUTO_UPDATE = "auto_update";
    private static final String PREFS = "debug_overrides";

    private DebugConfig() {}

    static boolean enabled() {
        return BuildConfig.ALLOW_OVERRIDES;
    }

    /** Remember overrides sent with the launch intent (adb shell am start --es update_url ...). */
    static void apply(Context ctx, Intent intent) {
        if (!enabled() || intent == null) return;
        SharedPreferences.Editor e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        if (intent.hasExtra(EXTRA_UPDATE_URL)) e.putString(EXTRA_UPDATE_URL, intent.getStringExtra(EXTRA_UPDATE_URL));
        e.apply();
    }

    static String updateUrl(Context ctx) {
        if (enabled()) {
            String v = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(EXTRA_UPDATE_URL, null);
            if (v != null && !v.isEmpty()) return v;
        }
        return BuildConfig.UPDATE_URL;
    }

    static boolean autoUpdate(Intent intent) {
        return enabled() && intent != null && intent.getBooleanExtra(EXTRA_AUTO_UPDATE, false);
    }
}
