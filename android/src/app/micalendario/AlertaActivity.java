package app.micalendario;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;

/** Aviso a pantalla completa: enciende el móvil 30 segundos y sigue ahí hasta que se descarta o se pospone. */
public class AlertaActivity extends Activity {
    private static final int[] PASOS = { 5, 10, 15, 30, 60 };
    private static final long ENCENDIDA = 30000;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Runnable reloj = this::pintar, sonido = this::sonar, volver = this::volver;
    private final Runnable apagar = () -> getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    private TextView titulo, cuando, falta, mas, posponer, menosB, masB;
    static volatile boolean visible;
    private int paso; private long hasta; private Ringtone tono;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Fondo f = new Fondo(this);
        LinearLayout centro = new LinearLayout(this);
        centro.setOrientation(LinearLayout.VERTICAL); centro.setGravity(Gravity.CENTER_HORIZONTAL);
        titulo = texto(38, true); titulo.setMaxLines(3); titulo.setEllipsize(TextUtils.TruncateAt.END);
        cuando = texto(18, false); falta = texto(18, false); mas = texto(14, false);
        cuando.setPadding(0, dp(18), 0, dp(4)); mas.setPadding(0, dp(12), 0, 0);
        for (View v : new View[] { titulo, cuando, falta, mas }) centro.addView(v, new LinearLayout.LayoutParams(-1, -2));
        TextView quitar = texto(18, true); quitar.setText("Descartar"); quitar.setBackground(pildora(0x40ffffff));
        quitar.setOnClickListener(v -> { Avisos.descartar(this); siguiente(); });
        LinearLayout.LayoutParams lq = new LinearLayout.LayoutParams(dp(158), dp(54)); lq.topMargin = dp(48);
        centro.addView(quitar, lq);
        FrameLayout.LayoutParams lc = new FrameLayout.LayoutParams(-1, -2);
        lc.topMargin = (int) (getResources().getDisplayMetrics().heightPixels * .25f); lc.leftMargin = lc.rightMargin = dp(28);
        f.addView(centro, lc);

        LinearLayout abajo = new LinearLayout(this);
        abajo.setGravity(Gravity.CENTER_VERTICAL); abajo.setBackground(pildora(0x33ffffff)); abajo.setPadding(dp(9), 0, dp(9), 0);
        menosB = texto(28, false); menosB.setText("−"); menosB.setContentDescription("Posponer menos");
        masB = texto(28, false); masB.setText("+"); masB.setContentDescription("Posponer más");
        for (TextView t : new TextView[] { menosB, masB }) t.setBackground(pildora(0x2effffff));
        posponer = texto(17, true);
        menosB.setOnClickListener(v -> cambiarPaso(-1)); masB.setOnClickListener(v -> cambiarPaso(1));
        posponer.setOnClickListener(v -> { Avisos.posponer(this, PASOS[paso]); siguiente(); });
        abajo.addView(menosB, new LinearLayout.LayoutParams(dp(44), dp(44)));
        abajo.addView(posponer, new LinearLayout.LayoutParams(0, -1, 1));
        abajo.addView(masB, new LinearLayout.LayoutParams(dp(44), dp(44)));
        FrameLayout.LayoutParams la = new FrameLayout.LayoutParams(dp(300), dp(62), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL); la.bottomMargin = dp(56);
        f.addView(abajo, la);
        setContentView(f);
        WindowInsetsController w = getWindow().getInsetsController();
        if (w != null) { w.hide(WindowInsets.Type.systemBars()); w.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
        cambiarPaso(0);
        empezar(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); empezar(i); }

    private void empezar(Intent i) {
        if (Avisos.actual(this) == null) { finishAndRemoveTask(); return; }
        pintar();
        // La notificación y el arranque directo pueden llegar juntos: solo empieza una vez
        if (!i.getBooleanExtra("sonar", false) || System.currentTimeMillis() < hasta - ENCENDIDA + 3000) return;
        hasta = System.currentTimeMillis() + ENCENDIDA;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Al soltar la pantalla, Android aún espera su propio tiempo de apagado: se descuenta para que sumen unos 30 s
        h.removeCallbacks(apagar); h.postDelayed(apagar, Math.max(1000, ENCENDIDA - Settings.System.getInt(getContentResolver(), Settings.System.SCREEN_OFF_TIMEOUT, 30000)));
        h.removeCallbacks(sonido); h.postDelayed(sonido, i.getBooleanExtra("directo", false) ? 0 : 3500); // si no es directo, primero suena la notificación
    }

    /** Respeta el modo del móvil: en silencio no suena ni vibra, en vibración solo vibra. */
    private void sonar() {
        if (System.currentTimeMillis() > hasta) return;
        int modo = getSystemService(AudioManager.class).getRingerMode();
        if (modo == AudioManager.RINGER_MODE_NORMAL) {
            if (tono == null) {
                tono = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
                if (tono != null) tono.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build());
            }
            if (tono != null && !tono.isPlaying()) tono.play();
        }
        if (modo != AudioManager.RINGER_MODE_SILENT) getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(new long[] { 0, 350, 200, 350 }, -1));
        h.postDelayed(sonido, 4000);
    }
    private void callar() { h.removeCallbacks(sonido); if (tono != null) tono.stop(); getSystemService(Vibrator.class).cancel(); }

    private void siguiente() { callar(); if (Avisos.actual(this) == null) finishAndRemoveTask(); else pintar(); }

    private void pintar() {
        h.removeCallbacks(reloj);
        JSONObject a = Avisos.actual(this);
        if (a == null) { callar(); finishAndRemoveTask(); return; }
        long m = Math.round((a.optLong("ini") - System.currentTimeMillis()) / 60000.0);
        titulo.setText(a.optString("titulo")); cuando.setText(Avisos.cuando(a));
        falta.setText(a.optBoolean("dia") ? "" : m > 0 ? "Empieza en " + tiempo(m) : m == 0 ? "Empieza ahora" : "Empezó hace " + tiempo(-m));
        int n = Avisos.cuantos(this) - 1;
        mas.setText(n > 0 ? "y " + n + (n == 1 ? " aviso más" : " avisos más") : "");
        h.postDelayed(reloj, 10000);
    }
    private static String tiempo(long m) {
        long d = m / 1440, k = m % 1440 / 60, r = m % 60;
        return d > 0 ? d + (d == 1 ? " día" : " días") + (k > 0 ? " y " + k + " h" : "") : k > 0 ? k + " h" + (r > 0 ? " " + r + " min" : "") : r + " min";
    }
    private void cambiarPaso(int d) {
        paso = Math.max(0, Math.min(PASOS.length - 1, paso + d));
        posponer.setText(PASOS[paso] == 60 ? "Posponer 1 hora" : "Posponer " + PASOS[paso] + " minutos");
        menosB.setAlpha(paso == 0 ? .4f : 1); masB.setAlpha(paso == PASOS.length - 1 ? .4f : 1);
    }

    @Override public void onBackPressed() { /* solo se sale con Descartar o Posponer */ }
    @Override protected void onStart() { super.onStart(); visible = true; h.removeCallbacks(volver); }
    @Override protected void onStop() { super.onStop(); visible = false; if (!isFinishing()) h.postDelayed(volver, 1200); }
    /** Si se sale con Inicio, vuelve a aparecer; no lo hace con la pantalla apagada ni durante una llamada. */
    private void volver() {
        if (Avisos.actual(this) == null || !Settings.canDrawOverlays(this) || !getSystemService(PowerManager.class).isInteractive()
            || getSystemService(AudioManager.class).getMode() != AudioManager.MODE_NORMAL) return;
        startActivity(new Intent(this, AlertaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
    @Override protected void onDestroy() { callar(); h.removeCallbacksAndMessages(null); super.onDestroy(); }

    private int dp(float x) { return Math.round(x * getResources().getDisplayMetrics().density); }
    private TextView texto(int sp, boolean negrita) {
        TextView t = new TextView(this);
        t.setTextSize(sp); t.setTextColor(Color.WHITE); t.setGravity(Gravity.CENTER);
        if (negrita) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        return t;
    }
    private GradientDrawable pildora(int color) {
        GradientDrawable g = new GradientDrawable(); g.setColor(color); g.setCornerRadius(dp(40)); return g;
    }

    /** Degradado de colores suaves: verde oscuro, violeta, azul verdoso y dorado. */
    private static class Fondo extends FrameLayout {
        private final Paint p = new Paint(Paint.DITHER_FLAG);
        Fondo(Context c) { super(c); setWillNotDraw(false); }
        @Override protected void onDraw(Canvas c) {
            c.drawColor(0xff012a29);
            float w = getWidth(), h = getHeight();
            mancha(c, 0, h * .47f, w * .75f, 0xff5a5680); mancha(c, w, h * .43f, w * .95f, 0xff00667a);
            mancha(c, w * .05f, h * .82f, w * 1.1f, 0xff8d7658); mancha(c, w * .95f, h * .88f, w * 1.15f, 0xffd4b05c);
        }
        private void mancha(Canvas c, float x, float y, float r, int color) {
            int medio = (color & 0xffffff) | 0x99000000, nada = color & 0xffffff;
            p.setShader(new RadialGradient(x, y, r, new int[] { color, medio, nada }, new float[] { 0, .45f, 1 }, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, getWidth(), getHeight(), p);
        }
    }
}
