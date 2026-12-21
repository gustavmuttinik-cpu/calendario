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

    private static void lanzar(Context c, boolean sonar) {
        JSONObject a = actual(c); if (a == null) return;
        NotificationManager n = c.getSystemService(NotificationManager.class);
        NotificationChannel k = new NotificationChannel(CANAL, "Avisos de eventos", NotificationManager.IMPORTANCE_HIGH);
        k.enableVibration(true); k.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        n.createNotificationChannel(k);
        Intent i = new Intent(c, AlertaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sonar", sonar);
        PendingIntent abrir = PendingIntent.getActivity(c, 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent quitar = PendingIntent.getBroadcast(c, 3, new Intent(c, Reloj.class).setAction("descartar"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        n.notify(1, new Notification.Builder(c, CANAL).setSmallIcon(R.drawable.icono_aviso).setColor(0xff1a73e8)
            .setContentTitle(a.optString("titulo")).setContentText(cuando(a)).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true).setOnlyAlertOnce(!sonar).setContentIntent(abrir).setFullScreenIntent(abrir, true)
            .addAction(new Notification.Action.Builder(null, "Descartar", quitar).build()).build());
        // Con el móvil en uso, Android solo enseña un globo; con «Aparecer encima» se puede abrir la pantalla completa
        if (Settings.canDrawOverlays(c)) c.startActivity(i);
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
