package io.github.ccaannozturk.regenboogland.update;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.Test;

public class UpdateManifestTest {
    private static final String BASE = "https://github.com/ccaannozturk/regenboogland/releases/latest/download/version.json";
    private static final String SHA = "a".repeat(64);
    private final HostPolicy policy = new HostPolicy(false);

    private static String json(String apk) {
        return "{\"versionCode\":10101,\"versionName\":\"1.1.1\",\"sha256\":\"" + SHA.toUpperCase()
                + "\",\"size\":1234567,\"apk\":\"" + apk + "\",\"notes\":[\"Nieuw spel\",\"Sneller\"]}";
    }

    @Test
    public void parsesAFullManifest() throws Exception {
        UpdateManifest m = UpdateManifest.parse(
                json("https://github.com/ccaannozturk/regenboogland/releases/download/v1.1.1/Regenboogland-1.1.1.apk"), BASE, policy);
        assertEquals(10101, m.versionCode);
        assertEquals("1.1.1", m.versionName);
        assertEquals(SHA, m.sha256);
        assertEquals(1234567, m.size);
        assertEquals("Nieuw spel\nSneller", m.notes);
    }

    @Test
    public void relativeApkResolvesAgainstManifestUrl() throws Exception {
        UpdateManifest m = UpdateManifest.parse(json("Regenboogland-1.1.1.apk"), BASE, policy);
        assertEquals("https://github.com/ccaannozturk/regenboogland/releases/latest/download/Regenboogland-1.1.1.apk", m.apkUrl);
    }

    @Test
    public void notesMayBeAString() throws Exception {
        String j = "{\"versionCode\":2,\"versionName\":\"1.0.1\",\"sha256\":\"" + SHA + "\",\"size\":10,\"apk\":\"x.apk\",\"notes\":\"Hallo\"}";
        assertEquals("Hallo", UpdateManifest.parse(j, BASE, policy).notes);
    }

    private void expectFail(String j, String code) {
        try {
            UpdateManifest.parse(j, BASE, policy);
            fail("expected " + code);
        } catch (UpdateException e) {
            assertEquals(code, e.code);
            assertTrue(e.userMessage.length() > 10);
        }
    }

    @Test
    public void rejectsBadManifests() {
        expectFail("not json", "manifest");
        expectFail("{}", "manifest");
        expectFail("{\"versionCode\":0,\"versionName\":\"1\",\"sha256\":\"" + SHA + "\",\"size\":1,\"apk\":\"x.apk\"}", "manifest");
        expectFail("{\"versionCode\":5,\"versionName\":\"1\",\"sha256\":\"zz\",\"size\":1,\"apk\":\"x.apk\"}", "manifest");
        expectFail("{\"versionCode\":5,\"versionName\":\"1\",\"sha256\":\"" + SHA + "\",\"size\":0,\"apk\":\"x.apk\"}", "manifest");
        expectFail("{\"versionCode\":5,\"versionName\":\"1\",\"sha256\":\"" + SHA + "\",\"size\":999999999999,\"apk\":\"x.apk\"}", "manifest");
        expectFail("{\"versionCode\":5,\"versionName\":\"1\",\"sha256\":\"" + SHA + "\",\"size\":1}", "manifest");
    }

    @Test
    public void rejectsForeignApkHosts() {
        expectFail(json("https://example.com/Regenboogland.apk"), "host");
        expectFail(json("http://github.com/ccaannozturk/regenboogland/releases/download/v1/x.apk"), "host");
        expectFail(json("https://github.com/other/repo/releases/download/v1/x.apk"), "host");
    }
}
