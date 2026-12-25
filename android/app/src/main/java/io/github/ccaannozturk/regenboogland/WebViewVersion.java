package io.github.ccaannozturk.regenboogland;

/** Reads the Chrome major version out of a WebView version name such as "138.0.7204.63". */
public final class WebViewVersion {
    public static final int MIN_MAJOR = 80;

    private WebViewVersion() {}

    public static int major(String versionName) {
        if (versionName == null) return -1;
        int i = 0;
        while (i < versionName.length() && Character.isDigit(versionName.charAt(i))) i++;
        if (i == 0) return -1;
        try {
            return Integer.parseInt(versionName.substring(0, i));
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    /** Reads "Chrome/138.0.0.0" from a WebView user agent; -1 if absent. */
    public static int majorFromUserAgent(String ua) {
        if (ua == null) return -1;
        int i = ua.indexOf("Chrome/");
        return i < 0 ? -1 : major(ua.substring(i + 7));
    }

    public static boolean isSupported(String versionName) {
        return major(versionName) >= MIN_MAJOR;
    }
}
