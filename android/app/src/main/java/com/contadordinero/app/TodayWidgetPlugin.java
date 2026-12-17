package com.contadordinero.app;

import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "TodayWidget")
public class TodayWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        String amount = call.getString("amount", "-");
        String subtitle = call.getString("subtitle", "");
        String status = call.getString("status", "ok");
        Integer daysValue = call.getInt("days");
        Double progressValue = call.getDouble("progress");
        int days = daysValue != null ? daysValue : 0;
        float progress = progressValue != null ? progressValue.floatValue() : 0f;

        SharedPreferences prefs = getContext().getSharedPreferences(
            TodayWidgetProvider.PREFS,
            android.content.Context.MODE_PRIVATE
        );
        prefs.edit()
            .putString(TodayWidgetProvider.KEY_AMOUNT, amount)
            .putString(TodayWidgetProvider.KEY_SUBTITLE, subtitle)
            .putString(TodayWidgetProvider.KEY_STATUS, status)
            .putInt(TodayWidgetProvider.KEY_DAYS, days)
            .putFloat(TodayWidgetProvider.KEY_PROGRESS, progress)
            .apply();

        TodayWidgetProvider.updateAll(getContext());
        call.resolve();
    }
}
