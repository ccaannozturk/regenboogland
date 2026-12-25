package io.github.ccaannozturk.regenboogland.update;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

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
import java.nio.file.Files;
import java.util.Random;
import java.util.concurrent.atomic.AtomicReference;

public class HttpDownloaderTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    private HttpServer server;
    private String base;
    private final byte[] payload = new byte[300_000];
    private final AtomicReference<String> lastRange = new AtomicReference<>();
    private HttpDownloader http;

    @Before
    public void start() throws Exception {
        new Random(42).nextBytes(payload);
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        base = "http://127.0.0.1:" + server.getAddress().getPort();
        server.createContext("/json", ex -> send(ex, 200, "{\"ok\":true}".getBytes()));
        server.createContext("/huge", ex -> send(ex, 200, new byte[200_000]));
        server.createContext("/missing", ex -> send(ex, 404, new byte[0]));
        server.createContext("/apk", this::serveRanged);
        server.createContext("/apk-no-range", ex -> send(ex, 200, payload));
        server.createContext("/apk-longer", ex -> send(ex, 200, concat(payload, new byte[10])));
        server.createContext("/apk-cut", ex -> {
            ex.getResponseHeaders().add("Content-Length", String.valueOf(payload.length));
            ex.sendResponseHeaders(200, payload.length);
            OutputStream o = ex.getResponseBody();
            o.write(payload, 0, 100_000);
            o.flush();
            ex.close();
        });
        server.createContext("/redir1", ex -> redirect(ex, base + "/redir2"));
        server.createContext("/redir2", ex -> redirect(ex, base + "/apk"));
        server.createContext("/redir-out", ex -> redirect(ex, "http://example.com/evil.apk"));
        server.createContext("/loop", ex -> redirect(ex, base + "/loop"));
        server.start();
        http = new HttpDownloader(new HostPolicy(true), "test");
    }

    @After
    public void stop() {
        server.stop(0);
    }

    private static byte[] concat(byte[] a, byte[] b) {
        byte[] r = new byte[a.length + b.length];
        System.arraycopy(a, 0, r, 0, a.length);
        System.arraycopy(b, 0, r, a.length, b.length);
        return r;
    }

    private static void send(HttpExchange ex, int code, byte[] body) throws IOException {
        ex.sendResponseHeaders(code, body.length == 0 ? -1 : body.length);
        if (body.length > 0) ex.getResponseBody().write(body);
        ex.close();
    }

    private static void redirect(HttpExchange ex, String to) throws IOException {
        ex.getResponseHeaders().add("Location", to);
        ex.sendResponseHeaders(302, -1);
        ex.close();
    }

    private void serveRanged(HttpExchange ex) throws IOException {
        String range = ex.getRequestHeaders().getFirst("Range");
        lastRange.set(range);
        if (range == null) {
            send(ex, 200, payload);
            return;
        }
        long from = Long.parseLong(range.substring(6, range.indexOf('-')));
        byte[] part = new byte[(int) (payload.length - from)];
        System.arraycopy(payload, (int) from, part, 0, part.length);
        ex.getResponseHeaders().add("Content-Range", "bytes " + from + "-" + (payload.length - 1) + "/" + payload.length);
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
