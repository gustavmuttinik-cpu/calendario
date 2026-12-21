package app.micalendario;

import android.accounts.Account;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import android.provider.CalendarContract.Reminders;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Responde a las rutas de Google Calendar que usa la interfaz con los datos del calendario del móvil. */
class Calendario {
    private static final long DIA = 86400000L;
    private final ContentResolver cr;
    Calendario(Context c) { cr = c.getContentResolver(); }

    String api(String metodo, String ruta, String cuerpo) throws Exception {
        Uri u = Uri.parse("https://x" + ruta);
        List<String> p = u.getPathSegments();
        JSONObject b = cuerpo == null || cuerpo.isEmpty() ? null : new JSONObject(cuerpo);
        if (ruta.startsWith("/users/me/calendarList")) return new JSONObject().put("items", calendarios()).toString();
        if (p.size() < 3 || !p.get(0).equals("calendars") || !p.get(2).equals("events")) throw new Exception("Ruta desconocida");
        long cal = Long.parseLong(p.get(1));
        if (p.size() == 3) return (metodo.equals("POST") ? crear(cal, b) : new JSONObject().put("items", eventos(cal, u))).toString();
        String id = p.get(3);
        switch (metodo) {
            case "PATCH": return cambiar(cal, id, b).toString();
            case "DELETE": borrar(cal, id); return "null";
            default: return uno(num(id)).toString();
        }
    }

    /* ---------- lectura ---------- */

    /** Calendarios de Google que el móvil tiene visibles y sincronizados. */
    JSONArray calendarios() throws JSONException {
        JSONArray l = new JSONArray(); JSONObject principal = null;
        String[] c = { Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.CALENDAR_COLOR, Calendars.CALENDAR_ACCESS_LEVEL, Calendars.ACCOUNT_NAME, Calendars.OWNER_ACCOUNT };
        try (Cursor q = cr.query(Calendars.CONTENT_URI, c, Calendars.ACCOUNT_TYPE + "='com.google' AND " + Calendars.SYNC_EVENTS + "=1 AND " + Calendars.VISIBLE + "=1", null, Calendars._ID)) {
            while (q != null && q.moveToNext()) {
                int n = q.getInt(3);
                JSONObject o = new JSONObject().put("id", q.getString(0)).put("summary", q.getString(1))
                    .put("backgroundColor", String.format(Locale.ROOT, "#%06x", q.getInt(2) & 0xffffff))
                    .put("accessRole", n >= Calendars.CAL_ACCESS_OWNER ? "owner" : n >= Calendars.CAL_ACCESS_CONTRIBUTOR ? "writer" : "reader")
                    .put("defaultReminders", new JSONArray());
                String cuenta = q.getString(4);
                if (cuenta != null && cuenta.equals(q.getString(5)) && (principal == null || (cuenta.endsWith("@gmail.com") && !principal.getString("summary").endsWith("@gmail.com")))) principal = o;
                l.put(o);
            }
        }
        if (principal != null) principal.put("primary", true);
        return l;
    }

    JSONArray eventos(long cal, Uri u) throws JSONException {
        long de = Instant.parse(u.getQueryParameter("timeMin")).toEpochMilli(), a = Instant.parse(u.getQueryParameter("timeMax")).toEpochMilli();
        String texto = u.getQueryParameter("q"), max = u.getQueryParameter("maxResults");
        int tope = max == null ? 2500 : Integer.parseInt(max);
        Uri.Builder r = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(r, de - DIA); ContentUris.appendId(r, a + DIA); // margen: los de todo el día van en UTC
        String[] c = { Instances.EVENT_ID, Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.RRULE, Instances.RDATE,
            Instances.EVENT_COLOR_KEY, Instances.EVENT_LOCATION, Instances.DESCRIPTION, Instances.STATUS, Events.ORIGINAL_ID };
        Map<Long, JSONArray> avisos = avisos(null);
        JSONArray l = new JSONArray();
        try (Cursor q = cr.query(r.build(), c, Instances.CALENDAR_ID + "=" + cal, null, Instances.BEGIN)) {
            while (q != null && q.moveToNext() && l.length() < tope) {
                if (!q.isNull(10) && q.getInt(10) == Events.STATUS_CANCELED) continue;
                String t = q.getString(1);
                if (texto != null && (t == null || !t.toLowerCase(Locale.ROOT).contains(texto.toLowerCase(Locale.ROOT)))) continue;
                boolean dia = q.getInt(4) == 1, serie = !q.isNull(5) || !q.isNull(6);
                long ini = q.getLong(2), fin = q.getLong(3), id = q.getLong(0), margen = dia ? DIA : 0;
                if (fin <= de - margen || ini >= a + margen) continue;
                JSONObject o = evento(serie ? id + "@" + ini : "" + id, t, ini, fin, dia, q.getString(7), q.getString(8), q.getString(9), avisos.get(id));
                if (serie) o.put("recurringEventId", "" + id); else if (!q.isNull(11)) o.put("recurringEventId", q.getString(11));
                l.put(o);
            }
        }
        return l;
    }

    private JSONObject evento(String id, String titulo, long ini, long fin, boolean dia, String color, String lugar, String notas, JSONArray avisos) throws JSONException {
        JSONObject o = new JSONObject().put("id", id).put("status", "confirmed").put("summary", titulo).put("start", fecha(ini, dia)).put("end", fecha(fin, dia))
            .put("reminders", new JSONObject().put("useDefault", false).put("overrides", avisos == null ? new JSONArray() : avisos));
        if (color != null && !color.isEmpty()) o.put("colorId", color);
        if (lugar != null && !lugar.isEmpty()) o.put("location", lugar);
        if (notas != null && !notas.isEmpty()) o.put("description", notas);
        return o;
    }

    private static JSONObject fecha(long t, boolean dia) throws JSONException {
        Instant i = Instant.ofEpochMilli(t);
        return dia ? new JSONObject().put("date", i.atZone(ZoneOffset.UTC).toLocalDate().toString()) : new JSONObject().put("dateTime", i.toString());
    }

    private Map<Long, JSONArray> avisos(String donde) throws JSONException {
        Map<Long, JSONArray> m = new HashMap<>();
        try (Cursor q = cr.query(Reminders.CONTENT_URI, new String[] { Reminders.EVENT_ID, Reminders.MINUTES, Reminders.METHOD }, donde, null, null)) {
            while (q != null && q.moveToNext()) {
                int min = q.getInt(1);
                m.computeIfAbsent(q.getLong(0), k -> new JSONArray())
                    .put(new JSONObject().put("method", q.getInt(2) == Reminders.METHOD_EMAIL ? "email" : "popup").put("minutes", min < 0 ? 10 : min));
            }
        }
        return m;
    }

    private JSONObject uno(long id) throws Exception {
        String[] c = { Events.TITLE, Events.DTSTART, Events.DTEND, Events.DURATION, Events.ALL_DAY, Events.EVENT_COLOR_KEY, Events.EVENT_LOCATION, Events.DESCRIPTION, Events.ORIGINAL_ID };
        Map<Long, JSONArray> av = avisos(Reminders.EVENT_ID + "=" + id);
        try (Cursor q = cr.query(ContentUris.withAppendedId(Events.CONTENT_URI, id), c, null, null, null)) {
            if (q == null || !q.moveToFirst()) throw new Exception("El evento ya no existe");
            long ini = q.getLong(1), fin = q.isNull(2) ? ini + duracion(q.getString(3)) : q.getLong(2);
            JSONObject o = evento("" + id, q.getString(0), ini, fin, q.getInt(4) == 1, q.getString(5), q.getString(6), q.getString(7), av.get(id));
            if (!q.isNull(8)) o.put("recurringEventId", q.getString(8));
            return o;
        }
    }

    /** Duración RFC 2445: P3600S, PT1H30M, P1D, P2W… */
    static long duracion(String d) {
        if (d == null) return 0;
        long t = 0, n = 0;
        for (char c : d.toCharArray()) {
            if (c >= '0' && c <= '9') { n = n * 10 + c - '0'; continue; }
            t += n * (c == 'W' ? 7 * DIA : c == 'D' ? DIA : c == 'H' ? 3600000L : c == 'M' ? 60000L : c == 'S' ? 1000L : 0);
            n = 0;
        }
        return t;
    }

    /* ---------- escritura ---------- */

    private static long num(String id) { int i = id.indexOf('@'); return Long.parseLong(i < 0 ? id : id.substring(0, i)); }

    private static long leer(JSONObject f) throws JSONException {
        return f.isNull("date") ? OffsetDateTime.parse(f.getString("dateTime")).toInstant().toEpochMilli()
            : LocalDate.parse(f.getString("date")).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();
    }

    private static ContentValues valores(JSONObject b, boolean conDuracion) throws JSONException {
        ContentValues v = new ContentValues();
        if (b.has("summary")) v.put(Events.TITLE, b.getString("summary"));
        if (b.has("colorId")) { if (b.isNull("colorId")) { v.putNull(Events.EVENT_COLOR_KEY); v.putNull(Events.EVENT_COLOR); } else v.put(Events.EVENT_COLOR_KEY, b.getString("colorId")); }
        if (b.has("start")) {
            JSONObject s = b.getJSONObject("start");
            boolean dia = !s.isNull("date");
            long ini = leer(s), fin = leer(b.getJSONObject("end"));
            v.put(Events.DTSTART, ini);
            v.put(Events.ALL_DAY, dia ? 1 : 0);
            v.put(Events.EVENT_TIMEZONE, dia ? "UTC" : s.optString("timeZone", TimeZone.getDefault().getID()));
            if (conDuracion) v.put(Events.DURATION, dia ? "P" + (fin - ini) / DIA + "D" : "P" + (fin - ini) / 1000 + "S");
            else v.put(Events.DTEND, fin);
        }
        return v;
    }

    private JSONObject crear(long cal, JSONObject b) throws Exception {
        boolean serie = b.has("recurrence");
        ContentValues v = valores(b, serie);
        v.put(Events.CALENDAR_ID, cal);
        if (serie) v.put(Events.RRULE, b.getJSONArray("recurrence").getString(0).replaceFirst("^RRULE:", ""));
        Uri u = cr.insert(Events.CONTENT_URI, v);
        if (u == null) throw new Exception("El móvil no ha guardado el evento");
        long id = ContentUris.parseId(u);
        JSONArray av = b.has("reminders") ? b.getJSONObject("reminders").getJSONArray("overrides")
            : v.getAsInteger(Events.ALL_DAY) == 1 ? new JSONArray() : new JSONArray().put(new JSONObject().put("method", "popup").put("minutes", 10));
        ponerAvisos(id, av);
        sincronizar(cal);
        return uno(id);
    }

    private JSONObject cambiar(long cal, String id, JSONObject b) throws Exception {
        long n = num(id), nuevo = n;
        if (id.contains("@")) { // solo una repetición: se guarda como excepción de la serie
            ContentValues v = valores(b, true);
            v.put(Events.ORIGINAL_INSTANCE_TIME, Long.parseLong(id.substring(id.indexOf('@') + 1)));
            Uri u = cr.insert(ContentUris.withAppendedId(Events.CONTENT_EXCEPTION_URI, n), v);
            if (u == null) throw new Exception("El móvil no ha guardado el cambio");
            nuevo = ContentUris.parseId(u);
        } else {
            ContentValues v = valores(b, esSerie(n));
            if (v.size() > 0 && cr.update(ContentUris.withAppendedId(Events.CONTENT_URI, n), v, null, null) == 0) throw new Exception("El evento ya no existe");
        }
        if (b.has("reminders")) {
            cr.delete(Reminders.CONTENT_URI, Reminders.EVENT_ID + "=" + nuevo, null);
            ponerAvisos(nuevo, b.getJSONObject("reminders").getJSONArray("overrides"));
        }
        sincronizar(cal);
        return uno(nuevo);
    }

    private void borrar(long cal, String id) throws Exception {
        if (id.contains("@")) {
            ContentValues v = new ContentValues();
            v.put(Events.ORIGINAL_INSTANCE_TIME, Long.parseLong(id.substring(id.indexOf('@') + 1)));
            v.put(Events.STATUS, Events.STATUS_CANCELED);
            if (cr.insert(ContentUris.withAppendedId(Events.CONTENT_EXCEPTION_URI, num(id)), v) == null) throw new Exception("El móvil no lo ha borrado");
        } else if (cr.delete(ContentUris.withAppendedId(Events.CONTENT_URI, num(id)), null, null) == 0) throw new Exception("El evento ya no existe");
        sincronizar(cal);
    }

    private boolean esSerie(long id) {
        try (Cursor q = cr.query(ContentUris.withAppendedId(Events.CONTENT_URI, id), new String[] { Events.RRULE, Events.RDATE }, null, null, null)) {
            return q != null && q.moveToFirst() && (!q.isNull(0) || !q.isNull(1));
        }
    }

    private void ponerAvisos(long id, JSONArray l) throws JSONException {
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.getJSONObject(i); ContentValues v = new ContentValues();
            v.put(Reminders.EVENT_ID, id); v.put(Reminders.MINUTES, o.getInt("minutes"));
            v.put(Reminders.METHOD, o.getString("method").equals("email") ? Reminders.METHOD_EMAIL : Reminders.METHOD_ALERT);
            cr.insert(Reminders.CONTENT_URI, v);
        }
    }

    /** Pide al móvil que suba el cambio a Google cuanto antes. */
    private void sincronizar(long cal) {
        try (Cursor q = cr.query(ContentUris.withAppendedId(Calendars.CONTENT_URI, cal), new String[] { Calendars.ACCOUNT_NAME, Calendars.ACCOUNT_TYPE }, null, null, null)) {
            if (q == null || !q.moveToFirst()) return;
            Bundle b = new Bundle(); b.putBoolean(ContentResolver.SYNC_EXTRAS_UPLOAD, true); b.putBoolean(ContentResolver.SYNC_EXTRAS_EXPEDITED, true);
            ContentResolver.requestSync(new Account(q.getString(0), q.getString(1)), CalendarContract.AUTHORITY, b);
        } catch (RuntimeException e) { /* el móvil lo subirá en su próxima sincronización */ }
    }
}
