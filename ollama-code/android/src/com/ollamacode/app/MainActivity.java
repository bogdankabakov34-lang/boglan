package com.ollamacode.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQ = 1001;
    private static final String PREFS_NAME = "ollamacode_prefs";
    private static final String HOME_ASSET_URL = "file:///android_asset/index.html";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioPool = Executors.newCachedThreadPool();
    private final AtomicBoolean activeStreamCancel = new AtomicBoolean(false);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#161616"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#161616"));
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new AndroidBridge(), "OllamaCodeAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme) || "file".equalsIgnoreCase(scheme)) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // When connected to a desktop OllamaCode server over LAN, inject a tiny floating return chip
                if (url != null && !url.startsWith("file:///android_asset/")) {
                    String injectBackBtn =
                            "(function(){if(document.getElementById('ocAndroidHomeBtn'))return;" +
                            "var b=document.createElement('button');b.id='ocAndroidHomeBtn';b.textContent='📱 Серверы';" +
                            "b.style.cssText='position:fixed;bottom:14px;left:12px;z-index:99999;background:#1e1e1e;color:#7aa2f7;" +
                            "border:1px solid #3a3a3a;border-radius:999px;padding:6px 11px;font-size:11.5px;opacity:0.86;box-shadow:0 4px 16px rgba(0,0,0,0.45);';" +
                            "b.onclick=function(){if(window.OllamaCodeAndroid)window.OllamaCodeAndroid.goHome();};" +
                            "document.body.appendChild(b);})();";
                    view.evaluateJavascript(injectBackBtn, null);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    String failedUrl = request.getUrl() != null ? request.getUrl().toString() : "";
                    if (!failedUrl.startsWith("file:///android_asset/")) {
                        Toast.makeText(MainActivity.this,
                                "Не удалось открыть ПК-сервер (" + failedUrl + "). Проверьте --lan и Wi-Fi.",
                                Toast.LENGTH_LONG).show();
                        view.loadUrl(HOME_ASSET_URL);
                    }
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                mainHandler.post(() -> {
                    try {
                        request.grant(request.getResources());
                    } catch (Exception ignored) {
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(intent, FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                try {
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    req.setMimeType(mimeType);
                    req.addRequestHeader("User-Agent", userAgent);
                    String filename = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    req.setTitle(filename);
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename);
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(req);
                        Toast.makeText(MainActivity.this, "Сохранение в Downloads: " + filename, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Ошибка загрузки: " + e.getMessage(), Toast.LENGTH_SHORT).show();
                }
            }
        });

        root.addView(webView);
        setContentView(root);

        initTts();
        webView.loadUrl(HOME_ASSET_URL);
    }

    private void initTts() {
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int res = tts.setLanguage(new Locale("ru", "RU"));
                if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts.setLanguage(Locale.US);
                }
                ttsReady = true;
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null) {
            String cur = webView.getUrl();
            if (webView.canGoBack()) {
                webView.goBack();
                return true;
            }
            if (cur != null && !cur.startsWith("file:///android_asset/")) {
                webView.loadUrl(HOME_ASSET_URL);
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        activeStreamCancel.set(true);
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {
            }
        }
        ioPool.shutdownNow();
        super.onDestroy();
    }

    private String getLocalIpAddress() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces == null) return "";
            for (NetworkInterface ni : Collections.list(ifaces)) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress addr : Collections.list(ni.getInetAddresses())) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return "";
    }

    private void emitJs(final String js) {
        mainHandler.post(() -> {
            if (webView != null) {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    private static JSONObject probeEndpoint(String urlStr, int timeoutMs) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestMethod("GET");
            int code = conn.getResponseCode();
            if (code != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null && sb.length() < 8192) {
                    sb.append(line);
                }
            }
            return new JSONObject(sb.toString());
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    public class AndroidBridge {
        @JavascriptInterface
        public String getDeviceInfo() {
            try {
                JSONObject o = new JSONObject();
                o.put("manufacturer", Build.MANUFACTURER);
                o.put("model", Build.MODEL);
                o.put("androidVersion", Build.VERSION.RELEASE);
                o.put("sdkInt", Build.VERSION.SDK_INT);
                o.put("abi", Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "unknown");
                o.put("localIp", getLocalIpAddress());
                o.put("appVersion", "1.5.0");
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public String getSavedConfig() {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            return sp.getString("config_json", "{}");
        }

        @JavascriptInterface
        public void saveConfig(String json) {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            sp.edit().putString("config_json", json == null ? "{}" : json).apply();
        }

        @JavascriptInterface
        public void openPcUrl(final String url) {
            mainHandler.post(() -> {
                if (webView != null && url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    webView.loadUrl(url);
                }
            });
        }

        @JavascriptInterface
        public void goHome() {
            mainHandler.post(() -> {
                if (webView != null) {
                    webView.loadUrl(HOME_ASSET_URL);
                }
            });
        }

        @JavascriptInterface
        public void speakText(final String text) {
            if (ttsReady && tts != null && text != null && !text.trim().isEmpty()) {
                tts.speak(text.trim(), TextToSpeech.QUEUE_FLUSH, null, "oc-tts");
            }
        }

        @JavascriptInterface
        public void stopSpeak() {
            if (tts != null) {
                try {
                    tts.stop();
                } catch (Exception ignored) {
                }
            }
        }

        @JavascriptInterface
        public void cancelStream() {
            activeStreamCancel.set(true);
        }

        @JavascriptInterface
        public void scanLanAsync(final String callbackName) {
            ioPool.execute(() -> {
                JSONArray found = new JSONArray();
                List<String> targets = new ArrayList<>();
                targets.add("127.0.0.1");
                String myIp = getLocalIpAddress();
                if (myIp != null && myIp.contains(".")) {
                    int lastDot = myIp.lastIndexOf('.');
                    String prefix = myIp.substring(0, lastDot + 1);
                    for (int i = 1; i <= 254; i++) {
                        targets.add(prefix + i);
                    }
                }

                ExecutorService scanPool = Executors.newFixedThreadPool(32);
                List<Future<List<JSONObject>>> futures = new ArrayList<>();
                for (final String ip : targets) {
                    futures.add(scanPool.submit(() -> {
                        List<JSONObject> hits = new ArrayList<>();
                        int timeout = "127.0.0.1".equals(ip) ? 260 : 200;
                        // 1. Probe OllamaCode Desktop (--lan) on :3456
                        JSONObject oc = probeEndpoint("http://" + ip + ":3456/api/ping", timeout);
                        if (oc != null && "ollamacode".equals(oc.optString("app"))) {
                            JSONObject item = new JSONObject();
                            item.put("type", "ollamacode");
                            item.put("url", "http://" + ip + ":3456");
                            item.put("name", oc.optString("hostname", ip) + " (OllamaCode " + oc.optString("version", "") + ")");
                            item.put("platform", oc.optString("platform", "") + "/" + oc.optString("arch", ""));
                            hits.add(item);
                        }
                        // 2. Probe Ollama API on :11434 (Termux on phone OR PC Ollama)
                        JSONObject ol = probeEndpoint("http://" + ip + ":11434/api/tags", timeout);
                        if (ol != null && ol.has("models")) {
                            JSONObject item = new JSONObject();
                            item.put("type", "ollama");
                            item.put("url", "http://" + ip + ":11434");
                            int count = ol.optJSONArray("models") != null ? ol.optJSONArray("models").length() : 0;
                            item.put("name", ("127.0.0.1".equals(ip) ? "Этот телефон (Termux Ollama)" : "Ollama " + ip) + " · " + count + " мод.");
                            hits.add(item);
                        }
                        return hits;
                    }));
                }

                for (Future<List<JSONObject>> f : futures) {
                    try {
                        List<JSONObject> list = f.get();
                        if (list != null) {
                            for (JSONObject obj : list) {
                                found.put(obj);
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }
                scanPool.shutdownNow();
                final String payload = JSONObject.quote(found.toString());
                emitJs("window." + callbackName + " && window." + callbackName + "(JSON.parse(" + payload + "));");
            });
        }

        @JavascriptInterface
        public void httpRequestAsync(final String reqId, final String urlStr, final String method, final String body) {
            ioPool.execute(() -> {
                HttpURLConnection conn = null;
                JSONObject res = new JSONObject();
                try {
                    URL url = new URL(urlStr);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(6000);
                    conn.setReadTimeout(20000);
                    conn.setRequestMethod(method == null || method.isEmpty() ? "GET" : method);
                    if (body != null && !body.isEmpty()) {
                        conn.setDoOutput(true);
                        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                        try (OutputStream os = conn.getOutputStream()) {
                            os.write(body.getBytes(StandardCharsets.UTF_8));
                        }
                    }
                    int code = conn.getResponseCode();
                    InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    StringBuilder sb = new StringBuilder();
                    if (is != null) {
                        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = br.readLine()) != null) {
                                sb.append(line).append('\n');
                            }
                        }
                    }
                    res.put("ok", code >= 200 && code < 300);
                    res.put("status", code);
                    res.put("body", sb.toString());
                } catch (Exception e) {
                    try {
                        res.put("ok", false);
                        res.put("error", e.getMessage());
                    } catch (Exception ignored) {
                    }
                } finally {
                    if (conn != null) conn.disconnect();
                }
                final String quoted = JSONObject.quote(res.toString());
                emitJs("window.__ocHttpResolve && window.__ocHttpResolve(" + JSONObject.quote(reqId) + ", JSON.parse(" + quoted + "));");
            });
        }

        @JavascriptInterface
        public void httpStreamChatAsync(final String reqId, final String urlStr, final String body) {
            httpStreamWithHeadersAsync(reqId, urlStr, body, "{}");
        }

        @JavascriptInterface
        public void httpStreamWithHeadersAsync(final String reqId, final String urlStr, final String body, final String headersJson) {
            activeStreamCancel.set(false);
            ioPool.execute(() -> {
                HttpURLConnection conn = null;
                try {
                    URL url = new URL(urlStr);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(120000);
                    conn.setRequestMethod("POST");
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    conn.setRequestProperty("Accept", "text/event-stream, application/x-ndjson, application/json");
                    if (headersJson != null && !headersJson.isEmpty()) {
                        try {
                            JSONObject hdrs = new JSONObject(headersJson);
                            Iterator<String> keys = hdrs.keys();
                            while (keys.hasNext()) {
                                String k = keys.next();
                                String v = hdrs.optString(k, "");
                                if (k != null && !k.isEmpty() && !v.isEmpty()) {
                                    conn.setRequestProperty(k, v);
                                }
                            }
                        } catch (Exception ignored) {
                        }
                    }
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write((body == null ? "{}" : body).getBytes(StandardCharsets.UTF_8));
                    }
                    int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) {
                        emitJs("window.__ocStreamEvent && window.__ocStreamEvent(" + JSONObject.quote(reqId) + ", 'error', " + JSONObject.quote("HTTP " + code) + ");");
                        return;
                    }
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) {
                            if (activeStreamCancel.get()) break;
                            if (line.trim().isEmpty()) continue;
                            emitJs("window.__ocStreamEvent && window.__ocStreamEvent(" + JSONObject.quote(reqId) + ", 'line', " + JSONObject.quote(line) + ");");
                        }
                    }
                    emitJs("window.__ocStreamEvent && window.__ocStreamEvent(" + JSONObject.quote(reqId) + ", 'done', '');");
                } catch (Exception e) {
                    emitJs("window.__ocStreamEvent && window.__ocStreamEvent(" + JSONObject.quote(reqId) + ", 'error', " + JSONObject.quote(String.valueOf(e.getMessage())) + ");");
                } finally {
                    if (conn != null) conn.disconnect();
                }
            });
        }
    }
}
