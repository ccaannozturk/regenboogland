package io.github.ccaannozturk.regenboogland.update;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class HostPolicyTest {
    private final HostPolicy release = new HostPolicy(false);
    private final HostPolicy debug = new HostPolicy(true);

    @Test
    public void allowsOurReleasesOnGithub() {
        assertTrue(release.isAllowed("https://github.com/ccaannozturk/regenboogland/releases/latest/download/version.json"));
        assertTrue(release.isAllowed("https://github.com/ccaannozturk/regenboogland/releases/download/v1.0.0/Regenboogland-1.0.0.apk"));
    }

    @Test
    public void allowsGithubusercontentHostsForRedirects() {
        assertTrue(release.isAllowed("https://objects.githubusercontent.com/github-production-release-asset/1/2?x=y"));
        assertTrue(release.isAllowed("https://release-assets.githubusercontent.com/a/b"));
        assertTrue(release.isAllowed("https://githubusercontent.com/a"));
    }

    @Test
    public void rejectsOtherRepositoriesAndHosts() {
        assertFalse(release.isAllowed("https://github.com/someone/else/releases/download/v1/x.apk"));
        assertFalse(release.isAllowed("https://github.com/ccaannozturk/regenboogland-evil/releases/x.apk"));
        assertFalse(release.isAllowed("https://example.com/ccaannozturk/regenboogland/x.apk"));
        assertFalse(release.isAllowed("https://githubusercontent.com.evil.com/x"));
        assertFalse(release.isAllowed("https://evilgithubusercontent.com/x"));
        assertFalse(release.isAllowed("https://github.com.evil.com/ccaannozturk/regenboogland/x"));
    }

    @Test
    public void rejectsPlainHttpAndTricks() {
        assertFalse(release.isAllowed("http://github.com/ccaannozturk/regenboogland/x"));
        assertFalse(release.isAllowed("https://user@github.com/ccaannozturk/regenboogland/x"));
        assertFalse(release.isAllowed("https://github.com:8443/ccaannozturk/regenboogland/x"));
        assertFalse(release.isAllowed("ftp://github.com/ccaannozturk/regenboogland/x"));
        assertFalse(release.isAllowed("file:///etc/passwd"));
        assertFalse(release.isAllowed("//github.com/ccaannozturk/regenboogland/x"));
        assertFalse(release.isAllowed(null));
        assertFalse(release.isAllowed(""));
    }

    @Test
    public void localTestHostsOnlyInDebug() {
        assertFalse(release.isAllowed("http://10.0.2.2:8123/version.json"));
        assertFalse(release.isAllowed("https://localhost/version.json"));
        assertTrue(debug.isAllowed("http://10.0.2.2:8123/version.json"));
        assertTrue(debug.isAllowed("http://localhost:8080/a.apk"));
        assertFalse(debug.isAllowed("http://192.168.1.5/a.apk"));
        assertFalse(debug.isAllowed("http://example.com/a.apk"));
        assertTrue(debug.isAllowed("https://github.com/ccaannozturk/regenboogland/releases/x"));
    }
}
