package io.github.ccaannozturk.regenboogland;

import android.content.res.AssetManager;
import android.webkit.WebResourceResponse;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Serves the bundled web app from assets with correct MIME types. Never reaches outside assets. */
final class AssetPathHandler implements WebViewAssetLoader.PathHandler {
    private final AssetManager assets;

    AssetPathHandler(AssetManager assets) {
        this.assets = assets;
    }

    @Nullable
    @Override
    public WebResourceResponse handle(@NonNull String path) {
        String p = path;
        if (p.isEmpty() || p.endsWith("/")) p = p + "index.html";
        if (p.contains("..") || p.contains("\\") || p.startsWith("/")) return notFound();
        try {
            InputStream in = assets.open(p, AssetManager.ACCESS_STREAMING);
            String mime = MimeTypes.forPath(p);
            Map<String, String> h = new HashMap<>();
            h.put("X-Content-Type-Options", "nosniff");
            h.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime, MimeTypes.encodingFor(mime), 200, "OK", h, in);
        } catch (IOException e) {
            return notFound();
        }
    }

    static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(),
                new ByteArrayInputStream(new byte[0]));
    }

    static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new HashMap<>(),
                new ByteArrayInputStream(new byte[0]));
    }
}
