package app.micalendario;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Se despierta a la hora de cada aviso, a medianoche, al encender el móvil y al actualizar la app. */
public class Reloj extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if ("descartar".equals(i.getAction())) Avisos.descartar(c);
        enSegundoPlano(goAsync(), c);
    }
    static void enSegundoPlano(PendingResult r, Context c) {
        Context app = c.getApplicationContext();
        new Thread(() -> { try { ponerAlDia(app); } finally { if (r != null) r.finish(); } }).start();
    }
    static void ponerAlDia(Context c) { Cambios.vigilar(c); Avisos.revisar(c); Widget.actualizar(c); }
}
