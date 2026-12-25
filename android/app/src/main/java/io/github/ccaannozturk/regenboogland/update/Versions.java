package io.github.ccaannozturk.regenboogland.update;

/** Version comparison. versionCode decides updates; names are only compared for display and tests. */
public final class Versions {
    private Versions() {}

    public static boolean isNewer(long candidateCode, long installedCode) {
        return candidateCode > installedCode;
    }

    /**
     * Compares names like "1.2.10", "v1.3" or "1.0.0-dev". Numeric parts compare as numbers; a name
     * with a pre-release suffix is lower than the same name without it.
     */
    public static int compareNames(String a, String b) {
        String[] pa = split(a);
        String[] pb = split(b);
        long[] na = numbers(pa[0]);
        long[] nb = numbers(pb[0]);
        int n = Math.max(na.length, nb.length);
        for (int i = 0; i < n; i++) {
            long x = i < na.length ? na[i] : 0;
            long y = i < nb.length ? nb[i] : 0;
            if (x != y) return x < y ? -1 : 1;
        }
        boolean preA = !pa[1].isEmpty();
        boolean preB = !pb[1].isEmpty();
        if (preA != preB) return preA ? -1 : 1;
        return Integer.signum(pa[1].compareTo(pb[1]));
    }

    private static String[] split(String s) {
        String t = s == null ? "" : s.trim();
        if (t.startsWith("v") || t.startsWith("V")) t = t.substring(1);
        int dash = t.indexOf('-');
        if (dash < 0) return new String[] {t, ""};
        return new String[] {t.substring(0, dash), t.substring(dash + 1)};
    }

    private static long[] numbers(String s) {
        if (s.isEmpty()) return new long[0];
        String[] parts = s.split("\\.");
        long[] out = new long[parts.length];
        for (int i = 0; i < parts.length; i++) {
            try {
                out[i] = Long.parseLong(parts[i].trim());
            } catch (NumberFormatException e) {
                out[i] = 0;
            }
        }
        return out;
    }

    /** versionCode as the release workflow derives it: major*10000 + minor*100 + patch. */
    public static long codeFromName(String name) {
        long[] n = numbers(split(name)[0]);
        long major = n.length > 0 ? n[0] : 0;
        long minor = n.length > 1 ? n[1] : 0;
        long patch = n.length > 2 ? n[2] : 0;
        return major * 10000 + minor * 100 + patch;
    }
}
