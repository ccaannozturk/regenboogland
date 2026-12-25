package io.github.ccaannozturk.regenboogland;

import android.webkit.WebView;

import androidx.test.platform.app.InstrumentationRegistry;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Runs JavaScript in the activity's WebView and waits for the result. */
final class WebHelper {
    private WebHelper() {}

    static void waitForPage(MainActivity a) throws Exception {
        long end = System.currentTimeMillis() + 30_000;
        while (System.currentTimeMillis() < end) {
            if (a.isPageLoaded() && "complete".equals(js(a, "document.readyState"))) return;
            Thread.sleep(200);
        }
        throw new AssertionError("page did not load within 30 s");
    }

    /** Evaluates an expression; returns the JSON text of its value (strings keep their quotes). */
    static String jsRaw(MainActivity a, String expr) throws Exception {
        final CountDownLatch latch = new CountDownLatch(1);
        final AtomicReference<String> out = new AtomicReference<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            WebView w = a.webView();
            if (w == null) {
                latch.countDown();
                return;
            }
            w.evaluateJavascript(expr, v -> {
                out.set(v);
                latch.countDown();
            });
        });
        if (!latch.await(15, TimeUnit.SECONDS)) throw new AssertionError("javascript timed out: " + expr);
        return out.get();
    }

    /** Like jsRaw but strips the quotes of a string result. */
    static String js(MainActivity a, String expr) throws Exception {
        String r = jsRaw(a, expr);
        if (r != null && r.length() >= 2 && r.startsWith("\"") && r.endsWith("\"")) {
            return r.substring(1, r.length() - 1).replace("\\\"", "\"").replace("\\\\", "\\");
        }
        return r;
    }

    /** Polls an expression until it equals expected. */
    static void waitFor(MainActivity a, String expr, String expected, long timeoutMs) throws Exception {
        long end = System.currentTimeMillis() + timeoutMs;
        String last = null;
        while (System.currentTimeMillis() < end) {
            last = js(a, expr);
            if (expected.equals(last)) return;
            Thread.sleep(250);
        }
        throw new AssertionError("expected " + expected + " but last value was " + last + " for: " + expr);
    }
}
