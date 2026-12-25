package io.github.ccaannozturk.regenboogland;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;

import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ForeignOriginBlockedTest {

    private static String fetchResult(MainActivity a, String url) throws Exception {
        WebHelper.js(a, "window.__f = 'pending'; fetch('" + url + "').then(function(r){ window.__f = 'status:' + r.status; },"
                + " function(){ window.__f = 'blocked'; }); 'started'");
        long end = System.currentTimeMillis() + 15_000;
        while (System.currentTimeMillis() < end) {
            String v = WebHelper.js(a, "window.__f");
            if (!"pending".equals(v)) return v;
            Thread.sleep(200);
        }
        return "timeout";
    }

    @Test
    public void foreignOriginsAreBlocked() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = ShellTest.get(s);
            WebHelper.waitForPage(a);
            assertEquals("blocked", fetchResult(a, "https://example.com/"));
            assertEquals("blocked", fetchResult(a, "http://example.com/"));
            assertEquals("blocked", fetchResult(a, "https://github.com/"));
            // Own origin still works, and unknown files are a clean 404.
            assertEquals("status:200", fetchResult(a, "/index.html"));
            assertEquals("status:404", fetchResult(a, "/does-not-exist.mp3"));
        }
    }

    @Test
    public void scriptedNavigationAwayIsBlocked() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = ShellTest.get(s);
            WebHelper.waitForPage(a);
            WebHelper.js(a, "window.location.href = 'https://example.com/'; 'go'");
            Thread.sleep(3000);
            String url = WebHelper.js(a, "location.href");
            assertTrue(url, url.startsWith("https://appassets.androidplatform.net/"));
            assertEquals("object", WebHelper.js(a, "typeof window.RegenboogNative"));
        }
    }

    @Test
    public void servesCorrectMimeTypes() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = ShellTest.get(s);
            WebHelper.waitForPage(a);
            WebHelper.js(a, "window.__ct = 'pending'; fetch('/index.html').then(function(r){ window.__ct = r.headers.get('content-type'); }); 'started'");
            long end = System.currentTimeMillis() + 10_000;
            String v = "pending";
            while ("pending".equals(v) && System.currentTimeMillis() < end) {
                Thread.sleep(200);
                v = WebHelper.js(a, "window.__ct");
            }
            assertTrue(v, v.startsWith("text/html"));
        }
    }
}
