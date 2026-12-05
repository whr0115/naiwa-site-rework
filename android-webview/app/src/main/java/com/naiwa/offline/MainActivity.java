package com.naiwa.offline;

import android.app.Activity;
import android.content.res.AssetFileDescriptor;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * 纯离线 WebView 壳：把 assets/www/ 映射到
 * https://appassets.androidplatform.net/assets/www/
 *
 * 不依赖 AndroidX / AppCompat / androidx.webkit，只用 Android 框架本身，
 * 所以零外部依赖也能用 aapt2 + d8 + apksigner 手工打包（见 standalone/build-apk.sh）。
 *
 * 用 https 虚拟域名而不是 file://，是为了让 fetch('./公告.txt')、
 * fuguo/words.json、localStorage、音频自动播放都和跑在服务器上时一致。
 * 整个 APK 不申请 INTERNET 权限，装了也连不上网 —— 后端确实不存在。
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String PREFIX = "/assets/www/";
    private static final String START = "https://" + HOST + PREFIX + "index.html";

    private WebView web;
    private MediaPlayer bgm;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // localStorage：所有游戏存档都靠它
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);   // BGM / 片头能自动播
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return serve(req);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                // 只放行包内资源，外链一律不跳（离线包本来也没有外链）
                return !HOST.equals(req.getUrl().getHost());
            }
        });

        if (savedInstanceState == null) web.loadUrl(START);
        startBgm();   // 打开应用就播 1.mp3，循环；页面切换也不会断
    }

    /**
     * 启动 BGM：用原生 MediaPlayer 而不是网页 <audio>，
     * 这样从主页跳进任意游戏页面都不会中断，也不依赖 WebView 的自动播放策略。
     * 音频文件就是用户给的 1.mp3，放在 assets/www/1.mp3。
     * 文件缺失时静默跳过，不影响应用启动。
     */
    private void startBgm() {
        try {
            if (bgm != null) return;
            bgm = new MediaPlayer();
            AssetFileDescriptor afd = getAssets().openFd("www/1.mp3");
            bgm.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            bgm.setLooping(true);
            bgm.setVolume(0.65f, 0.65f);
            bgm.prepare();
            bgm.start();
        } catch (Exception e) {
            bgm = null;   // 没放 1.mp3 也照常进游戏
        }
    }

    /** 把虚拟 URL 翻译成 assets/www/ 下的真实文件 */
    private WebResourceResponse serve(WebResourceRequest req) {
        String host = req.getUrl().getHost();
        String path = req.getUrl().getPath();
        if (!HOST.equals(host) || path == null || !path.startsWith(PREFIX)) return null;
        String rel = path.substring(PREFIX.length());
        if (rel.isEmpty() || rel.endsWith("/")) rel += "index.html";
        // 去掉查询串和片段
        int q = rel.indexOf('?'); if (q >= 0) rel = rel.substring(0, q);
        int h = rel.indexOf('#'); if (h >= 0) rel = rel.substring(0, h);
        // 防目录穿越
        if (rel.contains("..") || rel.startsWith("/")) return notFound();
        try {
            InputStream is = getAssets().open("www/" + rel);
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse(mimeOf(rel), "utf-8", 200, "OK", headers, is);
        } catch (IOException e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                headers, new java.io.ByteArrayInputStream("404".getBytes()));
    }

    private static String mimeOf(String name) {
        String n = name.toLowerCase(Locale.US);
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".js") || n.endsWith(".mjs")) return "application/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".gif")) return "image/gif";
        if (n.endsWith(".ico")) return "image/x-icon";
        if (n.endsWith(".mp3")) return "audio/mpeg";
        if (n.endsWith(".mp4")) return "video/mp4";
        if (n.endsWith(".webm")) return "video/webm";
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".woff")) return "font/woff";
        if (n.endsWith(".ttf") || n.endsWith(".otf")) return "font/ttf";
        if (n.endsWith(".txt") || n.endsWith(".md")) return "text/plain";
        return "application/octet-stream";
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onRestoreInstanceState(Bundle savedInstanceState) {
        super.onRestoreInstanceState(savedInstanceState);
        web.restoreState(savedInstanceState);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override protected void onPause() {
        super.onPause(); web.onPause();
        // 只暂停不释放：回到前台接着播；localStorage 也原样留在应用数据里
        if (bgm != null) { try { bgm.pause(); } catch (Exception ignored) {} }
    }
    @Override protected void onResume() {
        super.onResume(); web.onResume();
        if (bgm != null) { try { bgm.start(); } catch (Exception ignored) {} }
        else startBgm();
    }
    @Override protected void onDestroy() {
        if (bgm != null) { try { bgm.stop(); bgm.release(); } catch (Exception ignored) {} bgm = null; }
        web.destroy(); web = null; super.onDestroy();
    }
}
