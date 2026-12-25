package io.github.ccaannozturk.regenboogland;

import static org.junit.Assert.assertEquals;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;

import org.junit.Test;
import org.junit.runner.RunWith;

/** localStorage and IndexedDB must still be there after the activity (and its WebView) is recreated. */
@RunWith(AndroidJUnit4.class)
public class StorageSurvivesRestartTest {
    private static final String IDB_WRITE =
            "window.__idb = 'pending';"
            + "var r = indexedDB.open('rbtest-restart', 1);"
            + "r.onupgradeneeded = function(){ r.result.createObjectStore('kv'); };"
            + "r.onsuccess = function(){ var tx = r.result.transaction('kv','readwrite');"
            + "  tx.objectStore('kv').put('%s','k'); tx.oncomplete = function(){ window.__idb = 'written'; }; };"
            + "r.onerror = function(){ window.__idb = 'error'; }; 'started'";
    private static final String IDB_READ =
            "window.__idb = 'pending';"
            + "var r = indexedDB.open('rbtest-restart', 1);"
            + "r.onupgradeneeded = function(){ r.result.createObjectStore('kv'); };"
            + "r.onsuccess = function(){ var g = r.result.transaction('kv','readonly').objectStore('kv').get('k');"
            + "  g.onsuccess = function(){ window.__idb = 'v:' + g.result; }; };"
            + "r.onerror = function(){ window.__idb = 'error'; }; 'started'";

    @Test
    public void localStorageAndIndexedDbSurviveRestart() throws Exception {
        String token = "t" + System.currentTimeMillis();
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = ShellTest.get(s);
            WebHelper.waitForPage(a);
            WebHelper.js(a, "localStorage.setItem('rb_restart', '" + token + "'); 'ok'");
            WebHelper.js(a, String.format(IDB_WRITE, token));
            WebHelper.waitFor(a, "window.__idb", "written", 15_000);
            assertEquals(token, WebHelper.js(a, "localStorage.getItem('rb_restart')"));
        }
        // Give Chromium's storage a moment, then start a brand new activity and WebView.
        Thread.sleep(3000);
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            MainActivity a = ShellTest.get(s);
            WebHelper.waitForPage(a);
            assertEquals(token, WebHelper.js(a, "localStorage.getItem('rb_restart')"));
            WebHelper.js(a, IDB_READ);
            WebHelper.waitFor(a, "window.__idb", "v:" + token, 15_000);
        }
    }
}
