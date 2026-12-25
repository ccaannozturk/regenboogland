package io.github.ccaannozturk.regenboogland;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import org.json.JSONException;
import org.json.JSONObject;

import io.github.ccaannozturk.regenboogland.update.UpdateManager;

/**
 * window.RegenboogNative. Every method returns a JSON string; results of slow work arrive later as
 * 'native' events (see docs/ARCHITECTURE.md). Methods run on a WebView background thread.
 */
final class NativeBridge {
    private final MainActivity activity;
    private final SpeechEngine speech;
    private final FileTransfer files;
    private final UpdateManager updates;

    NativeBridge(MainActivity activity, SpeechEngine speech, FileTransfer files, UpdateManager updates) {
        this.activity = activity;
        this.speech = speech;
        this.files = files;
        this.updates = updates;
    }

    @JavascriptInterface
    public String appInfo() {
        JSONObject o = new JSONObject();
        try {
            o.put("native", true);
            o.put("packageName", BuildConfig.APPLICATION_ID);
            o.put("versionName", BuildConfig.VERSION_NAME);
            o.put("versionCode", BuildConfig.VERSION_CODE);
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("model", Build.MODEL);
            o.put("webview", activity.webViewVersion());
            o.put("ttsReady", speech.isReady());
            o.put("ttsAvailable", speech.isAvailable());
            o.put("ttsOffline", speech.isOffline());
            o.put("micGranted", activity.hasMicPermission());
            o.put("canInstall", updates.canInstall());
            o.put("debug", DebugConfig.enabled());
        } catch (JSONException ignored) {
            // constants
        }
        return o.toString();
    }

    @JavascriptInterface
    public String speak(String text) {
        return speech.speak(text);
    }

    @JavascriptInterface
    public String stopSpeak() {
        speech.stop();
        return "{\"ok\":true}";
    }

    @JavascriptInterface
    public String checkUpdate() {
        return updates.checkUpdate();
    }

    @JavascriptInterface
    public String downloadUpdate() {
        return updates.downloadUpdate();
    }

    @JavascriptInterface
    public String installUpdate() {
        return updates.installUpdate();
    }

    @JavascriptInterface
    public String requestMic() {
        activity.requestMic();
        return "{\"ok\":true}";
    }

    @JavascriptInterface
    public String saveFile(String name, String base64) {
        return files.saveFile(name, base64);
    }

    @JavascriptInterface
    public String openFile() {
        return files.openFile();
    }

    @JavascriptInterface
    public String keepAwake(boolean on) {
        activity.runOnUiThread(() -> {
            if (on) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        return "{\"ok\":true}";
    }

    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public String haptic(int ms) {
        try {
            Vibrator v = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return "{\"ok\":false}";
            long d = Math.max(1, Math.min(ms, 500));
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(d);
            }
            return "{\"ok\":true}";
        } catch (RuntimeException e) {
            return "{\"ok\":false}";
        }
    }

    static boolean micGranted(Context c) {
        return Build.VERSION.SDK_INT < 23
                || c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }
}
