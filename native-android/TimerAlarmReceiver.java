package com.khanh33asd.kirith28ble;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

public class TimerAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = (intent != null && intent.getAction() != null)
                ? intent.getAction()
                : KiriBleService.ACTION_TIMER_ALARM;
        try {
            boolean isSleepTimer = KiriBleService.ACTION_TIMER_ALARM.equals(action);
            KiriBleService.acquireTimerWakeLock(context, 45000L);
            if (isSleepTimer) {
                KiriBleService.markTimerFiredFlag(context, true, false);
            }

            KiriBleService running = KiriBleService.getInstance();
            if (running != null) {
                if (isSleepTimer) {
                    running.postTimerAlarm();
                } else {
                    running.postAntiSleepAction(action);
                }
                return;
            }

            if (KiriBleService.hasConnectPermission(context)) {
                Intent svc = new Intent(context, KiriBleService.class);
                svc.setAction(action);
                ContextCompat.startForegroundService(context, svc);
            } else {
                KiriBleService.recordError(context, "TimerAlarmReceiver:" + action,
                        new SecurityException("Missing BLUETOOTH_CONNECT when alarm fired"));
                KiriBleService.releaseTimerWakeLock();
            }
        } catch (Throwable t) {
            KiriBleService.recordError(context, "TimerAlarmReceiver:" + action, t);
            KiriBleService.releaseTimerWakeLock();
        }
    }
}
