package io.github.ccaannozturk.regenboogland.update;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Plain HttpURLConnection client with manual redirects: every hop is checked against the
 * {@link HostPolicy}, so a redirect can never leave GitHub. Downloads resume from a .part file.
 * No Android classes, so it runs in JVM unit tests.
 */
public final class HttpDownloader {
    public interface Progress {
        void onProgress(long done, long total);
    }

    public interface Cancel {
        boolean isCancelled();
    }

    private static final int MAX_REDIRECTS = 8;
    private static final int CONNECT_MS = 15_000;
    private static final int READ_MS = 30_000;

    private final HostPolicy policy;
    private final String userAgent;

    public HttpDownloader(HostPolicy policy, String userAgent) {
        this.policy = policy;
        this.userAgent = userAgent;
    }

    public String fetchString(String url, int maxBytes) throws UpdateException {
        HttpURLConnection c = open(url, 0);
        try {
            if (c.getResponseCode() != 200) {
                throw UpdateException.manifest("serverantwoord " + c.getResponseCode());
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > maxBytes) throw UpdateException.manifest("te groot");
                }
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw UpdateException.network(e);
        } finally {
            c.disconnect();
        }
    }

    /**
     * Downloads to {@code part}, resuming if it already holds a prefix. Returns when the file has
     * exactly {@code expectedSize} bytes; the caller checks the hash. A dropped connection keeps
     * the partial file for the next try.
     */
    public void download(String url, File part, long expectedSize, Progress progress, Cancel cancel)
            throws UpdateException {
        long have = part.exists() ? part.length() : 0;
        if (have > expectedSize) {
            deleteQuietly(part);
            have = 0;
        }
        if (have == expectedSize) {
            if (progress != null) progress.onProgress(expectedSize, expectedSize);
            return;
        }
        HttpURLConnection c = open(url, have);
        try {
            int code = c.getResponseCode();
            boolean append = false;
            if (code == 206) {
                append = have > 0 && contentRangeStart(c.getHeaderField("Content-Range")) == have;
                if (!append) {
                    // Server answered a different range than asked: start over cleanly.
                    c.disconnect();
                    deleteQuietly(part);
                    have = 0;
                    c = open(url, 0);
                    code = c.getResponseCode();
                }
            } else if (code == 416) {
                deleteQuietly(part);
                throw UpdateException.network(new IOException("HTTP 416, opnieuw beginnen"));
            }
            if (code != 200 && !(code == 206 && append)) {
                throw UpdateException.network(new IOException("HTTP " + code));
            }
            if (code == 200) {
                have = 0;
                long len = c.getContentLengthLong();
                if (len > 0 && len != expectedSize) {
                    deleteQuietly(part);
                    throw UpdateException.size();
                }
            }
            copy(c, part, append && code == 206, have, expectedSize, progress, cancel);
        } catch (IOException e) {
            throw UpdateException.network(e);
        } finally {
            c.disconnect();
        }
        if (part.length() > expectedSize) {
            deleteQuietly(part);
            throw UpdateException.size();
        }
        if (part.length() < expectedSize) {
            throw UpdateException.network(new IOException("verbinding verbroken, " + part.length() + " van " + expectedSize));
        }
    }

    private void copy(HttpURLConnection c, File part, boolean append, long have, long total,
                      Progress progress, Cancel cancel) throws IOException, UpdateException {
        long done = have;
        long lastReport = 0;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part, append)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                if (cancel != null && cancel.isCancelled()) throw UpdateException.cancelled();
                out.write(buf, 0, n);
                done += n;
                if (done > total) break;
                long now = System.nanoTime();
                if (progress != null && now - lastReport > 200_000_000L) {
                    lastReport = now;
                    progress.onProgress(done, total);
                }
            }
            out.flush();
        } catch (IOException e) {
            if (isNoSpace(e)) throw UpdateException.storage(e);
            throw e;
        }
        if (progress != null) progress.onProgress(Math.min(done, total), total);
    }

    private static boolean isNoSpace(IOException e) {
        String m = e.getMessage();
        return m != null && (m.contains("ENOSPC") || m.toLowerCase(java.util.Locale.ROOT).contains("no space"));
    }

    private HttpURLConnection open(String url, long rangeStart) throws UpdateException {
        String current = url;
        try {
            for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
                if (!policy.isAllowed(current)) throw UpdateException.host(current);
                HttpURLConnection c = (HttpURLConnection) new URL(current).openConnection();
                c.setInstanceFollowRedirects(false);
                c.setUseCaches(false);
                c.setConnectTimeout(CONNECT_MS);
                c.setReadTimeout(READ_MS);
                c.setRequestProperty("User-Agent", userAgent);
                c.setRequestProperty("Accept-Encoding", "identity");
                if (rangeStart > 0) c.setRequestProperty("Range", "bytes=" + rangeStart + "-");
                int code = c.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = c.getHeaderField("Location");
                    c.disconnect();
                    if (loc == null) throw UpdateException.network(new IOException("redirect zonder adres"));
                    current = new URI(current).resolve(loc).toString();
                    continue;
                }
                return c;
            }
        } catch (UpdateException e) {
            throw e;
        } catch (Exception e) {
            throw UpdateException.network(e);
        }
        throw UpdateException.network(new IOException("te veel redirects"));
    }

    /** Parses "bytes 100-999/1000" and returns 100, or -1. */
    static long contentRangeStart(String header) {
        if (header == null) return -1;
        String h = header.trim();
        if (!h.startsWith("bytes ")) return -1;
        int dash = h.indexOf('-', 6);
        if (dash < 0) return -1;
        try {
            return Long.parseLong(h.substring(6, dash).trim());
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static void deleteQuietly(File f) {
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
}
