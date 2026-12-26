package io.github.ccaannozturk.regenboogland;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.RequiresApi;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayDeque;

import io.github.ccaannozturk.regenboogland.update.UpdateManager;

/**
 * One full-screen WebView that shows the bundled web app from https://appassets.androidplatform.net/.
 * No other origin is ever loaded and no navigation is allowed.
 */
public class MainActivity extends Activity implements EventSink {
    static final String HOST = "appassets.androidplatform.net";
    static final String START_URL = "https://" + HOST + "/index.html";
    private static final String TAG = "Regenboogland";
    private static final int BG = 0xFFBFE6FF;
    private static final int REQ_MIC = 4001;
    private static final int REQ_CHOOSER = 4002;

    private FrameLayout root;
    private WebView web;
    private WebViewAssetLoader loader;
    private SpeechEngine speech;
    private FileTransfer files;
    private UpdateManager updates;
    private NativeBridge bridge;
    private volatile boolean pageLoaded;
    private boolean parentScreenShown;
    private String webViewVersion = "?";
    private ValueCallback<Uri[]> chooserCallback;
    private PermissionRequest pendingWebPermission;
    private final ArrayDeque<Long> crashTimes = new ArrayDeque<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // DevTools: debug builds and the QA build (never published), so CI can drive the real page over CDP.
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG || DebugConfig.enabled());
        DebugConfig.apply(this, getIntent());

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            // Bars are hidden in immersive mode, so this is mostly the camera cutout; when the user
            // swipes a bar in, or the keyboard opens, the page moves out of the way.
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }

        loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", new AssetPathHandler(getAssets()))
                .build();
        speech = new SpeechEngine(this, this);
        files = new FileTransfer(this, this);
        updates = new UpdateManager(this, this, DebugConfig.updateUrl(this), DebugConfig.enabled());
        updates.setActivityStarter(this::startActivitySafely);
        updates.cleanup();
        bridge = new NativeBridge(this, speech, files, updates);

        startWeb();
    }

    // ---- WebView lifecycle ----

    private void startWeb() {
        if (web != null) return;
        WebView w;
        try {
            w = createWebView();
        } catch (RuntimeException e) {
            // "No WebView installed" and similar.
            Log.w(TAG, "WebView unavailable", e);
            showWebViewScreen(null);
            return;
        }
        String ua = w.getSettings().getUserAgentString();
        int major = WebViewVersion.majorFromUserAgent(ua);
        webViewVersion = major > 0 ? String.valueOf(major) : "?";
        if (major > 0 && major < WebViewVersion.MIN_MAJOR) {
            w.destroy();
            showWebViewScreen(String.valueOf(major));
            return;
        }
        parentScreenShown = false;
        root.removeAllViews();
        web = w;
        root.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        pageLoaded = false;
        w.loadUrl(startUrl(getIntent()));
    }

    private static String startUrl(Intent intent) {
        return START_URL + (DebugConfig.autoUpdate(intent) ? "?autoupdate=1" : "");
    }

    @SuppressWarnings({"SetJavaScriptEnabled", "deprecation"})
    private WebView createWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(BG);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setGeolocationEnabled(false);
        s.setSaveFormData(false);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(s, false);
        }
        w.setLongClickable(false);
        w.setOnLongClickListener(v -> true);
        w.setHapticFeedbackEnabled(false);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        w.setWebViewClient(new Client());
        w.setWebChromeClient(new Chrome());
        w.addJavascriptInterface(bridge, "RegenboogNative");
        return w;
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme();
            if ("data".equals(scheme) || "blob".equals(scheme) || "about".equals(scheme)) return null;
            if ("https".equals(scheme) && HOST.equalsIgnoreCase(u.getHost())) {
                WebResourceResponse r = loader.shouldInterceptRequest(u);
                return r != null ? r : AssetPathHandler.notFound();
            }
            if (DebugConfig.enabled()) Log.i(TAG, "blocked request " + u.getScheme() + "://" + u.getHost());
            return AssetPathHandler.blocked();
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // QA/debug builds only: the test driver loads ?game=... pages of the same origin. Other origins stay blocked.
            if (DebugConfig.enabled()) {
                Uri u = request.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equalsIgnoreCase(u.getHost())) return false;
            }
            return true; // no link, redirect or script may navigate away
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (view == web) pageLoaded = true;
        }

        @Override
        @RequiresApi(Build.VERSION_CODES.O)
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w(TAG, "WebView render process gone, crash=" + detail.didCrash());
            root.post(MainActivity.this::recreateWebView);
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (chooserCallback != null) chooserCallback.onReceiveValue(null);
            chooserCallback = callback;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            try {
                startActivityForResult(i, REQ_CHOOSER);
            } catch (RuntimeException e) {
                chooserCallback = null;
                callback.onReceiveValue(null);
            }
            return true;
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> handleWebPermission(request));
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (pendingWebPermission == request) pendingWebPermission = null;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            if (DebugConfig.enabled()) {
                Log.i("RegenboogWeb", m.message());
                return true;
            }
            return false;
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
            return false;
        }
    }

    private void recreateWebView() {
        long now = System.currentTimeMillis();
        crashTimes.addLast(now);
        while (!crashTimes.isEmpty() && now - crashTimes.peekFirst() > 30_000) crashTimes.removeFirst();
        WebView old = web;
        web = null;
        pageLoaded = false;
        if (old != null) {
            root.removeView(old);
            old.destroy();
        }
        if (crashTimes.size() >= 3) {
            showParentScreen("De pagina blijft stoppen",
                    "Regenboogland kan de pagina niet laden. Dit scherm is voor een ouder of verzorger. "
                            + "Start de tablet opnieuw op en probeer het nog eens. Blijft het stoppen, werk dan 'Android System WebView' bij in de Play Store.",
                    "Opnieuw proberen", () -> {
                        crashTimes.clear();
                        startWeb();
                    }, "Open Play Store", this::openWebViewInStore);
            return;
        }
        startWeb();
    }

    String webViewVersion() {
        return webViewVersion;
    }

    WebView webView() {
        return web;
    }

    boolean isPageLoaded() {
        return pageLoaded;
    }

    // ---- Events to the page ----

    @Override
    public void emit(JSONObject detail) {
        runOnUiThread(() -> {
            WebView w = web;
            if (w != null) w.evaluateJavascript(NativeScript.dispatch(detail), null);
        });
    }

    private void emitType(String type) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", type);
        } catch (JSONException ignored) {
            // constant
        }
        emit(o);
    }

    // ---- Back, pause, resume ----

    private void handleBack() {
        if (web == null || !pageLoaded) {
            finish();
            return;
        }
        emitType("back");
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack(); // Android 12 and older; 13+ uses the callback registered in onCreate
    }

    @Override
    protected void onPause() {
        speech.stop();
        emitType("pause");
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemBars();
        if (parentScreenShown) {
            startWeb(); // the parent may have updated WebView meanwhile
        }
        if (web != null) {
            web.onResume();
            emitType("resume");
        }
        updates.onResume();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        DebugConfig.apply(this, intent);
        if (DebugConfig.autoUpdate(intent) && web != null) web.loadUrl(startUrl(intent));
    }

    @Override
    protected void onDestroy() {
        updates.setActivityStarter(null);
        updates.shutdown();
        speech.shutdown();
        files.shutdown();
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ---- System bars: immersive sticky ----

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    // ---- Microphone and web permissions ----

    boolean hasMicPermission() {
        return NativeBridge.micGranted(this);
    }

    void requestMic() {
        runOnUiThread(() -> {
            if (hasMicPermission()) {
                emitMic(true);
            } else if (Build.VERSION.SDK_INT >= 23) {
                requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            }
        });
    }

    private void emitMic(boolean granted) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", "mic");
            o.put("granted", granted);
        } catch (JSONException ignored) {
            // constants
        }
        emit(o);
    }

    private void handleWebPermission(PermissionRequest request) {
        Uri origin = request.getOrigin();
        boolean ours = origin != null && "https".equals(origin.getScheme()) && HOST.equalsIgnoreCase(origin.getHost());
        String[] wanted = request.getResources();
        boolean onlyAudio = wanted.length > 0;
        for (String r : wanted) {
            if (!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) onlyAudio = false;
        }
        if (!ours || !onlyAudio) {
            request.deny();
            return;
        }
        if (hasMicPermission()) {
            request.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else {
            pendingWebPermission = request;
            requestMic();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_MIC) return;
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        emitMic(granted);
        PermissionRequest p = pendingWebPermission;
        pendingWebPermission = null;
        if (p != null) {
            if (granted) p.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else p.deny();
        }
    }

    // ---- Activity results ----

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_CHOOSER) {
            ValueCallback<Uri[]> cb = chooserCallback;
            chooserCallback = null;
            if (cb != null) cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            return;
        }
        files.onActivityResult(requestCode, resultCode, data);
    }

    private void startActivitySafely(Intent i) {
        runOnUiThread(() -> {
            try {
                startActivity(i);
            } catch (RuntimeException e) {
                Log.w(TAG, "could not open installer", e);
            }
        });
    }

    // ---- Native screens for the parent ----

    private void showWebViewScreen(String foundMajor) {
        String found = foundMajor == null
                ? "Er is geen WebView gevonden op deze tablet."
                : "Op deze tablet staat Chrome-versie " + foundMajor + ".";
        showParentScreen("Regenboogland heeft een nieuwere WebView nodig",
                "Dit scherm is voor een ouder of verzorger. " + found
                        + " Regenboogland heeft 'Android System WebView' versie " + WebViewVersion.MIN_MAJOR
                        + " of nieuwer nodig. Werk 'Android System WebView' bij in de Play Store (of Galaxy Store). "
                        + "Kom daarna terug naar deze app: hij start dan vanzelf.",
                "Open Play Store", this::openWebViewInStore,
                "Opnieuw proberen", this::startWeb);
    }

    private void openWebViewInStore() {
        Intent market = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview"));
        try {
            startActivity(market);
        } catch (ActivityNotFoundException e) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview")));
            } catch (RuntimeException ignored) {
                // no browser either; the text above says what to do
            }
        }
    }

    private void showParentScreen(String title, String body, String label1, Runnable action1,
                                  String label2, Runnable action2) {
        parentScreenShown = true;
        root.removeAllViews();
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        int pad = dp(32);
        col.setPadding(pad, pad, pad, pad);

        TextView t = new TextView(this);
        t.setText(title);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        t.setTextColor(0xFF3B2A5A);
        t.setGravity(Gravity.CENTER);
        col.addView(t, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView b = new TextView(this);
        b.setText(body);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setTextColor(0xFF3B2A5A);
        b.setGravity(Gravity.CENTER);
        b.setPadding(0, dp(16), 0, dp(24));
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(dp(640), ViewGroup.LayoutParams.WRAP_CONTENT);
        col.addView(b, bp);

        col.addView(button(label1, action1));
        col.addView(button(label2, action2));
        root.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private Button button(String label, Runnable action) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        btn.setAllCaps(false);
        btn.setOnClickListener(v -> action.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(320), dp(56));
        lp.topMargin = dp(8);
        btn.setLayoutParams(lp);
        return btn;
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }
}
