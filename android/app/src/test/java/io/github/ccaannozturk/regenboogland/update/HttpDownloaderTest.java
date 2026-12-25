package io.github.ccaannozturk.regenboogland.update;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Map;
import java.nio.file.Files;
import java.util.Random;
import java.util.concurrent.atomic.AtomicReference;

public class HttpDownloaderTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    // Minimal HTTP server on plain sockets (the JDK built-in http server is not visible to Android unit tests).
    interface Handler { void handle(Ex ex) throws IOException; }

    static final class Ex {
        final String path;
        final Map<String, String> req = new HashMap<>();
        final Map<String, String> resHeaders = new HashMap<>();
        final OutputStream out;
        Ex(String path, OutputStream out) { this.path = path; this.out = out; }
        String requestHeader(String n) { return req.get(n.toLowerCase()); }
    }

    private ServerSocket server;
    private final Map<String, Handler> routes = new HashMap<>();
    private String base;
    private final byte[] payload = new byte[300_000];
    private final AtomicReference<String> lastRange = new AtomicReference<>();
    private HttpDownloader http;

    private void context(String path, Handler h) { routes.put(path, h); }

    private void serve(Socket sock) {
        try (Socket s = sock) {
            BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), "ISO-8859-1"));
            String line = in.readLine();
            if (line == null) return;
            String path = line.split(" ")[1];
            Ex ex = new Ex(path, s.getOutputStream());
            String h;
            while ((h = in.readLine()) != null && !h.isEmpty()) {
                int c = h.indexOf(':');
                if (c > 0) ex.req.put(h.substring(0, c).trim().toLowerCase(), h.substring(c + 1).trim());
            }
            Handler best = null;
            int bestLen = -1;
            for (Map.Entry<String, Handler> e : routes.entrySet()) {
                String k = e.getKey();
                boolean match = path.equals(k) || path.startsWith(k + "/") || path.startsWith(k + "?");
                if (match && k.length() > bestLen) { best = e.getValue(); bestLen = k.length(); }
            }
            if (best == null) { send(ex, 404, new byte[0]); return; }
            best.handle(ex);
            ex.out.flush();
        } catch (IOException ignored) {
            // client went away
        }
    }

    private static String reason(int code) {
        switch (code) {
            case 200: return "OK";
            case 206: return "Partial Content";
            case 302: return "Found";
            case 404: return "Not Found";
            default: return "Status";
        }
    }

    private static void head(Ex ex, int code, long length) throws IOException {
        StringBuilder sb = new StringBuilder("HTTP/1.1 " + code + " " + reason(code) + "\r\n");
        for (Map.Entry<String, String> e : ex.resHeaders.entrySet()) sb.append(e.getKey()).append(": ").append(e.getValue()).append("\r\n");
        sb.append("Content-Length: ").append(length).append("\r\nConnection: close\r\n\r\n");
        ex.out.write(sb.toString().getBytes("ISO-8859-1"));
    }

    @Before
    public void start() throws Exception {
        new Random(42).nextBytes(payload);
        server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
        base = "http://127.0.0.1:" + server.getLocalPort();
        context("/json", ex -> send(ex, 200, "{\"ok\":true}".getBytes()));
        context("/huge", ex -> send(ex, 200, new byte[200_000]));
        context("/missing", ex -> send(ex, 404, new byte[0]));
        context("/apk", this::serveRanged);
        context("/apk-no-range", ex -> send(ex, 200, payload));
        context("/apk-longer", ex -> send(ex, 200, concat(payload, new byte[10])));
        context("/apk-cut", ex -> {
            head(ex, 200, payload.length);
            ex.out.write(payload, 0, 100_000);
            ex.out.flush();
        });
        context("/redir1", ex -> redirect(ex, base + "/redir2"));
        context("/redir2", ex -> redirect(ex, base + "/apk"));
        context("/redir-out", ex -> redirect(ex, "http://example.com/evil.apk"));
        context("/loop", ex -> redirect(ex, base + "/loop"));
        Thread t = new Thread(() -> {
            while (!server.isClosed()) {
                try {
                    Socket s = server.accept();
                    new Thread(() -> serve(s)).start();
                } catch (IOException e) {
                    return;
                }
            }
        });
        t.setDaemon(true);
        t.start();
        http = new HttpDownloader(new HostPolicy(true), "test");
    }

    @After
    public void stop() throws IOException {
        server.close();
    }

    private static byte[] concat(byte[] a, byte[] b) {
        byte[] r = new byte[a.length + b.length];
        System.arraycopy(a, 0, r, 0, a.length);
        System.arraycopy(b, 0, r, a.length, b.length);
        return r;
    }

    private static void send(Ex ex, int code, byte[] body) throws IOException {
        head(ex, code, body.length);
        ex.out.write(body);
    }

    private static void redirect(Ex ex, String to) throws IOException {
        ex.resHeaders.put("Location", to);
        head(ex, 302, 0);
    }

    private void serveRanged(Ex ex) throws IOException {
        String range = ex.requestHeader("Range");
        lastRange.set(range);
        if (range == null) {
            send(ex, 200, payload);
            return;
        }
        long from = Long.parseLong(range.substring(6, range.indexOf('-')));
        byte[] part = new byte[(int) (payload.length - from)];
        System.arraycopy(payload, (int) from, part, 0, part.length);
        ex.resHeaders.put("Content-Range", "bytes " + from + "-" + (payload.length - 1) + "/" + payload.length);
        send(ex, 206, part);
    }

    private void expect(String code, Runnable r) {
        try {
            r.run();
            fail("expected " + code);
        } catch (RuntimeException e) {
            Throwable c = e.getCause();
            assertTrue(String.valueOf(c), c instanceof UpdateException);
            assertEquals(code, ((UpdateException) c).code);
        }
    }

    private void download(String path, File part, long size) {
        try {
            http.download(base + path, part, size, null, null);
        } catch (UpdateException e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    public void fetchesSmallText() throws Exception {
        assertEquals("{\"ok\":true}", http.fetchString(base + "/json", 1000));
    }

    @Test
    public void refusesTooLargeTextAndErrors() {
        try {
            http.fetchString(base + "/huge", 1000);
            fail();
        } catch (UpdateException e) {
            assertEquals("manifest", e.code);
        }
        try {
            http.fetchString(base + "/missing", 1000);
            fail();
        } catch (UpdateException e) {
            assertEquals("manifest", e.code);
        }
    }

    @Test
    public void downloadsFollowingAllowedRedirects() throws Exception {
        File part = tmp.newFile("a.part");
        part.delete();
        http.download(base + "/redir1", part, payload.length, null, null);
        assertArrayEquals(payload, Files.readAllBytes(part.toPath()));
    }

    @Test
    public void refusesRedirectsToOtherHosts() throws Exception {
        File part = new File(tmp.getRoot(), "b.part");
        try {
            http.download(base + "/redir-out", part, payload.length, null, null);
            fail();
        } catch (UpdateException e) {
            assertEquals("host", e.code);
        }
        assertFalse(part.exists());
    }

    @Test
    public void releasePolicyRefusesPlainHttp() throws Exception {
        HttpDownloader strict = new HttpDownloader(new HostPolicy(false), "test");
        try {
            strict.fetchString(base + "/json", 100);
            fail();
        } catch (UpdateException e) {
            assertEquals("host", e.code);
        }
    }

    @Test
    public void stopsRedirectLoops() throws Exception {
        try {
            http.fetchString(base + "/loop", 100);
            fail();
        } catch (UpdateException e) {
            assertEquals("network", e.code);
        }
    }

    @Test
    public void resumesFromPartialFile() throws Exception {
        File part = new File(tmp.getRoot(), "c.part");
        Files.write(part.toPath(), java.util.Arrays.copyOf(payload, 120_000));
        http.download(base + "/apk", part, payload.length, null, null);
        assertEquals("bytes=120000-", lastRange.get());
        assertArrayEquals(payload, Files.readAllBytes(part.toPath()));
    }

    @Test
    public void restartsWhenServerIgnoresRange() throws Exception {
        File part = new File(tmp.getRoot(), "d.part");
        Files.write(part.toPath(), java.util.Arrays.copyOf(payload, 50_000));
        http.download(base + "/apk-no-range", part, payload.length, null, null);
        assertArrayEquals(payload, Files.readAllBytes(part.toPath()));
    }

    @Test
    public void reportsProgressUpToTotal() throws Exception {
        File part = new File(tmp.getRoot(), "e.part");
        final long[] last = {0};
        http.download(base + "/apk", part, payload.length, (d, t) -> last[0] = d, null);
        assertEquals(payload.length, last[0]);
    }

    @Test
    public void tooManyBytesIsASizeError() throws Exception {
        File part = new File(tmp.getRoot(), "f.part");
        try {
            http.download(base + "/apk-longer", part, payload.length, null, null);
            fail();
        } catch (UpdateException e) {
            assertEquals("size", e.code);
        }
        assertFalse(part.exists());
    }

    @Test
    public void droppedConnectionKeepsPartialFileForResume() throws Exception {
        File part = new File(tmp.getRoot(), "g.part");
        try {
            http.download(base + "/apk-cut", part, payload.length, null, null);
            fail();
        } catch (UpdateException e) {
            assertEquals("network", e.code);
        }
        assertTrue(part.length() > 0 && part.length() < payload.length);
        // Next attempt against the ranged endpoint completes it.
        http.download(base + "/apk", part, payload.length, null, null);
        assertArrayEquals(payload, Files.readAllBytes(part.toPath()));
    }

    @Test
    public void cancelStopsTheDownload() throws Exception {
        File part = new File(tmp.getRoot(), "h.part");
        try {
            http.download(base + "/apk", part, payload.length, null, () -> true);
            fail();
        } catch (UpdateException e) {
            assertEquals("cancelled", e.code);
        }
    }

    @Test
    public void contentRangeParsing() {
        assertEquals(100, HttpDownloader.contentRangeStart("bytes 100-999/1000"));
        assertEquals(-1, HttpDownloader.contentRangeStart("items 1-2/3"));
        assertEquals(-1, HttpDownloader.contentRangeStart(null));
    }
}
