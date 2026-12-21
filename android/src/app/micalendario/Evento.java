package app.micalendario;

import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;

/** Un evento ya repartido por fechas, para el widget y los avisos. Las horas van en la hora local. */
class Evento {
    long id, ini, fin; boolean dia; String titulo; int color;

    /** Eventos que tocan el intervalo [de, a), sin repetidos (los festivos salen en dos cuentas). */
    static List<Evento> entre(Context c, long de, long a) throws JSONException {
        List<Evento> l = new ArrayList<>(); Set<String> vistos = new HashSet<>();
        JSONArray cals = new Calendario(c).calendarios();
        if (cals.length() == 0) return l;
        StringBuilder ids = new StringBuilder();
        for (int i = 0; i < cals.length(); i++) ids.append(i == 0 ? "" : ",").append(Long.parseLong(cals.getJSONObject(i).getString("id")));
        Uri.Builder u = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(u, de - 86400000L); ContentUris.appendId(u, a + 86400000L);
        String[] col = { Instances.EVENT_ID, Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.DISPLAY_COLOR, Instances.STATUS };
        try (Cursor q = c.getContentResolver().query(u.build(), col, Instances.CALENDAR_ID + " IN (" + ids + ")", null, Instances.ALL_DAY + " DESC, " + Instances.BEGIN)) {
            while (q != null && q.moveToNext()) {
                if (!q.isNull(6) && q.getInt(6) == Events.STATUS_CANCELED) continue;
                Evento e = new Evento();
                e.id = q.getLong(0); e.titulo = q.getString(1); e.dia = q.getInt(4) == 1; e.color = q.getInt(5) | 0xff000000;
                e.ini = e.dia ? local(q.getLong(2)) : q.getLong(2); e.fin = e.dia ? local(q.getLong(3)) : q.getLong(3);
                if (e.titulo == null || e.titulo.isEmpty()) e.titulo = "(Sin título)";
                if (e.ini >= a || Math.max(e.fin, e.ini + 1) <= de) continue;
                if (vistos.add(e.titulo + "|" + e.ini + "|" + e.fin)) l.add(e);
            }
        }
        return l;
    }

    /** Los eventos de todo el día se guardan en UTC: pasa esa fecha a la medianoche local. */
    private static long local(long utc) { return medianoche(Instant.ofEpochMilli(utc).atZone(ZoneOffset.UTC).toLocalDate()); }
    static long medianoche(LocalDate d) { return d.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli(); }

    static String hora(long t) {
        Calendar k = Calendar.getInstance(); k.setTimeInMillis(t);
        int h = k.get(Calendar.HOUR_OF_DAY), m = k.get(Calendar.MINUTE);
        return (h % 12 == 0 ? 12 : h % 12) + (m < 10 ? ":0" : ":") + m + (h < 12 ? " a. m." : " p. m.");
    }
}
