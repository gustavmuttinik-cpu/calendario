package app.micalendario;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.provider.CalendarContract.Reminders;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Decide qué avisos tocan, los muestra y programa el siguiente. */
class Avisos {
    private static final String CANAL = "avisos";
    private static final long MIN = 60000L, DIA = 86400000L;

    private static SharedPreferences datos(Context c) { return c.getSharedPreferences("avisos", Context.MODE_PRIVATE); }
    private static JSONArray lista(Context c, String k) {
        try { return new JSONArray(datos(c).getString(k, "[]")); } catch (JSONException e) { return new JSONArray(); }
    }
    private static JSONObject aviso(String titulo, long ini, boolean dia) throws JSONException {
        return new JSONObject().put("titulo", titulo).put("ini", ini).put("dia", dia);
    }

    /** El aviso que hay que enseñar ahora, o null si no queda ninguno. */
    static synchronized JSONObject actual(Context c) { return lista(c, "pendientes").optJSONObject(0); }
    static synchronized int cuantos(Context c) { return lista(c, "pendientes").length(); }

    static synchronized void revisar(Context c) {
        long ahora = System.currentTimeMillis(), ultimo = Math.min(datos(c).getLong("ultimo", ahora), ahora);
        long sig = Evento.medianoche(LocalDate.now().plusDays(1)) + 1000; // a medianoche cambia el día del widget
        JSONArray pend = lista(c, "pendientes"), posp = lista(c, "pospuestos"), quedan = new JSONArray();
        int antes = pend.length();
        try {
            for (int i = 0; i < posp.length(); i++) {
                JSONObject o = posp.getJSONObject(i); long t = o.getLong("t");
                if (t <= ahora) pend.put(o); else { quedan.put(o); sig = Math.min(sig, t); }
            }
            Map<Long, List<Integer>> min = minutos(c);
            for (Evento e : Evento.entre(c, ahora - DIA, ahora + 30 * DIA)) {
                List<Integer> l = min.get(e.id); if (l == null) continue;
                for (int m : l) {
                    long t = e.ini - m * MIN;
                    if (t > ahora) sig = Math.min(sig, t);
                    else if (t > ultimo && e.fin > ahora) pend.put(aviso(e.titulo, e.ini, e.dia));
                }
            }
        } catch (SecurityException | JSONException e) { Log.w("MiCalendario", "No se pudieron leer los avisos", e); }
        datos(c).edit().putLong("ultimo", ahora).putString("pendientes", pend.toString()).putString("pospuestos", quedan.toString()).commit();
        PendingIntent p = PendingIntent.getBroadcast(c, 1, new Intent(c, Reloj.class).setAction("hora"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        c.getSystemService(AlarmManager.class).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, sig, p);
        if (pend.length() > antes) lanzar(c, true);
    }

    private static Map<Long, List<Integer>> minutos(Context c) {
        Map<Long, List<Integer>> m = new HashMap<>();
        try (Cursor q = c.getContentResolver().query(Reminders.CONTENT_URI, new String[] { Reminders.EVENT_ID, Reminders.MINUTES }, Reminders.METHOD + "<>" + Reminders.METHOD_EMAIL, null, null)) {
            while (q != null && q.moveToNext()) m.computeIfAbsent(q.getLong(0), k -> new ArrayList<>()).add(q.getInt(1) < 0 ? 10 : q.getInt(1));
        }
        return m;
    }

    /** Con permiso «Aparecer encima» abre la pantalla completa directamente; si en 2,5 s no ha salido, lo intenta la notificación. */
    static void lanzar(Context c, boolean sonar) {
        if (actual(c) == null) return;
        boolean directo = Settings.canDrawOverlays(c);
        notificar(c, sonar, directo);
        if (!directo) return;
        if (sonar) {
            c.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "micalendario:aviso").acquire(6000);
            new Handler(Looper.getMainLooper()).postDelayed(() -> { if (!AlertaActivity.visible && actual(c) != null) notificar(c, true, false); }, 2500);
        }
        c.startActivity(pantalla(c, sonar, true));
    }
    private static Intent pantalla(Context c, boolean sonar, boolean directo) {
        return new Intent(c, AlertaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sonar", sonar).putExtra("directo", directo);
    }
    private static void notificar(Context c, boolean sonar, boolean directo) {
        JSONObject a = actual(c); if (a == null) return;
        NotificationManager n = c.getSystemService(NotificationManager.class);
        NotificationChannel k = new NotificationChannel(CANAL, "Avisos de eventos", NotificationManager.IMPORTANCE_HIGH);
        k.enableVibration(true); k.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        n.createNotificationChannel(k);
        n.createNotificationChannel(new NotificationChannel(CANAL + "_fijo", "Aviso en pantalla", NotificationManager.IMPORTANCE_LOW));
        PendingIntent abrir = PendingIntent.getActivity(c, 2, pantalla(c, sonar, directo), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent quitar = PendingIntent.getBroadcast(c, 3, new Intent(c, Reloj.class).setAction("descartar"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, directo ? CANAL + "_fijo" : CANAL).setSmallIcon(R.drawable.icono_aviso).setColor(0xff1a73e8)
            .setContentTitle(a.optString("titulo")).setContentText(cuando(a)).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true).setOnlyAlertOnce(!sonar).setContentIntent(abrir)
            .addAction(new Notification.Action.Builder(null, "Descartar", quitar).build());
        if (!directo) b.setFullScreenIntent(abrir, true);
        n.notify(1, b.build());
    }
    static String cuando(JSONObject a) {
        long ini = a.optLong("ini");
        LocalDate d = Instant.ofEpochMilli(ini).atZone(ZoneId.systemDefault()).toLocalDate(), hoy = LocalDate.now();
        String dia = d.equals(hoy) ? "Hoy" : d.equals(hoy.plusDays(1)) ? "Mañana" : d.getDayOfMonth() + " " + d.getMonth().getDisplayName(TextStyle.SHORT, new Locale("es")).replace(".", "");
        return a.optBoolean("dia") ? dia + ", todo el día" : dia + " " + Evento.hora(ini);
    }

    private static synchronized JSONObject sacar(Context c) {
        JSONArray p = lista(c, "pendientes"); JSONObject a = p.optJSONObject(0);
        if (a != null) p.remove(0);
        datos(c).edit().putString("pendientes", p.toString()).commit();
        if (p.length() == 0) c.getSystemService(NotificationManager.class).cancel(1); else lanzar(c, false);
        return a;
    }
    static void descartar(Context c) { sacar(c); }

    static synchronized void posponer(Context c, int minutos) {
        JSONObject a = sacar(c); if (a != null) luego(c, a, System.currentTimeMillis() + minutos * MIN);
    }
    /** Aviso de mentira para comprobar que todo funciona, sin crear ningún evento. */
    static synchronized void probar(Context c) throws JSONException {
        long t = System.currentTimeMillis(); luego(c, aviso("Prueba de aviso", t + 10 * MIN, false), t + 10000);
    }
    private static void luego(Context c, JSONObject a, long t) {
        JSONArray l = lista(c, "pospuestos");
        try { l.put(a.put("t", t)); } catch (JSONException e) { return; }
        datos(c).edit().putString("pospuestos", l.toString()).commit();
        revisar(c);
    }
}
