package app.micalendario;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.CalendarContract;
import android.provider.Settings;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** Muestra la interfaz web guardada dentro de la app y la conecta con el calendario del móvil. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    private static final String[] PERMISOS = { Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR };
    private final ExecutorService hilo = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable avisarCambio = () -> js("window.nativeChanged&&nativeChanged()");
    private WebView web;
    private ContentObserver observador;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        FrameLayout caja = new FrameLayout(this);
        caja.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Puente(), "Native");
        web.setWebViewClient(new Archivos());
        caja.addView(web);
        // Deja libres la barra de estado, la de navegación y el teclado
        caja.setOnApplyWindowInsetsListener((v, i) -> {
            Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(s.left, s.top, s.right, s.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(caja);
        observador = new ContentObserver(ui) {
            @Override public void onChange(boolean propio) { ui.removeCallbacks(avisarCambio); ui.postDelayed(avisarCambio, 700); }
        };
        if (hayPermiso()) cargar(); else requestPermissions(PERMISOS, 1);
    }

    private boolean hayPermiso() {
        for (String p : PERMISOS) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    private void cargar() {
        getContentResolver().registerContentObserver(CalendarContract.CONTENT_URI, true, observador);
        boolean nuevo = "nuevo".equals(getIntent().getAction());
        web.loadUrl("https://" + HOST + "/index.html" + (nuevo ? "?nuevo" : ""));
        if (nuevo) teclado();
        hilo.execute(() -> Reloj.ponerAlDia(getApplicationContext()));
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !getPreferences(MODE_PRIVATE).getBoolean("avisosPedidos", false)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("avisosPedidos", true).apply();
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 2);
        } else pedirEncima();
    }

    /** Para que el aviso ocupe toda la pantalla también con el móvil en uso. Se pregunta una sola vez. */
    private void pedirEncima() {
        if (Settings.canDrawOverlays(this) || getPreferences(MODE_PRIVATE).getBoolean("encimaPedido", false)) return;
        getPreferences(MODE_PRIVATE).edit().putBoolean("encimaPedido", true).apply();
        new android.app.AlertDialog.Builder(this).setTitle("Avisos a pantalla completa")
            .setMessage("Para que los avisos ocupen toda la pantalla mientras usas el móvil, activa Mi Calendario en «Aparecer encima».")
            .setPositiveButton("Abrir ajustes", (d, w) -> startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))))
            .setNegativeButton("Ahora no", null).show();
    }

    /** El widget abre la app con la acción "nuevo". */
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i); setIntent(i);
        if ("nuevo".equals(i.getAction())) { js("window.nativeNew&&nativeNew()"); teclado(); }
    }
    private void teclado() {
        web.requestFocus();
        ui.postDelayed(() -> { if (web != null) getSystemService(android.view.inputmethod.InputMethodManager.class).showSoftInput(web, 0); }, 600);
    }

    @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) {
        if (n == 2) { pedirEncima(); return; }
        if (hayPermiso()) { cargar(); return; }
        new android.app.AlertDialog.Builder(this)
            .setMessage("Mi Calendario necesita permiso para leer y guardar los eventos de tu móvil.")
            .setPositiveButton("Abrir ajustes", (d, w) -> {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
                finish();
            })
            .setNegativeButton("Salir", (d, w) -> finish()).setCancelable(false).show();
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
    }

    @Override protected void onDestroy() {
        getContentResolver().unregisterContentObserver(observador);
        ui.removeCallbacksAndMessages(null);
        hilo.shutdown();
        web.destroy(); web = null;
        super.onDestroy();
    }

    private void js(String codigo) { if (web != null) web.evaluateJavascript(codigo, null); }

    /** Lo que la interfaz puede pedir: las mismas rutas que la API de Google Calendar. */
    private class Puente {
        @JavascriptInterface public void probarAviso() {
            hilo.execute(() -> { try { Avisos.probar(getApplicationContext()); } catch (Exception e) { android.util.Log.w("MiCalendario", e); } });
        }
        @JavascriptInterface public void ponerWidget() {
            ui.post(() -> android.appwidget.AppWidgetManager.getInstance(MainActivity.this).requestPinAppWidget(new android.content.ComponentName(MainActivity.this, Widget.class), null, null));
        }
        @JavascriptInterface public void call(int id, String metodo, String ruta, String cuerpo) {
            hilo.execute(() -> {
                boolean ok = true; String r;
                try { r = new Calendario(MainActivity.this).api(metodo, ruta, cuerpo); }
                catch (Exception e) { ok = false; r = JSONObject.quote(e.getMessage() == null ? e.toString() : e.getMessage()); }
                String codigo = "nativeDone(" + id + "," + ok + "," + r + ")";
                ui.post(() -> js(codigo));
            });
        }
    }

    /** Sirve solo los archivos incluidos en la app; cualquier otra dirección se bloquea. */
    private class Archivos extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && u.getPath() != null) {
                String f = u.getPath().substring(1);
                try { return new WebResourceResponse(tipo(f), "utf-8", getAssets().open(f)); } catch (IOException e) { /* no existe */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "No encontrado", null, new ByteArrayInputStream(new byte[0]));
        }
        private String tipo(String f) {
            return f.endsWith(".html") ? "text/html" : f.endsWith(".css") ? "text/css" : f.endsWith(".js") ? "text/javascript"
                : f.endsWith(".svg") ? "image/svg+xml" : f.endsWith(".json") ? "application/json" : "application/octet-stream";
        }
    }
}
