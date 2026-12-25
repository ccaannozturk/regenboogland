package io.github.ccaannozturk.regenboogland;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.view.WindowManager;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.concurrent.atomic.AtomicReference;

@RunWith(AndroidJUnit4.class)
public class ShellTest {

    @Test
    public void startsAndLoadsPageFromAssets() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            final AtomicReference<MainActivity> ref = new AtomicReference<>();
            s.onActivity(ref::set);
            MainActivity a = ref.get();
            WebHelper.waitForPage(a);
            String url = WebHelper.js(a, "location.href");
            assertTrue(url, url.startsWith("https://appassets.androidplatform.net/"));
            assertEquals("object", WebHelper.js(a, "typeof window.RegenboogNative"));
        }
    }

    @Test
    public void appInfoWorks() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = get(s);
            WebHelper.waitForPage(a);
            String raw = WebHelper.js(a, "window.RegenboogNative.appInfo()");
            JSONObject o = new JSONObject(raw);
            assertEquals("io.github.ccaannozturk.regenboogland", o.getString("packageName"));
            assertTrue(o.getLong("versionCode") > 0);
            assertTrue(o.getBoolean("native"));
            assertNotNull(o.getString("versionName"));
            assertTrue(o.getInt("sdk") >= 24);
        }
    }

    @Test
    public void landscapeLockedAndFullScreenWindow() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = get(s);
            WebHelper.waitForPage(a);
            assertEquals(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE, a.getRequestedOrientation());
            assertEquals(Configuration.ORIENTATION_LANDSCAPE, a.getResources().getConfiguration().orientation);
            int w = Integer.parseInt(WebHelper.js(a, "window.innerWidth"));
            int h = Integer.parseInt(WebHelper.js(a, "window.innerHeight"));
            assertTrue("viewport " + w + "x" + h, w > h);
        }
    }

    @Test
    public void keepAwakeToggles() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = get(s);
            WebHelper.waitForPage(a);
            WebHelper.js(a, "window.RegenboogNative.keepAwake(true)");
            assertTrue(awake(a));
            WebHelper.js(a, "window.RegenboogNative.keepAwake(false)");
            long end = System.currentTimeMillis() + 3000;
            while (awake(a) && System.currentTimeMillis() < end) Thread.sleep(100);
            assertTrue(!awake(a));
        }
    }

    @Test
    public void hapticAndSpeakReturnJsonAndDoNotCrash() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = get(s);
            WebHelper.waitForPage(a);
            new JSONObject(WebHelper.js(a, "window.RegenboogNative.haptic(20)"));
            JSONObject empty = new JSONObject(WebHelper.js(a, "window.RegenboogNative.speak('')"));
            assertEquals(false, empty.getBoolean("ok"));
            // A real sentence: ok may be false when the emulator has no Dutch voice; it must still answer cleanly.
            new JSONObject(WebHelper.js(a, "window.RegenboogNative.speak('Hallo Mila')"));
            new JSONObject(WebHelper.js(a, "window.RegenboogNative.stopSpeak()"));
        }
    }

    @Test
    public void saveFileReachesDownloads() throws Exception {
        org.junit.Assume.assumeTrue(android.os.Build.VERSION.SDK_INT >= 29);
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = get(s);
            WebHelper.waitForPage(a);
            WebHelper.js(a, "window.__ev = []; window.addEventListener('native', function(e){ window.__ev.push(e.detail); }); 'ok'");
            WebHelper.js(a, "window.RegenboogNative.saveFile('rb-test.json', btoa('{\"a\":1}'))");
            WebHelper.waitFor(a, "String(window.__ev.some(function(d){return d.type==='saved' && d.ok===true;}))", "true", 15_000);
        }
    }

    private static boolean awake(MainActivity a) {
        final boolean[] r = new boolean[1];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() ->
                r[0] = (a.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) != 0);
        return r[0];
    }

    static MainActivity get(ActivityScenario<MainActivity> s) {
        final AtomicReference<MainActivity> ref = new AtomicReference<>();
        s.onActivity(ref::set);
        return ref.get();
    }
}
