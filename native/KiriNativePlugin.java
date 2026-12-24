package com.khanh33asd.kirith28ble;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "KiriNative")
public class KiriNativePlugin extends Plugin implements KiriBleService.EventListener {
    private static final int ALARM_REQ_CODE = 7001;
    private String pendingCsvContent = null;

    @Override
    public void load() {
        KiriBleService.setEventListener(this);
    }

    @Override
    protected void handleOnDestroy() {
        KiriBleService.setEventListener(null);
        super.handleOnDestroy();
    }

    @Override
    public void onBleEvent(String eventName, JSONObject data) {
        try {
            JSObject payload = JSObject.fromJSONObject(data);
            notifyListeners(eventName, payload, true);
        } catch (Throwable ignored) {}
    }

    private void sendServiceIntent(Intent i) {
        ContextCompat.startForegroundService(getContext(), i);
    }

    @PluginMethod
    public void getState(PluginCall call) {
        KiriBleService svc = KiriBleService.getInstance();
        try {
            if (svc != null) {
                call.resolve(JSObject.fromJSONObject(svc.snapshotState()));
            } else {
                JSObject ret = new JSObject();
                ret.put("state", "disconnected");
                ret.put("scanning", false);
                ret.put("showRunning", false);
                ret.put("showStepIdx", 0);
                call.resolve(ret);
            }
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    @PluginMethod
    public void requestPermissionsNow(PluginCall call) {
        Activity act = getActivity();
        if (act instanceof MainActivity) {
            act.runOnUiThread(((MainActivity) act)::requestMissingRuntimePermissions);
        }
        call.resolve();
    }

    @PluginMethod
    public void syncConfig(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = sp.edit();
        if (call.hasOption("svc")) ed.putString("svc", call.getString("svc"));
        if (call.hasOption("wrt")) ed.putString("wrt", call.getString("wrt"));
        if (call.hasOption("ntf")) ed.putString("ntf", call.getString("ntf"));
        if (call.hasOption("devId")) ed.putString("devId", call.getString("devId"));
        if (call.hasOption("txWriteMode")) ed.putString("txWriteMode", call.getString("txWriteMode"));
        if (call.hasOption("writeMode")) ed.putString("txWriteMode", call.getString("writeMode"));
        if (call.hasOption("ord")) ed.putString("ord", call.getString("ord"));
        if (call.hasOption("autoReconn")) ed.putBoolean("autoReconn", Boolean.TRUE.equals(call.getBoolean("autoReconn", true)));
        if (call.hasOption("softStop")) ed.putBoolean("softStop", Boolean.TRUE.equals(call.getBoolean("softStop", true)));
        ed.apply();

        if (KiriBleService.getInstance() != null) {
            Intent i = new Intent(getContext(), KiriBleService.class);
            i.setAction(KiriBleService.ACTION_SYNC_CONFIG);
            sendServiceIntent(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void updateConfig(PluginCall call) {
        syncConfig(call);
    }

    @PluginMethod
    public void startScan(PluginCall call) {
        Intent i = new Intent(getContext(), KiriBleService.class);
        i.setAction(KiriBleService.ACTION_START_SCAN);
        sendServiceIntent(i);
        call.resolve();
    }

    @PluginMethod
    public void stopScan(PluginCall call) {
        if (KiriBleService.getInstance() != null) {
            Intent i = new Intent(getContext(), KiriBleService.class);
            i.setAction(KiriBleService.ACTION_STOP_SCAN);
            sendServiceIntent(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String address = call.getString("address", "");
        if (address == null || address.trim().isEmpty()) {
            address = call.getString("addr", "");
        }
        String name = call.getString("name", "Kiri TH28");
        if (address == null || address.trim().isEmpty()) {
            call.reject("Missing BLE address");
            return;
        }
        Intent i = new Intent(getContext(), KiriBleService.class);
        i.setAction(KiriBleService.ACTION_CONNECT);
        i.putExtra(KiriBleService.EXTRA_ADDRESS, address.trim());
        i.putExtra(KiriBleService.EXTRA_NAME, name);
        sendServiceIntent(i);
        call.resolve();
    }

    @PluginMethod
    public void connectDevice(PluginCall call) {
        connect(call);
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        if (KiriBleService.getInstance() != null) {
            Intent i = new Intent(getContext(), KiriBleService.class);
            i.setAction(KiriBleService.ACTION_DISCONNECT);
            sendServiceIntent(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void sendPacket(PluginCall call) {
        String hex = call.getString("hex", "");
        byte[] bytes = KiriBleService.parseHex(hex);
        if (bytes.length == 0) {
            call.reject("Invalid hex packet");
            return;
        }
        Intent i = new Intent(getContext(), KiriBleService.class);
        i.setAction(KiriBleService.ACTION_SEND_PACKET);
        i.putExtra(KiriBleService.EXTRA_PACKET, bytes);
        i.putExtra(KiriBleService.EXTRA_TAG, call.getString("tag", ""));
        i.putExtra(KiriBleService.EXTRA_COALESCE, Boolean.TRUE.equals(call.getBoolean("coalesce", true)));
        sendServiceIntent(i);
        call.resolve();
    }

    @PluginMethod
    public void writePacket(PluginCall call) {
        sendPacket(call);
    }

    @PluginMethod
    public void startLedShow(PluginCall call) {
        String payload = call.getString("payload", "");
        if (payload == null || payload.isEmpty()) {
            call.reject("Empty show payload");
            return;
        }
        Intent i = new Intent(getContext(), KiriBleService.class);
        i.setAction(KiriBleService.ACTION_SHOW_START);
        i.putExtra(KiriBleService.EXTRA_SHOW_PAYLOAD, payload);
        sendServiceIntent(i);
        call.resolve(new JSObject().put("started", true));
    }

    @PluginMethod
    public void stopLedShow(PluginCall call) {
        int stepIdx = 0;
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            stepIdx = svc.snapshotState().optInt("showStepIdx", 0);
            Intent i = new Intent(getContext(), KiriBleService.class);
            i.setAction(KiriBleService.ACTION_SHOW_STOP);
            i.putExtra(KiriBleService.EXTRA_SEND_HANDOFF, Boolean.TRUE.equals(call.getBoolean("handoff", false)));
            sendServiceIntent(i);
        }
        call.resolve(new JSObject().put("stepIdx", stepIdx));
    }

    @PluginMethod
    public void scheduleSleepTimer(PluginCall call) {
        long endAtMs = call.getLong("endAtMs", 0L);
        if (endAtMs <= 0L) {
            endAtMs = call.getLong("fireAtMs", 0L);
        }
        if (endAtMs <= System.currentTimeMillis()) {
            call.reject("Invalid trigger time");
            return;
        }
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        sp.edit().putLong("timer_end_at", endAtMs).apply();
        KiriBleService.markTimerFiredFlag(getContext(), false, false);

        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            call.reject("AlarmManager unavailable");
            return;
        }
        Intent i = new Intent(getContext(), TimerAlarmReceiver.class);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getBroadcast(getContext(), ALARM_REQ_CODE, i, flags);

        boolean exact = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                exact = false;
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAtMs, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAtMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, endAtMs, pi);
            }
        } catch (SecurityException se) {
            exact = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAtMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, endAtMs, pi);
            }
        }
        call.resolve(new JSObject().put("scheduled", true).put("exact", exact));
    }

    @PluginMethod
    public void scheduleTimer(PluginCall call) {
        scheduleSleepTimer(call);
    }

    @PluginMethod
    public void cancelSleepTimer(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        sp.edit().putLong("timer_end_at", 0L).apply();
        KiriBleService.markTimerFiredFlag(getContext(), false, false);
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            Intent i = new Intent(getContext(), TimerAlarmReceiver.class);
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pi = PendingIntent.getBroadcast(getContext(), ALARM_REQ_CODE, i, flags);
            am.cancel(pi);
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelTimer(PluginCall call) {
        cancelSleepTimer(call);
    }

    @PluginMethod
    public void consumeTimerFired(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        boolean fired = sp.getBoolean("timer_fired", false);
        boolean confirmed = sp.getBoolean("timer_confirmed", false);
        if (fired || confirmed) {
            sp.edit().putBoolean("timer_fired", false).putBoolean("timer_confirmed", false).apply();
        }
        call.resolve(new JSObject().put("fired", fired).put("confirmed", confirmed));
    }

    @PluginMethod
    public void getTimerStatus(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        long endAtMs = sp.getLong("timer_end_at", 0L);
        boolean fired = sp.getBoolean("timer_fired", false);
        boolean confirmed = sp.getBoolean("timer_confirmed", false);
        if (fired || confirmed) {
            SharedPreferences.Editor ed = sp.edit()
                    .putBoolean("timer_fired", false)
                    .putBoolean("timer_confirmed", false);
            if (confirmed) ed.putLong("timer_end_at", 0L);
            ed.apply();
        }
        JSObject ret = new JSObject();
        ret.put("endAtMs", endAtMs);
        ret.put("fireAtMs", endAtMs);
        ret.put("fired", fired);
        ret.put("confirmed", confirmed);
        call.resolve(ret);
    }

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        boolean ok = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            ok = pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        }
        call.resolve(new JSObject().put("ignoring", ok));
    }

    @PluginMethod
    public void requestBatteryOptimizationExemption(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            call.resolve(new JSObject().put("opened", false));
            return;
        }
        Activity act = getActivity();
        if (act == null) {
            call.resolve(new JSObject().put("opened", false));
            return;
        }
        act.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                i.setData(Uri.parse("package:" + getContext().getPackageName()));
                act.startActivity(i);
            } catch (Exception e1) {
                try {
                    act.startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                } catch (Exception e2) {
                    try {
                        Intent info = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        info.setData(Uri.parse("package:" + getContext().getPackageName()));
                        act.startActivity(info);
                    } catch (Exception ignored) {}
                }
            }
        });
        call.resolve(new JSObject().put("opened", true));
    }

    @PluginMethod
    public void canScheduleExactAlarms(PluginCall call) {
        boolean can = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            can = am != null && am.canScheduleExactAlarms();
        }
        call.resolve(new JSObject().put("can", can));
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                    i.setData(Uri.parse("package:" + getContext().getPackageName()));
                    getActivity().startActivity(i);
                } catch (Exception ignored) {}
            });
        }
        call.resolve();
    }

    @PluginMethod
    public void shareCsv(PluginCall call) {
        String content = call.getString("content", "");
        String filename = call.getString("filename", "kiri_th28_log.csv");
        String mode = call.getString("mode", "save");
        if (content == null || content.isEmpty()) {
            call.reject("Empty CSV");
            return;
        }
        Activity act = getActivity();
        if (act == null) {
            call.reject("Activity unavailable");
            return;
        }
        if ("share".equals(mode)) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/csv");
            send.putExtra(Intent.EXTRA_SUBJECT, filename);
            send.putExtra(Intent.EXTRA_TEXT, content);
            Intent chooser = Intent.createChooser(send, filename);
            act.startActivity(chooser);
            call.resolve(new JSObject().put("saved", true));
            return;
        }
        pendingCsvContent = content;
        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        create.addCategory(Intent.CATEGORY_OPENABLE);
        create.setType("text/csv");
        create.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, create, "onSaveCsvResult");
    }

    @ActivityCallback
    private void onSaveCsvResult(PluginCall call, ActivityResult result) {
        String content = pendingCsvContent;
        pendingCsvContent = null;
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.resolve(new JSObject().put("saved", false).put("cancelled", true));
            return;
        }
        Uri uri = result.getData().getData();
        try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
            if (os != null && content != null) {
                os.write(content.getBytes(StandardCharsets.UTF_8));
                os.flush();
            }
            call.resolve(new JSObject().put("saved", true).put("uri", uri.toString()));
        } catch (Throwable t) {
            KiriBleService.recordError(getContext(), "saveCsv", t);
            call.reject("Save CSV failed: " + t.getMessage());
        }
    }

    @PluginMethod
    public void getCrashLog(PluginCall call) {
        call.resolve(new JSObject().put("log", KiriBleService.readCrashLog(getContext())));
    }

    @PluginMethod
    public void clearCrashLog(PluginCall call) {
        KiriBleService.clearCrashLog(getContext());
        call.resolve();
    }
}
