package com.khanh33asd.kirith28ble;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothStatusCodes;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class KiriBleService extends Service {
    public interface EventListener {
        void onBleEvent(String eventName, JSONObject data);
    }

    public static final String PREF_CFG = "kiri_th28_cfg";
    public static final String ACTION_START_SCAN = "com.khanh33asd.kirith28ble.START_SCAN";
    public static final String ACTION_CONNECT = "com.khanh33asd.kirith28ble.CONNECT";
    public static final String ACTION_TIMER_ALARM = "com.khanh33asd.kirith28ble.TIMER_ALARM";
    public static final String ACTION_TOGGLE_POWER = "com.khanh33asd.kirith28ble.TOGGLE_POWER";
    public static final String ACTION_CYCLE_MODE = "com.khanh33asd.kirith28ble.CYCLE_MODE";
    public static final String ACTION_ANTI_SLEEP_WARN = "com.khanh33asd.kirith28ble.ANTI_SLEEP_WARN";
    public static final String ACTION_ANTI_SLEEP_STEPDOWN = "com.khanh33asd.kirith28ble.ANTI_SLEEP_STEPDOWN";
    public static final String ACTION_ANTI_SLEEP_SHUTOFF = "com.khanh33asd.kirith28ble.ANTI_SLEEP_SHUTOFF";
    public static final String ACTION_ANTI_SLEEP_SNOOZE = "com.khanh33asd.kirith28ble.ANTI_SLEEP_SNOOZE";
    public static final String ACTION_ANTI_SLEEP_RESUME = "com.khanh33asd.kirith28ble.ANTI_SLEEP_RESUME";
    public static final String ACTION_ANTI_SLEEP_CONFIRM = "com.khanh33asd.kirith28ble.ANTI_SLEEP_CONFIRM";

    private static final int CMD_POWER = 0xB4;
    private static final int CMD_SET_MODE = 0xB5;

    public static final String EXTRA_ADDRESS = "address";
    public static final String EXTRA_NAME = "name";

    private static final String CHANNEL_ID = "kiri_ble_service_channel";
    private static final String ALERT_CHANNEL_ID = "kiri_ble_alert_channel";
    private static final int NOTIF_ID = 2801;
    private static final int ALERT_NOTIF_ID = 2802;
    private static final int ANTI_SLEEP_NOTIF_ID = 2803;
    private static final int ANTI_SLEEP_ALARM_REQ_CODE = 7002;
    private static final long ANTI_SLEEP_MONITOR_MS = 90L * 60L * 1000L;
    private static final long ANTI_SLEEP_SNOOZE_MS = 60L * 60L * 1000L;
    private static final long ANTI_SLEEP_WARN_MS = 5L * 60L * 1000L;
    private static final long ANTI_SLEEP_STEPDOWN_MS = 10L * 60L * 1000L;

    private static final int MAX_RECONNECT_ATTEMPTS = 6;
    private static final long SCAN_TIMEOUT_MS = 15000L;
    private static final long CONNECT_TIMEOUT_MS = 12000L;
    private static final long TX_TIMEOUT_MS = 700L;
    private static final long BG_POLL_PERIOD_MS = 2500L;
    private static final long BG_POLL_IDLE_THRESHOLD_MS = 2200L;
    private static final UUID CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final Pattern DS_DEVID_PATTERN = Pattern.compile("^DS([0-9a-fA-F]{12})$");

    private static volatile KiriBleService instance;
    private static volatile EventListener eventListener;
    private static final Object WAKELOCK_LOCK = new Object();
    private static PowerManager.WakeLock timerWakeLock;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private BluetoothAdapter btAdapter;
    private BluetoothLeScanner leScanner;
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic wrtChar;
    private BluetoothGattCharacteristic ntfChar;

    // Config
    private String cfgSvc = "0000ffe0-0000-1000-8000-00805f9b34fb";
    private String cfgWrt = "0000ffe1-0000-1000-8000-00805f9b34fb";
    private String cfgNtf = "0000ffe1-0000-1000-8000-00805f9b34fb";
    private String cfgDevId = "0A0300002796";
    private String activeDevId = "0A0300002796";
    private String cfgTxWriteMode = "writeWithoutResponse";
    private boolean cfgAutoReconn = true;
    private boolean cfgSoftStop = true;
    private String cfgTempEncoding = "offset40";
    private float cfgTempCal = 0f;
    private boolean cfgAlertEnabled = true;
    private float cfgOverheatC = 38.0f;
    private boolean cfgOverheatCut = true;
    private float cfgFreezeC = -5.0f;
    private float cfgLowVolt = 4.5f;
    private boolean cfgLooseCableAlert = true;
    private int cfgAfkLevel = 0;
    private boolean cfgAfkActive = false;

    // Anti-Sleep state machine: IDLE -> MONITORING -> WARN_PENDING -> STEPPED_DOWN -> SHUTOFF
    private boolean antiSleepEnabled = true;
    private String antiSleepState = "IDLE";
    private long antiSleepTargetMs = 0L;
    private int antiSleepPrevMode = 0x11;
    private int antiSleepPrevLevel = 35;

    // Connection & telemetry state
    private volatile String bleState = "disconnected";
    private String currentAddr = "";
    private String currentName = "";
    private boolean scanning = false;
    private boolean userDisconnect = false;
    private boolean servicesDiscovered = false;
    private boolean notifyReady = false;
    private int reconnectAttempt = 0;
    private int txSeq = 1;

    private long lastB1RxAt = 0L;
    private boolean lastPwr = false;
    private int lastMode = 0x11;
    private int lastLevel = 0;
    private double lastTempC = 25.0;
    private double lastVolt = 0.0;
    private int lastPwrW = 0;

    // 4-layer background safety streaks
    private int overheatStreak = 0;
    private int freezeStreak = 0;
    private int lowVoltStreak = 0;
    private int looseStreak = 0;
    private long lastAlertEmitAt = 0L;
    private String lastSafetyAlertJson = "";

    // Sleep timer state
    private boolean pendingTimerShutoff = false;
    private int timerVerifyRetries = 0;
    private long timerEndAtMs = 0L;
    private final List<Integer> pendingSoftStopSteps = new ArrayList<>();

    // TX/RX
    private static final class TxItem {
        final byte[] data;
        final String tag;
        TxItem(byte[] data, String tag) {
            this.data = data;
            this.tag = tag == null ? "" : tag;
        }
    }

    private final ArrayDeque<TxItem> txQueue = new ArrayDeque<>();
    private boolean txBusy = false;
    private final ByteArrayOutputStream rxBuf = new ByteArrayOutputStream();

    // LED show
    private static final class ShowSpec {
        final String id;
        final boolean loop;
        final int startIdx;
        final List<byte[]> packets;
        final List<Long> delays;
        final byte[] handoff;
        ShowSpec(String id, boolean loop, int startIdx, List<byte[]> packets, List<Long> delays, byte[] handoff) {
            this.id = id;
            this.loop = loop;
            this.startIdx = startIdx;
            this.packets = packets;
            this.delays = delays;
            this.handoff = handoff;
        }
    }

    private boolean showRunning = false;
    private String showId = "";
    private boolean showLoop = true;
    private int showStepIdx = 0;
    private final List<byte[]> showPackets = new ArrayList<>();
    private final List<Long> showDelays = new ArrayList<>();
    private byte[] showHandoffPacket = null;

    // Runnables
    private final Runnable scanTimeoutRunnable = () -> stopScanInternal("");
    private final Runnable connectTimeoutRunnable = () -> {
        if ("connecting".equals(bleState) || "reconnecting".equals(bleState)) {
            emitLog("BLE connect timeout");
            closeGattInternal(false);
            handleDisconnectTransition("timeout");
        }
    };
    private final Runnable discoverFallbackRunnable = () -> {
        if (gatt != null && !servicesDiscovered) {
            discoverServicesSafe();
        }
    };
    private final Runnable notifyFallbackRunnable = () -> {
        if (gatt != null && !notifyReady && ("connecting".equals(bleState) || "reconnecting".equals(bleState))) {
            markConnectedReady();
        }
    };
    private final Runnable txWatchdogRunnable = () -> {
        txBusy = false;
        pumpTxQueue();
    };
    private final Runnable reconnectRunnable = () -> {
        if (!userDisconnect && currentAddr != null && !currentAddr.isEmpty()) {
            connectInternal(currentAddr, currentName, true);
        }
    };
    private final Runnable bgPollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!"connected".equals(bleState) || gatt == null || wrtChar == null) return;
            long now = System.currentTimeMillis();
            if (now - lastB1RxAt >= BG_POLL_IDLE_THRESHOLD_MS) {
                enqueueTx(buildCoolerPacket(0xB1, null), "bg_poll", true, false);
            }
            mainHandler.postDelayed(this, BG_POLL_PERIOD_MS);
        }
    };
    private final Runnable showTickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!showRunning || !"connected".equals(bleState) || showPackets.isEmpty()) {
                stopShowInternal(false);
                return;
            }
            if (showStepIdx >= showPackets.size()) {
                if (showLoop) {
                    showStepIdx = 0;
                } else {
                    stopShowInternal(false);
                    return;
                }
            }
            byte[] pkt = showPackets.get(showStepIdx);
            long delay = showDelays.get(showStepIdx);
            enqueueTx(pkt, "led_show", true, false);
            emitShowState();
            showStepIdx++;
            mainHandler.postDelayed(this, Math.max(80L, delay));
        }
    };
    private final Runnable timerSoftStopStepRunnable = new Runnable() {
        @Override
        public void run() {
            if (!pendingTimerShutoff) return;
            if (!"connected".equals(bleState) || wrtChar == null) return;
            if (!pendingSoftStopSteps.isEmpty()) {
                int lvl = pendingSoftStopSteps.remove(0);
                enqueueTx(buildCoolerPacket(0xB6, new byte[]{(byte) (lvl & 0xFF)}), "timer_soft", true, true);
                mainHandler.postDelayed(this, 2800L);
            } else {
                sendFinalTimerPowerOff();
            }
        }
    };
    private final Runnable timerVerifyRunnable = new Runnable() {
        @Override
        public void run() {
            if (!pendingTimerShutoff) return;
            if (!"connected".equals(bleState) || wrtChar == null) {
                if (timerVerifyRetries < 5 && !currentAddr.isEmpty()) {
                    timerVerifyRetries++;
                    connectInternal(currentAddr, currentName, true);
                    mainHandler.postDelayed(this, 3500L);
                } else {
                    finishTimerShutoff(false);
                }
                return;
            }
            if (timerVerifyRetries >= 5) {
                finishTimerShutoff(false);
                return;
            }
            timerVerifyRetries++;
            enqueueTx(buildCoolerPacket(0xB4, new byte[]{0x00}), "timer_off", true, true);
            enqueueTx(buildCoolerPacket(0xB1, null), "timer_chk", true, true);
            mainHandler.postDelayed(this, 1600L);
        }
    };
    private final Runnable notifTimerTickRunnable = new Runnable() {
        @Override
        public void run() {
            if (pendingTimerShutoff) {
                updateNotification();
                return;
            }
            long rem = timerEndAtMs - System.currentTimeMillis();
            updateNotification();
            if (timerEndAtMs > 0L && rem > 0L) {
                long nextDelay = rem % 1000L;
                if (nextDelay < 50L) nextDelay = 1000L;
                mainHandler.postDelayed(this, nextDelay);
            } else {
                timerEndAtMs = 0L;
            }
        }
    };

    private void syncNotifTimerTick() {
        mainHandler.removeCallbacks(notifTimerTickRunnable);
        long rem = timerEndAtMs - System.currentTimeMillis();
        if (!pendingTimerShutoff && timerEndAtMs > 0L && rem > 0L) {
            long nextDelay = rem % 1000L;
            if (nextDelay < 50L) nextDelay = 1000L;
            mainHandler.postDelayed(notifTimerTickRunnable, nextDelay);
        }
    }

    // ================= STATIC HELPERS =================

    public static KiriBleService getInstance() {
        return instance;
    }

    public boolean isPowerOn() {
        return lastPwr;
    }

    private int nextCoolerMode(int current) {
        if (current == 0x11) return 0x12; // L1 -> L2
        if (current == 0x12) return 0x13; // L2 -> L3
        if (current == 0x13) return 0x14; // L3 -> AI
        return 0x11;                      // AI / Custom -> L1
    }

    private String modeShortLabel(int mode) {
        if (mode == 0x11) return "L1";
        if (mode == 0x12) return "L2";
        if (mode == 0x13) return "L3";
        if (mode == 0x14) return "AI";
        if (mode == 0x15) return lastLevel >= 100 ? "Turbo" : ("C" + lastLevel + "%");
        return "L1";
    }

    public String getTileSubtitle() {
        if (!isConnected()) {
            if ("connecting".equals(bleState) || "reconnecting".equals(bleState)) {
                return "Đang kết nối...";
            }
            return "Chạm để kết nối";
        }
        if (lastB1RxAt <= 0) return "Đã kết nối";
        if (!lastPwr) return String.format(Locale.US, "Tắt · %.1f°C", lastTempC);
        return String.format(Locale.US, "%s · %.1f°C · %dW", modeShortLabel(lastMode), lastTempC, lastPwrW);
    }

    private void handleNotifTogglePower() {
        if (!isConnected()) {
            if (currentAddr != null && !currentAddr.isEmpty()) {
                connectInternal(currentAddr, currentName, false);
            } else {
                startScanInternal();
            }
            updateNotification();
            return;
        }
        int target = lastPwr ? 0x00 : 0x01;
        enqueueTx(buildCoolerPacket(CMD_POWER, new byte[]{(byte) target}), "notif_pwr", true, true);
        enqueueTx(buildCoolerPacket(0xB1, null), "notif_poll", true, true);
        lastPwr = !lastPwr;
        updateNotification();
    }

    private void handleNotifCycleMode() {
        if (!isConnected()) return;
        int next = nextCoolerMode(lastMode);
        if (!lastPwr) {
            enqueueTx(buildCoolerPacket(CMD_POWER, new byte[]{0x01}), "notif_pwr_on", true, true);
            lastPwr = true;
        }
        enqueueTx(buildCoolerPacket(CMD_SET_MODE, new byte[]{(byte) next}), "notif_mode", true, true);
        enqueueTx(buildCoolerPacket(0xB1, null), "notif_poll", true, true);
        lastMode = next;
        updateNotification();
    }

    public static void setEventListener(EventListener listener) {
        eventListener = listener;
    }

    public static boolean hasScanPermission(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.BLUETOOTH_SCAN)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean hasConnectPermission(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.BLUETOOTH_CONNECT)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    public static boolean hasAnyBlePermission(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return hasScanPermission(ctx) || hasConnectPermission(ctx);
        }
        return true;
    }

    public static void acquireTimerWakeLock(Context ctx, long timeoutMs) {
        synchronized (WAKELOCK_LOCK) {
            try {
                if (timerWakeLock == null) {
                    PowerManager pm = (PowerManager) ctx.getApplicationContext().getSystemService(Context.POWER_SERVICE);
                    if (pm != null) {
                        timerWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kiri:timerAlarm");
                        timerWakeLock.setReferenceCounted(false);
                    }
                }
                if (timerWakeLock != null) {
                    timerWakeLock.acquire(Math.max(10000L, timeoutMs));
                }
            } catch (Throwable ignored) {}
        }
    }

    public static void releaseTimerWakeLock() {
        synchronized (WAKELOCK_LOCK) {
            try {
                if (timerWakeLock != null && timerWakeLock.isHeld()) {
                    timerWakeLock.release();
                }
            } catch (Throwable ignored) {}
        }
    }

    public static void markTimerFiredFlag(Context ctx, boolean fired, boolean confirmed) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = sp.edit()
                .putBoolean("timer_fired", fired)
                .putBoolean("timer_confirmed", confirmed);
        if (confirmed) ed.putLong("timer_end_at", 0L);
        ed.apply();
    }

    public static void recordError(Context ctx, String tag, Throwable t) {
        try {
            String ts = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date());
            StringWriter sw = new StringWriter();
            if (t != null) t.printStackTrace(new PrintWriter(sw));
            String entry = "[" + ts + "] " + tag + ": " + (t != null ? t.getMessage() : "") + "\n" + sw + "\n";
            SharedPreferences sp = ctx.getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
            String prev = sp.getString("crash_log", "");
            String combined = prev + entry;
            if (combined.length() > 20000) {
                combined = combined.substring(combined.length() - 20000);
            }
            sp.edit().putString("crash_log", combined).apply();
        } catch (Throwable ignored) {}
    }

    public static String readCrashLog(Context ctx) {
        return ctx.getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE).getString("crash_log", "");
    }

    public static void clearCrashLog(Context ctx) {
        ctx.getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE).edit().remove("crash_log").apply();
    }

    public static byte[] parseHex(String hex) {
        if (hex == null) return new byte[0];
        String clean = hex.replaceAll("[^0-9a-fA-F]", "");
        if (clean.length() < 2 || (clean.length() & 1) != 0) return new byte[0];
        byte[] out = new byte[clean.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    private static String bytesToHex(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return "";
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xFF));
        }
        return sb.toString();
    }

    private static String normalizeUuid(String raw) {
        if (raw == null) return "";
        String s = raw.trim().toLowerCase(Locale.US);
        if (s.startsWith("0x")) s = s.substring(2);
        if (s.length() == 4) return "0000" + s + "-0000-1000-8000-00805f9b34fb";
        if (s.length() == 8) return s + "-0000-1000-8000-00805f9b34fb";
        return s;
    }

    // ================= DIRECT PLUGIN BRIDGES =================

    public boolean isConnected() {
        return "connected".equals(bleState) && gatt != null && wrtChar != null;
    }

    public void postReloadConfig() {
        mainHandler.post(() -> {
            loadConfig();
            updateNotification();
        });
    }

    public void postStartScan() {
        mainHandler.post(() -> {
            loadConfig();
            startScanInternal();
        });
    }

    public void postStopScan() {
        mainHandler.post(() -> stopScanInternal(""));
    }

    public void postConnect(String addr, String name) {
        mainHandler.post(() -> {
            loadConfig();
            connectInternal(addr, name, false);
        });
    }

    public void postDisconnect() {
        mainHandler.post(this::disconnectInternal);
    }

    public void postSendPacket(byte[] pkt, String tag, boolean coalesce, boolean priority) {
        if (pkt == null || pkt.length == 0) return;
        mainHandler.post(() -> enqueueTx(pkt, tag, coalesce, priority));
    }

    public void postStopShow(boolean handoff) {
        mainHandler.post(() -> stopShowInternal(handoff));
    }

    public void postTimerAlarm() {
        mainHandler.post(this::handleTimerAlarm);
    }

    public void postCancelPendingTimerShutoff() {
        mainHandler.post(() -> {
            timerEndAtMs = getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE).getLong("timer_end_at", 0L);
            syncNotifTimerTick();
            finishTimerShutoff(false);
            updateNotification();
        });
    }

    public void postAntiSleepAction(String action) {
        mainHandler.post(() -> handleAntiSleepAction(action));
    }

    public void postSetAntiSleepEnabled(boolean enabled) {
        mainHandler.post(() -> {
            antiSleepEnabled = enabled;
            getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE)
                    .edit().putBoolean("antiSleepEnabled", enabled).apply();
            if (!enabled) {
                resetAntiSleepState();
            } else if (isConnected() && lastPwr && "IDLE".equals(antiSleepState)) {
                startAntiSleepMonitoring(ANTI_SLEEP_MONITOR_MS);
            } else {
                emitAntiSleepEvent();
            }
        });
    }

    public void postAntiSleepSnooze() {
        mainHandler.post(() -> handleAntiSleepAction(ACTION_ANTI_SLEEP_SNOOZE));
    }

    public void postAntiSleepResume() {
        mainHandler.post(() -> handleAntiSleepAction(ACTION_ANTI_SLEEP_RESUME));
    }

    public void postAntiSleepConfirm() {
        mainHandler.post(() -> handleAntiSleepAction(ACTION_ANTI_SLEEP_CONFIRM));
    }

    public JSONObject startShowFromPlugin(String payloadJson) throws Exception {
        JSONObject res = new JSONObject();
        JSONObject obj = new JSONObject(payloadJson);
        String id = obj.optString("id", "");
        boolean loop = obj.optBoolean("loop", true);
        int startIdx = Math.max(0, obj.optInt("stepIdx", obj.optInt("startIdx", 0)));
        String handoffHex = obj.optString("handoffHex", "");
        byte[] handoff = handoffHex.isEmpty() ? null : parseHex(handoffHex);

        JSONArray steps = obj.optJSONArray("steps");
        List<byte[]> packets = new ArrayList<>();
        List<Long> delays = new ArrayList<>();
        if (steps != null) {
            for (int i = 0; i < steps.length(); i++) {
                JSONObject st = steps.optJSONObject(i);
                if (st == null) continue;
                byte[] pkt = parseHex(st.optString("hex", ""));
                if (pkt.length == 0) continue;
                long ms = st.optLong("ms", st.optLong("delayMs", st.optLong("durationMs", 600L)));
                packets.add(pkt);
                delays.add(Math.max(80L, ms));
            }
        }
        if (packets.isEmpty()) {
            res.put("started", false);
            res.put("id", id);
            res.put("count", 0);
            res.put("reason", "empty_steps");
            return res;
        }
        ShowSpec spec = new ShowSpec(id, loop, startIdx, packets, delays, handoff);
        mainHandler.post(() -> applyShowSpec(spec));
        res.put("started", true);
        res.put("id", id);
        res.put("count", packets.size());
        return res;
    }

    // ================= LIFECYCLE =================

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        BluetoothManager bm = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
        if (bm != null) btAdapter = bm.getAdapter();
        loadConfig();
        createNotificationChannels();
        startForegroundSafe("Kiri TH28 BLE sẵn sàng");
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForegroundSafe(buildNotifText());
        if (intent == null || intent.getAction() == null) return START_STICKY;

        final String action = intent.getAction();
        mainHandler.post(() -> {
            try {
                if (ACTION_START_SCAN.equals(action)) {
                    loadConfig();
                    startScanInternal();
                } else if (ACTION_CONNECT.equals(action)) {
                    loadConfig();
                    String addr = intent.getStringExtra(EXTRA_ADDRESS);
                    String name = intent.getStringExtra(EXTRA_NAME);
                    connectInternal(addr, name, false);
                } else if (ACTION_TIMER_ALARM.equals(action)) {
                    loadConfig();
                    handleTimerAlarm();
                } else if (ACTION_TOGGLE_POWER.equals(action)) {
                    loadConfig();
                    handleNotifTogglePower();
                } else if (ACTION_CYCLE_MODE.equals(action)) {
                    loadConfig();
                    handleNotifCycleMode();
                } else if (isAntiSleepAction(action)) {
                    loadConfig();
                    handleAntiSleepAction(action);
                }
            } catch (Throwable t) {
                recordError(this, "onStartCommand:" + action, t);
                emitLog("Service error: " + t.getMessage());
            }
        });
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        stopScanInternal("");
        stopShowInternal(false);
        finishTimerShutoff(false);
        resetAntiSleepState();
        mainHandler.removeCallbacksAndMessages(null);
        closeGattInternal(true);
        if (instance == this) instance = null;
        super.onDestroy();
    }

    public JSONObject snapshotState() {
        JSONObject o = new JSONObject();
        try {
            o.put("state", bleState);
            o.put("address", currentAddr);
            o.put("name", currentName);
            o.put("scanning", scanning);
            o.put("showRunning", showRunning);
            o.put("showId", showId);
            o.put("showStepIdx", showStepIdx);
            o.put("afkLevel", cfgAfkLevel);
            o.put("afkActive", cfgAfkLevel > 0 || cfgAfkActive);
            o.put("antiSleepEnabled", antiSleepEnabled);
            o.put("antiSleepState", antiSleepState);
            o.put("antiSleepTargetMs", antiSleepTargetMs);
            o.put("antiSleepPrevMode", antiSleepPrevMode);
            o.put("hasBlePerm", hasScanPermission(this) && hasConnectPermission(this));
            if (lastSafetyAlertJson != null && !lastSafetyAlertJson.isEmpty()) {
                o.put("lastSafetyAlert", new JSONObject(lastSafetyAlertJson));
            }
        } catch (Throwable ignored) {}
        return o;
    }

    private void loadConfig() {
        SharedPreferences sp = getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
        cfgSvc = normalizeUuid(sp.getString("svc", cfgSvc));
        cfgWrt = normalizeUuid(sp.getString("wrt", cfgWrt));
        cfgNtf = normalizeUuid(sp.getString("ntf", cfgNtf));
        String devIdPref = sp.getString("devId", cfgDevId);
        if (devIdPref != null && parseHex(devIdPref).length == 6) {
            cfgDevId = devIdPref.replaceAll("[^0-9a-fA-F]", "").toUpperCase(Locale.US);
            activeDevId = cfgDevId;
        }
        cfgTxWriteMode = sp.getString("txWriteMode", cfgTxWriteMode);
        cfgAutoReconn = sp.getBoolean("autoReconn", true);
        cfgSoftStop = sp.getBoolean("softStop", true);
        cfgTempEncoding = sp.getString("tempEncoding", "offset40");
        cfgTempCal = sp.getFloat("tempCal", 0f);
        cfgAlertEnabled = sp.getBoolean("alertEnabled", true);
        cfgOverheatC = sp.getFloat("overheatC", 38.0f);
        cfgOverheatCut = sp.getBoolean("overheatCut", true);
        cfgFreezeC = sp.getFloat("freezeC", -5.0f);
        cfgLowVolt = sp.getFloat("lowVolt", 4.5f);
        cfgLooseCableAlert = sp.getBoolean("looseCableAlert", true);
        int prevAfkLvl = cfgAfkLevel;
        cfgAfkLevel = sp.getInt("afkLevel", sp.getBoolean("afkActive", false) ? 1 : 0);
        cfgAfkActive = cfgAfkLevel > 0 || sp.getBoolean("afkActive", false);
        antiSleepEnabled = sp.getBoolean("antiSleepEnabled", true);
        if (!antiSleepEnabled && !"IDLE".equals(antiSleepState)) {
            resetAntiSleepState();
        }
        if (prevAfkLvl != cfgAfkLevel) {
            emitAfkEvent();
        }
        lastSafetyAlertJson = sp.getString("last_safety_alert", "");
        timerEndAtMs = sp.getLong("timer_end_at", 0L);
        syncNotifTimerTick();
        if (currentAddr.isEmpty()) {
            currentAddr = sp.getString("last_addr", "");
            currentName = sp.getString("last_name", "");
        }
    }

    // ================= NOTIFICATIONS =================

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "Kiri TH28 BLE", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Duy trì kết nối BLE, LED Show và bảo vệ nền");
            nm.createNotificationChannel(ch);

            NotificationChannel alertCh = new NotificationChannel(
                    ALERT_CHANNEL_ID, "Cảnh báo an toàn Kiri TH28", NotificationManager.IMPORTANCE_HIGH);
            alertCh.setDescription("Cảnh báo quá nhiệt, lỏng cáp hoặc hẹn giờ tắt sò");
            nm.createNotificationChannel(alertCh);
        }
    }

    private String formatCountdown(long remMs) {
        long sec = Math.max(0L, (remMs + 999L) / 1000L);
        long h = sec / 3600L;
        long m = (sec % 3600L) / 60L;
        long s = sec % 60L;
        if (h > 0) return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        return String.format(Locale.US, "%02d:%02d", m, s);
    }

    private String getNotifTimerSuffix() {
        if (pendingTimerShutoff) return " · Đang tắt...";
        long rem = timerEndAtMs - System.currentTimeMillis();
        if (timerEndAtMs > 0L && rem > 0L) {
            return " · Tắt sau " + formatCountdown(rem);
        }
        return "";
    }

    private String buildNotifText() {
        String timerSuffix = getNotifTimerSuffix();
        if ("connected".equals(bleState)) {
            if (lastB1RxAt > 0) {
                String st = lastPwr ? ("BẬT · " + modeShortLabel(lastMode)) : "ĐANG TẮT";
                return String.format(Locale.US, "%s · %.1f°C · %dW%s", st, lastTempC, lastPwrW, timerSuffix);
            }
            return "Đã kết nối: " + (currentName.isEmpty() ? currentAddr : currentName) + timerSuffix;
        } else if ("connecting".equals(bleState) || "reconnecting".equals(bleState)) {
            return "Đang kết nối: " + (currentName.isEmpty() ? currentAddr : currentName) + timerSuffix;
        } else if (scanning) {
            return "Đang quét sò lạnh BLE..." + timerSuffix;
        }
        return "Kiri TH28 BLE sẵn sàng" + timerSuffix;
    }

    private Notification buildNotification(String text) {
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;

        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent piOpen = PendingIntent.getActivity(this, 0, open, piFlags);

        Intent pwrIntent = new Intent(this, KiriBleService.class).setAction(ACTION_TOGGLE_POWER);
        PendingIntent piPwr = PendingIntent.getService(this, 2, pwrIntent, piFlags);

        Intent modeIntent = new Intent(this, KiriBleService.class).setAction(ACTION_CYCLE_MODE);
        PendingIntent piMode = PendingIntent.getService(this, 3, modeIntent, piFlags);

        int icon = getApplicationInfo().icon != 0
                ? getApplicationInfo().icon
                : android.R.drawable.stat_sys_data_bluetooth;

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Kiri TH28 Pro Max")
                .setContentText(text)
                .setSmallIcon(icon)
                .setOngoing(true)
                .setSilent(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(piOpen);

        if (isConnected()) {
            String pwrLabel = lastPwr ? "Tắt sò" : "Bật sò";
            String modeLabel = modeShortLabel(lastMode) + " → " + modeShortLabel(nextCoolerMode(lastMode));
            b.addAction(0, pwrLabel, piPwr);
            b.addAction(0, modeLabel, piMode);
        }
        return b.build();
    }

    private void showAlertNotification(String title, String text) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            Intent open = new Intent(this, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pi = PendingIntent.getActivity(this, 1, open, piFlags);
            int icon = getApplicationInfo().icon != 0
                    ? getApplicationInfo().icon
                    : android.R.drawable.stat_sys_warning;
            Notification n = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setSmallIcon(icon)
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setContentIntent(pi)
                    .build();
            nm.notify(ALERT_NOTIF_ID, n);
        } catch (Throwable ignored) {}
    }

    private void startForegroundSafe(String text) {
        Notification n = buildNotification(text);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && hasAnyBlePermission(this)) {
                startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            } else {
                startForeground(NOTIF_ID, n);
            }
        } catch (Throwable t) {
            recordError(this, "startForegroundSafe", t);
            try {
                startForeground(NOTIF_ID, n);
            } catch (Throwable ignored) {}
        }
    }

    private void updateNotification() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ID, buildNotification(buildNotifText()));
            KiriQuickTileService.requestRefresh(this);
        } catch (Throwable ignored) {}
    }

    // ================= EVENTS =================

    private void emitEvent(String name, JSONObject data) {
        EventListener l = eventListener;
        if (l != null) {
            l.onBleEvent(name, data);
        }
    }

    private void emitLog(String msg) {
        try {
            emitEvent("nativeLog", new JSONObject().put("msg", msg));
        } catch (Throwable ignored) {}
    }

    private void emitBleState(String state, String reason) {
        bleState = state;
        updateNotification();
        try {
            JSONObject o = new JSONObject();
            o.put("state", state);
            o.put("address", currentAddr);
            o.put("name", currentName);
            o.put("attempt", reconnectAttempt);
            o.put("maxAttempts", MAX_RECONNECT_ATTEMPTS);
            if (reason != null && !reason.isEmpty()) o.put("reason", reason);
            emitEvent("bleState", o);
        } catch (Throwable ignored) {}
    }

    private void emitScanState(boolean isScanning, String err) {
        scanning = isScanning;
        updateNotification();
        try {
            JSONObject o = new JSONObject();
            o.put("scanning", isScanning);
            if (err != null && !err.isEmpty()) o.put("error", err);
            emitEvent("scanState", o);
        } catch (Throwable ignored) {}
    }

    private void emitShowState() {
        try {
            JSONObject o = new JSONObject();
            o.put("running", showRunning);
            o.put("id", showId);
            o.put("stepIdx", showStepIdx);
            emitEvent("showState", o);
        } catch (Throwable ignored) {}
    }

    // ================= BLE SCAN =================

    @SuppressLint("MissingPermission")
    private void startScanInternal() {
        if (btAdapter == null || !btAdapter.isEnabled()) {
            emitScanState(false, "Hãy bật Bluetooth trên điện thoại");
            return;
        }
        if (!hasScanPermission(this)) {
            emitScanState(false, "Chưa cấp quyền quét Bluetooth");
            return;
        }
        stopScanInternal("");
        leScanner = btAdapter.getBluetoothLeScanner();
        if (leScanner == null) {
            emitScanState(false, "Bluetooth LE Scanner không khả dụng");
            return;
        }
        try {
            ScanSettings settings = new ScanSettings.Builder()
                    .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
                    .build();
            leScanner.startScan(null, settings, scanCallback);
            emitScanState(true, "");
            mainHandler.removeCallbacks(scanTimeoutRunnable);
            mainHandler.postDelayed(scanTimeoutRunnable, SCAN_TIMEOUT_MS);
        } catch (Throwable t) {
            recordError(this, "startScan", t);
            emitScanState(false, "Lỗi quét BLE: " + t.getMessage());
        }
    }

    @SuppressLint("MissingPermission")
    private void stopScanInternal(String err) {
        mainHandler.removeCallbacks(scanTimeoutRunnable);
        if (leScanner != null && scanning) {
            try {
                if (hasScanPermission(this)) leScanner.stopScan(scanCallback);
            } catch (Throwable ignored) {}
        }
        if (scanning || (err != null && !err.isEmpty())) {
            emitScanState(false, err);
        }
    }

    private final ScanCallback scanCallback = new ScanCallback() {
        @SuppressLint("MissingPermission")
        @Override
        public void onScanResult(int callbackType, ScanResult result) {
            if (result == null || result.getDevice() == null) return;
            BluetoothDevice dev = result.getDevice();
            String addr = dev.getAddress();
            if (addr == null || addr.isEmpty()) return;
            String name = "";
            if (result.getScanRecord() != null && result.getScanRecord().getDeviceName() != null) {
                name = result.getScanRecord().getDeviceName();
            }
            if (name.isEmpty() && hasConnectPermission(KiriBleService.this)) {
                try {
                    String dn = dev.getName();
                    if (dn != null) name = dn;
                } catch (Throwable ignored) {}
            }
            try {
                JSONObject o = new JSONObject();
                o.put("address", addr);
                o.put("name", name);
                o.put("rssi", result.getRssi());
                emitEvent("scanResult", o);
            } catch (Throwable ignored) {}
        }

        @Override
        public void onScanFailed(int errorCode) {
            mainHandler.post(() -> stopScanInternal("Scan failed (code " + errorCode + ")"));
        }
    };

    // ================= BLE CONNECT / GATT =================

    @SuppressLint("MissingPermission")
    private void connectInternal(String addr, String name, boolean isReconnect) {
        if (addr == null || addr.trim().isEmpty()) return;
        if (btAdapter == null || !btAdapter.isEnabled()) {
            emitLog("Bluetooth is OFF");
            emitBleState("disconnected", "bt_off");
            return;
        }
        if (!hasConnectPermission(this)) {
            emitLog("Missing BLUETOOTH_CONNECT permission");
            emitBleState("disconnected", "no_perm");
            return;
        }

        stopScanInternal("");
        mainHandler.removeCallbacks(reconnectRunnable);
        mainHandler.removeCallbacks(connectTimeoutRunnable);
        mainHandler.removeCallbacks(bgPollRunnable);
        closeGattInternal(false);

        userDisconnect = false;
        currentAddr = addr.trim();
        if (name != null && !name.trim().isEmpty()) {
            currentName = name.trim();
            Matcher m = DS_DEVID_PATTERN.matcher(currentName);
            if (m.matches()) {
                activeDevId = m.group(1).toUpperCase(Locale.US);
            }
        }
        getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE).edit()
                .putString("last_addr", currentAddr)
                .putString("last_name", currentName)
                .apply();

        if (!isReconnect) reconnectAttempt = 0;
        emitBleState(isReconnect ? "reconnecting" : "connecting", "");

        try {
            BluetoothDevice device = btAdapter.getRemoteDevice(currentAddr);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                gatt = device.connectGatt(this, false, gattCallback, BluetoothDevice.TRANSPORT_LE);
            } else {
                gatt = device.connectGatt(this, false, gattCallback);
            }
            mainHandler.postDelayed(connectTimeoutRunnable, CONNECT_TIMEOUT_MS);
        } catch (Throwable t) {
            recordError(this, "connectGatt", t);
            emitLog("connectGatt err: " + t.getMessage());
            handleDisconnectTransition("connect_err");
        }
    }

    private void disconnectInternal() {
        userDisconnect = true;
        reconnectAttempt = 0;
        mainHandler.removeCallbacks(reconnectRunnable);
        mainHandler.removeCallbacks(connectTimeoutRunnable);
        mainHandler.removeCallbacks(bgPollRunnable);
        stopShowInternal(false);
        finishTimerShutoff(false);
        closeGattInternal(false);
        emitBleState("disconnected", "user");
        if (!scanning) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            stopSelf();
        }
    }

    @SuppressLint("MissingPermission")
    private void safeCloseGatt(BluetoothGatt g) {
        if (g == null) return;
        try {
            g.close();
        } catch (Throwable ignored) {}
    }

    @SuppressLint("MissingPermission")
    private void closeGattInternal(boolean immediate) {
        mainHandler.removeCallbacks(discoverFallbackRunnable);
        mainHandler.removeCallbacks(notifyFallbackRunnable);
        mainHandler.removeCallbacks(txWatchdogRunnable);
        mainHandler.removeCallbacks(bgPollRunnable);
        servicesDiscovered = false;
        notifyReady = false;
        wrtChar = null;
        ntfChar = null;
        txQueue.clear();
        txBusy = false;
        rxBuf.reset();
        resetSafetyStreaks();

        final BluetoothGatt oldGatt = gatt;
        gatt = null;
        if (oldGatt != null) {
            boolean disconnected = false;
            try {
                if (hasConnectPermission(this)) {
                    oldGatt.disconnect();
                    disconnected = true;
                }
            } catch (Throwable ignored) {}

            if (immediate || !disconnected) {
                safeCloseGatt(oldGatt);
            } else {
                mainHandler.postDelayed(() -> safeCloseGatt(oldGatt), 180L);
            }
        }
    }

    private void handleDisconnectTransition(String reason) {
        stopShowInternal(false);
        if (!userDisconnect && cfgAutoReconn && reconnectAttempt < MAX_RECONNECT_ATTEMPTS && !currentAddr.isEmpty()) {
            reconnectAttempt++;
            emitBleState("reconnecting", reason);
            long delay = Math.min(8000L, 1500L * reconnectAttempt);
            mainHandler.removeCallbacks(reconnectRunnable);
            mainHandler.postDelayed(reconnectRunnable, delay);
        } else {
            resetAntiSleepState();
            if (cfgAfkLevel != 0 || cfgAfkActive) {
                cfgAfkLevel = 0;
                cfgAfkActive = false;
                getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE)
                        .edit().putInt("afkLevel", 0).putBoolean("afkActive", false).apply();
                emitAfkEvent();
            }
            emitBleState("disconnected", reason);
        }
    }

    @SuppressLint("MissingPermission")
    private void discoverServicesSafe() {
        if (gatt == null || servicesDiscovered) return;
        servicesDiscovered = true;
        try {
            if (hasConnectPermission(this)) gatt.discoverServices();
        } catch (Throwable t) {
            recordError(this, "discoverServices", t);
        }
    }

    private void markConnectedReady() {
        mainHandler.removeCallbacks(connectTimeoutRunnable);
        mainHandler.removeCallbacks(notifyFallbackRunnable);
        notifyReady = true;
        reconnectAttempt = 0;
        lastB1RxAt = 0L;
        emitBleState("connected", "");
        pumpTxQueue();

        mainHandler.removeCallbacks(bgPollRunnable);
        mainHandler.postDelayed(bgPollRunnable, BG_POLL_PERIOD_MS);

        if (pendingTimerShutoff) {
            executeTimerShutoffSequence();
        }
    }

    private final BluetoothGattCallback gattCallback = new BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
            mainHandler.post(() -> {
                if (g != gatt) {
                    if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        safeCloseGatt(g);
                    }
                    return;
                }
                if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) {
                    emitLog("GATT connected, discovering services...");
                    servicesDiscovered = false;
                    notifyReady = false;
                    boolean mtuReq = false;
                    try {
                        if (hasConnectPermission(KiriBleService.this)) mtuReq = g.requestMtu(185);
                    } catch (Throwable ignored) {}
                    mainHandler.removeCallbacks(discoverFallbackRunnable);
                    mainHandler.postDelayed(discoverFallbackRunnable, mtuReq ? 800L : 250L);
                } else {
                    emitLog("GATT disconnected (status=" + status + ", state=" + newState + ")");
                    closeGattInternal(true);
                    handleDisconnectTransition("gatt_" + status);
                }
            });
        }

        @Override
        public void onMtuChanged(BluetoothGatt g, int mtu, int status) {
            mainHandler.post(() -> {
                if (g != gatt) return;
                mainHandler.removeCallbacks(discoverFallbackRunnable);
                discoverServicesSafe();
            });
        }

        @SuppressLint("MissingPermission")
        @SuppressWarnings("deprecation")
        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            mainHandler.post(() -> {
                if (g != gatt) return;
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    emitLog("Service discovery failed: " + status);
                    closeGattInternal(false);
                    handleDisconnectTransition("discover_fail");
                    return;
                }

                BluetoothGattCharacteristic foundWrt = null;
                BluetoothGattCharacteristic foundNtf = null;

                for (BluetoothGattService svc : g.getServices()) {
                    if (normalizeUuid(svc.getUuid().toString()).equals(cfgSvc)) {
                        for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                            String u = normalizeUuid(ch.getUuid().toString());
                            if (u.equals(cfgWrt)) foundWrt = ch;
                            if (u.equals(cfgNtf)) foundNtf = ch;
                        }
                    }
                }
                if (foundWrt == null || foundNtf == null) {
                    for (BluetoothGattService svc : g.getServices()) {
                        for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                            String u = normalizeUuid(ch.getUuid().toString());
                            if (foundWrt == null && u.equals(cfgWrt)) foundWrt = ch;
                            if (foundNtf == null && u.equals(cfgNtf)) foundNtf = ch;
                        }
                    }
                }
                if (foundWrt == null || foundNtf == null) {
                    for (BluetoothGattService svc : g.getServices()) {
                        String su = normalizeUuid(svc.getUuid().toString());
                        if (su.startsWith("00001800-") || su.startsWith("00001801-") || su.startsWith("0000180a-")) {
                            continue;
                        }
                        for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                            int props = ch.getProperties();
                            if (foundWrt == null && ((props & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0
                                    || (props & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0)) {
                                foundWrt = ch;
                            }
                            if (foundNtf == null && ((props & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0
                                    || (props & BluetoothGattCharacteristic.PROPERTY_INDICATE) != 0)) {
                                foundNtf = ch;
                            }
                        }
                    }
                }

                wrtChar = foundWrt;
                ntfChar = foundNtf;
                if (wrtChar == null) {
                    emitLog("Write characteristic not found");
                    closeGattInternal(false);
                    handleDisconnectTransition("no_wrt_char");
                    return;
                }

                if (ntfChar != null) {
                    try {
                        g.setCharacteristicNotification(ntfChar, true);
                        BluetoothGattDescriptor cccd = ntfChar.getDescriptor(CCCD_UUID);
                        if (cccd != null) {
                            boolean isNotify = (ntfChar.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0;
                            byte[] enableVal = isNotify
                                    ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                                    : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE;
                            boolean wrote;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                wrote = g.writeDescriptor(cccd, enableVal) == BluetoothStatusCodes.SUCCESS;
                            } else {
                                cccd.setValue(enableVal);
                                wrote = g.writeDescriptor(cccd);
                            }
                            if (wrote) {
                                mainHandler.postDelayed(notifyFallbackRunnable, 1200L);
                                return;
                            }
                        }
                    } catch (Throwable t) {
                        recordError(KiriBleService.this, "enableNotify", t);
                    }
                }
                markConnectedReady();
            });
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor descriptor, int status) {
            mainHandler.post(() -> {
                if (g != gatt) return;
                if (!notifyReady) markConnectedReady();
            });
        }

        @Override
        public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic characteristic, int status) {
            mainHandler.post(() -> {
                if (g != gatt) return;
                mainHandler.removeCallbacks(txWatchdogRunnable);
                txBusy = false;
                mainHandler.postDelayed(KiriBleService.this::pumpTxQueue, 18L);
            });
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic characteristic, byte[] value) {
            if (value != null && value.length > 0) {
                byte[] copy = value.clone();
                mainHandler.post(() -> feedRxChunk(copy));
            }
        }

        @SuppressWarnings("deprecation")
        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic characteristic) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return;
            byte[] val = characteristic != null ? characteristic.getValue() : null;
            if (val != null && val.length > 0) {
                byte[] copy = val.clone();
                mainHandler.post(() -> feedRxChunk(copy));
            }
        }
    };

    // ================= TX / RX =================

    private void enqueueTx(byte[] data, String tag, boolean coalesce, boolean priority) {
        if (data == null || data.length == 0 || gatt == null || wrtChar == null) return;
        if (coalesce && tag != null && !tag.isEmpty()) {
            Iterator<TxItem> it = txQueue.iterator();
            while (it.hasNext()) {
                if (tag.equals(it.next().tag)) it.remove();
            }
        }
        TxItem item = new TxItem(data, tag);
        if (priority) txQueue.addFirst(item);
        else txQueue.addLast(item);
        pumpTxQueue();
    }

    @SuppressLint("MissingPermission")
    @SuppressWarnings("deprecation")
    private void pumpTxQueue() {
        if (txBusy || txQueue.isEmpty() || gatt == null || wrtChar == null || !"connected".equals(bleState)) {
            return;
        }
        TxItem item = txQueue.pollFirst();
        if (item == null) return;
        txBusy = true;

        try {
            int props = wrtChar.getProperties();
            boolean wantWithResp = "writeWithResponse".equals(cfgTxWriteMode);
            boolean canWithResp = (props & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0;
            boolean canNoResp = (props & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0;

            int writeType;
            if (wantWithResp && canWithResp) {
                writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT;
            } else if (canNoResp) {
                writeType = BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE;
            } else {
                writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT;
            }

            boolean ok;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ok = gatt.writeCharacteristic(wrtChar, item.data, writeType) == BluetoothStatusCodes.SUCCESS;
            } else {
                wrtChar.setWriteType(writeType);
                wrtChar.setValue(item.data);
                ok = gatt.writeCharacteristic(wrtChar);
            }

            if (!ok) {
                txBusy = false;
                mainHandler.postDelayed(this::pumpTxQueue, 35L);
            } else {
                mainHandler.removeCallbacks(txWatchdogRunnable);
                mainHandler.postDelayed(txWatchdogRunnable, TX_TIMEOUT_MS);
            }
        } catch (Throwable t) {
            txBusy = false;
            recordError(this, "pumpTxQueue", t);
        }
    }

    private void feedRxChunk(byte[] chunk) {
        try {
            rxBuf.write(chunk);
        } catch (Throwable ignored) {}

        byte[] buf = rxBuf.toByteArray();
        int pos = 0;
        while (buf.length - pos >= 10) {
            int start = -1;
            for (int i = pos; i < buf.length; i++) {
                if ((buf[i] & 0xFF) == 0x6A) {
                    start = i;
                    break;
                }
            }
            if (start == -1) {
                rxBuf.reset();
                return;
            }
            pos = start;
            if (buf.length - pos < 10) break;
            int total = 10 + (buf[pos + 8] & 0xFF);
            if (total > 64) {
                pos++;
                continue;
            }
            if (buf.length - pos < total) break;

            byte[] pkt = new byte[total];
            System.arraycopy(buf, pos, pkt, 0, total);
            pos += total;

            inspectRxPacketForNativeState(pkt);
            try {
                emitEvent("rxPacket", new JSONObject().put("hex", bytesToHex(pkt)));
            } catch (Throwable ignored) {}
        }

        rxBuf.reset();
        if (pos < buf.length) {
            rxBuf.write(buf, pos, buf.length - pos);
        }
    }

    private boolean verifyChecksum(byte[] pkt) {
        if (pkt == null || pkt.length < 10 || (pkt[0] & 0xFF) != 0x6A) return false;
        int plLen = pkt[8] & 0xFF;
        if (pkt.length != 10 + plLen) return false;
        int sum = 0;
        for (int i = 9; i < 9 + plLen; i++) sum = (sum + (pkt[i] & 0xFF)) & 0xFF;
        int expect = (0xFF - sum) & 0xFF;
        return (pkt[9 + plLen] & 0xFF) == expect;
    }

    private double decodeTempC(int rawByte) {
        int raw = rawByte & 0xFF;
        double base = "int8".equals(cfgTempEncoding)
                ? (raw > 127 ? raw - 256 : raw)
                : (raw - 64); // 0x40 (64) = 0°C, 0x41 (65) = 1°C
        return Math.round((base + cfgTempCal) * 10.0) / 10.0;
    }

    private void inspectRxPacketForNativeState(byte[] pkt) {
        if (!verifyChecksum(pkt)) return;

        // Tự học devId từ gói hợp lệ đầu tiên để lệnh nền luôn đúng thiết bị
        byte[] pktDev = new byte[6];
        System.arraycopy(pkt, 2, pktDev, 0, 6);
        String pktDevHex = bytesToHex(pktDev).toUpperCase(Locale.US);
        if (pktDevHex.length() == 12) activeDevId = pktDevHex;

        int cmd = pkt[1] & 0xFF;
        if (cmd != 0xB1 || pkt.length != 22) return;

        lastB1RxAt = System.currentTimeMillis();
        lastPwr = (pkt[14] & 0xFF) == 1;
        lastMode = pkt[15] & 0xFF;
        lastTempC = decodeTempC(pkt[16] & 0xFF);
        lastLevel = pkt[17] & 0xFF;
        lastVolt = Math.round(((pkt[18] & 0xFF) / 10.0) * 10.0) / 10.0;
        lastPwrW = pkt[20] & 0xFF;
        updateNotification();

        if (pendingTimerShutoff && !lastPwr) {
            finishTimerShutoff(true);
            resetAntiSleepState();
            return;
        }

        syncAntiSleepFromTelemetry();
        evaluateBackgroundSafety();
    }

    // ================= 4-LAYER BACKGROUND SAFETY =================

    private void resetSafetyStreaks() {
        overheatStreak = 0;
        freezeStreak = 0;
        lowVoltStreak = 0;
        looseStreak = 0;
    }

    private void evaluateBackgroundSafety() {
        if (!cfgAlertEnabled || !lastPwr) {
            resetSafetyStreaks();
            return;
        }

        // Lớp 1: Quá nhiệt (độc lập hoàn toàn với pwrW)
        if (lastTempC >= cfgOverheatC) {
            overheatStreak++;
            if (overheatStreak >= 2) {
                overheatStreak = 0;
                if (cfgOverheatCut) {
                    stopShowInternal(false);
                    enqueueTx(buildCoolerPacket(0xB4, new byte[]{0x00}), "safety_overheat_off", true, true);
                }
                emitSafetyAlert("overheat", cfgOverheatCut,
                        String.format(Locale.US, "Quá nhiệt %.1f°C%s", lastTempC,
                                cfgOverheatCut ? " — Đã tự ngắt sò" : ""));
                return;
            }
        } else {
            overheatStreak = 0;
        }

        // Lớp 2: Quá lạnh / nguy cơ đóng băng
        if (lastTempC <= cfgFreezeC) {
            freezeStreak++;
            if (freezeStreak >= 3) {
                freezeStreak = 0;
                emitSafetyAlert("freeze", false,
                        String.format(Locale.US, "Nhiệt độ rất thấp %.1f°C (nguy cơ đọng sương)", lastTempC));
            }
        } else {
            freezeStreak = 0;
        }

        // Lớp 3: Sụt áp nguồn
        if (lastVolt > 0.5 && lastVolt < cfgLowVolt) {
            lowVoltStreak++;
            if (lowVoltStreak >= 3) {
                lowVoltStreak = 0;
                emitSafetyAlert("low_volt", false,
                        String.format(Locale.US, "Điện áp nguồn thấp %.1fV", lastVolt));
            }
        } else {
            lowVoltStreak = 0;
        }

        // Lớp 4: Lỏng cáp / công suất <= 2W (bỏ qua chế độ AI 0x14 để tránh báo giả)
        if ((cfgLooseCableAlert || cfgAfkActive || cfgAfkLevel > 0) && lastMode != 0x14 && lastPwrW <= 2) {
            looseStreak++;
            if (looseStreak >= 4) {
                looseStreak = 0;
                emitSafetyAlert("loose_cable", false,
                        String.format(Locale.US, "Nghi lỏng cáp / nguồn yếu (%dW)", lastPwrW));
            }
        } else {
            looseStreak = 0;
        }
    }

    private void emitSafetyAlert(String type, boolean autoShutoff, String msg) {
        long now = System.currentTimeMillis();
        if (!autoShutoff && now - lastAlertEmitAt < 25000L) return;
        lastAlertEmitAt = now;

        try {
            JSONObject o = new JSONObject();
            o.put("type", type);
            o.put("autoShutoff", autoShutoff);
            o.put("temp", lastTempC);
            o.put("volt", lastVolt);
            o.put("pwrW", lastPwrW);
            o.put("msg", msg);
            o.put("ts", now);
            lastSafetyAlertJson = o.toString();
            getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE)
                    .edit().putString("last_safety_alert", lastSafetyAlertJson).apply();
            emitEvent("safetyEvent", o);
            showAlertNotification(autoShutoff ? "Bảo vệ quá nhiệt Kiri TH28" : "Cảnh báo Kiri TH28", msg);
        } catch (Throwable ignored) {}
    }

    // ================= LED SHOW =================

    private void applyShowSpec(ShowSpec spec) {
        stopShowInternal(false);
        if (spec == null || spec.packets.isEmpty() || !"connected".equals(bleState)) return;
        showId = spec.id == null ? "" : spec.id;
        showLoop = spec.loop;
        showStepIdx = spec.startIdx >= spec.packets.size() ? 0 : spec.startIdx;
        showPackets.clear();
        showPackets.addAll(spec.packets);
        showDelays.clear();
        showDelays.addAll(spec.delays);
        showHandoffPacket = spec.handoff;
        showRunning = true;
        mainHandler.post(showTickRunnable);
    }

    private void stopShowInternal(boolean sendHandoff) {
        mainHandler.removeCallbacks(showTickRunnable);
        boolean wasRunning = showRunning;
        showRunning = false;
        if (sendHandoff && showHandoffPacket != null && showHandoffPacket.length > 0 && "connected".equals(bleState)) {
            enqueueTx(showHandoffPacket, "led_handoff", true, false);
        }
        if (wasRunning) emitShowState();
    }

    // ================= SLEEP TIMER =================

    private byte[] buildCoolerPacket(int cmd, byte[] extra) {
        byte[] devId = parseHex(activeDevId);
        if (devId.length != 6) devId = parseHex(cfgDevId);
        if (devId.length != 6) devId = new byte[]{0x0A, 0x03, 0x00, 0x00, 0x27, (byte) 0x96};

        int exLen = extra == null ? 0 : extra.length;
        byte[] pl = new byte[4 + exLen];
        int ts = (int) (System.currentTimeMillis() & 0xFFFF);
        pl[0] = 0x01;
        pl[1] = (byte) ((txSeq++) & 0xFF);
        pl[2] = (byte) ((ts >> 8) & 0xFF);
        pl[3] = (byte) (ts & 0xFF);
        if (exLen > 0) System.arraycopy(extra, 0, pl, 4, exLen);

        int sum = 0;
        for (byte b : pl) sum = (sum + (b & 0xFF)) & 0xFF;
        byte cs = (byte) ((0xFF - sum) & 0xFF);

        byte[] pkt = new byte[10 + pl.length];
        pkt[0] = 0x6A;
        pkt[1] = (byte) (cmd & 0xFF);
        System.arraycopy(devId, 0, pkt, 2, 6);
        pkt[8] = (byte) pl.length;
        System.arraycopy(pl, 0, pkt, 9, pl.length);
        pkt[9 + pl.length] = cs;
        return pkt;
    }

    private int estimateCurrentPowerPct() {
        if (!lastPwr) return 0;
        if (lastMode == 0x15) return Math.max(0, Math.min(100, lastLevel));
        if (lastMode == 0x11) return 35;
        if (lastMode == 0x12) return 65;
        if (lastMode == 0x13) return 100;
        return 60;
    }

    private void handleTimerAlarm() {
        acquireTimerWakeLock(this, 45000L);
        pendingTimerShutoff = true;
        timerVerifyRetries = 0;
        pendingSoftStopSteps.clear();
        syncNotifTimerTick();
        updateNotification();
        markTimerFiredFlag(this, true, false);
        try {
            emitEvent("timerEvent", new JSONObject().put("type", "fired").put("nativeHandled", true));
        } catch (Throwable ignored) {}

        stopShowInternal(false);

        if (isConnected()) {
            executeTimerShutoffSequence();
        } else if (!currentAddr.isEmpty() && hasConnectPermission(this)) {
            emitLog("Timer alarm fired while disconnected -> reconnecting...");
            connectInternal(currentAddr, currentName, true);
            mainHandler.removeCallbacks(timerVerifyRunnable);
            mainHandler.postDelayed(timerVerifyRunnable, 6000L);
        } else {
            finishTimerShutoff(false);
        }
    }

    private void executeTimerShutoffSequence() {
        if (!pendingTimerShutoff || !isConnected()) return;
        mainHandler.removeCallbacks(timerSoftStopStepRunnable);
        mainHandler.removeCallbacks(timerVerifyRunnable);
        pendingSoftStopSteps.clear();

        if (cfgSoftStop && lastPwr) {
            int curPct = estimateCurrentPowerPct();
            int[] milestones = new int[]{60, 35, 15};
            for (int m : milestones) {
                if (m < curPct - 5) pendingSoftStopSteps.add(m);
            }
        }

        if (!pendingSoftStopSteps.isEmpty()) {
            mainHandler.post(timerSoftStopStepRunnable);
        } else {
            sendFinalTimerPowerOff();
        }
    }

    private void sendFinalTimerPowerOff() {
        if (!pendingTimerShutoff) return;
        enqueueTx(buildCoolerPacket(0xB4, new byte[]{0x00}), "timer_off", true, true);
        enqueueTx(buildCoolerPacket(0xB1, null), "timer_chk", true, true);
        mainHandler.removeCallbacks(timerVerifyRunnable);
        mainHandler.postDelayed(timerVerifyRunnable, 1600L);
    }

    private void finishTimerShutoff(boolean confirmed) {
        mainHandler.removeCallbacks(timerSoftStopStepRunnable);
        mainHandler.removeCallbacks(timerVerifyRunnable);
        pendingSoftStopSteps.clear();
        boolean wasPending = pendingTimerShutoff;
        pendingTimerShutoff = false;
        timerVerifyRetries = 0;

        if (confirmed) {
            timerEndAtMs = 0L;
            syncNotifTimerTick();
            markTimerFiredFlag(this, true, true);
            try {
                emitEvent("timerEvent", new JSONObject().put("type", "confirmed"));
            } catch (Throwable ignored) {}
            showAlertNotification("Hẹn giờ ngủ Kiri TH28", "Đã tắt sò lạnh và xác nhận thành công.");
            updateNotification();
        } else if (wasPending) {
            emitLog("Timer shutoff ended without B1 confirmation");
            updateNotification();
        }
        releaseTimerWakeLock();
    }

    // ================= ANTI-SLEEP & AFK 2-LEVEL =================

    private boolean isAntiSleepAction(String action) {
        return ACTION_ANTI_SLEEP_WARN.equals(action)
                || ACTION_ANTI_SLEEP_STEPDOWN.equals(action)
                || ACTION_ANTI_SLEEP_SHUTOFF.equals(action)
                || ACTION_ANTI_SLEEP_SNOOZE.equals(action)
                || ACTION_ANTI_SLEEP_RESUME.equals(action)
                || ACTION_ANTI_SLEEP_CONFIRM.equals(action);
    }

    private void emitAfkEvent() {
        try {
            JSONObject o = new JSONObject();
            o.put("level", cfgAfkLevel);
            o.put("active", cfgAfkLevel > 0);
            emitEvent("afkEvent", o);
        } catch (Throwable ignored) {}
    }

    private void emitAntiSleepEvent() {
        try {
            JSONObject o = new JSONObject();
            o.put("enabled", antiSleepEnabled);
            o.put("state", antiSleepState);
            o.put("targetMs", antiSleepTargetMs);
            o.put("prevMode", antiSleepPrevMode);
            emitEvent("antiSleepEvent", o);
        } catch (Throwable ignored) {}
    }

    private void syncAntiSleepFromTelemetry() {
        if (!lastPwr) {
            if (!"IDLE".equals(antiSleepState)) {
                resetAntiSleepState();
            }
            return;
        }
        if (!antiSleepEnabled) return;
        boolean hasSleepTimer = timerEndAtMs > System.currentTimeMillis();
        if ("IDLE".equals(antiSleepState) && !hasSleepTimer && !pendingTimerShutoff) {
            startAntiSleepMonitoring(ANTI_SLEEP_MONITOR_MS);
        }
    }

    private void startAntiSleepMonitoring(long delayMs) {
        cancelAntiSleepNotification();
        antiSleepState = "MONITORING";
        antiSleepTargetMs = System.currentTimeMillis() + delayMs;
        scheduleAntiSleepAlarm(ACTION_ANTI_SLEEP_WARN, antiSleepTargetMs);
        emitAntiSleepEvent();
    }

    private void resetAntiSleepState() {
        cancelAntiSleepAlarm();
        cancelAntiSleepNotification();
        boolean changed = !"IDLE".equals(antiSleepState) || antiSleepTargetMs != 0L;
        antiSleepState = "IDLE";
        antiSleepTargetMs = 0L;
        if (changed) emitAntiSleepEvent();
    }

    private void scheduleAntiSleepAlarm(String action, long triggerAtMs) {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent i = new Intent(this, TimerAlarmReceiver.class);
            i.setAction(action);
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pi = PendingIntent.getBroadcast(this, ANTI_SLEEP_ALARM_REQ_CODE, i, flags);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (Throwable t) {
            recordError(this, "scheduleAntiSleepAlarm:" + action, t);
        }
    }

    private void cancelAntiSleepAlarm() {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            String[] actions = new String[]{
                    ACTION_ANTI_SLEEP_WARN, ACTION_ANTI_SLEEP_STEPDOWN, ACTION_ANTI_SLEEP_SHUTOFF
            };
            for (String act : actions) {
                Intent i = new Intent(this, TimerAlarmReceiver.class);
                i.setAction(act);
                PendingIntent pi = PendingIntent.getBroadcast(this, ANTI_SLEEP_ALARM_REQ_CODE, i, flags);
                am.cancel(pi);
            }
        } catch (Throwable ignored) {}
    }

    private void cancelAntiSleepNotification() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(ANTI_SLEEP_NOTIF_ID);
        } catch (Throwable ignored) {}
    }

    private void showAntiSleepNotification(String title, String text, boolean steppedDown) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;

            Intent open = new Intent(this, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent piOpen = PendingIntent.getActivity(this, 10, open, piFlags);

            Intent act1 = new Intent(this, KiriBleService.class)
                    .setAction(steppedDown ? ACTION_ANTI_SLEEP_RESUME : ACTION_ANTI_SLEEP_SNOOZE);
            PendingIntent piAct1 = PendingIntent.getService(this, 11, act1, piFlags);

            Intent act2 = new Intent(this, KiriBleService.class).setAction(ACTION_ANTI_SLEEP_CONFIRM);
            PendingIntent piAct2 = PendingIntent.getService(this, 12, act2, piFlags);

            int icon = getApplicationInfo().icon != 0
                    ? getApplicationInfo().icon
                    : android.R.drawable.stat_sys_warning;

            Notification n = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setSmallIcon(icon)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(false)
                    .setContentIntent(piOpen)
                    .addAction(0, steppedDown ? "Khôi phục" : "Vẫn dùng (+60p)", piAct1)
                    .addAction(0, "Tắt ngay", piAct2)
                    .build();
            nm.notify(ANTI_SLEEP_NOTIF_ID, n);
        } catch (Throwable ignored) {}
    }

    private void handleAntiSleepAction(String action) {
        try {
            if (!antiSleepEnabled && !ACTION_ANTI_SLEEP_CONFIRM.equals(action)) {
                resetAntiSleepState();
                return;
            }
            if (ACTION_ANTI_SLEEP_WARN.equals(action)) {
                if (!isConnected() || !lastPwr) {
                    resetAntiSleepState();
                    return;
                }
                antiSleepState = "WARN_PENDING";
                antiSleepTargetMs = System.currentTimeMillis() + ANTI_SLEEP_WARN_MS;
                scheduleAntiSleepAlarm(ACTION_ANTI_SLEEP_STEPDOWN, antiSleepTargetMs);
                emitAntiSleepEvent();
                showAntiSleepNotification(
                        "Chống ngủ quên — Kiri TH28",
                        "Sò đã chạy liên tục 90 phút. Tự hạ về L1 sau 5 phút nếu không phản hồi.",
                        false
                );
            } else if (ACTION_ANTI_SLEEP_STEPDOWN.equals(action)) {
                if (!isConnected() || !lastPwr) {
                    resetAntiSleepState();
                    return;
                }
                antiSleepPrevMode = lastMode;
                antiSleepPrevLevel = lastLevel;
                enqueueTx(buildCoolerPacket(CMD_SET_MODE, new byte[]{0x11}), "antisleep_l1", true, true);
                enqueueTx(buildCoolerPacket(0xB1, null), "antisleep_chk", true, false);
                antiSleepState = "STEPPED_DOWN";
                antiSleepTargetMs = System.currentTimeMillis() + ANTI_SLEEP_STEPDOWN_MS;
                scheduleAntiSleepAlarm(ACTION_ANTI_SLEEP_SHUTOFF, antiSleepTargetMs);
                emitAntiSleepEvent();
                showAntiSleepNotification(
                        "Đã hạ về L1 — Chống ngủ quên",
                        "Sẽ tự tắt an toàn sau 10 phút nếu bạn không bấm Khôi phục.",
                        true
                );
            } else if (ACTION_ANTI_SLEEP_SHUTOFF.equals(action) || ACTION_ANTI_SLEEP_CONFIRM.equals(action)) {
                cancelAntiSleepAlarm();
                cancelAntiSleepNotification();
                antiSleepState = "SHUTOFF";
                antiSleepTargetMs = 0L;
                emitAntiSleepEvent();
                if (isConnected() && lastPwr) {
                    handleTimerAlarm();
                } else {
                    resetAntiSleepState();
                }
            } else if (ACTION_ANTI_SLEEP_SNOOZE.equals(action)) {
                if (isConnected() && lastPwr) {
                    startAntiSleepMonitoring(ANTI_SLEEP_SNOOZE_MS);
                } else {
                    resetAntiSleepState();
                }
            } else if (ACTION_ANTI_SLEEP_RESUME.equals(action)) {
                if (isConnected() && lastPwr) {
                    if (antiSleepPrevMode == 0x15) {
                        int lvl = Math.max(10, Math.min(100, antiSleepPrevLevel));
                        enqueueTx(buildCoolerPacket(0xB6, new byte[]{(byte) lvl}), "antisleep_resume", true, true);
                    } else {
                        int m = (antiSleepPrevMode >= 0x11 && antiSleepPrevMode <= 0x14) ? antiSleepPrevMode : 0x12;
                        enqueueTx(buildCoolerPacket(CMD_SET_MODE, new byte[]{(byte) m}), "antisleep_resume", true, true);
                    }
                    enqueueTx(buildCoolerPacket(0xB1, null), "antisleep_chk", true, false);
                    startAntiSleepMonitoring(ANTI_SLEEP_SNOOZE_MS);
                } else {
                    resetAntiSleepState();
                }
            }
        } finally {
            if (!pendingTimerShutoff) {
                releaseTimerWakeLock();
            }
        }
    }
}
