package com.contadordinero.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.widget.RemoteViews;

public class TodayWidgetProvider extends AppWidgetProvider {

    public static final String PREFS = "contador_widget";
    public static final String KEY_AMOUNT = "amount";
    public static final String KEY_SUBTITLE = "subtitle";
    public static final String KEY_STATUS = "status";
    public static final String KEY_DAYS = "days";
    public static final String KEY_PROGRESS = "progress";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            appWidgetManager.updateAppWidget(appWidgetId, buildViews(context));
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, TodayWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        for (int appWidgetId : ids) {
            manager.updateAppWidget(appWidgetId, buildViews(context));
        }
    }

    private static Bitmap buildRingBitmap(Context context, float progress) {
        float density = context.getResources().getDisplayMetrics().density;
        int size = Math.max(1, Math.round(72f * density));
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);

        float strokeWidth = size * 0.11f;
        float inset = strokeWidth / 2f + 1f;
        RectF oval = new RectF(inset, inset, size - inset, size - inset);

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(strokeWidth);
        paint.setColor(Color.parseColor("#2A2E2F"));
        canvas.drawArc(oval, 0f, 360f, false, paint);

        float sweep = 360f * Math.max(0f, Math.min(1f, progress));
        if (sweep > 0f) {
            paint.setColor(Color.parseColor("#4ADE80"));
            paint.setStrokeCap(Paint.Cap.ROUND);
            canvas.drawArc(oval, -90f, sweep, false, paint);
        }

        return bitmap;
    }

    private static RemoteViews buildViews(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String amount = prefs.getString(
            KEY_AMOUNT,
            context.getString(R.string.widget_placeholder_amount)
        );
        String subtitle = prefs.getString(
            KEY_SUBTITLE,
            context.getString(R.string.widget_placeholder_subtitle)
        );
        String status = prefs.getString(KEY_STATUS, "empty");
        int days = prefs.getInt(KEY_DAYS, -1);
        float progress = prefs.getFloat(KEY_PROGRESS, 0f);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        views.setTextViewText(R.id.widget_amount, amount);
        views.setTextViewText(R.id.widget_subtitle, subtitle);
        views.setTextViewText(
            R.id.widget_days,
            days >= 0
                ? String.valueOf(days)
                : context.getString(R.string.widget_placeholder_days)
        );
        views.setImageViewBitmap(R.id.widget_ring, buildRingBitmap(context, progress));

        int amountColor;
        switch (status) {
            case "danger":
                amountColor = Color.parseColor("#FF6B6B");
                break;
            case "warn":
                amountColor = Color.parseColor("#FBBF24");
                break;
            case "ok":
                amountColor = Color.parseColor("#4ADE80");
                break;
            default:
                amountColor = Color.parseColor("#98A19E");
        }
        views.setTextColor(R.id.widget_amount, amountColor);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        return views;
    }
}
