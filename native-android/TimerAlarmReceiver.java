package com.khanh33asd.kirith28ble;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

public class TimerAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            KiriBleService.acquireTimerWakeLock(context, 45000L);
            KiriBleService.markTimerFiredFlag(context, true, false);

            KiriBleService running = KiriBleService.getInstance();
            if (running != null) {
                running.postTimerAlarm();
                return;
            }

            if (KiriBleService.hasConnectPermission(context)) {
                Intent svc = new Intent(context, KiriBleService.class);
                svc.setAction(KiriBleService.ACTION_TIMER_ALARM);
                ContextCompat.startForegroundService(context, svc);
            } else {
                KiriBleService.recordError(context, "TimerAlarmReceiver",
                        new SecurityException("Missing BLUETOOTH_CONNECT when timer fired"));
                KiriBleService.releaseTimerWakeLock();
            }
        } catch (Throwable t) {
            KiriBleService.recordError(context, "TimerAlarmReceiver", t);
            KiriBleService.releaseTimerWakeLock();
        }
    }
}
