package com.khanh33asd.kirith28ble;

import android.Manifest;
import android.annotation.SuppressLint;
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

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.lang.ref.WeakReference;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;

public class KiriBleService extends Service {
    public static final String PREF_CFG = "kiri_native";
    public static final String PREF_CRASH = "kiri_crash";

    public static final String ACTION_START_SCAN = "com.khanh33asd.kirith28ble.START_SCAN";
    public static final String ACTION_STOP_SCAN = "com.khanh33asd.kirith28ble.STOP_SCAN";
    public static final String ACTION_CONNECT = "com.khanh33asd.kirith28ble.CONNECT";
    public static final String ACTION_DISCONNECT = "com.khanh33asd.kirith28ble.DISCONNECT";
    public static final String ACTION_SEND_PACKET = "com.khanh33asd.kirith28ble.SEND_PACKET";
    public static final String ACTION_SYNC_CONFIG = "com.khanh33asd.kirith28ble.SYNC_CONFIG";
    public static final String ACTION_TIMER_FIRED = "com.khanh33asd.kirith28ble.TIMER_FIRED";
    public static final String ACTION_SHOW_START = "com.khanh33asd.kirith28ble.SHOW_START";
    public static final String ACTION_SHOW_STOP = "com.khanh33asd.kirith28ble.SHOW_STOP";

    public static final String EXTRA_ADDRESS = "address";
    public static final String EXTRA_NAME = "name";
    public static final String EXTRA_PACKET = "packet";
    public static final String EXTRA_TAG = "tag";
    public static final String EXTRA_COALESCE = "coalesce";
    public static final String EXTRA_SHOW_PAYLOAD = "show_payload";
    public static final String EXTRA_SEND_HANDOFF = "send_handoff";

    private static final String CHANNEL_ID = "kiri_ble_minimal";
    private static final int NOTIF_ID = 2801;
    private static final UUID CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private static final long[] RECONNECT_DELAYS_MS = {1500L, 3000L, 6000L, 12000L, 20000L, 20000L};
    private static final long TX_TIMEOUT_MS = 650L;
    private static final long TIMER_MAX_WINDOW_MS = 28000L;
    private static final long SHOW_MIN_TICK_MS = 140L;

    public interface EventListener {
        void onBleEvent(String eventName, JSONObject data);
    }

    private static volatile WeakReference<EventListener> sListenerRef = new WeakReference<>(null);
    private static volatile KiriBleService sInstance = null;
    private static volatile boolean sCrashHandlerInstalled = false;

    private final Handler main = new Handler(Looper.getMainLooper());

    // BLE State
    private BluetoothAdapter btAdapter;
    private BluetoothLeScanner scanner;
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic wrtChar;
    private BluetoothGattCharacteristic ntfChar;

    private boolean foregroundStarted = false;
    private boolean scanning = false;
    private String bleState = "disconnected";
    private String deviceAddress = "";
    private String deviceName = "";
    private boolean userInitiatedDisconnect = false;
    private int reconnectAttempt = 0;

    // Config synced from SharedPreferences
    private UUID svcUuid = UUID.fromString("6e400001-b5a3-f393-e0a9-e50e24dcca9e");
    private UUID wrtUuid = UUID.fromString("6e400002-b5a3-f393-e0a9-e50e24dcca9e");
    private UUID ntfUuid = UUID.fromString("6e400003-b5a3-f393-e0a9-e50e24dcca9e");
    private byte[] devId = new byte[]{0x0A, 0x03, 0x00, 0x00, 0x27, (byte) 0x96};
    private String txWriteMode = "writeWithoutResponse";
    private String colorOrd = "RGB";
    private boolean autoReconn = true;
    private boolean softStopEnabled = true;

    // TX Queue (strict onCharacteristicWrite gated)
    private static class TxItem {
        final byte[] data;
        final String tag;
        final boolean isOffCmd;
        TxItem(byte[] data, String tag, boolean isOffCmd) {
            this.data = data;
            this.tag = tag;
            this.isOffCmd = isOffCmd;
        }
    }
    private final ArrayDeque<TxItem> txQueue = new ArrayDeque<>();
    private TxItem txInFlight = null;
    private int txSeq = 1;

    // RX Fragment Assembler
    private final byte[] rxBuf = new byte[128];
    private int rxLen = 0;

    // Last known telemetry from B1
    private int lastPowerState = -1;
    private int lastMode = -1;
    private int lastLevel = -1;
    private int lastWatts = 0;

    // WakeLocks
    private PowerManager.WakeLock wakeLock;
    private PowerManager.WakeLock timerLock;
    private PowerManager.WakeLock showLock;

    // Timer / Soft Stop execution state
    private boolean timerOffRunning = false;
    private long timerStartedAt = 0L;
    private boolean offWriteAcked = false;
    private int timerToken = 0;

    // Native Hybrid LED Show state
    private boolean showRunning = false;
    private String showId = "";
    private JSONArray showSteps = null;
    private JSONObject showHandoff = null;
    private int showStepIdx = 0;
    private long showStepStartAt = 0L;
    private double showSpeed = 1.0;
    private int showMasterB0 = 100;
    private boolean showNoStrobe = false;
    private int showToken = 0;

    // ================= STATIC BRIDGE HELPERS =================

    public static void setEventListener(@Nullable EventListener listener) {
        sListenerRef = new WeakReference<>(listener);
    }

    @Nullable
    public static KiriBleService getInstance() {
        return sInstance;
    }

    public static Intent intentTimerFired(Context ctx) {
        Intent i = new Intent(ctx, KiriBleService.class);
        i.setAction(ACTION_TIMER_FIRED);
        return i;
    }

    public static void markTimerFiredFlag(Context ctx, boolean fired, boolean confirmed) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
        sp.edit().putBoolean("timer_fired", fired).putBoolean("timer_confirmed", confirmed).apply();
    }

    public static void installCrashHandler(Context appCtx) {
        if (sCrashHandlerInstalled) return;
        sCrashHandlerInstalled = true;
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            recordError(appCtx, "UNCAUGHT[" + thread.getName() + "]", throwable);
            if (prev != null) prev.uncaughtException(thread, throwable);
        });
    }

    public static void recordError(Context ctx, String tag, Throwable t) {
        try {
            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            String ts = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date());
            String entry = "[" + ts + "] " + tag + ": " + sw.toString();
            SharedPreferences sp = ctx.getSharedPreferences(PREF_CRASH, Context.MODE_PRIVATE);
            String prev = sp.getString("log", "");
            String combined = entry + "\n" + prev;
            if (combined.length() > 16000) combined = combined.substring(0, 16000);
            sp.edit().putString("log", combined).putLong("ts", System.currentTimeMillis()).commit();
        } catch (Throwable ignored) {}
    }

    public static String readCrashLog(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF_CRASH, Context.MODE_PRIVATE);
        return sp.getString("log", "");
    }

    public static void clearCrashLog(Context ctx) {
        ctx.getSharedPreferences(PREF_CRASH, Context.MODE_PRIVATE).edit().clear().apply();
    }

    private void emit(String eventName, JSONObject data) {
        EventListener l = sListenerRef.get();
        if (l != null) {
            try { l.onBleEvent(eventName, data != null ? data : new JSONObject()); } catch (Throwable ignored) {}
        }
    }

    private void emitLog(String msg) {
        try {
            emit("nativeLog", new JSONObject().put("msg", msg));
        } catch (Throwable ignored) {}
    }

    private void emitBleState(String newState, String reason) {
        bleState = newState;
        try {
            JSONObject o = new JSONObject();
            o.put("state", bleState);
            o.put("address", deviceAddress);
            o.put("name", deviceName);
            o.put("attempt", reconnectAttempt);
            o.put("maxAttempts", RECONNECT_DELAYS_MS.length);
            o.put("reason", reason == null ? "" : reason);
            emit("bleState", o);
        } catch (Throwable ignored) {}
    }

    public JSONObject snapshotState() {
        JSONObject o = new JSONObject();
        try {
            o.put("state", bleState);
            o.put("scanning", scanning);
            o.put("address", deviceAddress);
            o.put("name", deviceName);
            o.put("showRunning", showRunning);
            o.put("showId", showId);
            o.put("showStepIdx", showStepIdx);
            o.put("timerOffRunning", timerOffRunning);
        } catch (Throwable ignored) {}
        return o;
    }

    // ================= LIFECYCLE =================

    @Override
    public void onCreate() {
        super.onCreate();
        sInstance = this;
        installCrashHandler(getApplicationContext());
        BluetoothManager bm = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
        btAdapter = bm != null ? bm.getAdapter() : null;
        loadConfigFromPrefs();
        ensureNotificationChannel();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // BAT BUOC goi startForeground ngay lap tuc de chan ForegroundServiceDidNotStartInTimeException
        ensureForegroundMinimal();
        loadConfigFromPrefs();

        if (intent == null || intent.getAction() == null) {
            return START_STICKY;
        }

        String action = intent.getAction();
        try {
            switch (action) {
                case ACTION_SYNC_CONFIG:
                    break;
                case ACTION_START_SCAN:
                    startBleScan();
                    break;
                case ACTION_STOP_SCAN:
                    stopBleScan();
                    break;
                case ACTION_CONNECT: {
                    String addr = intent.getStringExtra(EXTRA_ADDRESS);
                    String name = intent.getStringExtra(EXTRA_NAME);
                    connectToDevice(addr, name, false);
                    break;
                }
                case ACTION_DISCONNECT:
                    disconnectExplicit();
                    break;
                case ACTION_SEND_PACKET: {
                    byte[] pkt = intent.getByteArrayExtra(EXTRA_PACKET);
                    String tag = intent.getStringExtra(EXTRA_TAG);
                    boolean coalesce = intent.getBooleanExtra(EXTRA_COALESCE, true);
                    if (pkt != null && pkt.length > 0) enqueueRaw(pkt, tag, coalesce);
                    break;
                }
                case ACTION_TIMER_FIRED:
                    handleTimerFired();
                    break;
                case ACTION_SHOW_START: {
                    String payload = intent.getStringExtra(EXTRA_SHOW_PAYLOAD);
                    startNativeShow(payload);
                    break;
                }
                case ACTION_SHOW_STOP: {
                    boolean sendHandoff = intent.getBooleanExtra(EXTRA_SEND_HANDOFF, false);
                    stopNativeShow(sendHandoff);
                    break;
                }
                default:
                    break;
            }
        } catch (Throwable t) {
            recordError(this, "onStartCommand:" + action, t);
            emitLog("Native error (" + action + "): " + t.getMessage());
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        main.removeCallbacksAndMessages(null);
        stopBleScan();
        stopNativeShow(false);
        cancelTimerOffInternal();
        closeGattSafely();
        releaseAllWakeLocks();
        sInstance = null;
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID, "Kiri TH28 BLE Service", NotificationManager.IMPORTANCE_MIN);
                ch.setShowBadge(false);
                ch.setSound(null, null);
                ch.enableVibration(false);
                ch.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private void ensureForegroundMinimal() {
        if (foregroundStarted) return;
        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 1001, launch, piFlags);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
                .setContentTitle("Kiri TH28 Pro Max")
                .setContentText("BLE")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setOngoing(true)
                .setSilent(true)
                .setContentIntent(pi)
                .build();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            } else {
                startForeground(NOTIF_ID, notif);
            }
            foregroundStarted = true;
        } catch (Throwable t) {
            recordError(this, "startForeground", t);
        }
    }

    private void stopServiceIfIdle() {
        if ("disconnected".equals(bleState) && !scanning && !showRunning && !timerOffRunning) {
            releaseAllWakeLocks();
            foregroundStarted = false;
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE);
                } else {
                    stopForeground(true);
                }
            } catch (Throwable ignored) {}
            stopSelf();
        }
    }

    private void loadConfigFromPrefs() {
        SharedPreferences sp = getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
        try {
            svcUuid = UUID.fromString(sp.getString("svc", svcUuid.toString()));
            wrtUuid = UUID.fromString(sp.getString("wrt", wrtUuid.toString()));
            ntfUuid = UUID.fromString(sp.getString("ntf", ntfUuid.toString()));
        } catch (Throwable ignored) {}

        String devHex = sp.getString("devId", "");
        byte[] parsed = parseHex(devHex);
        if (parsed.length == 6) devId = parsed;

        txWriteMode = sp.getString("txWriteMode", "writeWithoutResponse");
        colorOrd = sp.getString("ord", "RGB");
        autoReconn = sp.getBoolean("autoReconn", true);
        softStopEnabled = sp.getBoolean("softStop", true);

        if (deviceAddress.isEmpty()) {
            deviceAddress = sp.getString("lastAddress", "");
            deviceName = sp.getString("lastName", "");
        }
    }

    private boolean hasScanPerm() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_SCAN)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    private boolean hasConnectPerm() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    // ================= BLE SCAN =================

    private final Runnable stopScanTimeout = this::stopBleScan;

    private final ScanCallback scanCallback = new ScanCallback() {
        @SuppressLint("MissingPermission")
        @Override
        public void onScanResult(int callbackType, ScanResult result) {
            if (result == null || result.getDevice() == null) return;
            BluetoothDevice dev = result.getDevice();
            String addr = dev.getAddress();
            String name = "";
            try {
                if (result.getScanRecord() != null && result.getScanRecord().getDeviceName() != null) {
                    name = result.getScanRecord().getDeviceName();
                } else if (hasConnectPerm() && dev.getName() != null) {
                    name = dev.getName();
                }
            } catch (Throwable ignored) {}
            try {
                JSONObject o = new JSONObject();
                o.put("address", addr == null ? "" : addr);
                o.put("name", name == null ? "" : name.trim());
                o.put("rssi", result.getRssi());
                emit("scanResult", o);
            } catch (Throwable ignored) {}
        }

        @Override
        public void onScanFailed(int errorCode) {
            scanning = false;
            try {
                emit("scanState", new JSONObject().put("scanning", false).put("error", "Scan failed code=" + errorCode));
            } catch (Throwable ignored) {}
        }
    };

    @SuppressLint("MissingPermission")
    private void startBleScan() {
        if (btAdapter == null || !btAdapter.isEnabled()) {
            try {
                emit("scanState", new JSONObject().put("scanning", false).put("error", "Bluetooth OFF"));
            } catch (Throwable ignored) {}
            return;
        }
        if (!hasScanPerm()) {
            try {
                emit("scanState", new JSONObject().put("scanning", false).put("error", "Missing BLUETOOTH_SCAN"));
            } catch (Throwable ignored) {}
            return;
        }
        stopBleScan();
        scanner = btAdapter.getBluetoothLeScanner();
        if (scanner == null) return;

        ScanSettings settings = new ScanSettings.Builder()
                .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
                .build();
        scanning = true;
        scanner.startScan(null, settings, scanCallback);
        main.removeCallbacks(stopScanTimeout);
        main.postDelayed(stopScanTimeout, 10000L);
        try {
            emit("scanState", new JSONObject().put("scanning", true).put("error", ""));
        } catch (Throwable ignored) {}
    }

    @SuppressLint("MissingPermission")
    private void stopBleScan() {
        main.removeCallbacks(stopScanTimeout);
        if (scanning && scanner != null && hasScanPerm()) {
            try { scanner.stopScan(scanCallback); } catch (Throwable ignored) {}
        }
        scanning = false;
        try {
            emit("scanState", new JSONObject().put("scanning", false).put("error", ""));
        } catch (Throwable ignored) {}
    }

    // ================= BLE GATT SINGLE OWNER =================

    private final Runnable reconnectRunnable = () -> {
        if (userInitiatedDisconnect || deviceAddress.isEmpty()) return;
        connectToDevice(deviceAddress, deviceName, true);
    };

    @SuppressLint("MissingPermission")
    private void connectToDevice(String addr, String name, boolean isReconnect) {
        if (addr == null || addr.trim().isEmpty()) {
            emitBleState("disconnected", "Empty address");
            return;
        }
        if (btAdapter == null || !btAdapter.isEnabled()) {
            emitBleState("disconnected", "Bluetooth OFF");
            return;
        }
        if (!hasConnectPerm()) {
            emitBleState("disconnected", "Missing BLUETOOTH_CONNECT");
            return;
        }

        stopBleScan();
        main.removeCallbacks(reconnectRunnable);
        userInitiatedDisconnect = false;
        deviceAddress = addr.trim();
        if (name != null && !name.trim().isEmpty()) {
            deviceName = name.trim();
        }
        if (!isReconnect) reconnectAttempt = 0;

        getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE).edit()
                .putString("lastAddress", deviceAddress)
                .putString("lastName", deviceName)
                .apply();

        closeGattSafely();
        emitBleState(isReconnect ? "reconnecting" : "connecting", "");

        try {
            BluetoothDevice dev = btAdapter.getRemoteDevice(deviceAddress);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                gatt = dev.connectGatt(this, false, gattCallback, BluetoothDevice.TRANSPORT_LE);
            } else {
                gatt = dev.connectGatt(this, false, gattCallback);
            }
        } catch (Throwable t) {
            recordError(this, "connectGatt", t);
            emitBleState("disconnected", t.getMessage());
        }
    }

    private void disconnectExplicit() {
        userInitiatedDisconnect = true;
        main.removeCallbacks(reconnectRunnable);
        stopNativeShow(false);
        cancelTimerOffInternal();
        closeGattSafely();
        emitBleState("disconnected", "user");
        stopServiceIfIdle();
    }

    @SuppressLint("MissingPermission")
    private void closeGattSafely() {
        main.removeCallbacks(txTimeoutRunnable);
        txQueue.clear();
        txInFlight = null;
        rxLen = 0;
        wrtChar = null;
        ntfChar = null;
        BluetoothGatt g = gatt;
        gatt = null;
        if (g != null) {
            try { g.disconnect(); } catch (Throwable ignored) {}
            try { g.close(); } catch (Throwable ignored) {}
        }
    }

    private final BluetoothGattCallback gattCallback = new BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
            main.post(() -> {
                if (g != gatt) {
                    try { g.disconnect(); } catch (Throwable ignored) {}
                    try { g.close(); } catch (Throwable ignored) {}
                    return;
                }
                if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) {
                    reconnectAttempt = 0;
                    emitLog("GATT connected -> discovering services...");
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH);
                        }
                        g.discoverServices();
                    } catch (Throwable t) {
                        recordError(KiriBleService.this, "discoverServices", t);
                    }
                } else {
                    closeGattSafely();
                    if (!userInitiatedDisconnect && (autoReconn || timerOffRunning) && reconnectAttempt < RECONNECT_DELAYS_MS.length) {
                        long delay = RECONNECT_DELAYS_MS[reconnectAttempt];
                        reconnectAttempt++;
                        emitBleState("reconnecting", "status=" + status);
                        emitLog("BLE dropped (status=" + status + ") -> retry #" + reconnectAttempt + " in " + delay + "ms");
                        main.postDelayed(reconnectRunnable, delay);
                    } else {
                        emitBleState("disconnected", "status=" + status);
                        stopServiceIfIdle();
                    }
                }
            });
        }

        @SuppressLint("MissingPermission")
        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            main.post(() -> {
                if (g != gatt || status != BluetoothGatt.GATT_SUCCESS) {
                    emitLog("Service discovery failed: " + status);
                    closeGattSafely();
                    emitBleState("disconnected", "discover_fail");
                    return;
                }
                BluetoothGattService svc = g.getService(svcUuid);
                if (svc == null) {
                    emitLog("Service UUID not found: " + svcUuid);
                    closeGattSafely();
                    emitBleState("disconnected", "no_service");
                    return;
                }
                wrtChar = svc.getCharacteristic(wrtUuid);
                ntfChar = svc.getCharacteristic(ntfUuid);
                if (wrtChar == null || ntfChar == null) {
                    emitLog("WRT/NTF characteristic missing");
                    closeGattSafely();
                    emitBleState("disconnected", "no_char");
                    return;
                }

                g.setCharacteristicNotification(ntfChar, true);
                BluetoothGattDescriptor cccd = ntfChar.getDescriptor(CCCD_UUID);
                if (cccd != null) {
                    boolean ok;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        ok = g.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == BluetoothGatt.GATT_SUCCESS;
                    } else {
                        cccd.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                        ok = g.writeDescriptor(cccd);
                    }
                    if (!ok) onGattReady();
                } else {
                    onGattReady();
                }
            });
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor descriptor, int status) {
            main.post(() -> {
                if (g == gatt) onGattReady();
            });
        }

        @Override
        public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic characteristic, int status) {
            main.post(() -> {
                if (g != gatt) return;
                main.removeCallbacks(txTimeoutRunnable);
                if (txInFlight != null && txInFlight.isOffCmd && status == BluetoothGatt.GATT_SUCCESS) {
                    offWriteAcked = true;
                }
                txInFlight = null;
                pumpTxQueue();
            });
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic ch, byte[] value) {
            if (value != null && value.length > 0) {
                byte[] copy = Arrays.copyOf(value, value.length);
                main.post(() -> onRxChunk(copy));
            }
        }

        @SuppressWarnings("deprecation")
        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic ch) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return;
            byte[] val = ch.getValue();
            if (val != null && val.length > 0) {
                byte[] copy = Arrays.copyOf(val, val.length);
                main.post(() -> onRxChunk(copy));
            }
        }
    };

    private void onGattReady() {
        emitBleState("connected", "ready");
        emitLog("GATT ready: " + deviceName + " (" + deviceAddress + ")");
        if (timerOffRunning) {
            beginTimerOffSequenceOnConnected();
        } else {
            enqueueRaw(buildPacket(0xB1, new byte[0]), "pollB1", true);
            enqueueRaw(buildPacket(0xB9, new byte[0]), "pollB9", true);
        }
    }

    // ================= TX QUEUE (CALLBACK GATED) =================

    private final Runnable txTimeoutRunnable = () -> {
        txInFlight = null;
        pumpTxQueue();
    };

    private void enqueueRaw(byte[] pkt, String tag, boolean coalesce) {
        if (pkt == null || pkt.length == 0) return;
        boolean isOff = isPowerOffPacket(pkt);
        if (coalesce && tag != null && !tag.isEmpty()) {
            txQueue.removeIf(item -> tag.equals(item.tag));
        }
        if (txQueue.size() > 24) txQueue.pollFirst();
        txQueue.addLast(new TxItem(pkt, tag == null ? "" : tag, isOff));
        pumpTxQueue();
    }

    @SuppressLint("MissingPermission")
    private void pumpTxQueue() {
        if (txInFlight != null || txQueue.isEmpty()) return;
        if (gatt == null || wrtChar == null || !"connected".equals(bleState)) return;

        TxItem item = txQueue.pollFirst();
        if (item == null) return;
        txInFlight = item;

        int writeType = resolveWriteType(wrtChar);
        boolean started = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                started = gatt.writeCharacteristic(wrtChar, item.data, writeType) == BluetoothGatt.GATT_SUCCESS;
            } else {
                wrtChar.setWriteType(writeType);
                wrtChar.setValue(item.data);
                started = gatt.writeCharacteristic(wrtChar);
            }
        } catch (Throwable t) {
            recordError(this, "writeCharacteristic", t);
        }

        if (!started) {
            txInFlight = null;
            main.postDelayed(this::pumpTxQueue, 60L);
        } else {
            main.removeCallbacks(txTimeoutRunnable);
            main.postDelayed(txTimeoutRunnable, TX_TIMEOUT_MS);
        }
    }

    private int resolveWriteType(BluetoothGattCharacteristic ch) {
        int props = ch.getProperties();
        boolean canNoResp = (props & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0;
        boolean canResp = (props & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0;
        if ("writeWithResponse".equals(txWriteMode) && canResp) {
            return BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT;
        }
        if ("writeWithoutResponse".equals(txWriteMode) && canNoResp) {
            return BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE;
        }
        return canNoResp ? BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE : BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT;
    }

    // ================= RX FRAMING & B1 VERIFICATION =================

    private void onRxChunk(byte[] chunk) {
        if (rxLen + chunk.length > rxBuf.length) rxLen = 0;
        System.arraycopy(chunk, 0, rxBuf, rxLen, chunk.length);
        rxLen += chunk.length;

        while (rxLen >= 10) {
            int start = -1;
            for (int i = 0; i < rxLen; i++) {
                if ((rxBuf[i] & 0xFF) == 0x6A) { start = i; break; }
            }
            if (start == -1) { rxLen = 0; return; }
            if (start > 0) {
                System.arraycopy(rxBuf, start, rxBuf, 0, rxLen - start);
                rxLen -= start;
            }
            if (rxLen < 10) return;
            int plLen = rxBuf[8] & 0xFF;
            int total = 10 + plLen;
            if (total > 64) {
                System.arraycopy(rxBuf, 1, rxBuf, 0, rxLen - 1);
                rxLen--;
                continue;
            }
            if (rxLen < total) return;

            byte[] pkt = Arrays.copyOf(rxBuf, total);
            System.arraycopy(rxBuf, total, rxBuf, 0, rxLen - total);
            rxLen -= total;

            processVerifiedOrForward(pkt);
        }
    }

    private void processVerifiedOrForward(byte[] pkt) {
        try {
            emit("rxPacket", new JSONObject().put("hex", toHexCompact(pkt)));
        } catch (Throwable ignored) {}

        if (verifyChecksumAndDevId(pkt)) {
            int cmd = pkt[1] & 0xFF;
            if (cmd == 0xB1 && pkt.length == 22) {
                lastPowerState = pkt[14] & 0xFF;
                lastMode = pkt[15] & 0xFF;
                lastLevel = pkt[17] & 0xFF;
                lastWatts = pkt[20] & 0xFF;

                if (timerOffRunning && offWriteAcked && lastPowerState == 0) {
                    completeTimerOffConfirmed();
                }
            }
        }
    }

    private boolean verifyChecksumAndDevId(byte[] pkt) {
        if (pkt.length < 10 || (pkt[0] & 0xFF) != 0x6A) return false;
        int plLen = pkt[8] & 0xFF;
        if (pkt.length != 10 + plLen) return false;
        for (int i = 0; i < 6; i++) {
            if (pkt[2 + i] != devId[i]) return false;
        }
        int sum = 0;
        for (int i = 9; i < 9 + plLen; i++) sum = (sum + (pkt[i] & 0xFF)) & 0xFF;
        int expectCs = (0xFF - sum) & 0xFF;
        return (pkt[9 + plLen] & 0xFF) == expectCs;
    }

    private boolean isPowerOffPacket(byte[] pkt) {
        return pkt.length >= 15
                && (pkt[0] & 0xFF) == 0x6A
                && (pkt[1] & 0xFF) == 0xB4
                && (pkt[13] & 0xFF) == 0x00;
    }

    // ================= NIGHT TIMER + SOFT STOP =================

    private void handleTimerFired() {
        stopNativeShow(false);
        acquireTimerWakeLock(35000L);
        timerToken++;
        timerOffRunning = true;
        timerStartedAt = System.currentTimeMillis();
        offWriteAcked = false;
        markTimerFiredFlag(this, true, false);
        try {
            emit("timerEvent", new JSONObject().put("type", "fired"));
        } catch (Throwable ignored) {}

        main.postDelayed(timerHardCutoffRunnable, TIMER_MAX_WINDOW_MS);

        if ("connected".equals(bleState) && gatt != null && wrtChar != null) {
            beginTimerOffSequenceOnConnected();
        } else if (!deviceAddress.isEmpty()) {
            emitLog("Timer fired while disconnected -> connecting " + deviceAddress);
            connectToDevice(deviceAddress, deviceName, false);
        } else {
            emitLog("Timer fired but no saved cooler address");
            cancelTimerOffInternal();
        }
    }

    private void beginTimerOffSequenceOnConnected() {
        final int tok = timerToken;
        long elapsed = System.currentTimeMillis() - timerStartedAt;
        boolean heavy = (lastPowerState == 1) && (lastMode == 0x13 || (lastMode == 0x15 && lastLevel >= 70) || lastWatts >= 24);

        if (softStopEnabled && heavy && elapsed < 10000L) {
            emitLog("Timer Soft Stop: 60% -> 30% -> 15% -> OFF");
            enqueueRaw(buildPacket(0xB5, new byte[]{0x15}), "timerMode", true);
            enqueueRaw(buildPacket(0xB6, new byte[]{60}), "timerLv", true);
            main.postDelayed(() -> {
                if (tok != timerToken || !timerOffRunning) return;
                enqueueRaw(buildPacket(0xB6, new byte[]{30}), "timerLv", true);
            }, 3400L);
            main.postDelayed(() -> {
                if (tok != timerToken || !timerOffRunning) return;
                enqueueRaw(buildPacket(0xB6, new byte[]{15}), "timerLv", true);
            }, 6800L);
            main.postDelayed(() -> {
                if (tok != timerToken || !timerOffRunning) return;
                sendOffAndPollConfirm(tok);
            }, 10200L);
        } else {
            sendOffAndPollConfirm(tok);
        }
    }

    private void sendOffAndPollConfirm(final int tok) {
        if (tok != timerToken || !timerOffRunning) return;
        enqueueRaw(buildPacket(0xB4, new byte[]{0x00}), "timerOff", false);
        main.postDelayed(() -> {
            if (tok != timerToken || !timerOffRunning) return;
            enqueueRaw(buildPacket(0xB1, new byte[0]), "timerPoll", true);
        }, 350L);
        main.postDelayed(() -> {
            if (tok != timerToken || !timerOffRunning) return;
            if (System.currentTimeMillis() - timerStartedAt < TIMER_MAX_WINDOW_MS) {
                sendOffAndPollConfirm(tok);
            }
        }, 2200L);
    }

    private final Runnable timerHardCutoffRunnable = () -> {
        if (!timerOffRunning) return;
        emitLog("Timer window reached -> forcing B4 00 cutoff");
        enqueueRaw(buildPacket(0xB4, new byte[]{0x00}), "timerOffForce", false);
        main.postDelayed(this::cancelTimerOffInternal, 1200L);
    };

    private void completeTimerOffConfirmed() {
        emitLog("B1 confirmed power=OFF -> sleep timer complete!");
        markTimerFiredFlag(this, false, true);
        cancelTimerOffInternal();
        try {
            emit("timerEvent", new JSONObject().put("type", "confirmed"));
        } catch (Throwable ignored) {}
        stopServiceIfIdle();
    }

    private void cancelTimerOffInternal() {
        timerToken++;
        timerOffRunning = false;
        offWriteAcked = false;
        main.removeCallbacks(timerHardCutoffRunnable);
        releaseWakeLock(timerLock);
        timerLock = null;
    }

    // ================= NATIVE HYBRID LED SHOW =================

    private void startNativeShow(String payloadJson) {
        stopNativeShow(false);
        if (payloadJson == null || payloadJson.isEmpty()) return;
        if (!"connected".equals(bleState)) return;
        try {
            JSONObject obj = new JSONObject(payloadJson);
            JSONArray steps = obj.optJSONArray("steps");
            if (steps == null || steps.length() == 0) return;

            showToken++;
            showRunning = true;
            showId = obj.optString("id", "");
            showSteps = steps;
            showHandoff = obj.optJSONObject("handoff");
            showStepIdx = Math.max(0, obj.optInt("stepIdx", 0)) % steps.length();
            showStepStartAt = 0L;
            showSpeed = Math.max(0.5, Math.min(1.5, obj.optDouble("speed", 1.0)));
            showMasterB0 = clamp(obj.optInt("masterB0", 100), 0, 100);
            showNoStrobe = obj.optBoolean("noStrobe", false);

            if (showMasterB0 <= 0) {
                stopNativeShow(false);
                return;
            }

            acquireShowWakeLock();
            emitShowState();
            runShowTick(showToken);
        } catch (Throwable t) {
            recordError(this, "startNativeShow", t);
            stopNativeShow(false);
        }
    }

    private void runShowTick(final int tok) {
        if (!showRunning || tok != showToken || showSteps == null || showSteps.length() == 0) return;
        if (!"connected".equals(bleState) || showMasterB0 <= 0) {
            stopNativeShow(false);
            return;
        }

        JSONObject step = showSteps.optJSONObject(showStepIdx);
        if (step == null) {
            showStepIdx = (showStepIdx + 1) % showSteps.length();
            main.postDelayed(() -> runShowTick(tok), SHOW_MIN_TICK_MS);
            return;
        }

        long rawDur = Math.max(200L, step.optLong("dur", 1500L));
        long scaledDur = Math.max(SHOW_MIN_TICK_MS, Math.round(rawDur / showSpeed));
        String kind = step.optString("kind", "set");
        int led = clamp(step.optInt("led", 6), 0, 7);
        int b2 = clamp(step.optInt("b2", 74), 0, 100);

        if ("fade".equals(kind)) {
            long now = System.currentTimeMillis();
            if (showStepStartAt == 0L) showStepStartAt = now;
            long elapsed = now - showStepStartAt;
            double p = Math.max(0.0, Math.min(1.0, (double) elapsed / (double) scaledDur));
            int[] fromRgb = parseRgb(step.optJSONArray("from"), new int[]{255, 255, 255});
            int[] toRgb = parseRgb(step.optJSONArray("to"), fromRgb);
            int[] rgb = new int[]{
                    clamp((int) Math.round(fromRgb[0] + (toRgb[0] - fromRgb[0]) * p), 0, 255),
                    clamp((int) Math.round(fromRgb[1] + (toRgb[1] - fromRgb[1]) * p), 0, 255),
                    clamp((int) Math.round(fromRgb[2] + (toRgb[2] - fromRgb[2]) * p), 0, 255)
            };
            int b0 = clamp((int) Math.round(step.optDouble("b0", 100.0) * showMasterB0 / 100.0), 0, 100);
            enqueueRaw(buildPacket(0xB7, buildLedPayload(b0, led, b2, rgb, colorOrd)), "show", true);

            if (elapsed >= scaledDur) {
                showStepIdx = (showStepIdx + 1) % showSteps.length();
                showStepStartAt = 0L;
                main.postDelayed(() -> runShowTick(tok), SHOW_MIN_TICK_MS);
            } else {
                long nextMs = Math.max(SHOW_MIN_TICK_MS, Math.min(240L, scaledDur - elapsed));
                main.postDelayed(() -> runShowTick(tok), nextMs);
            }
            return;
        }

        double rawB0 = ("strobe".equals(kind) && showNoStrobe && step.has("softB0") && !step.isNull("softB0"))
                ? step.optDouble("softB0", 100.0)
                : step.optDouble("b0", 100.0);
        int b0 = clamp((int) Math.round(rawB0 * showMasterB0 / 100.0), 0, 100);
        int[] rgb = parseRgb(step.optJSONArray("rgb"), new int[]{255, 255, 255});
        enqueueRaw(buildPacket(0xB7, buildLedPayload(b0, led, b2, rgb, colorOrd)), "show", true);

        showStepIdx = (showStepIdx + 1) % showSteps.length();
        showStepStartAt = 0L;
        emitShowState();
        main.postDelayed(() -> runShowTick(tok), scaledDur);
    }

    private void stopNativeShow(boolean sendHandoff) {
        showToken++;
        boolean wasRunning = showRunning;
        showRunning = false;
        showStepStartAt = 0L;
        releaseWakeLock(showLock);
        showLock = null;

        if (sendHandoff && showHandoff != null && "connected".equals(bleState) && showMasterB0 > 0) {
            int led = clamp(showHandoff.optInt("led", 1), 0, 7);
            int b2 = clamp(showHandoff.optInt("b2", 74), 0, 100);
            int[] rgb = parseRgb(showHandoff.optJSONArray("rgb"), new int[]{255, 255, 255});
            enqueueRaw(buildPacket(0xB7, buildLedPayload(showMasterB0, led, b2, rgb, colorOrd)), "showHandoff", true);
        }
        if (wasRunning) emitShowState();
    }

    private void emitShowState() {
        try {
            JSONObject o = new JSONObject();
            o.put("running", showRunning);
            o.put("id", showId);
            o.put("stepIdx", showStepIdx);
            emit("showState", o);
        } catch (Throwable ignored) {}
    }

    // ================= PROTOCOL HELPERS =================

    private byte[] buildPacket(int cmd, byte[] extra) {
        int ts = (int) (System.currentTimeMillis() & 0xFFFF);
        int s = (txSeq++) & 0xFF;
        byte[] pl = new byte[4 + extra.length];
        pl[0] = 0x01;
        pl[1] = (byte) s;
        pl[2] = (byte) ((ts >> 8) & 0xFF);
        pl[3] = (byte) (ts & 0xFF);
        System.arraycopy(extra, 0, pl, 4, extra.length);
        int sum = 0;
        for (byte b : pl) sum = (sum + (b & 0xFF)) & 0xFF;
        int cs = (0xFF - sum) & 0xFF;

        byte[] pkt = new byte[10 + pl.length];
        pkt[0] = 0x6A;
        pkt[1] = (byte) (cmd & 0xFF);
        System.arraycopy(devId, 0, pkt, 2, 6);
        pkt[8] = (byte) pl.length;
        System.arraycopy(pl, 0, pkt, 9, pl.length);
        pkt[9 + pl.length] = (byte) cs;
        return pkt;
    }

    private static byte[] buildLedPayload(int b0, int led, int b2, int[] rgb, String ord) {
        if (led == 3 || led == 5 || led == 6) {
            int[] c = reorderRgb(rgb, ord);
            return new byte[]{(byte) b0, (byte) led, (byte) b2, (byte) c[0], (byte) c[1], (byte) c[2]};
        }
        if (led == 1) return new byte[]{(byte) b0, 1, (byte) b2, 0x5C, 0x00, 0x00};
        if (led == 0 || led == 7) return new byte[]{(byte) b0, (byte) led, (byte) b2, 0x00, 0x00, 0x00};
        return new byte[]{(byte) b0, (byte) led, (byte) b2};
    }

    private static int[] reorderRgb(int[] rgb, String ord) {
        int r = clamp(rgb[0], 0, 255), g = clamp(rgb[1], 0, 255), b = clamp(rgb[2], 0, 255);
        if ("GRB".equals(ord)) return new int[]{g, r, b};
        if ("BGR".equals(ord)) return new int[]{b, g, r};
        if ("RBG".equals(ord)) return new int[]{r, b, g};
        if ("GBR".equals(ord)) return new int[]{g, b, r};
        if ("BRG".equals(ord)) return new int[]{b, r, g};
        return new int[]{r, g, b};
    }

    private static int[] parseRgb(@Nullable JSONArray arr, int[] def) {
        if (arr == null || arr.length() < 3) return def;
        return new int[]{clamp(arr.optInt(0, def[0]), 0, 255), clamp(arr.optInt(1, def[1]), 0, 255), clamp(arr.optInt(2, def[2]), 0, 255)};
    }

    public static byte[] parseHex(String s) {
        if (s == null) return new byte[0];
        String clean = s.replaceAll("[^0-9A-Fa-f]", "");
        if (clean.length() < 2 || (clean.length() & 1) != 0) return new byte[0];
        byte[] out = new byte[clean.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    private static String toHexCompact(byte[] data) {
        StringBuilder sb = new StringBuilder(data.length * 2);
        for (byte b : data) sb.append(String.format(Locale.US, "%02x", b & 0xFF));
        return sb.toString();
    }

    private static int clamp(int v, int lo, int hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    // ================= WAKELOCKS =================

    private void acquireTimerWakeLock(long timeoutMs) {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        releaseWakeLock(timerLock);
        timerLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kiri:TimerOff");
        timerLock.setReferenceCounted(false);
        timerLock.acquire(timeoutMs);
    }

    private void acquireShowWakeLock() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        releaseWakeLock(showLock);
        showLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kiri:LedShow");
        showLock.setReferenceCounted(false);
        showLock.acquire(4 * 60 * 60 * 1000L);
    }

    private void releaseWakeLock(@Nullable PowerManager.WakeLock wl) {
        if (wl != null && wl.isHeld()) {
            try { wl.release(); } catch (Throwable ignored) {}
        }
    }

    private void releaseAllWakeLocks() {
        releaseWakeLock(wakeLock); wakeLock = null;
        releaseWakeLock(timerLock); timerLock = null;
        releaseWakeLock(showLock); showLock = null;
    }
}
