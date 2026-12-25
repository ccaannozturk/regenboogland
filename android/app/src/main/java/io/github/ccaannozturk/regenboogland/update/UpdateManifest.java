package io.github.ccaannozturk.regenboogland.update;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.net.URI;
import java.util.Locale;

/** version.json: {versionCode, versionName, sha256, size, apk, notes}. */
public final class UpdateManifest {
    public static final long MAX_APK_BYTES = 300L * 1024 * 1024;

    public final long versionCode;
    public final String versionName;
    public final String sha256;
    public final long size;
    public final String apkUrl;
    public final String notes;

    private UpdateManifest(long code, String name, String sha, long size, String apk, String notes) {
        this.versionCode = code;
        this.versionName = name;
        this.sha256 = sha;
        this.size = size;
        this.apkUrl = apk;
        this.notes = notes;
    }

    /**
     * @param baseUrl URL the manifest came from; a relative "apk" value is resolved against it.
     */
    public static UpdateManifest parse(String json, String baseUrl, HostPolicy policy) throws UpdateException {
        JSONObject o;
        try {
            o = new JSONObject(json);
        } catch (JSONException e) {
            throw UpdateException.manifest("geen geldige JSON");
        }
        long code = o.optLong("versionCode", -1);
        if (code <= 0 || code > Integer.MAX_VALUE) throw UpdateException.manifest("versionCode");
        String name = o.optString("versionName", "").trim();
        if (name.isEmpty() || name.length() > 40) throw UpdateException.manifest("versionName");
        String sha = o.optString("sha256", "").trim().toLowerCase(Locale.ROOT);
        if (!Sha256.isValidHex(sha)) throw UpdateException.manifest("sha256");
        long size = o.optLong("size", -1);
        if (size <= 0 || size > MAX_APK_BYTES) throw UpdateException.manifest("size");
        String apk = o.optString("apk", "").trim();
        if (apk.isEmpty()) throw UpdateException.manifest("apk");
        try {
            apk = new URI(baseUrl).resolve(new URI(apk)).toString();
        } catch (Exception e) {
            throw UpdateException.manifest("apk");
        }
        if (!policy.isAllowed(apk)) throw UpdateException.host(apk);
        return new UpdateManifest(code, name, sha, size, apk, notesOf(o.opt("notes")));
    }

    private static String notesOf(Object n) {
        if (n instanceof JSONArray) {
            JSONArray a = (JSONArray) n;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < a.length(); i++) {
                if (i > 0) sb.append('\n');
                sb.append(a.optString(i, ""));
            }
            return clip(sb.toString());
        }
        return n instanceof String ? clip((String) n) : "";
    }

    private static String clip(String s) {
        String t = s.trim();
        return t.length() > 2000 ? t.substring(0, 2000) : t;
    }
}
