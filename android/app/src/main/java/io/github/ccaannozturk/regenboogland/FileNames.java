package io.github.ccaannozturk.regenboogland;

import java.util.Locale;

/** Safe file names for saveFile and their MIME types. */
public final class FileNames {
    public static final String FALLBACK = "regenboogland-backup.json";

    private FileNames() {}

    public static String sanitize(String name) {
        String n = name == null ? "" : name;
        n = n.replace('\\', '/');
        int slash = n.lastIndexOf('/');
        if (slash >= 0) n = n.substring(slash + 1);
        n = n.replaceAll("[^A-Za-z0-9._ -]", "_").trim();
        while (n.startsWith(".")) n = n.substring(1);
        if (n.length() > 100) n = n.substring(n.length() - 100);
        return n.isEmpty() ? FALLBACK : n;
    }

    public static String mimeFor(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".txt")) return "text/plain";
        if (lower.endsWith(".csv")) return "text/csv";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".zip")) return "application/zip";
        return "application/octet-stream";
    }
}
