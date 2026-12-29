package mwk.rotracker;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class KwachaWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        String balance = c.getSharedPreferences("kwacha_widget", Context.MODE_PRIVATE)
            .getString("balance", "Open Kwacha");
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.kwacha_widget);
            v.setTextViewText(R.id.widget_balance, balance);
            v.setOnClickPendingIntent(R.id.widget_root, open(c, "open", 1));
            v.setOnClickPendingIntent(R.id.widget_add, open(c, "add", 2));
            m.updateAppWidget(id, v);
        }
    }

    private static PendingIntent open(Context c, String action, int code) {
        Intent i = new Intent(c, MainActivity.class);
        i.setAction(action);
        i.putExtra("kwacha", action);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, code, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, KwachaWidget.class));
        new KwachaWidget().onUpdate(c, m, ids);
    }
}
