package com.khanh33asd.kirith28ble;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    public interface PermissionCallback {
        void onResult(boolean granted, List<String> missing);
    }

    private static final int REQ_RUNTIME_PERMS = 1001;
    private static volatile boolean crashHandlerInstalled = false;
    private PermissionCallback pendingPermCallback;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        installCrashHandler();
        registerPlugin(KiriNativePlugin.class);
        super.onCreate(savedInstanceState);
        setupBackNavigation();
    }

    private void setupBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                    return;
                }
                final String js = "(function(){"
                        + "try{"
                        + "if(window.KiriApp&&typeof window.KiriApp.handleBackPress==='function'){"
                        + "return !!window.KiriApp.handleBackPress();"
                        + "}"
                        + "var s=document.querySelector('.sheet-backdrop.open');"
                        + "if(s){s.classList.remove('open');return true;}"
                        + "var home=document.getElementById('viewHome');"
                        + "if(home&&!home.classList.contains('active')){"
                        + "if(window.KiriApp&&typeof window.KiriApp.setView==='function'){window.KiriApp.setView('home',true);}"
                        + "return true;"
                        + "}"
                        + "}catch(e){}"
                        + "return false;"
                        + "})()";
                getBridge().getWebView().evaluateJavascript(js, value -> {
                    if (!"true".equals(value)) {
                        runOnUiThread(() -> {
                            setEnabled(false);
                            getOnBackPressedDispatcher().onBackPressed();
                            setEnabled(true);
                        });
                    }
                });
            }
        });
    }

    private void installCrashHandler() {
        if (crashHandlerInstalled) return;
        crashHandlerInstalled = true;
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            try {
                KiriBleService.recordError(getApplicationContext(), "Uncaught:" + thread.getName(), throwable);
            } catch (Throwable ignored) {}
            if (prev != null) {
                prev.uncaughtException(thread, throwable);
            }
        });
    }

    public List<String> getMissingBleAndNotifPermissions() {
        List<String> needed = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_SCAN)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.BLUETOOTH_SCAN);
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.BLUETOOTH_CONNECT);
            }
        } else {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.ACCESS_FINE_LOCATION);
            }
        }
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, "android.permission.POST_NOTIFICATIONS")
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.POST_NOTIFICATIONS");
            }
        }
        return needed;
    }

    public void requestMissingRuntimePermissions(PermissionCallback callback) {
        List<String> needed = getMissingBleAndNotifPermissions();
        if (needed.isEmpty()) {
            if (callback != null) callback.onResult(true, needed);
            return;
        }
        if (pendingPermCallback != null) {
            PermissionCallback old = pendingPermCallback;
            pendingPermCallback = null;
            old.onResult(KiriBleService.hasScanPermission(this) && KiriBleService.hasConnectPermission(this), needed);
        }
        pendingPermCallback = callback;
        ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_RUNTIME_PERMS);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_RUNTIME_PERMS) {
            PermissionCallback cb = pendingPermCallback;
            pendingPermCallback = null;
            if (cb != null) {
                List<String> stillMissing = getMissingBleAndNotifPermissions();
                boolean bleOk = KiriBleService.hasScanPermission(this) && KiriBleService.hasConnectPermission(this);
                cb.onResult(bleOk, stillMissing);
            }
        }
    }
}
