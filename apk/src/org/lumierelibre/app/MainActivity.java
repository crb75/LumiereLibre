package org.lumierelibre.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Lumière Libre pour Android : la page web du projet, copiée telle quelle dans assets/www, affichée
 * en plein écran dans une WebView.
 *
 * Les fichiers sont servis à la page sous une adresse https fictive, sans aucun accès au réseau :
 * le navigateur n'accorde la caméra qu'à une page « sûre » (https ou localhost), jamais à file://.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final String WWW = "www/";
    private static final int REQ_CAMERA = 1;

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("css", "text/css");
        MIME.put("js", "text/javascript");
        MIME.put("mjs", "text/javascript"); // module chargé par ONNX Runtime (second modèle de pose)
        MIME.put("json", "application/json");
        MIME.put("wasm", "application/wasm");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("jpeg", "image/jpeg");
        MIME.put("webp", "image/webp");
        MIME.put("svg", "image/svg+xml");
        MIME.put("mp3", "audio/mpeg");
        MIME.put("md", "text/plain");
    }

    // Ce que la page ne peut pas savoir : sur un écran tactile, il n'y a pas de souris pour faire
    // apparaître les boutons (menu, réglages) pendant un effet. Un appui les montre.
    // Et il n'y a pas de clavier : un quatrième bouton, à côté des trois de la page, remplace la touche P
    // (point rouge de visée sur chaque main ou pied suivi). Il est rouge quand les points sont affichés.
    private static final String ON_LOAD =
        "(function(){"
        + "if(document.getElementById('hudAim'))return;"
        + "window.addEventListener('pointerdown',function(){window.dispatchEvent(new Event('mousemove'));});"
        + "var hud=document.getElementById('hud'),chk=document.getElementById('chkAim');"
        + "if(!hud||!chk)return;"
        + "var b=document.createElement('button');"
        + "b.id='hudAim';b.className='btn small';b.textContent='\u25CF Vis\u00e9e';"
        + "b.setAttribute('aria-label','Afficher le point rouge de vis\u00e9e');"
        + "function show(){b.style.color=chk.checked?'#ff4040':'';}"
        + "b.addEventListener('click',function(){"
        + "window.dispatchEvent(new KeyboardEvent('keydown',{key:'p'}));show();});"
        + "chk.addEventListener('change',show);"
        + "hud.appendChild(b);show();"
        + "})();";
    // La touche Retour d'Android joue le rôle de la touche Échap.
    private static final String ESCAPE =
        "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));";

    // Scripts propres à Android (assets/android/), servis à la page sous android/ : la copie du projet
    // n'est pas modifiée. perf.js est chargé avant les scripts du projet, grâce à une ligne ajoutée à
    // index.html au moment de le servir.
    private static final String ANDROID = "android/";
    private static final String FIRST_SCRIPT = "<script src=\"js/core.js\">";
    private static final String PERF_TAG = "<script src=\"android/perf.js\"></script>\n  ";

    private WebView web;
    private PermissionRequest pending; // demande de caméra de la page, en attente de l'accord d'Android
    private long lastBack;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        // fabrication de mise au point seulement (APK « debuggable ») : la page peut être inspectée par USB
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // réglages et records (localStorage)
        s.setMediaPlaybackRequiresUserGesture(false); // vidéo de la caméra et sons sans appui préalable
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serve(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost()); // on ne sort jamais de l'application
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(ON_LOAD, null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        askCamera(request);
                    }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (request == pending) pending = null;
            }
        });

        web.loadUrl(START);
    }

    /** Sert un fichier de assets/www. Toute autre adresse est refusée : l'application reste hors ligne. */
    private WebResourceResponse serve(Uri url) {
        if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost())) return notFound();
        String path = url.getPath();
        if (path == null || path.isEmpty() || path.equals("/")) path = "/index.html";
        path = path.substring(1);
        if (path.contains("..")) return notFound();
        try {
            InputStream in;
            if (path.equals("index.html")) {
                String page = readAsset(WWW + path);
                if (page.isEmpty()) return notFound();
                in = new ByteArrayInputStream(page.replace(FIRST_SCRIPT, PERF_TAG + FIRST_SCRIPT).getBytes("UTF-8"));
            } else {
                in = getAssets().open(path.startsWith(ANDROID) ? path : WWW + path);
            }
            int dot = path.lastIndexOf('.');
            String ext = dot < 0 ? "" : path.substring(dot + 1).toLowerCase(Locale.ROOT);
            String mime = MIME.get(ext);
            if (mime == null) mime = "application/octet-stream";
            boolean text = mime.startsWith("text/") || mime.equals("application/json");
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", headers, in);
        } catch (IOException e) {
            return notFound();
        }
    }

    /** Lit un fichier texte des assets ; chaîne vide s'il manque. */
    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (IOException e) {
            return "";
        }
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
            new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    /** La page demande la caméra : on la lui accorde si Android l'accorde à l'application. */
    private void askCamera(PermissionRequest request) {
        boolean video = false;
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
        }
        if (!video || !HOST.equals(request.getOrigin().getHost())) {
            request.deny();
            return;
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
            return;
        }
        if (pending != null) pending.deny();
        pending = request;
        requestPermissions(new String[] { Manifest.permission.CAMERA }, REQ_CAMERA);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_CAMERA || pending == null) return;
        PermissionRequest request = pending;
        pending = null;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        } else {
            request.deny();
        }
    }

    /** Retour = Échap (ouvre ou ferme le menu, ferme les réglages). Deux fois de suite : quitter. */
    @Override
    public void onBackPressed() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 1500) {
            finish();
            return;
        }
        lastBack = now;
        web.evaluateJavascript(ESCAPE, null);
        Toast.makeText(this, R.string.back_again, Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
