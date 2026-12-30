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
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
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

    private boolean startServiceWithAction(Intent i) {
        Context ctx = getContext();
        if (!KiriBleService.hasAnyBlePermission(ctx)) {
            return false;
        }
        try {
            ContextCompat.startForegroundService(ctx, i);
            return true;
        } catch (Throwable t) {
            KiriBleService.recordError(ctx, "startForegroundService", t);
            return false;
        }
    }

    @PluginMethod
    public void getState(PluginCall call) {
        KiriBleService svc = KiriBleService.getInstance();
        try {
            if (svc != null) {
                call.resolve(JSObject.fromJSONObject(svc.snapshotState()));
            } else {
                Context ctx = getContext();
                JSObject ret = new JSObject();
                ret.put("state", "disconnected");
                ret.put("address", "");
                ret.put("name", "");
                ret.put("scanning", false);
                ret.put("showRunning", false);
                ret.put("showId", "");
                ret.put("showStepIdx", 0);
                SharedPreferences sp = ctx.getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
                int afkLvl = sp.getInt("afkLevel", sp.getBoolean("afkActive", false) ? 1 : 0);
                ret.put("afkLevel", afkLvl);
                ret.put("afkActive", afkLvl > 0);
                ret.put("antiSleepEnabled", sp.getBoolean("antiSleepEnabled", true));
                ret.put("antiSleepState", "IDLE");
                ret.put("antiSleepTargetMs", 0L);
                ret.put("hasBlePerm", KiriBleService.hasScanPermission(ctx) && KiriBleService.hasConnectPermission(ctx));
                String alertJson = ctx.getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE)
                        .getString("last_safety_alert", "");
                if (!alertJson.isEmpty()) {
                    try {
                        ret.put("lastSafetyAlert", JSObject.fromJSONObject(new JSONObject(alertJson)));
                    } catch (Throwable ignored) {}
                }
                call.resolve(ret);
            }
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    @PluginMethod
    public void requestPermissionsNow(PluginCall call) {
        Activity act = getActivity();
        if (!(act instanceof MainActivity)) {
            Context ctx = getContext();
            boolean ok = KiriBleService.hasScanPermission(ctx) && KiriBleService.hasConnectPermission(ctx);
            call.resolve(new JSObject().put("granted", ok).put("missing", new JSArray()));
            return;
        }
        MainActivity ma = (MainActivity) act;
        ma.runOnUiThread(() -> ma.requestMissingRuntimePermissions((granted, missing) -> {
            JSArray arr = new JSArray();
            for (String m : missing) arr.put(m);
            call.resolve(new JSObject().put("granted", granted).put("missing", arr));
        }));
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
        if (call.hasOption("ord")) ed.putString("ord", call.getString("ord"));
        if (call.hasOption("autoReconn")) ed.putBoolean("autoReconn", Boolean.TRUE.equals(call.getBoolean("autoReconn", true)));
        if (call.hasOption("softStop")) ed.putBoolean("softStop", Boolean.TRUE.equals(call.getBoolean("softStop", true)));
        if (call.hasOption("tempEncoding")) ed.putString("tempEncoding", call.getString("tempEncoding", "offset40"));
        if (call.hasOption("tempCal")) ed.putFloat("tempCal", call.getFloat("tempCal", 0f));
        if (call.hasOption("alertEnabled")) ed.putBoolean("alertEnabled", Boolean.TRUE.equals(call.getBoolean("alertEnabled", true)));
        if (call.hasOption("overheatC")) ed.putFloat("overheatC", call.getFloat("overheatC", 38f));
        if (call.hasOption("overheatCut")) ed.putBoolean("overheatCut", Boolean.TRUE.equals(call.getBoolean("overheatCut", true)));
        if (call.hasOption("freezeC")) ed.putFloat("freezeC", call.getFloat("freezeC", -5f));
        if (call.hasOption("lowVolt")) ed.putFloat("lowVolt", call.getFloat("lowVolt", 4.5f));
        if (call.hasOption("looseCableAlert")) ed.putBoolean("looseCableAlert", Boolean.TRUE.equals(call.getBoolean("looseCableAlert", true)));
        if (call.hasOption("afkLevel")) {
            int lvl = call.getInt("afkLevel", 0);
            ed.putInt("afkLevel", lvl);
            ed.putBoolean("afkActive", lvl > 0);
        } else if (call.hasOption("afkActive")) {
            boolean act = Boolean.TRUE.equals(call.getBoolean("afkActive", false));
            ed.putBoolean("afkActive", act);
            ed.putInt("afkLevel", act ? 1 : 0);
        }
        if (call.hasOption("antiSleepEnabled")) {
            ed.putBoolean("antiSleepEnabled", Boolean.TRUE.equals(call.getBoolean("antiSleepEnabled", true)));
        }
        ed.apply();

        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postReloadConfig();
        }
        call.resolve();
    }

    @PluginMethod
    public void startScan(PluginCall call) {
        Context ctx = getContext();
        if (!KiriBleService.hasScanPermission(ctx)) {
            call.reject("Chưa cấp quyền quét Bluetooth");
            return;
        }
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postStartScan();
            call.resolve();
            return;
        }
        Intent i = new Intent(ctx, KiriBleService.class);
        i.setAction(KiriBleService.ACTION_START_SCAN);
        if (!startServiceWithAction(i)) {
            call.reject("Không thể khởi động dịch vụ quét BLE (thiếu quyền hệ thống)");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void stopScan(PluginCall call) {
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postStopScan();
        }
        call.resolve();
    }

    @PluginMethod
    public void connect(PluginCall call) {
        Context ctx = getContext();
        if (!KiriBleService.hasConnectPermission(ctx)) {
            call.reject("Chưa cấp quyền kết nối Bluetooth");
            return;
        }
        String address = call.getString("address", "");
        if (address == null || address.trim().isEmpty()) {
            address = call.getString("addr", "");
        }
        String name = call.getString("name", "Kiri TH28");
        if (address == null || address.trim().isEmpty()) {
            call.reject("Thiếu địa chỉ BLE");
            return;
        }
        String cleanAddr = address.trim();
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postConnect(cleanAddr, name);
            call.resolve();
            return;
        }
        Intent i = new Intent(ctx, KiriBleService.class);
        i.setAction(KiriBleService.ACTION_CONNECT);
        i.putExtra(KiriBleService.EXTRA_ADDRESS, cleanAddr);
        i.putExtra(KiriBleService.EXTRA_NAME, name);
        if (!startServiceWithAction(i)) {
            call.reject("Không thể khởi động dịch vụ BLE (thiếu quyền hệ thống)");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postDisconnect();
        }
        call.resolve();
    }

    @PluginMethod
    public void sendPacket(PluginCall call) {
        String hex = call.getString("hex", "");
        byte[] bytes = KiriBleService.parseHex(hex);
        if (bytes.length == 0) {
            call.reject("Gói tin HEX không hợp lệ");
            return;
        }
        KiriBleService svc = KiriBleService.getInstance();
        if (svc == null || !svc.isConnected()) {
            call.reject("BLE chưa kết nối");
            return;
        }
        String tag = call.getString("tag", "");
        boolean coalesce = Boolean.TRUE.equals(call.getBoolean("coalesce", true));
        boolean priority = Boolean.TRUE.equals(call.getBoolean("priority", false));
        svc.postSendPacket(bytes, tag, coalesce, priority);
        call.resolve();
    }

    @PluginMethod
    public void startLedShow(PluginCall call) {
        String payload = call.getString("payload", "");
        if (payload == null || payload.isEmpty()) {
            payload = call.getString("payloadJson", "");
        }
        if (payload == null || payload.isEmpty()) {
            call.resolve(new JSObject().put("started", false).put("reason", "empty_payload").put("count", 0));
            return;
        }
        KiriBleService svc = KiriBleService.getInstance();
        if (svc == null || !svc.isConnected()) {
            call.resolve(new JSObject().put("started", false).put("reason", "not_connected").put("count", 0));
            return;
        }
        try {
            JSONObject res = svc.startShowFromPlugin(payload);
            call.resolve(JSObject.fromJSONObject(res));
        } catch (Throwable t) {
            KiriBleService.recordError(getContext(), "startLedShow", t);
            call.resolve(new JSObject().put("started", false).put("reason", t.getMessage()).put("count", 0));
        }
    }

    @PluginMethod
    public void stopLedShow(PluginCall call) {
        int stepIdx = 0;
        String showId = "";
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            JSONObject snap = svc.snapshotState();
            stepIdx = snap.optInt("showStepIdx", 0);
            showId = snap.optString("showId", "");
            boolean handoff = Boolean.TRUE.equals(
                    call.getBoolean("handoff", call.getBoolean("sendHandoff", false))
            );
            svc.postStopShow(handoff);
        }
        call.resolve(new JSObject().put("stepIdx", stepIdx).put("id", showId));
    }

    @PluginMethod
    public void scheduleSleepTimer(PluginCall call) {
        long endAtMs = call.getLong("endAtMs", 0L);
        if (endAtMs <= System.currentTimeMillis()) {
            call.reject("Thời gian hẹn giờ không hợp lệ");
            return;
        }
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = sp.edit().putLong("timer_end_at", endAtMs);
        if (call.hasOption("softStop")) {
            ed.putBoolean("softStop", Boolean.TRUE.equals(call.getBoolean("softStop", true)));
        }
        ed.apply();

        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) svc.postReloadConfig();
        KiriBleService.markTimerFiredFlag(getContext(), false, false);

        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            call.reject("AlarmManager không khả dụng");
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
        call.resolve(new JSObject().put("scheduled", true).put("exact", exact).put("endAtMs", endAtMs));
    }

    @PluginMethod
    public void cancelSleepTimer(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        sp.edit().putLong("timer_end_at", 0L).apply();
        KiriBleService.markTimerFiredFlag(getContext(), false, false);

        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) svc.postCancelPendingTimerShutoff();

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
    public void getTimerStatus(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        long endAtMs = sp.getLong("timer_end_at", 0L);
        boolean fired = sp.getBoolean("timer_fired", false);
        boolean confirmed = sp.getBoolean("timer_confirmed", false);
        JSObject ret = new JSObject();
        ret.put("endAtMs", endAtMs);
        ret.put("fired", fired);
        ret.put("confirmed", confirmed);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumeTimerFired(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE);
        boolean fired = sp.getBoolean("timer_fired", false);
        boolean confirmed = sp.getBoolean("timer_confirmed", false);
        if (fired || confirmed) {
            SharedPreferences.Editor ed = sp.edit()
                    .putBoolean("timer_fired", false)
                    .putBoolean("timer_confirmed", false);
            if (confirmed) ed.putLong("timer_end_at", 0L);
            ed.apply();
        }
        call.resolve(new JSObject().put("fired", fired).put("confirmed", confirmed));
    }


    @PluginMethod
    public void setAntiSleepEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE)
                .edit().putBoolean("antiSleepEnabled", enabled).apply();
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postSetAntiSleepEnabled(enabled);
        }
        call.resolve(new JSObject().put("enabled", enabled));
    }

    @PluginMethod
    public void antiSleepSnooze(PluginCall call) {
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postAntiSleepSnooze();
        }
        call.resolve();
    }

    @PluginMethod
    public void antiSleepResume(PluginCall call) {
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postAntiSleepResume();
        }
        call.resolve();
    }

    @PluginMethod
    public void antiSleepConfirm(PluginCall call) {
        KiriBleService svc = KiriBleService.getInstance();
        if (svc != null) {
            svc.postAntiSleepConfirm();
        }
        call.resolve();
    }

    @PluginMethod
    public void clearSafetyAlert(PluginCall call) {
        getContext().getSharedPreferences(KiriBleService.PREF_CFG, Context.MODE_PRIVATE)
                .edit().remove("last_safety_alert").apply();
        call.resolve();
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
            call.reject("Nội dung CSV trống");
            return;
        }
        Activity act = getActivity();
        if (act == null) {
            call.reject("Activity không khả dụng");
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
        if (content == null) {
            call.reject("Dữ liệu CSV tạm đã bị hủy trước khi lưu");
            return;
        }
        Uri uri = result.getData().getData();
        try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
            if (os == null) {
                call.reject("Không mở được luồng ghi tệp CSV");
                return;
            }
            os.write(content.getBytes(StandardCharsets.UTF_8));
            os.flush();
            call.resolve(new JSObject().put("saved", true).put("uri", uri.toString()));
        } catch (Throwable t) {
            KiriBleService.recordError(getContext(), "saveCsv", t);
            call.reject("Lưu CSV thất bại: " + t.getMessage());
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

    @PluginMethod
    public void haptic(PluginCall call) {
        String style = call.getString("style", "light");
        long ms = 12L;
        int amp = 110;
        if ("medium".equals(style)) {
            ms = 22L;
            amp = 180;
        } else if ("heavy".equals(style)) {
            ms = 35L;
            amp = 255;
        }
        try {
            Context ctx = getContext();
            Vibrator v = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) v = vm.getDefaultVibrator();
            } else {
                v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(ms, amp));
                } else {
                    v.vibrate(ms);
                }
            }
        } catch (Throwable ignored) {}
        call.resolve();
    }
}
// Kiri TH28 Pro Ma
