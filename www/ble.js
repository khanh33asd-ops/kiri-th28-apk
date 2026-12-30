/* =====================================================================
   KIRI TH28 PRO MAX — ble.js (v2.2.0)
   Single-Owner Native BLE Bridge, Scan Sheet, RX Parser, Anti-Sleep & BG Permissions
   (Uses trKey() exclusively — never shadows core.js tr())
   ===================================================================== */

(function () {
  'use strict';

  const P = window.KiriProtocol;
  const App = window.KiriApp;
  const { cfg, state, $, tr, trKey, showToast, addLog } = App;

  const scanDevices = new Map();
  let rxRemainder = new Uint8Array(0);
  let pollInterval = null;
  let pollSoonTimer = null;
  let bridgeReady = false;

  function getNative() {
    return window.Capacitor?.Plugins?.KiriNative || null;
  }

  async function syncConfigToNative() {
    const native = getNative();
    if (!native || typeof native.syncConfig !== 'function') return;
    try {
      const afkLevel = Number(state.afkLevel || 0);
      await native.syncConfig({
        svc: cfg.svc,
        wrt: cfg.wrt,
        ntf: cfg.ntf,
        devId: state.activeDevId || cfg.devId,
        txWriteMode: cfg.txWriteMode,
        ord: cfg.ord,
        autoReconn: cfg.autoReconn,
        softStop: cfg.softStop,
        tempEncoding: cfg.tempEncoding,
        tempCal: Number(cfg.tempCal) || 0,
        alertEnabled: cfg.alertEnabled,
        overheatC: Number(cfg.overheatC) || 38,
        overheatCut: cfg.overheatCut,
        freezeC: Number(cfg.freezeC) || -5,
        lowVolt: Number(cfg.lowVolt) || 4.5,
        looseCableAlert: cfg.looseCableAlert,
        antiSleepEnabled: cfg.antiSleepEnabled !== false,
        afkLevel,
        afkActive: afkLevel > 0
      });
    } catch (err) {
      addLog('syncConfig err: ' + (err?.message || err));
    }
  }

  async function ensurePermissions() {
    const native = getNative();
    if (!native || typeof native.requestPermissionsNow !== 'function') return true;
    try {
      const res = await native.requestPermissionsNow();
      if (!res?.granted) {
        showToast(tr('Cần cấp quyền Bluetooth (Thiết bị lân cận) để kết nối sò', 'Bluetooth permission required'), 3200);
        return false;
      }
      return true;
    } catch (err) {
      addLog('perm err: ' + (err?.message || err));
      return false;
    }
  }

  // ================= POLLING & TX =================

  function startForegroundPolling() {
    stopForegroundPolling();
    pollInterval = setInterval(() => {
      if (state.bleState !== 'connected' || document.hidden) return;
      sendPacket(0xB1, null, { tag: 'poll_b1', coalesce: true });
    }, 1500);
  }

  function stopForegroundPolling() {
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
    if (pollSoonTimer) {
      clearTimeout(pollSoonTimer);
      pollSoonTimer = null;
    }
  }

  function pollSoon(kind) {
    if (state.bleState !== 'connected') return;
    clearTimeout(pollSoonTimer);
    pollSoonTimer = setTimeout(() => {
      if (state.bleState !== 'connected') return;
      if (kind === 'both' || kind === 'b1' || !kind) {
        sendPacket(0xB1, null, { tag: 'poll_b1', coalesce: true });
      }
      if (kind === 'both' || kind === 'b9') {
        sendPacket(0xB9, null, { tag: 'poll_b9', coalesce: true });
      }
    }, 140);
  }

  async function sendPacket(cmd, extra, opts) {
    const o = opts || {};
    const pkt = P.buildPacket(cmd, extra, { devId: state.activeDevId || cfg.devId });
    const hex = P.bytesToHex(pkt);
    state.stats.tx++;
    state.stats.lastTxAt = Date.now();

    if (state.demo) {
      if (cmd === 0xB4 && Array.isArray(extra)) state.pwr = extra[0] === 1;
      if (cmd === 0xB5 && Array.isArray(extra)) state.mode = extra[0];
      if (cmd === 0xB6 && Array.isArray(extra)) { state.mode = 0x15; state.level = extra[0]; }
      App.renderDashboard();
      return true;
    }

    const native = getNative();
    if (!native || state.bleState !== 'connected') return false;
    try {
      await native.sendPacket({
        hex,
        tag: o.tag || `cmd_${cmd.toString(16)}`,
        coalesce: o.coalesce !== false,
        priority: Boolean(o.priority)
      });
      return true;
    } catch (err) {
      state.stats.err++;
      addLog('TX err: ' + (err?.message || err));
      return false;
    }
  }

  async function sendCustomHex(rawHex, opts) {
    const bytes = P.parseHexBytes(rawHex);
    if (!bytes.length) {
      showToast(tr('Chuỗi HEX không hợp lệ', 'Invalid HEX packet'));
      return false;
    }
    const o = opts || {};
    const native = getNative();
    if (!native || state.bleState !== 'connected') {
      showToast(tr('BLE chưa kết nối', 'BLE not connected'));
      return false;
    }
    try {
      state.stats.tx++;
      await native.sendPacket({
        hex: P.bytesToHex(bytes),
        tag: o.tag || 'custom_hex',
        coalesce: o.coalesce !== undefined ? Boolean(o.coalesce) : false,
        priority: Boolean(o.priority)
      });
      addLog('TX custom: ' + P.bytesToHex(bytes, ' ').toUpperCase());
      if (!o.silent) showToast(tr('Đã gửi gói HEX', 'Custom HEX sent'));
      return true;
    } catch (err) {
      state.stats.err++;
      showToast(tr('Gửi HEX lỗi: ', 'HEX send failed: ') + (err?.message || err));
      return false;
    }
  }

  // ================= ANTI-SLEEP NATIVE BRIDGE =================

  async function setAntiSleepEnabled(enabled) {
    const native = getNative();
    if (!native || typeof native.setAntiSleepEnabled !== 'function') return;
    try {
      await native.setAntiSleepEnabled({ enabled: Boolean(enabled) });
    } catch (err) {
      addLog('setAntiSleepEnabled err: ' + (err?.message || err));
    }
  }

  async function antiSleepSnooze() {
    const native = getNative();
    if (!native || typeof native.antiSleepSnooze !== 'function') return;
    try {
      await native.antiSleepSnooze();
    } catch (err) {
      addLog('antiSleepSnooze err: ' + (err?.message || err));
    }
  }

  async function antiSleepResume() {
    const native = getNative();
    if (!native || typeof native.antiSleepResume !== 'function') return;
    try {
      await native.antiSleepResume();
    } catch (err) {
      addLog('antiSleepResume err: ' + (err?.message || err));
    }
  }

  async function antiSleepConfirm() {
    const native = getNative();
    if (!native || typeof native.antiSleepConfirm !== 'function') return;
    try {
      await native.antiSleepConfirm();
    } catch (err) {
      addLog('antiSleepConfirm err: ' + (err?.message || err));
    }
  }

  // ================= RX PACKET HANDLING =================

  function handleRxHex(hex) {
    const chunk = P.parseHexBytes(hex);
    if (!chunk.length) return;
    const merged = new Uint8Array(rxRemainder.length + chunk.length);
    merged.set(rxRemainder, 0);
    merged.set(chunk, rxRemainder.length);

    const { packets, remainder } = P.extractRxPackets(merged);
    rxRemainder = remainder;

    for (const pkt of packets) {
      const chk = P.verifyPacketChecksum(pkt);
      if (!chk.ok) {
        state.stats.err++;
        continue;
      }
      state.stats.rx++;
      if (state.stats.lastTxAt > 0) {
        const dt = Date.now() - state.stats.lastTxAt;
        if (dt >= 0 && dt < 2000) state.stats.rttMs = dt;
      }

      // Tự học devId từ gói hợp lệ đầu tiên (không khóa cứng 1 máy duy nhất)
      const pktDevId = P.bytesToHex(pkt.slice(2, 8)).toUpperCase();
      if (pktDevId.length === 12 && pktDevId !== state.activeDevId) {
        state.activeDevId = pktDevId;
        if ($('devIdInput')) $('devIdInput').value = pktDevId;
        addLog('Learned devId: ' + pktDevId);
      }

      const cmd = pkt[1] & 0xFF;
      if (cmd === 0xB1) {
        const d = P.decodeB1Packet(pkt, { tempEncoding: cfg.tempEncoding, tempCal: cfg.tempCal });
        if (d.ok) App.onB1Decoded(d, pkt);
      } else if (cmd === 0xB9) {
        window.KiriLed?.handleB9?.(pkt);
      }
    }
  }

  // ================= DISCONNECT & STATE SYNC =================

  function cleanupOnDisconnect() {
    stopForegroundPolling();
    rxRemainder = new Uint8Array(0);
    state.bleState = 'disconnected';
    state.pwr = false;
    state.volt = 0;
    state.pwrW = 0;
    state.temp = null;
    state.prevTemp = null;
    state.tempTrend = 0;
    state.afkLevel = 0;
    state.afkActive = false;
    state.afkSnapshot = null;
    state.antiSleep = { enabled: cfg.antiSleepEnabled !== false, state: 'IDLE', targetMs: 0, prevMode: 0x11 };
    state.led.showRunning = false;

    App.resetSafetyStreaks();
    App.resetChargerSession();
    App.clearJsSoftStop();
    window.KiriLed?.onBleDisconnected?.();

    const tempWrap = $('valTempWrap');
    if (tempWrap) tempWrap.classList.remove('hot', 'cold');

    updateBleSheetControls();
    App.renderAntiSleepUi?.();
    App.renderDashboard();
  }

  function onNativeBleState(ev) {
    const st = ev?.state || 'disconnected';
    state.bleState = st;
    if (ev?.address) state.addr = ev.address;
    if (ev?.name) state.name = ev.name;

    if (st === 'connected') {
      state.demo = false;
      const learned = P.extractDevIdFromName(state.name);
      if (learned) state.activeDevId = learned;

      cfg.lastAddr = state.addr;
      cfg.lastName = state.name;
      App.saveCfg();
      App.syncSettingsInputsFromCfg();

      App.closeSheet('bleSheet');
      startForegroundPolling();
      pollSoon('both');
      showToast(tr('Đã kết nối ' + (state.name || state.addr), 'Connected to ' + (state.name || state.addr)));
    } else if (st === 'reconnecting') {
      stopForegroundPolling();
      addLog(`Reconnecting (${ev.attempt || 1}/${ev.maxAttempts || 6})...`);
    } else if (st === 'disconnected') {
      cleanupOnDisconnect();
    }

    updateBleSheetControls();
    App.renderDashboard();
  }

  // ================= BLE SCAN SHEET =================

  function isLikelyCooler(name) {
    const n = String(name || '').toUpperCase();
    return n.startsWith('DS') || n.includes('KIRI') || n.includes('TH28') || n.includes('COOL') || n.includes('PIVA') || n.includes('B25');
  }

  function renderScanList() {
    const list = $('scanList');
    if (!list) return;
    const showAll = Boolean($('chkScanAll')?.checked);

    const items = Array.from(scanDevices.values())
      .filter((d) => showAll || isLikelyCooler(d.name))
      .sort((a, b) => {
        const ac = isLikelyCooler(a.name) ? 1 : 0;
        const bc = isLikelyCooler(b.name) ? 1 : 0;
        if (ac !== bc) return bc - ac;
        return (b.rssi || -100) - (a.rssi || -100);
      });

    if (!items.length) {
      list.innerHTML = `<div class="scan-empty">${trKey('bleScanEmpty')}</div>`;
      return;
    }

    list.innerHTML = '';
    for (const dev of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scan-item' + (isLikelyCooler(dev.name) ? ' cooler-match' : '');
      btn.innerHTML = `
        <div>
          <div class="scan-name">${escapeHtml(dev.name || tr('Không tên', 'Unnamed'))}</div>
          <div class="scan-addr">${escapeHtml(dev.address)}</div>
        </div>
        <span class="scan-rssi">${dev.rssi || '--'} dBm</span>
      `;
      btn.addEventListener('click', () => connectToDevice(dev.address, dev.name));
      list.appendChild(btn);
    }
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateBleSheetControls() {
    const isConn = state.bleState === 'connected';
    $('btnDisconnectBle')?.classList.toggle('hidden', !isConn);
    $('btnQuickReconn')?.classList.toggle('hidden', isConn || !cfg.lastAddr);
    const st = $('scanStatus');
    if (st) {
      if (state.scanning) st.textContent = trKey('bleScanning');
      else if (isConn) st.textContent = `${trKey('bleConnected')}: ${state.name || state.addr}`;
      else st.textContent = trKey('bleTapScan');
    }
  }

  async function startScan() {
    const native = getNative();
    if (!native) {
      showToast(tr('Chức năng BLE chỉ chạy trên Android APK (hãy bật Demo trong Cài đặt nếu thử trên web)', 'BLE requires Android APK (enable Demo in Settings to preview on web)'), 3200);
      return;
    }
    const ok = await ensurePermissions();
    if (!ok) return;

    scanDevices.clear();
    renderScanList();
    await syncConfigToNative();
    try {
      await native.startScan();
    } catch (err) {
      showToast(tr('Không thể quét BLE: ', 'Scan error: ') + (err?.message || err));
    }
  }

  async function stopScan() {
    const native = getNative();
    if (!native || !state.scanning) return;
    try {
      await native.stopScan();
    } catch (_) {}
  }

  async function connectToDevice(address, name) {
    const native = getNative();
    if (!native || !address) return;
    const ok = await ensurePermissions();
    if (!ok) return;

    if (state.demo) App.toggleDemo(false);
    const learned = P.extractDevIdFromName(name);
    if (learned) state.activeDevId = learned;

    await syncConfigToNative();
    state.bleState = 'connecting';
    state.addr = address;
    state.name = name || 'Kiri TH28';
    App.renderDashboard();
    updateBleSheetControls();

    try {
      await native.connect({ address, name: state.name });
    } catch (err) {
      showToast(tr('Kết nối thất bại: ', 'Connect failed: ') + (err?.message || err));
      cleanupOnDisconnect();
    }
  }

  function quickReconnectLast() {
    if (!cfg.lastAddr) {
      showToast(tr('Chưa có thiết bị đã lưu', 'No saved device'));
      return;
    }
    connectToDevice(cfg.lastAddr, cfg.lastName || 'Kiri TH28');
  }

  async function disconnectBle() {
    const native = getNative();
    if (native) {
      try {
        await native.disconnect();
      } catch (_) {}
    }
    cleanupOnDisconnect();
    App.closeSheet('bleSheet');
    showToast(tr('Đã ngắt kết nối BLE', 'BLE disconnected'));
  }

  function openBleSheet() {
    updateBleSheetControls();
    renderScanList();
    App.openSheet('bleSheet');
    if (state.bleState === 'disconnected' && getNative()) {
      startScan();
    }
  }

  // ================= BG PERMISSIONS & CRASH LOG =================

  async function refreshBgPermissionsUi() {
    const native = getNative();
    const batBadges = [$('batteryOptBadge'), $('timerBatBadge')];
    const alarmBadges = [$('exactAlarmBadge'), $('timerAlarmBadge')];

    if (!native) {
      batBadges.forEach(el => { if (el) { el.textContent = 'Web'; el.className = 'badge-warn'; } });
      alarmBadges.forEach(el => { if (el) { el.textContent = 'Web'; el.className = 'badge-warn'; } });
      return;
    }

    try {
      const b = await native.isIgnoringBatteryOptimizations();
      const ok = Boolean(b?.ignoring);
      batBadges.forEach((el, idx) => {
        if (!el) return;
        el.textContent = idx === 0
          ? (ok ? tr('Đã bật', 'OK') : tr('Chưa tắt', 'Restricted'))
          : (ok ? tr('Pin: OK', 'Bat: OK') : tr('Pin: Hạn chế', 'Bat: Limit'));
        el.className = ok ? 'badge-ok' : 'badge-warn';
      });
    } catch (_) {}

    try {
      const a = await native.canScheduleExactAlarms();
      const ok = Boolean(a?.can);
      alarmBadges.forEach((el, idx) => {
        if (!el) return;
        el.textContent = idx === 0
          ? (ok ? tr('Đã cấp', 'OK') : tr('Chưa cấp', 'Missing'))
          : (ok ? 'Alarm: OK' : tr('Alarm: Thiếu', 'Alarm: Off'));
        el.className = ok ? 'badge-ok' : 'badge-warn';
      });
    } catch (_) {}
  }

  async function requestBatteryOpt() {
    const native = getNative();
    if (native?.requestBatteryOptimizationExemption) {
      await native.requestBatteryOptimizationExemption();
      setTimeout(refreshBgPermissionsUi, 1200);
    }
  }

  async function openExactAlarmSettings() {
    const native = getNative();
    if (native?.openExactAlarmSettings) {
      await native.openExactAlarmSettings();
      setTimeout(refreshBgPermissionsUi, 1200);
    }
  }

  async function clearNativeSafetyAlert() {
    const native = getNative();
    if (native?.clearSafetyAlert) {
      try { await native.clearSafetyAlert(); } catch (_) {}
    }
  }

  async function loadCrashLog() {
    const box = $('crashLogBox');
    const native = getNative();
    if (!box) return;
    if (!native?.getCrashLog) {
      box.textContent = tr('(Chỉ khả dụng trên Android)', '(Android only)');
      return;
    }
    try {
      const res = await native.getCrashLog();
      box.textContent = res?.log ? res.log : tr('(Trống — chưa có lỗi Java)', '(Empty)');
    } catch (err) {
      box.textContent = 'Err: ' + (err?.message || err);
    }
  }

  async function clearCrashLog() {
    const native = getNative();
    if (native?.clearCrashLog) {
      await native.clearCrashLog();
    }
    if ($('crashLogBox')) $('crashLogBox').textContent = tr('(Đã xóa)', '(Cleared)');
    showToast(tr('Đã xóa Crash Log', 'Crash log cleared'));
  }

  // ================= INIT BRIDGE =================

  async function initBleBridge() {
    if (bridgeReady) return;
    bridgeReady = true;

    // Sheet buttons
    $('btnCloseBleSheet')?.addEventListener('click', () => {
      stopScan();
      App.closeSheet('bleSheet');
    });
    $('bleSheet')?.addEventListener('click', (e) => {
      if (e.target.id === 'bleSheet') {
        stopScan();
        App.closeSheet('bleSheet');
      }
    });
    $('btnRescan')?.addEventListener('click', startScan);
    $('btnQuickReconn')?.addEventListener('click', quickReconnectLast);
    $('btnDisconnectBle')?.addEventListener('click', disconnectBle);
    $('chkScanAll')?.addEventListener('change', renderScanList);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.bleState === 'connected') {
        pollSoon('both');
      }
      if (!document.hidden) {
        refreshBgPermissionsUi();
      }
    });

    const native = getNative();
    if (!native) {
      updateBleSheetControls();
      return;
    }

    await syncConfigToNative();

    native.addListener('bleState', onNativeBleState);
    native.addListener('scanState', (ev) => {
      state.scanning = Boolean(ev?.scanning);
      if (ev?.error) showToast(ev.error, 3000);
      updateBleSheetControls();
    });
    native.addListener('scanResult', (ev) => {
      if (!ev?.address) return;
      scanDevices.set(ev.address, {
        address: ev.address,
        name: ev.name || '',
        rssi: ev.rssi || -99
      });
      renderScanList();
    });
    native.addListener('rxPacket', (ev) => {
      if (ev?.hex) handleRxHex(ev.hex);
    });
    native.addListener('showState', (ev) => {
      window.KiriLed?.onNativeShowState?.(ev);
    });
    native.addListener('timerEvent', (ev) => {
      if (ev?.type === 'fired') {
        state.timer.nativeHandling = Boolean(ev.nativeHandled);
        state.timer.endAtMs = 0;
        App.clearJsSoftStop();
        App.renderTimerUi();
      } else if (ev?.type === 'confirmed') {
        state.timer.nativeHandling = false;
        state.timer.endAtMs = 0;
        App.renderTimerUi();
        showToast(tr('Hẹn giờ ngủ: Đã tắt sò & xác nhận OK', 'Sleep timer confirmed power OFF'), 3500);
      }
    });
    native.addListener('safetyEvent', (ev) => {
      if (ev?.msg) {
        App.showSafetyBanner(ev.msg, ev.autoShutoff ? 'danger' : 'warn');
        showToast(ev.msg, 3500);
        addLog('NATIVE SAFETY: ' + ev.msg);
      }
    });
    native.addListener('antiSleepEvent', (ev) => {
      App.onNativeAntiSleepEvent?.(ev);
    });
    native.addListener('afkEvent', (ev) => {
      const lvl = Number(ev?.level || 0);
      state.afkLevel = lvl;
      state.afkActive = lvl > 0;
      if (lvl === 0) state.afkSnapshot = null;
      App.renderDashboard();
    });
    native.addListener('nativeLog', (ev) => {
      if (ev?.msg) addLog('[Native] ' + ev.msg);
    });

    // Phục hồi đầy đủ trạng thái khi mở lại app
    try {
      const snap = await native.getState();
      if (snap) {
        state.bleState = snap.state || 'disconnected';
        state.addr = snap.address || state.addr;
        state.name = snap.name || state.name;
        state.scanning = Boolean(snap.scanning);
        state.led.showRunning = Boolean(snap.showRunning);
        if (snap.showId) state.led.activeShowId = snap.showId;
        state.led.showStepIdx = Number(snap.showStepIdx || 0);
        state.afkLevel = Number(snap.afkLevel || (snap.afkActive ? 1 : 0));
        state.afkActive = state.afkLevel > 0;

        App.onNativeAntiSleepEvent?.({
          enabled: snap.antiSleepEnabled !== false,
          state: snap.antiSleepState || 'IDLE',
          targetMs: Number(snap.antiSleepTargetMs || 0),
          prevMode: Number(snap.antiSleepPrevMode || 0x11)
        });

        if (snap.lastSafetyAlert?.msg) {
          App.showSafetyBanner(snap.lastSafetyAlert.msg, snap.lastSafetyAlert.autoShutoff ? 'danger' : 'warn');
        }

        if (state.bleState === 'connected') {
          startForegroundPolling();
          pollSoon('both');
        }
        updateBleSheetControls();
        App.renderDashboard();
        window.KiriLed?.renderLedUi?.();
      }
    } catch (err) {
      addLog('getState err: ' + (err?.message || err));
    }

    try {
      const tm = await native.getTimerStatus();
      if (tm?.endAtMs > Date.now()) {
        state.timer.endAtMs = tm.endAtMs;
        App.ensureTimerTick();
        App.renderTimerUi();
      }
      const fired = await native.consumeTimerFired();
      if (fired?.confirmed) {
        showToast(tr('Hẹn giờ ngủ trước đó đã tắt sò thành công', 'Previous sleep timer turned cooler OFF'), 3200);
      }
    } catch (_) {}

    refreshBgPermissionsUi();
  }

  window.KiriBle = {
    getNative,
    initBleBridge,
    syncConfigToNative,
    openBleSheet,
    startScan,
    stopScan,
    connectToDevice,
    quickReconnectLast,
    disconnectBle,
    cleanupOnDisconnect,
    sendPacket,
    sendCustomHex,
    setAntiSleepEnabled,
    antiSleepSnooze,
    antiSleepResume,
    antiSleepConfirm,
    pollSoon,
    refreshBgPermissionsUi,
    requestBatteryOpt,
    openExactAlarmSettings,
    clearNativeSafetyAlert,
    loadCrashLog,
    clearCrashLog
  };
})();
