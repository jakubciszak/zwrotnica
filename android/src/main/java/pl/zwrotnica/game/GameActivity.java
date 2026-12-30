package pl.zwrotnica.game;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Bundled offline game; explicit online mode can contact only the Switchyard API. */
public class GameActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String API_HOST = "switchyard.srv1201847.hstgr.cloud";
    private static final String URL = "https://" + HOST + "/assets/index.html";
    private WebView game;
    private WebMessagePort nativePort;
    private String pendingProof;
    private boolean nativeReady;
    private String pendingCoopInvite;
    private boolean invitePageReady;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        if (!isPlayGamesPilot()) acceptReturn(getIntent());
        acceptCoopInvite(getIntent());
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(120, 207, 220));
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportZoom(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() && "GET".equals(request.getMethod()) && isPlayListing(uri)) {
                    // Delegate installation to the official Play Store only.
                    // No APK download, sideload prompt or arbitrary external URL.
                    try {
                        Intent store = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + getPackageName()));
                        store.setPackage("com.android.vending");
                        startActivity(store);
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(GameActivity.this, "Google Play unavailable / Google Play niedostępny", Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                if (!isPlayGamesPilot() && request.isForMainFrame() && request.hasGesture() && "GET".equals(request.getMethod()) && isGoogleLaunch(uri)) {
                    // Google rejects embedded webviews. A direct user click may open
                    // only our one-time HTTPS sign-in launch page in the system browser.
                    try {
                        Intent external = new Intent(Intent.ACTION_VIEW, uri);
                        external.addCategory(Intent.CATEGORY_BROWSABLE);
                        startActivity(external);
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(GameActivity.this, "Open a browser / Otwórz przeglądarkę", Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                return !isLocal(uri) || !"/assets/index.html".equals(uri.getPath());
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                invitePageReady = false;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (URL.equals(url) || (isPlayGamesPilot() && isPilotEntry(url))) {
                    if (!isPlayGamesPilot()) connectGoogleChannel();
                    onGamePageReady(view);
                    invitePageReady = true;
                    deliverCoopInvite();
                }
                Uri page = Uri.parse(url);
                if (isLocal(page) && "/assets/index.html".equals(page.getPath())) publishReleaseFacts();
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isApi(uri) && uri.getPath().startsWith("/api/v1/postcards")) {
                    return !request.isForMainFrame() && "GET".equals(request.getMethod()) && isPostcardContent(uri) ? null : missing();
                }
                if (isApi(uri) && !request.isForMainFrame()) {
                    if (isPlayGamesPilot() && !uri.getPath().matches("/api/v1/family/(daily|create|join|room|result|attempt|live|coop/(create|join|action|room))") && !(isPlayGamesStore() && "GET".equals(request.getMethod()) && "/api/v1/play-release".equals(uri.getPath()) && uri.getQuery()==null)) return missing();
                    return null;
                }
                if (!isLocal(uri) || !"GET".equals(request.getMethod())) return missing();
                final String path = uri.getPath();
                final String mime;
                if ("/assets/index.html".equals(path)) mime = "text/html";
                else if ("/assets/style.css".equals(path) || "/assets/campaign-map.css".equals(path) || "/assets/international-map.css".equals(path) || "/assets/online.css".equals(path)) mime = "text/css";
                else if ("/assets/i18n.js".equals(path) || "/assets/levels.js".equals(path)
                    || "/assets/land.js".equals(path) || "/assets/art.js".equals(path)
                    || "/assets/icons.js".equals(path) || "/assets/game.js".equals(path)
                    || "/assets/campaigns.js".equals(path) || "/assets/locomotives.js".equals(path)
                    || "/assets/locomotive-art.js".equals(path) || "/assets/countries.js".equals(path) || "/assets/international-locomotives.js".equals(path) || "/assets/international-locomotive-art.js".equals(path) || "/assets/country-map.js".equals(path) || "/assets/driver.js".equals(path) || "/assets/driver-art.js".equals(path) || "/assets/online.js".equals(path)) mime = "application/javascript";
                else if (isPlayGamesPilot() && ("/assets/play-games-backup.js".equals(path) || "/assets/play-games-pilot-mode.js".equals(path))) mime = "application/javascript";
                else if (path != null && path.matches("/assets/postcard-[a-z-]+\\.webp")) mime = "image/webp";
                else return missing();
                try {
                    InputStream data = getAssets().open(path.substring("/assets/".length()));
                    Map<String,String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-store");
                    headers.put("X-Content-Type-Options", "nosniff");
                    headers.put("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https://switchyard.srv1201847.hstgr.cloud; base-uri 'none'; form-action 'none'");
                    return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "UTF-8", 200, "OK", headers, data);
                } catch (IOException ignored) { return missing(); }
            }
        });
        if (Build.VERSION.SDK_INT >= 28) game.setOnApplyWindowInsetsListener((view, insets) -> {
            android.view.DisplayCutout cutout = insets.getDisplayCutout();
            view.setPadding(cutout == null ? 0 : cutout.getSafeInsetLeft(),
                cutout == null ? 0 : cutout.getSafeInsetTop(),
                cutout == null ? 0 : cutout.getSafeInsetRight(),
                cutout == null ? 0 : cutout.getSafeInsetBottom());
            return insets;
        });
        setContentView(game);
        immersive();
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        game.loadUrl(URL);
    }

    // The production Activity deliberately supplies no Play Games bridge.
    protected boolean isPlayGamesPilot() { return false; }
    protected boolean isPlayGamesStore() { return false; }
    protected static boolean isPilotEntry(String url) {
        return URL.equals(url) || (URL+"?lang=pl").equals(url) || (URL+"?lang=en").equals(url);
    }
    protected void onGamePageReady(WebView view) {}

    // A message port is delivered only to the bundled game's origin. Unlike a global
    // JavaScript interface, no public Java methods are exposed to WebView frames.
    // Send only local boolean installation facts, not raw timestamps or
    // identifiers, to the bundled page. No networking or new SDK is involved.
    private void publishReleaseFacts() {
        try {
            PackageManager manager = getPackageManager();
            PackageInfo info = manager.getPackageInfo(getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
            boolean updated = info.lastUpdateTime > info.firstInstallTime;
            String installer;
            if (Build.VERSION.SDK_INT >= 30) installer = manager.getInstallSourceInfo(getPackageName()).getInstallingPackageName();
            else installer = manager.getInstallerPackageName(getPackageName());
            boolean play = "com.android.vending".equals(installer);
            String message = "switchyard-native-release:" + code + ":" + (updated ? 1 : 0) + ":" + (play ? 1 : 0);
            game.postWebMessage(new WebMessage(message), Uri.parse("https://" + HOST));
        } catch (PackageManager.NameNotFoundException | SecurityException ignored) {
            // Local changelog remains available even if package information fails.
        }
    }
    private static boolean isPlayListing(Uri uri) {
        return "https://play.google.com/store/apps/details?id=pl.zwrotnica.game".equals(uri.toString());
    }
    private void connectGoogleChannel() {
        if (nativePort != null) nativePort.close();
        nativeReady = false;
        WebMessagePort[] ports = game.createWebMessageChannel();
        nativePort = ports[0];
        nativePort.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                if (port != nativePort || game == null || !URL.equals(game.getUrl())) return;
                String value = message.getData();
                if ("ready".equals(value)) { nativeReady = true; deliverReturn(); return; }
                if (value == null || !value.startsWith("launch:")) return;
                Uri uri = Uri.parse(value.substring(7));
                if (!isGoogleLaunch(uri)) return;
                try {
                    Intent external = new Intent(Intent.ACTION_VIEW, uri);
                    external.addCategory(Intent.CATEGORY_BROWSABLE);
                    startActivity(external);
                } catch (ActivityNotFoundException e) {
                    nativePort.postMessage(new WebMessage("unavailable"));
                }
            }
        });
        game.postWebMessage(new WebMessage("switchyard-native-google", new WebMessagePort[] { ports[1] }), Uri.parse("https://" + HOST));
    }
    private void acceptReturn(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null || !isApi(uri) || !API_HOST.equals(uri.getEncodedAuthority())
                || !"/api/v1/auth/google/app-return".equals(uri.getEncodedPath())
                || uri.getEncodedFragment() != null || uri.getEncodedQuery() == null
                || !uri.getEncodedQuery().matches("proof=[A-Za-z0-9_-]{43}")) return;
        pendingProof = uri.getEncodedQuery().substring(6);
        // Do not retain inbound one-time proof in Activity intent state.
        intent.setData(null);
        deliverReturn();
    }
    private void deliverReturn() {
        if (nativeReady && nativePort != null && pendingProof != null) {
            String proof = pendingProof; pendingProof = null;
            nativePort.postMessage(new WebMessage("proof:" + proof));
        }
    }
    private void acceptCoopInvite(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null || !"https".equals(uri.getScheme())
                || !"zwrotnica.miedzykodem.dev".equals(uri.getEncodedAuthority())
                || !"/coop".equals(uri.getEncodedPath()) || uri.getEncodedFragment() != null
                || uri.getEncodedQuery() == null || !uri.getEncodedQuery().matches("code=[0-9a-f]{16}")) return;
        pendingCoopInvite = uri.getEncodedQuery().substring(5);
        intent.setData(null);
        deliverCoopInvite();
    }
    private void deliverCoopInvite() {
        if (!invitePageReady || game == null || pendingCoopInvite == null
                || !(URL.equals(game.getUrl()) || (isPlayGamesPilot() && isPilotEntry(game.getUrl())))) return;
        String code = pendingCoopInvite; pendingCoopInvite = null;
        game.postWebMessage(new WebMessage("switchyard-coop-invite:" + code), Uri.parse("https://" + HOST));
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!isPlayGamesPilot()) acceptReturn(intent);
        acceptCoopInvite(intent);
    }
    private static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) &&
            uri.getPort() == -1 && uri.getUserInfo() == null;
    }
    private static boolean isApi(Uri uri) {
        return "https".equals(uri.getScheme()) && API_HOST.equals(uri.getHost()) &&
            uri.getPort() == -1 && uri.getUserInfo() == null && uri.getPath() != null &&
            uri.getPath().startsWith("/api/");
    }
    private static boolean isPostcardContent(Uri uri) {
        return isApi(uri) && API_HOST.equals(uri.getEncodedAuthority()) && uri.getEncodedQuery() == null && uri.getEncodedFragment() == null &&
            ("/api/v1/postcards/manifest".equals(uri.getEncodedPath()) || uri.getEncodedPath().matches("/api/v1/postcards/assets/[0-9a-f]{64}\\.webp"));
    }
    private static boolean isGoogleLaunch(Uri uri) {
        return isApi(uri) && API_HOST.equals(uri.getEncodedAuthority()) && "/api/v1/auth/google/browser".equals(uri.getEncodedPath()) &&
            uri.getEncodedFragment() == null && uri.getEncodedQuery() != null &&
            uri.getEncodedQuery().matches("launch=[A-Za-z0-9_-]{43}");
    }
    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            java.util.Collections.emptyMap(),
            new ByteArrayInputStream("Not found".getBytes(StandardCharsets.UTF_8)));
    }
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }
    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        immersive();
        if (game != null) game.requestApplyInsets();
    }
    @Override protected void onPause() {
        if (game != null) {
            game.evaluateJavascript("if(typeof pauseGame==='function' && ['count','run'].includes(mode)) pauseGame();", null);
            game.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (game != null) game.onResume();
        immersive();
    }
    private void handleBack() {
        if (game == null) { finish(); return; }
        game.evaluateJavascript("(function(){if(typeof pauseGame!=='function')return false;"
            + "if(window.SwitchyardOnline && typeof SwitchyardOnline.closeIfOpen==='function' && SwitchyardOnline.closeIfOpen())return true;"
            + "if(!mobileOptions.hidden){showMobileMenu(false);return true;}"
            + "if(modal.open){requestModalClose();return true;}"
            + "if(closeWorkshopPanel())return true;"
            + "if(!homeVisible()){showHome();return true;}return false;})()",
            handled -> { if (!"true".equals(handled)) finish(); });
    }
    @Override public void onBackPressed() { handleBack(); }
    @Override protected void onDestroy() {
        if (nativePort != null) { nativePort.close(); nativePort = null; }
        if (game != null) { game.destroy(); game = null; }
        super.onDestroy();
    }
}
