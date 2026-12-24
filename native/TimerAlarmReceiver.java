package com.khanh33asd.kirith28ble;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

public class TimerAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            KiriBleService.markTimerFiredFlag(context, true, false);
            Intent svc = new Intent(context, KiriBleService.class);
            svc.setAction(KiriBleService.ACTION_TIMER_ALARM);
            ContextCompat.startForegroundService(context, svc);
        } catch (Throwable t) {
            KiriBleService.recordError(context, "TimerAlarmReceiver", t);
        }
    }
}
