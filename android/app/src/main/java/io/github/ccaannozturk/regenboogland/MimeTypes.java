package io.github.ccaannozturk.regenboogland;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** File type table for bundled web files. The Android defaults miss webp, woff2 and mp3 on older versions. */
public final class MimeTypes {
    private static final Map<String, String> BY_EXT = new HashMap<>();

    static {
        String[][] t = {
                {"html", "text/html"}, {"htm", "text/html"},
                {"js", "text/javascript"}, {"mjs", "text/javascript"},
                {"css", "text/css"}, {"json", "application/json"}, {"map", "application/json"},
                {"webmanifest", "application/manifest+json"}, {"txt", "text/plain"}, {"xml", "application/xml"},
                {"svg", "image/svg+xml"}, {"png", "image/png"}, {"jpg", "image/jpeg"}, {"jpeg", "image/jpeg"},
                {"gif", "image/gif"}, {"webp", "image/webp"}, {"avif", "image/avif"}, {"ico", "image/x-icon"},
                {"mp3", "audio/mpeg"}, {"ogg", "audio/ogg"}, {"oga", "audio/ogg"}, {"opus", "audio/ogg"},
                {"wav", "audio/wav"}, {"m4a", "audio/mp4"}, {"mp4", "video/mp4"}, {"webm", "video/webm"},
                {"woff2", "font/woff2"}, {"woff", "font/woff"}, {"ttf", "font/ttf"}, {"otf", "font/otf"},
                {"wasm", "application/wasm"},
        };
        for (String[] e : t) BY_EXT.put(e[0], e[1]);
    }

    private MimeTypes() {}

    public static String forPath(String path) {
        int slash = path.lastIndexOf('/');
        String name = slash >= 0 ? path.substring(slash + 1) : path;
        int dot = name.lastIndexOf('.');
        if (dot < 0) return "application/octet-stream";
        String m = BY_EXT.get(name.substring(dot + 1).toLowerCase(Locale.ROOT));
        return m != null ? m : "application/octet-stream";
    }

    /** Text types are sent with a charset; binary types with none. */
    public static String encodingFor(String mime) {
        boolean text = mime.startsWith("text/") || mime.equals("application/json") || mime.equals("image/svg+xml")
                || mime.equals("application/xml") || mime.equals("application/manifest+json");
        return text ? "utf-8" : null;
    }
}
