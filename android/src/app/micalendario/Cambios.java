package app.micalendario;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.provider.CalendarContract;

/** Android la llama cuando cambia el calendario, también si el cambio llega desde el PC. */
public class Cambios extends JobService {
    static void vigilar(Context c) {
        JobScheduler s = c.getSystemService(JobScheduler.class);
        if (s.getPendingJob(1) == null) programar(c, s);
    }
    private static void programar(Context c, JobScheduler s) {
        s.schedule(new JobInfo.Builder(1, new ComponentName(c, Cambios.class))
            .addTriggerContentUri(new JobInfo.TriggerContentUri(CalendarContract.CONTENT_URI, JobInfo.TriggerContentUri.FLAG_NOTIFY_FOR_DESCENDANTS))
            .setTriggerContentUpdateDelay(1000).setTriggerContentMaxDelay(5000).build());
    }
    @Override public boolean onStartJob(JobParameters p) {
        new Thread(() -> {
            Avisos.revisar(this); Widget.actualizar(this);
            jobFinished(p, false);
            programar(this, getSystemService(JobScheduler.class));
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }
}
