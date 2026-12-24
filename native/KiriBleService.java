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

public class KiriBleService extends Service {
    public interface EventListener {
        void onBleEvent(String eventName, JSONObject data);
    }

    public static final String PREF_CFG = "kiri_th28_cfg";
    public static final String ACTION_SYNC_CONFIG = "com.khanh33asd.kirith28ble.SYNC_CONFIG";
    public static final String ACTION_START_SCAN = "com.khanh33asd.kirith28ble.START_SCAN";
    public static final String ACTION_STOP_SCAN = "com.khanh33asd.kirith28ble.STOP_SCAN";
    public static final String ACTION_CONNECT = "com.khanh33asd.kirith28ble.CONNECT";
    public static final String ACTION_DISCONNECT = "com.khanh33asd.kirith28ble.DISCONNECT";
    public static final String ACTION_SEND_PACKET = "com.khanh33asd.kirith28ble.SEND_PACKET";
    public static final String ACTION_SHOW_START = "com.khanh33asd.kirith28ble.SHOW_START";
    public static final String ACTION_SHOW_STOP = "com.khanh33asd.kirith28ble.SHOW_STOP";
    public static final String ACTION_TIMER_ALARM = "com.khanh33asd.kirith28ble.TIMER_ALARM";

    public static final String EXTRA_ADDRESS = "address";
    public static final String EXTRA_NAME = "name";
    public static final String EXTRA_PACKET = "packet";
    public static final String EXTRA_TAG = "tag";
    public static final String EXTRA_COALESCE = "coalesce";
    public static final String EXTRA_SHOW_PAYLOAD = "show_payload";
    public static final String EXTRA_SEND_HANDOFF = "send_handoff";

    private static final String CHANNEL_ID = "kiri_ble_service_channel";
    private static final int NOTIF_ID = 2801;
    private static final int MAX_RECONNECT_ATTEMPTS = 6;
    private static final long SCAN_TIMEOUT_MS = 15000L;
    private static final long CONNECT_TIMEOUT_MS = 12000L;
    private static final long TX_TIMEOUT_MS = 700L;
    private static final UUID CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private static volatile KiriBleService instance;
    private static volatile EventListener eventListener;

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
    private String cfgTxWriteMode = "writeWithoutResponse";
    private boolean cfgAutoReconn = true;
    private boolean cfgSoftStop = true;

    // State
    private String bleState = "disconnected";
    private String currentAddr = "";
    private String currentName = "";
    private boolean scanning = false;
    private boolean userDisconnect = false;
    private boolean servicesDiscovered = false;
    private boolean notifyReady = false;
    private int reconnectAttempt = 0;
    private int txSeq = 1;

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
    private boolean showRunning = false;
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
            closeGattInternal();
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
            enqueueTx(pkt, "led_show", true);
            emitShowState();
            showStepIdx++;
            mainHandler.postDelayed(this, Math.max(80L, delay));
        }
    };

    public static KiriBleService getInstance() {
        return instance;
    }

    public static void setEventListener(EventListener listener) {
        eventListener = listener;
    }

    public static void markTimerFiredFlag(Context ctx, boolean fired, boolean confirmed) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
        sp.edit().putBoolean("timer_fired", fired).putBoolean("timer_confirmed", confirmed).apply();
    }

    public static void recordError(Context ctx, String tag, Throwable t) {
        try {
            String ts = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date());
            StringWriter sw = new StringWriter();
            if (t != null) t.printStackTrace(new PrintWriter(sw));
            String entry = "[" + ts + "] " + tag + ": " + (t != null ? t.getMessage() : "") + "\n" + sw.toString() + "\n";
            SharedPreferences sp = ctx.getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
            String prev = sp.getString("crash_log", "");
            String combined = prev + entry;
            if (combined.length() > 16000) {
                combined = combined.substring(combined.length() - 16000);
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

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        BluetoothManager bm = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
        if (bm != null) btAdapter = bm.getAdapter();
        loadConfig();
        createNotificationChannel();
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
                if (ACTION_SYNC_CONFIG.equals(action)) {
                    loadConfig();
                } else if (ACTION_START_SCAN.equals(action)) {
                    loadConfig();
                    startScanInternal();
                } else if (ACTION_STOP_SCAN.equals(action)) {
                    stopScanInternal("");
                } else if (ACTION_CONNECT.equals(action)) {
                    loadConfig();
                    String addr = intent.getStringExtra(EXTRA_ADDRESS);
                    String name = intent.getStringExtra(EXTRA_NAME);
                    connectInternal(addr, name, false);
                } else if (ACTION_DISCONNECT.equals(action)) {
                    disconnectInternal();
                } else if (ACTION_SEND_PACKET.equals(action)) {
                    byte[] pkt = intent.getByteArrayExtra(EXTRA_PACKET);
                    String tag = intent.getStringExtra(EXTRA_TAG);
                    boolean coalesce = intent.getBooleanExtra(EXTRA_COALESCE, true);
                    if (pkt != null && pkt.length > 0) enqueueTx(pkt, tag, coalesce);
                } else if (ACTION_SHOW_START.equals(action)) {
                    startShowInternal(intent.getStringExtra(EXTRA_SHOW_PAYLOAD));
                } else if (ACTION_SHOW_STOP.equals(action)) {
                    stopShowInternal(intent.getBooleanExtra(EXTRA_SEND_HANDOFF, false));
                } else if (ACTION_TIMER_ALARM.equals(action)) {
                    handleTimerAlarm();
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
        mainHandler.removeCallbacksAndMessages(null);
        closeGattInternal();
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
            o.put("showStepIdx", showStepIdx);
        } catch (Throwable ignored) {}
        return o;
    }

    private void loadConfig() {
        SharedPreferences sp = getSharedPreferences(PREF_CFG, Context.MODE_PRIVATE);
        cfgSvc = normalizeUuid(sp.getString("svc", cfgSvc));
        cfgWrt = normalizeUuid(sp.getString("wrt", cfgWrt));
        cfgNtf = normalizeUuid(sp.getString("ntf", cfgNtf));
        cfgDevId = sp.getString("devId", cfgDevId);
        cfgTxWriteMode = sp.getString("txWriteMode", cfgTxWriteMode);
        cfgAutoReconn = sp.getBoolean("autoReconn", true);
        cfgSoftStop = sp.getBoolean("softStop", true);
    }

    private boolean hasScanPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_SCAN)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasConnectPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    // ================= NOTIFICATION =================

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "Kiri TH28 BLE", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Duy trì kết nối BLE với sò lạnh Kiri TH28");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private String buildNotifText() {
        if ("connected".equals(bleState)) {
            return "Đã kết nối: " + (currentName.isEmpty() ? currentAddr : currentName);
        } else if ("connecting".equals(bleState) || "reconnecting".equals(bleState)) {
            return "Đang kết nối: " + (currentName.isEmpty() ? currentAddr : currentName);
        } else if (scanning) {
            return "Đang quét sò lạnh BLE...";
        }
        return "Kiri TH28 BLE sẵn sàng";
    }

    private Notification buildNotification(String text) {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, piFlags);
        int icon = getApplicationInfo().icon != 0
                ? getApplicationInfo().icon
                : android.R.drawable.stat_sys_data_bluetooth;

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Kiri TH28 Pro Max")
                .setContentText(text)
                .setSmallIcon(icon)
                .setOngoing(true)
                .setSilent(true)
                .setContentIntent(pi)
                .build();
    }

    private void startForegroundSafe(String text) {
        Notification n = buildNotification(text);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            } else {
                startForeground(NOTIF_ID, n);
            }
        } catch (Throwable t) {
            try {
                startForeground(NOTIF_ID, n);
            } catch (Throwable ignored) {}
        }
    }

    private void updateNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(NOTIF_ID, buildNotification(buildNotifText()));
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
        if (!hasScanPermission()) {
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
                if (hasScanPermission()) leScanner.stopScan(scanCallback);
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
            if (name.isEmpty() && hasConnectPermission()) {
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
        if (!hasConnectPermission()) {
            emitLog("Missing BLUETOOTH_CONNECT permission");
            emitBleState("disconnected", "no_perm");
            return;
        }

        stopScanInternal("");
        mainHandler.removeCallbacks(reconnectRunnable);
        mainHandler.removeCallbacks(connectTimeoutRunnable);
        closeGattInternal();

        userDisconnect = false;
        currentAddr = addr.trim();
        if (name != null && !name.trim().isEmpty()) currentName = name.trim();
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
        stopShowInternal(false);
        closeGattInternal();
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
    private void closeGattInternal() {
        mainHandler.removeCallbacks(discoverFallbackRunnable);
        mainHandler.removeCallbacks(notifyFallbackRunnable);
        mainHandler.removeCallbacks(txWatchdogRunnable);
        servicesDiscovered = false;
        notifyReady = false;
        wrtChar = null;
        ntfChar = null;
        txQueue.clear();
        txBusy = false;
        rxBuf.reset();

        BluetoothGatt g = gatt;
        gatt = null;
        if (g != null) {
            try {
                if (hasConnectPermission()) g.disconnect();
            } catch (Throwable ignored) {}
            try {
                g.close();
            } catch (Throwable ignored) {}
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
            emitBleState("disconnected", reason);
        }
    }

    @SuppressLint("MissingPermission")
    private void discoverServicesSafe() {
        if (gatt == null || servicesDiscovered) return;
        servicesDiscovered = true;
        try {
            if (hasConnectPermission()) gatt.discoverServices();
        } catch (Throwable t) {
            recordError(this, "discoverServices", t);
        }
    }

    private void markConnectedReady() {
        mainHandler.removeCallbacks(connectTimeoutRunnable);
        mainHandler.removeCallbacks(notifyFallbackRunnable);
        notifyReady = true;
        reconnectAttempt = 0;
        emitBleState("connected", "");
        pumpTxQueue();
    }

    private final BluetoothGattCallback gattCallback = new BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
            mainHandler.post(() -> {
                if (g != gatt) {
                    try { g.close(); } catch (Throwable ignored) {}
                    return;
                }
                if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) {
                    emitLog("GATT connected, discovering services...");
                    servicesDiscovered = false;
                    notifyReady = false;
                    boolean mtuReq = false;
                    try {
                        if (hasConnectPermission()) mtuReq = g.requestMtu(185);
                    } catch (Throwable ignored) {}
                    mainHandler.removeCallbacks(discoverFallbackRunnable);
                    mainHandler.postDelayed(discoverFallbackRunnable, mtuReq ? 800L : 250L);
                } else {
                    emitLog("GATT disconnected (status=" + status + ", state=" + newState + ")");
                    closeGattInternal();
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
                    closeGattInternal();
                    handleDisconnectTransition("discover_fail");
                    return;
                }

                BluetoothGattCharacteristic foundWrt = null;
                BluetoothGattCharacteristic foundNtf = null;

                // 1) Exact service match
                for (BluetoothGattService svc : g.getServices()) {
                    if (normalizeUuid(svc.getUuid().toString()).equals(cfgSvc)) {
                        for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                            String u = normalizeUuid(ch.getUuid().toString());
                            if (u.equals(cfgWrt)) foundWrt = ch;
                            if (u.equals(cfgNtf)) foundNtf = ch;
                        }
                    }
                }
                // 2) UUID match across all services
                if (foundWrt == null || foundNtf == null) {
                    for (BluetoothGattService svc : g.getServices()) {
                        for (BluetoothGattCharacteristic ch : svc.getCharacteristics()) {
                            String u = normalizeUuid(ch.getUuid().toString());
                            if (foundWrt == null && u.equals(cfgWrt)) foundWrt = ch;
                            if (foundNtf == null && u.equals(cfgNtf)) foundNtf = ch;
                        }
                    }
                }
                // 3) Property fallback on non-standard services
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
                    closeGattInternal();
                    handleDisconnectTransition("no_wrt_char");
                    return;
                }

                if (ntfChar != null) {
                    try {
                        g.setCharacteristicNotification(ntfChar, true);
                        BluetoothGattDescriptor cccd = ntfChar.getDescriptor(CCCD_UUID);
                        if (cccd != null) {
                            boolean isNotify = (ntfChar.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0;
                            cccd.setValue(isNotify
                                    ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                                    : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE);
                            boolean wrote = g.writeDescriptor(cccd);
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
                mainHandler.postDelayed(KiriBleService.this::pumpTxQueue, 20L);
            });
        }

        @SuppressWarnings("deprecation")
        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic characteristic) {
            byte[] val = characteristic != null ? characteristic.getValue() : null;
            if (val != null && val.length > 0) {
                byte[] copy = val.clone();
                mainHandler.post(() -> feedRxChunk(copy));
            }
        }
    };

    // ================= TX / RX =================

    private void enqueueTx(byte[] data, String tag, boolean coalesce) {
        if (data == null || data.length == 0 || gatt == null || wrtChar == null) return;
        if (coalesce && tag != null && !tag.isEmpty()) {
            Iterator<TxItem> it = txQueue.iterator();
            while (it.hasNext()) {
                if (tag.equals(it.next().tag)) it.remove();
            }
        }
        txQueue.addLast(new TxItem(data, tag));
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

            wrtChar.setWriteType(writeType);
            wrtChar.setValue(item.data);
            boolean ok = gatt.writeCharacteristic(wrtChar);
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
            try {
                emitEvent("rxPacket", new JSONObject().put("hex", bytesToHex(pkt)));
            } catch (Throwable ignored) {}
        }

        rxBuf.reset();
        if (pos < buf.length) {
            rxBuf.write(buf, pos, buf.length - pos);
        }
    }

    // ================= LED SHOW =================

    private void startShowInternal(String payloadJson) {
        stopShowInternal(false);
        if (payloadJson == null || payloadJson.isEmpty()) return;
        try {
            JSONObject obj = new JSONObject(payloadJson);
            showLoop = obj.optBoolean("loop", true);
            showStepIdx = Math.max(0, obj.optInt("stepIdx", obj.optInt("startIdx", 0)));
            String handoffHex = obj.optString("handoffHex", "");
            showHandoffPacket = handoffHex.isEmpty() ? null : parseHex(handoffHex);

            JSONArray steps = obj.optJSONArray("steps");
            if (steps == null || steps.length() == 0) return;

            showPackets.clear();
            showDelays.clear();
            for (int i = 0; i < steps.length(); i++) {
                JSONObject st = steps.optJSONObject(i);
                if (st == null) continue;
                byte[] pkt = parseHex(st.optString("hex", ""));
                if (pkt.length == 0) continue;
                long ms = st.optLong("ms", st.optLong("delayMs", st.optLong("durationMs", 600L)));
                showPackets.add(pkt);
                showDelays.add(Math.max(80L, ms));
            }
            if (!showPackets.isEmpty()) {
                showRunning = true;
                mainHandler.post(showTickRunnable);
            }
        } catch (Throwable t) {
            recordError(this, "startShow", t);
        }
    }

    private void stopShowInternal(boolean sendHandoff) {
        mainHandler.removeCallbacks(showTickRunnable);
        boolean wasRunning = showRunning;
        showRunning = false;
        if (sendHandoff && showHandoffPacket != null && showHandoffPacket.length > 0) {
            enqueueTx(showHandoffPacket, "led_handoff", true);
        }
        if (wasRunning) emitShowState();
    }

    // ================= SLEEP TIMER =================

    private byte[] buildCoolerPacket(int cmd, byte[] extra) {
        byte[] devId = parseHex(cfgDevId);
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

    private void handleTimerAlarm() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        try {
            if (pm != null) {
                wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kiri:timerAlarm");
                wl.acquire(10000L);
            }
            markTimerFiredFlag(this, true, false);
            try {
                emitEvent("timerEvent", new JSONObject().put("type", "fired"));
            } catch (Throwable ignored) {}

            stopShowInternal(false);
            if ("connected".equals(bleState) && wrtChar != null) {
                if (cfgSoftStop) {
                    enqueueTx(buildCoolerPacket(0xB6, new byte[]{30}), "timer_soft", true);
                    mainHandler.postDelayed(() -> {
                        enqueueTx(buildCoolerPacket(0xB4, new byte[]{0x00}), "timer_off", true);
                        markTimerFiredFlag(this, true, true);
                        try {
                            emitEvent("timerEvent", new JSONObject().put("type", "confirmed"));
                        } catch (Throwable ignored) {}
                    }, 600L);
                } else {
                    enqueueTx(buildCoolerPacket(0xB4, new byte[]{0x00}), "timer_off", true);
                    markTimerFiredFlag(this, true, true);
                    try {
                        emitEvent("timerEvent", new JSONObject().put("type", "confirmed"));
                    } catch (Throwable ignored) {}
                }
            }
        } catch (Throwable t) {
            recordError(this, "handleTimerAlarm", t);
        } finally {
            if (wl != null && wl.isHeld()) {
                try { wl.release(); } catch (Throwable ignored) {}
            }
        }
    }
}
