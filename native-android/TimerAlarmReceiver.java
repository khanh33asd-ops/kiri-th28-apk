package com.khanh33asd.kirith28ble;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

import androidx.core.content.ContextCompat;

public class TimerAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        try {
            if (pm != null) {
                wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kiri:TimerAlarmWake");
                wl.setReferenceCounted(false);
                wl.acquire(5000L);
            }
            KiriBleService.markTimerFiredFlag(context, true, false);
            Intent svc = KiriBleService.intentTimerFired(context);
            ContextCompat.startForegroundService(context, svc);
        } catch (Throwable t) {
            KiriBleService.recordError(context, "TimerAlarmReceiver", t);
        } finally {
            if (wl != null && wl.isHeld()) {
                try { wl.release(); } catch (Throwable ignored) {}
            }
        }
    }
}
