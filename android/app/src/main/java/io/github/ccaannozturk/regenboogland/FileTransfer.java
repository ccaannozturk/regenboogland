package io.github.ccaannozturk.regenboogland;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;

import androidx.annotation.RequiresApi;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * saveFile and openFile. Android 10+ writes to Downloads/Regenboogland through MediaStore (no permission);
 * older Android asks the user where to save through the system file dialog.
 */
final class FileTransfer {
    static final int REQ_CREATE = 4101;
    static final int REQ_OPEN = 4102;
    private static final int MAX_BYTES = 48 * 1024 * 1024;

    private final Activity activity;
    private final EventSink sink;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private byte[] pendingBytes;
    private String pendingName;

    FileTransfer(Activity activity, EventSink sink) {
        this.activity = activity;
        this.sink = sink;
    }

    String saveFile(String rawName, String base64) {
        final String name = FileNames.sanitize(rawName);
        final byte[] bytes;
        try {
            String b = base64 == null ? "" : base64;
            int comma = b.indexOf("base64,");
            if (b.startsWith("data:") && comma >= 0) b = b.substring(comma + 7);
            if (b.length() > MAX_BYTES * 4L / 3 + 16) return saved(false, name, null, "Het bestand is te groot.");
            bytes = Base64.decode(b, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            return saved(false, name, null, "Het bestand kon niet worden gelezen.");
        }
        if (Build.VERSION.SDK_INT >= 29) {
            io.execute(() -> saveToDownloads(name, bytes));
        } else {
            synchronized (this) {
                pendingBytes = bytes;
                pendingName = name;
            }
            activity.runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(FileNames.mimeFor(name));
                i.putExtra(Intent.EXTRA_TITLE, name);
                try {
                    activity.startActivityForResult(i, REQ_CREATE);
                } catch (RuntimeException e) {
                    emitSaved(false, name, null, "Er is geen app om een bestand op te slaan.");
                }
            });
        }
        return "{\"ok\":true}";
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private void saveToDownloads(String name, byte[] bytes) {
        ContentResolver cr = activity.getContentResolver();
        Uri uri = null;
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, FileNames.mimeFor(name));
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Regenboogland");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new IOException("insert failed");
            try (OutputStream out = cr.openOutputStream(uri)) {
                if (out == null) throw new IOException("no stream");
                out.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, done, null, null);
            emitSaved(true, displayName(cr, uri, name), "Downloads/Regenboogland", null);
        } catch (IOException | RuntimeException e) {
            if (uri != null) {
                try {
                    cr.delete(uri, null, null);
                } catch (RuntimeException ignored) {
                    // leave it
                }
            }
            emitSaved(false, name, null, "Opslaan is niet gelukt. Is er genoeg ruimte op de tablet?");
        }
    }

    private static String displayName(ContentResolver cr, Uri uri, String fallback) {
        try (Cursor c = cr.query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (RuntimeException ignored) {
            // use the requested name
        }
        return fallback;
    }

    String openFile() {
        activity.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            try {
                activity.startActivityForResult(i, REQ_OPEN);
            } catch (RuntimeException e) {
                emitFile(false, null, null, "Er is geen app om een bestand te kiezen.");
            }
        });
        return "{\"ok\":true}";
    }

    boolean onActivityResult(int req, int result, Intent data) {
        if (req == REQ_CREATE) {
            final byte[] bytes;
            final String name;
            synchronized (this) {
                bytes = pendingBytes;
                name = pendingName;
                pendingBytes = null;
                pendingName = null;
            }
            if (result != Activity.RESULT_OK || data == null || data.getData() == null || bytes == null) {
                emitSaved(false, name == null ? FileNames.FALLBACK : name, null, "Opslaan is geannuleerd.");
                return true;
            }
            final Uri uri = data.getData();
            io.execute(() -> {
                try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                    if (out == null) throw new IOException("no stream");
                    out.write(bytes);
                    emitSaved(true, displayName(activity.getContentResolver(), uri, name), "gekozen map", null);
                } catch (IOException | RuntimeException e) {
                    emitSaved(false, name, null, "Opslaan is niet gelukt.");
                }
            });
            return true;
        }
        if (req == REQ_OPEN) {
            if (result != Activity.RESULT_OK || data == null || data.getData() == null) {
                emitFile(false, null, null, "Geen bestand gekozen.");
                return true;
            }
            final Uri uri = data.getData();
            io.execute(() -> readPicked(uri));
            return true;
        }
        return false;
    }

    private void readPicked(Uri uri) {
        ContentResolver cr = activity.getContentResolver();
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) throw new IOException("no stream");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > MAX_BYTES) {
                    emitFile(false, null, null, "Het bestand is te groot.");
                    return;
                }
            }
            emitFile(true, displayName(cr, uri, "bestand"), Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP), null);
        } catch (IOException | RuntimeException e) {
            emitFile(false, null, null, "Het bestand kon niet worden gelezen.");
        }
    }

    void shutdown() {
        io.shutdownNow();
    }

    private String saved(boolean ok, String name, String where, String error) {
        emitSaved(ok, name, where, error);
        return "{\"ok\":" + ok + "}";
    }

    private void emitSaved(boolean ok, String name, String where, String error) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", "saved");
            o.put("ok", ok);
            o.put("name", name);
            if (where != null) o.put("where", where);
            if (error != null) o.put("error", error);
        } catch (JSONException ignored) {
            // constants
        }
        sink.emit(o);
    }

    private void emitFile(boolean ok, String name, String data, String error) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", "file");
            o.put("ok", ok);
            if (name != null) o.put("name", name);
            if (data != null) o.put("data", data);
            if (error != null) o.put("error", error);
        } catch (JSONException ignored) {
            // constants
        }
        sink.emit(o);
    }
}
