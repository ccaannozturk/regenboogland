package io.github.ccaannozturk.regenboogland;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import io.github.ccaannozturk.regenboogland.update.InstallMessages;

public class MiscTest {
    @Test
    public void mimeTypesCoverTheAssetKinds() {
        assertEquals("audio/mpeg", MimeTypes.forPath("assets/audio/w/maan.mp3"));
        assertEquals("image/webp", MimeTypes.forPath("assets/img/maan.webp"));
        assertEquals("font/woff2", MimeTypes.forPath("assets/fonts/nunito-500-latin.woff2"));
        assertEquals("text/javascript", MimeTypes.forPath("assets/index-abc.js"));
        assertEquals("text/css", MimeTypes.forPath("a.CSS"));
        assertEquals("application/json", MimeTypes.forPath("content/words.json"));
        assertEquals("application/octet-stream", MimeTypes.forPath("noext"));
        assertEquals("utf-8", MimeTypes.encodingFor("text/html"));
        assertNull(MimeTypes.encodingFor("audio/mpeg"));
    }

    @Test
    public void webViewMajorVersion() {
        assertEquals(138, WebViewVersion.major("138.0.7204.63"));
        assertEquals(-1, WebViewVersion.major("abc"));
        assertEquals(-1, WebViewVersion.major(null));
        assertEquals(63, WebViewVersion.majorFromUserAgent("Mozilla/5.0 (Linux; Android 8.1.0) AppleWebKit/537.36 Chrome/63.0.3239.111 Mobile Safari/537.36"));
        assertFalse(WebViewVersion.isSupported("79.0.1"));
        assertTrue(WebViewVersion.isSupported("80.0.3987.0"));
    }

    @Test
    public void fileNamesAreSafe() {
        assertEquals("backup.json", FileNames.sanitize("backup.json"));
        assertEquals("passwd", FileNames.sanitize("../../etc/passwd"));
        assertEquals("x.json", FileNames.sanitize("C:\\temp\\x.json"));
        assertEquals(FileNames.FALLBACK, FileNames.sanitize("   "));
        assertEquals(FileNames.FALLBACK, FileNames.sanitize(null));
        assertEquals("hidden", FileNames.sanitize(".hidden"));
        assertEquals("a_b_.json", FileNames.sanitize("a<b>.json"));
        assertEquals("application/json", FileNames.mimeFor("A.JSON"));
    }

    @Test
    public void scriptEscapesLineSeparators() throws Exception {
        JSONObject o = new JSONObject().put("type", "x").put("text", "a\u2028b");
        String s = NativeScript.dispatch(o);
        assertTrue(s.startsWith("window.dispatchEvent(new CustomEvent('native',{detail:{"));
        assertFalse(s.contains("\u2028"));
        assertTrue(s.contains("\\u2028"));
    }

    @Test
    public void installMessagesAreDutchAndMentionAutoBlocker() {
        assertEquals("install_blocked", InstallMessages.code(InstallMessages.FAILURE_BLOCKED));
        assertTrue(InstallMessages.message(InstallMessages.FAILURE_BLOCKED).contains("Auto Blocker"));
        assertTrue(InstallMessages.message(InstallMessages.FAILURE_ABORTED).contains("Auto Blocker"));
        assertTrue(InstallMessages.message(InstallMessages.FAILURE_STORAGE).contains("opslagruimte"));
        assertEquals("install_failed", InstallMessages.code(99));
    }
}
