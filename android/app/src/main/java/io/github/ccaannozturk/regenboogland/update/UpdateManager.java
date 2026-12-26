package io.github.ccaannozturk.regenboogland.update;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

import io.github.ccaannozturk.regenboogland.EventSink;

/**
 * The self-updater: check version.json, download with progress and resume, verify size, SHA-256,
 * package name, version and signing certificate, then hand the APK to PackageInstaller.
 * States sent to the page: none | available | downloading | ready | error.
 */
public final class UpdateManager {
    private static volatile UpdateManager instance;

    private static final int MANIFEST_MAX_BYTES = 64 * 1024;
    private static final String RESULT_ACTION = "io.github.ccaannozturk.regenboogland.INSTALL_RESULT";

    private final Context app;
    private final EventSink sink;
    private final HostPolicy policy;
    private final String manifestUrl;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final File dir;

    private volatile UpdateManifest manifest;
    private volatile String state = "none";
    private volatile int progress;
    private volatile boolean cancel;
    private volatile boolean installAfterPermission;
    private volatile boolean busy;
    private volatile Consumer<Intent> activityStarter;

    public UpdateManager(Context app, EventSink sink, String manifestUrl, boolean allowLocal) {
        this.app = app.getApplicationContext();
        this.sink = sink;
        this.manifestUrl = manifestUrl;
        this.policy = new HostPolicy(allowLocal);
        this.dir = new File(this.app.getCacheDir(), "updates");
        instance = this;
    }

    /** MainActivity registers itself so the system confirmation screen opens from the foreground activity. */
    public void setActivityStarter(Consumer<Intent> starter) {
        this.activityStarter = starter;
    }

    public void shutdown() {
        cancel = true;
        worker.shutdownNow();
    }

    // ---- API used by the bridge. Each returns the current state as JSON and emits events later. ----

    public String checkUpdate() {
        if (busy) return stateJson(null, null).toString();
        busy = true;
        worker.execute(() -> {
            try {
                doCheck();
            } catch (UpdateException e) {
                fail(e);
            } catch (RuntimeException e) {
                fail(new UpdateException("internal", "Er ging iets mis bij het controleren op updates.", e));
            } finally {
                busy = false;
            }
        });
        return stateJson(null, null).toString();
    }

    public String downloadUpdate() {
        if (busy) return stateJson(null, null).toString();
        busy = true;
        cancel = false;
        worker.execute(() -> {
            try {
                if (manifest == null) doCheck();
                doDownload();
            } catch (UpdateException e) {
                fail(e);
            } catch (RuntimeException e) {
                fail(new UpdateException("internal", "Er ging iets mis bij het downloaden.", e));
            } finally {
                busy = false;
            }
        });
        return stateJson(null, null).toString();
    }

    public String installUpdate() {
        if (busy) return stateJson(null, null).toString();
        busy = true;
        worker.execute(() -> {
            try {
                doInstall();
            } catch (UpdateException e) {
                fail(e);
            } catch (RuntimeException e) {
                fail(new UpdateException("internal", "Er ging iets mis bij het installeren.", e));
            } finally {
                busy = false;
            }
        });
        return stateJson(null, null).toString();
    }

    /** Called from onResume: continue an install that waited for the 'install unknown apps' switch. */
    public void onResume() {
        if (installAfterPermission) {
            if (canInstall()) {
                installAfterPermission = false;
                installUpdate();
            } else {
                installAfterPermission = false;
                emitError(new UpdateException("install_permission",
                        "Installeren is nog niet toegestaan voor Regenboogland. Zet de schakelaar 'Toestaan' aan. "
                                + InstallMessages.AUTO_BLOCKER_HINT));
            }
        }
    }

    public boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || app.getPackageManager().canRequestPackageInstalls();
    }

    /** Remove downloads that are installed already or superseded. Runs at app start. */
    public void cleanup() {
        worker.execute(() -> {
            long installed = installedCode();
            File[] files = dir.listFiles();
            if (files == null) return;
            for (File f : files) {
                String n = f.getName();
                long code = codeOf(n);
                if (code <= installed || code < 0) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            }
        });
    }

    // ---- Work ----

    private void doCheck() throws UpdateException {
        HttpDownloader http = http();
        String json = http.fetchString(manifestUrl, MANIFEST_MAX_BYTES);
        UpdateManifest m = UpdateManifest.parse(json, manifestUrl, policy);
        long installed = installedCode();
        if (!Versions.isNewer(m.versionCode, installed)) {
            manifest = null;
            state = "none";
            progress = 0;
            sink.emit(stateJson(null, null));
            return;
        }
        manifest = m;
        File apk = apkFile(m);
        if (apk.isFile() && apk.length() == m.size && matches(apk, m)) {
            state = "ready";
            progress = 100;
        } else {
            state = "available";
            progress = 0;
        }
        sink.emit(stateJson(null, null));
    }

    private boolean matches(File apk, UpdateManifest m) {
        try {
            ApkVerifier.verify(app, apk, m);
            return Sha256.sameHex(Sha256.hex(apk), m.sha256);
        } catch (UpdateException | IOException e) {
            //noinspection ResultOfMethodCallIgnored
            apk.delete();
            return false;
        }
    }

    private void doDownload() throws UpdateException {
        UpdateManifest m = manifest;
        if (m == null) {
            state = "none";
            sink.emit(stateJson(null, null));
            return;
        }
        if ("ready".equals(state)) {
            sink.emit(stateJson(null, null));
            return;
        }
        if (!dir.isDirectory() && !dir.mkdirs()) throw UpdateException.storage(null);
        File final_ = apkFile(m);
        File part = new File(dir, final_.getName() + ".part");
        deleteOtherVersions(m);
        state = "downloading";
        progress = 0;
        sink.emit(stateJson(null, null));
        try {
            http().download(m.apkUrl, part, m.size, (done, total) -> {
                int p = (int) Math.min(99, done * 100 / Math.max(1, total));
                if (p != progress) {
                    progress = p;
                    sink.emit(stateJson(null, null));
                }
            }, () -> cancel);
            String actual;
            try {
                actual = Sha256.hex(part);
            } catch (IOException e) {
                throw UpdateException.storage(e);
            }
            if (!Sha256.sameHex(actual, m.sha256)) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                throw UpdateException.hash();
            }
            if (final_.exists() && !final_.delete()) throw UpdateException.storage(null);
            if (!part.renameTo(final_)) throw UpdateException.storage(null);
            try {
                ApkVerifier.verify(app, final_, m);
            } catch (UpdateException e) {
                //noinspection ResultOfMethodCallIgnored
                final_.delete();
                throw e;
            }
        } catch (UpdateException e) {
            if ("size".equals(e.code) || "hash".equals(e.code)) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
            }
            throw e;
        }
        state = "ready";
        progress = 100;
        sink.emit(stateJson(null, null));
    }

    private void doInstall() throws UpdateException {
        UpdateManifest m = manifest;
        if (m == null || !"ready".equals(state)) {
            throw new UpdateException("not_ready", "De update is nog niet gedownload. Tik eerst op Downloaden.");
        }
        File apk = apkFile(m);
        if (!apk.isFile() || apk.length() != m.size) {
            state = "available";
            throw new UpdateException("not_ready", "Het updatebestand is verdwenen. Download de update opnieuw.");
        }
        // Re-check just before installing: the cache can be cleaned or changed between steps.
        try {
            if (!Sha256.sameHex(Sha256.hex(apk), m.sha256)) {
                //noinspection ResultOfMethodCallIgnored
                apk.delete();
                state = "available";
                throw UpdateException.hash();
            }
        } catch (IOException e) {
            throw UpdateException.storage(e);
        }
        ApkVerifier.verify(app, apk, m);

        if (!canInstall()) {
            installAfterPermission = true;
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + app.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                app.startActivity(i);
            } catch (RuntimeException e) {
                installAfterPermission = false;
                throw new UpdateException("install_permission",
                        "Open Instellingen > Apps > Regenboogland > Onbekende apps installeren en zet 'Toestaan' aan. "
                                + InstallMessages.AUTO_BLOCKER_HINT, e);
            }
            sink.emit(stateJson("Zet in het scherm dat opent 'Toestaan' aan voor Regenboogland en ga terug (pijl terug). "
                    + "De installatie gaat dan verder. Lukt dat niet? " + InstallMessages.AUTO_BLOCKER_HINT, "install_permission"));
            return;
        }
        commitSession(apk, m);
    }

    private void commitSession(File apk, UpdateManifest m) throws UpdateException {
        PackageInstaller pi = app.getPackageManager().getPackageInstaller();
        try {
            for (PackageInstaller.SessionInfo old : pi.getMySessions()) {
                try {
                    pi.abandonSession(old.getSessionId());
                } catch (RuntimeException ignored) {
                    // Already gone.
                }
            }
            PackageInstaller.SessionParams params =
                    new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(app.getPackageName());
            params.setSize(apk.length());
            if (Build.VERSION.SDK_INT >= 31) {
                params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            }
            int id = pi.createSession(params);
            try (PackageInstaller.Session s = pi.openSession(id)) {
                try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("regenboogland.apk", 0, apk.length())) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    s.fsync(out);
                }
                // Explicit intent + FLAG_MUTABLE: the installer must be able to add its result extras (needed on Android 12+).
                Intent result = new Intent(RESULT_ACTION).setClass(app, InstallResultReceiver.class).setPackage(app.getPackageName());
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                PendingIntent pending = PendingIntent.getBroadcast(app, id, result, flags);
                IntentSender sender = pending.getIntentSender();
                state = "ready";
                sink.emit(stateJson("Bevestig de installatie op het scherm van de tablet.", null));
                s.commit(sender);
            }
        } catch (IOException e) {
            if (e.getMessage() != null && e.getMessage().toLowerCase(java.util.Locale.ROOT).contains("space")) throw UpdateException.storage(e);
            throw new UpdateException("install_failed", InstallMessages.message(InstallMessages.FAILURE), e);
        } catch (SecurityException e) {
            throw new UpdateException("install_blocked", InstallMessages.message(InstallMessages.FAILURE_BLOCKED), e);
        }
    }

    // ---- Install result from the system ----

    static void onInstallResult(Context ctx, int status, String systemMessage, Intent confirm) {
        UpdateManager m = instance;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            if (confirm == null) return;
            if (m != null && m.startConfirm(confirm)) return;
            // No foreground activity: try anyway; Android 14+ may refuse background launches.
            try {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(confirm);
            } catch (RuntimeException e) {
                if (m != null) {
                    m.emitError(new UpdateException("install_confirm",
                            "Open de app Regenboogland en tik nogmaals op Installeren om de update te bevestigen.", e));
                }
            }
            return;
        }
        if (status == PackageInstaller.STATUS_SUCCESS) return; // Android restarts the app on its own.
        if (m != null) {
            m.emitError(new UpdateException(InstallMessages.code(status), InstallMessages.message(status)));
        }
    }

    private boolean startConfirm(Intent confirm) {
        Consumer<Intent> starter = activityStarter;
        if (starter == null) return false;
        try {
            starter.accept(confirm);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    // ---- Helpers ----

    private HttpDownloader http() {
        return new HttpDownloader(policy, "Regenboogland/" + versionName());
    }

    private File apkFile(UpdateManifest m) {
        return new File(dir, "update-" + m.versionCode + ".apk");
    }

    private void deleteOtherVersions(UpdateManifest keep) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (codeOf(f.getName()) != keep.versionCode) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    /** "update-123.apk" or "update-123.apk.part" gives 123, anything else -1. */
    static long codeOf(String name) {
        if (!name.startsWith("update-")) return -1;
        int dot = name.indexOf('.', 7);
        if (dot < 0) return -1;
        try {
            return Long.parseLong(name.substring(7, dot));
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    @SuppressWarnings("deprecation")
    private PackageInfo self() {
        try {
            return app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    private long installedCode() {
        return ApkVerifier.versionCode(self());
    }

    private String versionName() {
        String n = self().versionName;
        return n == null ? "?" : n;
    }

    private void fail(UpdateException e) {
        if ("cancelled".equals(e.code)) {
            state = manifest != null ? "available" : "none";
            sink.emit(stateJson(null, null));
            return;
        }
        // Keep what we know: a failed download can be retried, a failed check leaves the old state.
        if ("downloading".equals(state)) state = "available";
        emitError(e);
    }

    private void emitError(UpdateException e) {
        JSONObject o = stateJson(e.userMessage, e.code);
        try {
            o.put("state", "error");
        } catch (JSONException ignored) {
            // cannot happen
        }
        sink.emit(o);
    }

    private JSONObject stateJson(String message, String code) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", "update");
            o.put("state", state);
            o.put("progress", progress);
            UpdateManifest m = manifest;
            if (m != null) {
                o.put("versionName", m.versionName);
                o.put("versionCode", m.versionCode);
                o.put("notes", m.notes);
                o.put("size", m.size);
            }
            o.put("currentVersionName", versionName());
            o.put("currentVersionCode", installedCode());
            o.put("canInstall", canInstall());
            if (message != null) o.put("message", message);
            if (code != null) {
                o.put("code", code);
                if ("install_permission".equals(code)) o.put("needsPermission", true);
            }
        } catch (JSONException ignored) {
            // keys are constants
        }
        return o;
    }

    /** For tests and diagnostics. */
    public List<String> cachedFiles() {
        File[] files = dir.listFiles();
        java.util.ArrayList<String> out = new java.util.ArrayList<>();
        if (files != null) for (File f : files) out.add(f.getName());
        return out;
    }
}
