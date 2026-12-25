package io.github.ccaannozturk.regenboogland.update;

import java.net.URI;
import java.util.Locale;

/**
 * Which URLs the updater may talk to. Release builds: https only, github.com (this repository only)
 * and githubusercontent.com hosts. Debug/QA builds may also use plain http to the emulator host
 * and localhost, so a test server can stand in for GitHub.
 */
public final class HostPolicy {
    public static final String REPO_PATH_PREFIX = "/ccaannozturk/regenboogland/";

    private final boolean allowLocal;

    public HostPolicy(boolean allowLocal) {
        this.allowLocal = allowLocal;
    }

    public boolean isAllowed(String url) {
        if (url == null || url.length() > 2048) return false;
        URI u;
        try {
            u = new URI(url);
        } catch (Exception e) {
            return false;
        }
        String scheme = u.getScheme();
        String host = u.getHost();
        if (scheme == null || host == null) return false;
        if (u.getUserInfo() != null) return false;
        scheme = scheme.toLowerCase(Locale.ROOT);
        host = host.toLowerCase(Locale.ROOT);

        if (allowLocal && isLocalHost(host)) {
            return scheme.equals("http") || scheme.equals("https");
        }
        if (!scheme.equals("https")) return false;
        int port = u.getPort();
        if (port != -1 && port != 443) return false;
        if (host.equals("github.com")) {
            String path = u.getPath();
            return path != null && path.startsWith(REPO_PATH_PREFIX);
        }
        return host.equals("githubusercontent.com") || host.endsWith(".githubusercontent.com");
    }

    private static boolean isLocalHost(String host) {
        return host.equals("10.0.2.2") || host.equals("localhost") || host.equals("127.0.0.1");
    }
}
