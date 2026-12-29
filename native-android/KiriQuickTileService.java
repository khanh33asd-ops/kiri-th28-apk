package com.khanh33asd.kirith28ble;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

import androidx.annotation.RequiresApi;
import androidx.core.content.ContextCompat;

@RequiresApi(api = Build.VERSION_CODES.N)
public class KiriQuickTileService extends TileService {

    public static void requestRefresh(Context ctx) {
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return;
        try {
            TileService.requestListeningState(
                    ctx,
                    new ComponentName(ctx, KiriQuickTileService.class)
            );
        } catch (Throwable ignored) {}
    }

    @Override
    public void onStartListening() {
        super.onStartListening();
        refreshUi();
    }

    @Override
    public void onClick() {
        super.onClick();
        Intent i = new Intent(this, KiriBleService.class)
                .setAction(KiriBleService.ACTION_TOGGLE_POWER);
        try {
            ContextCompat.startForegroundService(this, i);
        } catch (Throwable ignored) {
            try { startService(i); } catch (Throwable ignored2) {}
        }
        refreshUi();
    }

    private void refreshUi() {
        Tile tile = getQsTile();
        if (tile == null) return;
        KiriBleService svc = KiriBleService.getInstance();
        tile.setLabel("Kiri TH28");
        if (svc == null) {
            tile.setState(Tile.STATE_INACTIVE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                tile.setSubtitle("Chạm để bật");
            }
        } else {
            tile.setState(svc.isConnected() && svc.isPowerOn()
                    ? Tile.STATE_ACTIVE
                    : Tile.STATE_INACTIVE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                tile.setSubtitle(svc.getTileSubtitle());
            }
        }
        tile.updateTile();
    }
}
// Kiri TH28 Pro Max
