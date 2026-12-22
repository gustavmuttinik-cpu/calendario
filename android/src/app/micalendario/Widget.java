package app.micalendario;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Widget 2x2: el día en grande; al deslizar, los eventos de hoy; al tocar, un evento nuevo. */
public class Widget extends AppWidgetProvider {
    private static final String[] SEMANA = { "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM" };
    static final int AZUL = 0xff2e86ff; // azul eléctrico, solo para el widget

    /** Los colores azules de los calendarios se ven en azul eléctrico para que destaquen sobre el fondo rojo. */
    static int electrico(int color) {
        float[] h = new float[3]; android.graphics.Color.colorToHSV(color, h);
        return h[0] >= 185 && h[0] <= 255 && h[1] > .3f ? AZUL : color;
    }

    @Override public void onUpdate(Context c, AppWidgetManager w, int[] ids) { Reloj.enSegundoPlano(goAsync(), c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager w, int id, Bundle o) { Reloj.enSegundoPlano(goAsync(), c); }

    static void actualizar(Context c) {
        AppWidgetManager w = AppWidgetManager.getInstance(c);
        int[] ids = w.getAppWidgetIds(new ComponentName(c, Widget.class));
        if (ids.length == 0) return;
        LocalDate hoy = LocalDate.now();
        long de = Evento.medianoche(hoy), a = Evento.medianoche(hoy.plusDays(1));
        List<Evento> l; boolean permiso = true;
        try { l = Evento.entre(c, de, a); } catch (Exception e) { l = new ArrayList<>(); permiso = false; }
        PendingIntent nuevo = PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class).setAction("nuevo").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE); // la lista exige que sea modificable; el destino es fijo
        for (int id : ids) {
            int alto = w.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            RemoteViews.RemoteCollectionItems.Builder b = new RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(true).setViewTypeCount(2);
            RemoteViews d = new RemoteViews(c.getPackageName(), R.layout.widget_dia);
            d.setViewLayoutHeight(R.id.fila, alto > 0 ? alto : 150, TypedValue.COMPLEX_UNIT_DIP);
            d.setTextViewText(R.id.semana, SEMANA[hoy.getDayOfWeek().getValue() - 1]);
            d.setTextViewText(R.id.numero, "" + hoy.getDayOfMonth());
            d.setTextViewText(R.id.mes, hoy.getMonth().getDisplayName(TextStyle.FULL, new Locale("es")));
            d.setTextViewText(R.id.cuantos, !permiso ? "Abre la app para dar permiso" : l.isEmpty() ? "Sin eventos" : l.size() == 1 ? "1 evento" : l.size() + " eventos");
            d.setOnClickFillInIntent(R.id.fila, new Intent());
            b.addItem(0, d);
            long n = 1;
            for (Evento e : l) {
                RemoteViews f = new RemoteViews(c.getPackageName(), R.layout.widget_evento);
                f.setTextViewText(R.id.titulo, e.titulo);
                f.setTextViewText(R.id.hora, e.dia || (e.ini <= de && e.fin >= a) ? "Todo el día" : e.ini < de ? "Hasta las " + Evento.hora(e.fin) : Evento.hora(e.ini));
                f.setInt(R.id.barra, "setColorFilter", electrico(e.color));
                f.setOnClickFillInIntent(R.id.fila, new Intent());
                b.addItem(n++, f);
            }
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
            v.setRemoteAdapter(R.id.lista, b.build());
            v.setPendingIntentTemplate(R.id.lista, nuevo);
            w.updateAppWidget(id, v);
        }
    }
}
