/* =====================================================================
   KIRI TH28 PRO MAX — ble.js (v2.0.0)
   Single-Owner BLE Bridge -> KiriBleService (via Capacitor KiriNative)
   + Web Bluetooth fallback (Browser) + Demo Simulator
   ===================================================================== */

const COOLER_NAME_RE = /th28|kiri|piva|^DS[0-9a-fA-F]{12}$/i;
const DEFAULT_DEV_ID = [0x0A, 0x03, 0x00, 0x00, 0x27, 0x96];
const MAX_CSV_ROWS = 3600;
const TX_TIMEOUT_WEB_MS = 900;

let nativeListenersBound = false;
let bleConnecting = false;
let scanToken = 0;
let scanRenderTimer = null;
let pollTimer = null;
let pollSoonTimer = null;
let demoTimer = null;
let txSeqWeb = 1;

// Web Bluetooth fallback state (chỉ dùng khi mở trên trình duyệt PC/Web)
let wbDevice = null;
let wbServer = null;
let wbWrtChar = null;
let wbNtfChar = null;
let wbRxBuf = new Uint8Array(0);
let wbTxBusy = false;
const wbTxQueue = [];

// Theo dõi RTT cho Developer Mode
let lastPollTxAt = 0;
let pendingPollExpect = false;

function getNativePlugin() {
  return window.Capacitor?.Plugins?.KiriNative || null;
}

function isNativeBle() {
  return !!getNativePlugin();
}

function tr(key, fallback) {
  return typeof t === 'function' ? t(key) : (fallback || key);
}

// ================= HEX & PROTOCOL HELPERS =================

function parseHexBytes(str) {
  if (!str) return new Uint8Array(0);
  const clean = String(str).replace(/[^0-9a-fA-F]/g, '');
  if (clean.length < 2 || (clean.length & 1) !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes, sep = '') {
  if (!bytes || !bytes.length) return '';
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    if (i > 0 && sep) out += sep;
    out += (bytes[i] & 0xFF).toString(16).padStart(2, '0');
  }
  return out;
}

function toUint8Array(val) {
  if (!val) return new Uint8Array(0);
  if (val instanceof Uint8Array) return val;
  if (val instanceof ArrayBuffer) return new Uint8Array(val);
  if (ArrayBuffer.isView(val)) return new Uint8Array(val.buffer, val.byteOffset, val.byteLength);
  if (Array.isArray(val)) return Uint8Array.from(val.map(v => v & 0xFF));
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^[0-9a-fA-F\s]+$/.test(trimmed)) {
      const hex = trimmed.replace(/\s+/g, '');
      if (hex.length >= 2 && (hex.length & 1) === 0) return parseHexBytes(hex);
    }
    try {
      const bin = atob(trimmed);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xFF;
      return out;
    } catch (_) {
      return new Uint8Array(0);
    }
  }
  return new Uint8Array(0);
}

function getDevIdBytes() {
  const parsed = parseHexBytes(cfg?.devId || '');
  return parsed.length === 6 ? parsed : Uint8Array.from(DEFAULT_DEV_ID);
}

function buildPacket(cmd, extra = []) {
  const devId = getDevIdBytes();
  const ts = Date.now() & 0xFFFF;
  const seq = (txSeqWeb++) & 0xFF;
  const ex = Array.isArray(extra) ? extra : Array.from(extra || []);
  const pl = new Uint8Array(4 + ex.length);
  pl[0] = 0x01;
  pl[1] = seq;
  pl[2] = (ts >> 8) & 0xFF;
  pl[3] = ts & 0xFF;
  for (let i = 0; i < ex.length; i++) pl[4 + i] = ex[i] & 0xFF;

  let sum = 0;
  for (let i = 0; i < pl.length; i++) sum = (sum + pl[i]) & 0xFF;
  const cs = (0xFF - sum) & 0xFF;

  const pkt = new Uint8Array(10 + pl.length);
  pkt[0] = 0x6A;
  pkt[1] = cmd & 0xFF;
  pkt.set(devId, 2);
  pkt[8] = pl.length;
  pkt.set(pl, 9);
  pkt[9 + pl.length] = cs;
  return pkt;
}

function verifyPacketChecksum(pkt) {
  if (!pkt || pkt.length < 10 || pkt[0] !== 0x6A) return { ok: false, reason: 'hdr' };
  const plLen = pkt[8];
  if (pkt.length !== 10 + plLen) return { ok: false, reason: 'len' };
  const devId = getDevIdBytes();
  for (let i = 0; i < 6; i++) {
    if (pkt[2 + i] !== devId[i]) return { ok: false, reason: 'devId' };
  }
  let sum = 0;
  for (let i = 9; i < 9 + plLen; i++) sum = (sum + pkt[i]) & 0xFF;
  const expect = (0xFF - sum) & 0xFF;
  if (pkt[9 + plLen] !== expect) return { ok: false, reason: 'cs' };
  return { ok: true, reason: '' };
}

function decodeTempC(rawByte) {
  const raw = rawByte & 0xFF;
  let base;
  if (cfg?.tempEncoding === 'int8') {
    base = raw > 127 ? raw - 256 : raw;
  } else {
    base = raw - 40;
  }
  const cal = Number.isFinite(Number(cfg?.tempCal)) ? Number(cfg.tempCal) : 0;
  return +(base + cal).toFixed(1);
}

// ================= NATIVE CONFIG SYNC =================

async function syncNativeConfig() {
  const native = getNativePlugin();
  if (!native) return;
  try {
    await native.syncConfig({
      svc: cfg.svc,
      wrt: cfg.wrt,
      ntf: cfg.ntf,
      devId: bytesToHex(getDevIdBytes()),
      txWriteMode: cfg.txWriteMode || 'writeWithoutResponse',
      ord: cfg.ord || 'RGB',
      autoReconn: cfg.autoReconn !== false,
      softStop: cfg.softStop !== false
    });
  } catch (e) {
    if (typeof logMsg === 'function') logMsg('syncConfig err: ' + (e?.message || e), 'warn');
  }
}

// ================= NATIVE EVENT BRIDGE =================

async function initBleBridge() {
  const native = getNativePlugin();
  if (!native) return;
  await syncNativeConfig();

  if (!nativeListenersBound) {
    nativeListenersBound = true;

    native.addListener('bleState', ev => {
      onNativeBleState(ev || {});
    });

    native.addListener('scanResult', ev => {
      onScanDeviceFound(ev || {});
    });

    native.addListener('scanState', ev => {
      state.scanning = !!ev?.scanning;
      updateScanUi(ev?.error || '');
    });

    native.addListener('rxPacket', ev => {
      const hex = ev?.hex || '';
      if (!hex) return;
      const pkt = parseHexBytes(hex);
      if (pkt.length) onRawPacket(pkt);
    });

    native.addListener('showState', ev => {
      if (typeof onNativeShowState === 'function') onNativeShowState(ev || {});
    });

    native.addListener('timerEvent', ev => {
      if (ev?.type === 'fired' && typeof onNativeTimerAlarm === 'function') {
        onNativeTimerAlarm();
      } else if (ev?.type === 'confirmed' && typeof onNativeTimerConfirmed === 'function') {
        onNativeTimerConfirmed();
      }
    });

    native.addListener('nativeLog', ev => {
      if (ev?.msg && typeof logMsg === 'function') logMsg('[Native] ' + ev.msg);
    });
  }

  try {
    const snap = await native.getState();
    if (snap && snap.state === 'connected') {
      onNativeBleState(snap);
    }
  } catch (_) {}
}

function onNativeBleState(ev) {
  const st = ev.state || 'disconnected';
  const prevConnected = state.connected;
  state.bleStatus = st;

  if (ev.address) state.devAddr = ev.address;
  if (ev.name && !/^BLE Device\s*\(/i.test(ev.name)) {
    state.devName = ev.name;
  }

  if (st === 'connected') {
    bleConnecting = false;
    state.connected = true;
    state.reconnecting = false;
    if (state.demo) stopDemoSilent();
    if (state.devAddr) {
      cfg.lastAddr = state.devAddr;
      if (state.devName) cfg.lastName = state.devName;
      if (typeof saveCfg === 'function') saveCfg(false);
    }
    closeBleSheet();
    startPollLoop();
    if (!prevConnected) {
      if (typeof toast === 'function') toast(tr('bleConnectedToast', 'Đã kết nối ') + (state.devName || state.devAddr));
      if (typeof logMsg === 'function') logMsg('BLE connected: ' + (state.devName || state.devAddr), 'ok');
    }
  } else if (st === 'connecting' || st === 'reconnecting') {
    state.connected = false;
    state.reconnecting = (st === 'reconnecting');
    stopPollLoop();
    if (st === 'reconnecting' && typeof logMsg === 'function') {
      logMsg(`BLE reconnecting (${ev.attempt || 1}/${ev.maxAttempts || 6})...`, 'warn');
    }
  } else {
    bleConnecting = false;
    state.connected = false;
    state.reconnecting = false;
    stopPollLoop();
    cleanupOnDisconnect(false);
    if (prevConnected && ev.reason !== 'user') {
      if (typeof toast === 'function') toast(tr('bleLostToast', 'Mất kết nối BLE'));
    }
  }

  if (typeof updConnUi === 'function') updConnUi();
  if (typeof renderFromTruth === 'function') renderFromTruth();
}

// ================= SCANNING & SHEET =================

const scanDevices = new Map();

function openBleSheet() {
  const sheet = $('bleSheet');
  if (sheet) sheet.classList.add('open');
  startBleScan();
}

function closeBleSheet() {
  stopBleScan();
  const sheet = $('bleSheet');
  if (sheet) sheet.classList.remove('open');
}

async function startBleScan() {
  if (state.demo) await window.toggleDemo();
  scanDevices.clear();
  renderScanListNow();

  const myTok = ++scanToken;
  const native = getNativePlugin();

  if (native) {
    state.scanning = true;
    updateScanUi('');
    try {
      await native.requestPermissionsNow();
      if (myTok !== scanToken) return;
      await syncNativeConfig();
      await native.startScan();
    } catch (e) {
      state.scanning = false;
      updateScanUi(e?.message || 'Scan error');
    }
    return;
  }

  if (!navigator.bluetooth) {
    updateScanUi(tr('bleNoSupport', 'Trình duyệt không hỗ trợ Web Bluetooth'));
    return;
  }
  try {
    state.scanning = true;
    updateScanUi('');
    const filters = cfg.scanAll
      ? undefined
      : [{ namePrefix: 'DS' }, { namePrefix: 'TH28' }, { namePrefix: 'Kiri' }, { namePrefix: 'Piva' }];
    const reqOpts = filters
      ? { filters, optionalServices: [cfg.svc] }
      : { acceptAllDevices: true, optionalServices: [cfg.svc] };
    const dev = await navigator.bluetooth.requestDevice(reqOpts);
    state.scanning = false;
    updateScanUi('');
    if (dev) await connectWebBluetooth(dev);
  } catch (e) {
    state.scanning = false;
    if (e?.name !== 'NotFoundError') updateScanUi(e?.message || 'Web BLE error');
    else updateScanUi('');
  }
}

async function stopBleScan() {
  scanToken++;
  if (scanRenderTimer) { clearTimeout(scanRenderTimer); scanRenderTimer = null; }
  const native = getNativePlugin();
  if (native && state.scanning) {
    try { await native.stopScan(); } catch (_) {}
  }
  state.scanning = false;
  updateScanUi('');
}

function onScanDeviceFound(ev) {
  const addr = String(ev.address || '').trim();
  if (!addr) return;
  const rawName = String(ev.name || '').trim();
  const rssi = Number.isFinite(Number(ev.rssi)) ? Number(ev.rssi) : -99;

  const isMatch = COOLER_NAME_RE.test(rawName);
  if (!cfg.scanAll && !isMatch) return;

  const prev = scanDevices.get(addr);
  const keepName = (rawName && !/^BLE Device\s*\(/i.test(rawName))
    ? rawName
    : (prev?.name || '');

  scanDevices.set(addr, {
    address: addr,
    name: keepName,
    rssi,
    isCooler: isMatch || !!prev?.isCooler,
    seenAt: Date.now()
  });

  if (!scanRenderTimer) {
    scanRenderTimer = setTimeout(() => {
      scanRenderTimer = null;
      renderScanListNow();
    }, 180);
  }
}

function updateScanUi(errMsg) {
  const stEl = $('scanStatus');
  if (stEl) {
    if (errMsg) stEl.textContent = errMsg;
    else if (state.scanning) stEl.textContent = tr('bleScanning', 'Đang quét thiết bị BLE...');
    else stEl.textContent = scanDevices.size
      ? tr('bleFoundCount', 'Tìm thấy thiết bị:') + ' ' + scanDevices.size
      : tr('bleTapScan', 'Nhấn Quét lại để tìm sò lạnh');
  }
  const btn = $('btnRescan');
  if (btn) btn.disabled = state.scanning;
}

function renderScanListNow() {
  const list = $('scanList');
  if (!list) return;
  list.textContent = '';

  const arr = Array.from(scanDevices.values()).sort((a, b) => {
    if (a.isCooler !== b.isCooler) return a.isCooler ? -1 : 1;
    return b.rssi - a.rssi;
  });

  if (!arr.length) {
    const empty = document.createElement('div');
    empty.className = 'scan-empty';
    empty.textContent = state.scanning
      ? tr('bleScanningHint', 'Đang tìm DS / Kiri TH28 gần đây...')
      : tr('bleNoDevice', 'Chưa thấy thiết bị nào. Hãy bật sò hoặc bật "Hiện mọi thiết bị".');
    list.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const d of arr) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'scan-item' + (d.isCooler ? ' cooler-match' : '');

    const left = document.createElement('div');
    left.className = 'scan-info';
    const title = document.createElement('div');
    title.className = 'scan-name';
    title.textContent = d.name || ('BLE (' + d.address.slice(-5) + ')');
    const sub = document.createElement('div');
    sub.className = 'scan-addr';
    sub.textContent = d.address + (d.isCooler ? ' · Kiri/TH28' : '');
    left.appendChild(title);
    left.appendChild(sub);

    const right = document.createElement('span');
    right.className = 'scan-rssi';
    right.textContent = d.rssi + ' dBm';

    row.appendChild(left);
    row.appendChild(right);
    row.addEventListener('click', () => {
      if (typeof haptic === 'function') haptic();
      connectBleDevice(d.address, d.name);
    });
    frag.appendChild(row);
  }
  list.appendChild(frag);
}

// ================= CONNECT / DISCONNECT =================

async function connectBleDevice(address, name = '') {
  if (bleConnecting || !address) return;
  bleConnecting = true;
  if (state.demo) stopDemoSilent();
  await stopBleScan();

  const native = getNativePlugin();
  if (!native) {
    bleConnecting = false;
    return;
  }

  state.bleStatus = 'connecting';
  state.devAddr = address;
  if (name) state.devName = name;
  if (typeof updConnUi === 'function') updConnUi();

  try {
    await syncNativeConfig();
    await native.connect({ address, name });
  } catch (e) {
    bleConnecting = false;
    state.bleStatus = 'disconnected';
    if (typeof updConnUi === 'function') updConnUi();
    if (typeof toast === 'function') toast(tr('bleConnectErr', 'Lỗi kết nối: ') + (e?.message || e));
  }
}

async function quickReconnectLast() {
  if (cfg.lastAddr && isNativeBle()) {
    await connectBleDevice(cfg.lastAddr, cfg.lastName || '');
  } else {
    openBleSheet();
  }
}

async function connectWebBluetooth(dev) {
  bleConnecting = true;
  state.bleStatus = 'connecting';
  if (typeof updConnUi === 'function') updConnUi();
  try {
    wbDevice = dev;
    dev.addEventListener('gattserverdisconnected', () => {
      wbServer = null; wbWrtChar = null; wbNtfChar = null;
      state.connected = false;
      state.bleStatus = 'disconnected';
      stopPollLoop();
      cleanupOnDisconnect(false);
      if (typeof updConnUi === 'function') updConnUi();
      if (typeof renderFromTruth === 'function') renderFromTruth();
    });
    wbServer = await dev.gatt.connect();
    const svc = await wbServer.getPrimaryService(cfg.svc);
    wbWrtChar = await svc.getCharacteristic(cfg.wrt);
    wbNtfChar = await svc.getCharacteristic(cfg.ntf);
    await wbNtfChar.startNotifications();
    wbNtfChar.addEventListener('characteristicvaluechanged', e => {
      const chunk = toUint8Array(e.target.value);
      if (chunk.length) feedWebRxChunk(chunk);
    });
    bleConnecting = false;
    state.connected = true;
    state.bleStatus = 'connected';
    state.devName = dev.name || 'Web BLE Cooler';
    state.devAddr = dev.id || 'web-ble';
    closeBleSheet();
    startPollLoop();
    pollSoon('both');
    if (typeof updConnUi === 'function') updConnUi();
  } catch (e) {
    bleConnecting = false;
    state.connected = false;
    state.bleStatus = 'disconnected';
    if (typeof updConnUi === 'function') updConnUi();
    if (typeof toast === 'function') toast('Web BLE err: ' + (e?.message || e));
  }
}

function feedWebRxChunk(chunk) {
  const merged = new Uint8Array(wbRxBuf.length + chunk.length);
  merged.set(wbRxBuf, 0);
  merged.set(chunk, wbRxBuf.length);
  wbRxBuf = merged;

  while (wbRxBuf.length >= 10) {
    const start = wbRxBuf.indexOf(0x6A);
    if (start === -1) { wbRxBuf = new Uint8Array(0); return; }
    if (start > 0) wbRxBuf = wbRxBuf.slice(start);
    if (wbRxBuf.length < 10) return;
    const total = 10 + wbRxBuf[8];
    if (total > 64) { wbRxBuf = wbRxBuf.slice(1); continue; }
    if (wbRxBuf.length < total) return;
    const pkt = wbRxBuf.slice(0, total);
    wbRxBuf = wbRxBuf.slice(total);
    onRawPacket(pkt);
  }
}

async function disconnectBle() {
  bleConnecting = false;
  stopPollLoop();
  const native = getNativePlugin();
  if (native) {
    try { await native.disconnect(); } catch (_) {}
  }
  if (wbDevice?.gatt?.connected) {
    try { wbDevice.gatt.disconnect(); } catch (_) {}
  }
  wbServer = null; wbWrtChar = null; wbNtfChar = null;
  state.connected = false;
  state.reconnecting = false;
  state.bleStatus = 'disconnected';
  cleanupOnDisconnect(false);
  if (typeof updConnUi === 'function') updConnUi();
  if (typeof renderFromTruth === 'function') renderFromTruth();
}

function flushWebTxQueue(reason) {
  while (wbTxQueue.length) {
    const item = wbTxQueue.shift();
    try { item.reject(new Error(reason)); } catch (_) {}
  }
  wbTxBusy = false;
}

function cleanupOnDisconnect(resetStats) {
  flushWebTxQueue('disconnected');
  wbRxBuf = new Uint8Array(0);
  pendingPollExpect = false;

  if (typeof stopHiddenProbe === 'function') stopHiddenProbe(false);
  if (typeof stopLedShow === 'function') stopLedShow(false);
  if (typeof cancelModeLedSeq === 'function') cancelModeLedSeq();
  if (typeof disablePowerReactive === 'function') disablePowerReactive();
  if (typeof cancelSoftStop === 'function') cancelSoftStop();

  state.actual = {
    hasB1: false,
    pwr: false,
    mode: 0x11,
    temp: null,
    tempRaw: null,
    level: 0,
    volt: 0,
    pwrW: 0,
    flag0: 0,
    flag1: 0,
    ts: 0
  };
  state.lastB1Raw = null;
  state.lastB9Raw = null;
  state.optimistic = null;

  if (resetStats && typeof resetSessionStats === 'function') {
    resetSessionStats();
  }
}

// ================= TX COMMAND DISPATCH =================

function enqueueCmd(cmd, extra = [], opts = {}) {
  const pkt = buildPacket(cmd, extra);
  return sendRawPacket(pkt, opts);
}

async function sendRawPacket(pkt, opts = {}) {
  if (!pkt || !pkt.length) return;
  const cmd = pkt[1] & 0xFF;

  if (state.demo) {
    handleDemoTx(pkt);
    return;
  }

  if (!state.connected) {
    throw new Error('BLE not connected');
  }

  if (cmd === 0xB1) {
    lastPollTxAt = performance.now();
    pendingPollExpect = true;
  }

  state.stats.txCount = (state.stats.txCount || 0) + 1;
  if (!opts.quiet && typeof logMsg === 'function') {
    logMsg('TX ' + bytesToHex(pkt, ' ').toUpperCase());
  }

  const native = getNativePlugin();
  if (native) {
    await native.sendPacket({
      hex: bytesToHex(pkt),
      tag: opts.tag || (opts.coalesce ? ('cmd_' + cmd) : ''),
      coalesce: opts.coalesce !== false
    });
    return;
  }

  return new Promise((resolve, reject) => {
    const tag = opts.tag || (opts.coalesce ? ('cmd_' + cmd) : '');
    if (opts.coalesce && tag) {
      for (let i = wbTxQueue.length - 1; i >= 0; i--) {
        if (wbTxQueue[i].tag === tag) {
          const old = wbTxQueue.splice(i, 1)[0];
          try { old.resolve(); } catch (_) {}
        }
      }
    }
    const item = { pkt, tag, resolve, reject };
    if (opts.priority) wbTxQueue.unshift(item);
    else wbTxQueue.push(item);
    pumpWebTxQueue();
  });
}

async function pumpWebTxQueue() {
  if (wbTxBusy || !wbTxQueue.length || !wbWrtChar) return;
  wbTxBusy = true;
  const item = wbTxQueue.shift();
  try {
    const writePromise = (cfg.txWriteMode === 'writeWithResponse' && wbWrtChar.properties.write)
      ? wbWrtChar.writeValueWithResponse(item.pkt)
      : (wbWrtChar.writeValueWithoutResponse
          ? wbWrtChar.writeValueWithoutResponse(item.pkt)
          : wbWrtChar.writeValue(item.pkt));
    await Promise.race([
      writePromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('TX timeout')), TX_TIMEOUT_WEB_MS))
    ]);
    item.resolve();
  } catch (e) {
    item.reject(e);
  } finally {
    wbTxBusy = false;
    if (wbTxQueue.length) setTimeout(pumpWebTxQueue, 20);
  }
}

// ================= RX PACKET DECODER =================

function onRawPacket(pkt) {
  state.stats.rxCount = (state.stats.rxCount || 0) + 1;
  const chk = verifyPacketChecksum(pkt);
  if (!chk.ok) {
    if (chk.reason === 'cs') state.stats.badCs = (state.stats.badCs || 0) + 1;
    else if (chk.reason === 'len') state.stats.badLen = (state.stats.badLen || 0) + 1;
    else state.stats.badOther = (state.stats.badOther || 0) + 1;
    if (typeof updDevStatsUi === 'function') updDevStatsUi();
    return;
  }

  const cmd = pkt[1] & 0xFF;
  if (cmd === 0xB1) {
    handleB1(pkt);
  } else if (cmd === 0xB9) {
    handleB9(pkt);
  } else if (typeof logMsg === 'function') {
    logMsg('RX ' + bytesToHex(pkt, ' ').toUpperCase());
  }
}

function handleB1(pkt) {
  if (pkt.length !== 22) {
    state.stats.badLen = (state.stats.badLen || 0) + 1;
    if (typeof updDevStatsUi === 'function') updDevStatsUi();
    return;
  }

  if (pendingPollExpect) {
    pendingPollExpect = false;
    const rtt = Math.max(1, Math.round(performance.now() - lastPollTxAt));
    state.stats.lastRttMs = rtt;
    state.stats.rttAvgMs = state.stats.rttAvgMs
      ? Math.round(state.stats.rttAvgMs * 0.8 + rtt * 0.2)
      : rtt;
  }

  state.prevB1Raw = state.lastB1Raw;
  state.lastB1Raw = Array.from(pkt);

  const flag0 = pkt[13] & 0xFF;
  const pwr = (pkt[14] & 0xFF) === 1;
  const mode = pkt[15] & 0xFF;
  const tempRaw = pkt[16] & 0xFF;
  const temp = decodeTempC(tempRaw);
  const level = pkt[17] & 0xFF;
  const volt = +((pkt[18] & 0xFF) / 10).toFixed(1);
  const flag1 = pkt[19] & 0xFF;
  const pwrW = pkt[20] & 0xFF;
  const now = Date.now();

  state.actual = {
    hasB1: true,
    pwr,
    mode,
    temp,
    tempRaw,
    level,
    volt,
    pwrW,
    flag0,
    flag1,
    ts: now
  };

  if (!Array.isArray(state.csvRows)) state.csvRows = [];
  state.csvRows.push([
    new Date(now).toISOString(),
    pwr ? 1 : 0,
    '0x' + mode.toString(16).toUpperCase(),
    temp,
    level,
    volt,
    pwrW,
    flag0,
    flag1
  ]);
  if (state.csvRows.length > MAX_CSV_ROWS) {
    state.csvRows.splice(0, state.csvRows.length - MAX_CSV_ROWS);
  }

  if (typeof updateSessionMetrics === 'function') updateSessionMetrics(state.actual);
  if (typeof onChargerSample === 'function') onChargerSample(volt, pwrW, pwr);
  if (typeof onSafetyTick === 'function') onSafetyTick(state.actual);
  if (typeof onLedPowerWatts === 'function') onLedPowerWatts(pwrW);
  if (typeof renderFromTruth === 'function') renderFromTruth();
  if (typeof renderB1Table === 'function') renderB1Table();
}

function handleB9(pkt) {
  if (pkt.length < 17) {
    state.stats.badLen = (state.stats.badLen || 0) + 1;
    return;
  }
  state.lastB9Raw = Array.from(pkt);

  const now = Date.now();
  if (state.ledUi?.dragging || (now - (state.ledUi?.lastInteract || 0) < 2200)) return;
  if (typeof isLedShowActive === 'function' && isLedShowActive()) return;

  const b0 = clamp(pkt[13] & 0xFF, 0, 100);
  const ledId = clamp(pkt[14] & 0xFF, 0, 7);
  const b2 = clamp(pkt[15] & 0xFF, 0, 100);

  state.ledUi.id = ledId;
  if ($('b0Slider')) $('b0Slider').value = b0;
  if ($('b2Slider')) $('b2Slider').value = b2;
  if (pkt.length >= 20 && (ledId === 3 || ledId === 5 || ledId === 6)) {
    const rawRgb = [pkt[16] & 0xFF, pkt[17] & 0xFF, pkt[18] & 0xFF];
    state.ledUi.rgb = typeof unOrdCol === 'function' ? unOrdCol(rawRgb, cfg.ord) : rawRgb;
  }
  if (typeof updColorUi === 'function') updColorUi();
  if (typeof updLedUi === 'function') updLedUi();
}

// ================= POLLING LOOP =================

function startPollLoop() {
  stopPollLoop();
  const interval = clamp(Number(cfg?.pollMs) || 1200, 600, 5000);
  pollTimer = setInterval(() => {
    if (!state.connected && !state.demo) return;
    if (document.hidden) return;
    if (typeof isLedShowActive === 'function' && isLedShowActive() && state.actual.hasB1) {
      if (Date.now() - state.actual.ts < 2000) return;
    }
    enqueueCmd(0xB1, [], { quiet: true, coalesce: true, tag: 'pollB1' }).catch(() => {});
  }, interval);
}

function stopPollLoop() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  if (pollSoonTimer) { clearTimeout(pollSoonTimer); pollSoonTimer = null; }
}

function pollSoon(kind = 'B1') {
  if (!state.connected && !state.demo) return;
  if (pollSoonTimer) clearTimeout(pollSoonTimer);
  pollSoonTimer = setTimeout(() => {
    pollSoonTimer = null;
    if (!state.connected && !state.demo) return;
    if (kind === 'B9') {
      enqueueCmd(0xB9, [], { quiet: true, coalesce: true, tag: 'pollB9' }).catch(() => {});
    } else if (kind === 'both') {
      enqueueCmd(0xB1, [], { quiet: true, coalesce: true, tag: 'pollB1' }).catch(() => {});
      setTimeout(() => {
        if (state.connected || state.demo) {
          enqueueCmd(0xB9, [], { quiet: true, coalesce: true, tag: 'pollB9' }).catch(() => {});
        }
      }, 220);
    } else {
      enqueueCmd(0xB1, [], { quiet: true, coalesce: true, tag: 'pollB1' }).catch(() => {});
    }
  }, 180);
}

// ================= DEMO SIMULATOR =================

const demoSim = {
  pwr: true,
  mode: 0x14,
  level: 72,
  tempC: 22.0,
  baseVolt: 12.0,
  ledB0: 100,
  ledId: 6,
  ledB2: 74,
  ledRgb: [0, 210, 255]
};

function stopDemoSilent() {
  if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
  state.demo = false;
}

window.toggleDemo = async function () {
  if (state.demo) {
    stopDemoSilent();
    stopPollLoop();
    cleanupOnDisconnect(true);
    if (typeof updConnUi === 'function') updConnUi();
    if (typeof renderFromTruth === 'function') renderFromTruth();
    if (typeof toast === 'function') toast(tr('demoOff', 'Đã tắt chế độ Demo'));
    return;
  }

  if (state.connected || bleConnecting) {
    await disconnectBle();
  }

  state.demo = true;
  state.devName = 'Kiri TH28 (Demo)';
  state.devAddr = 'DS0A0300002796';
  demoSim.pwr = true;
  demoSim.mode = 0x14;
  demoSim.level = 72;
  demoSim.tempC = 21.0;
  demoSim.baseVolt = 12.0;

  closeBleSheet();
  if (typeof updConnUi === 'function') updConnUi();
  if (typeof toast === 'function') toast(tr('demoOn', 'Đã bật chế độ Demo mô phỏng'));

  emitDemoB1();
  emitDemoB9();
  demoTimer = setInterval(stepDemoPhysics, 1000);
};

function stepDemoPhysics() {
  if (!state.demo) return;
  let targetW = 0;
  if (demoSim.pwr) {
    if (demoSim.mode === 0x11) targetW = 11;
    else if (demoSim.mode === 0x12) targetW = 19;
    else if (demoSim.mode === 0x13) targetW = 35;
    else if (demoSim.mode === 0x14) {
      targetW = Math.round(18 + 11 * Math.sin(Date.now() / 7000));
    } else {
      targetW = Math.round((demoSim.level / 100) * 34);
    }
  }
  const targetTemp = demoSim.pwr ? (26 - targetW * 0.85) : 29;
  demoSim.tempC += (targetTemp - demoSim.tempC) * 0.22;
  emitDemoB1(targetW);
}

function emitDemoB1(forcedW) {
  let w = forcedW;
  if (w === undefined) {
    w = demoSim.pwr
      ? (demoSim.mode === 0x13 ? 35 : demoSim.mode === 0x12 ? 19 : demoSim.mode === 0x11 ? 11 : Math.round((demoSim.level / 100) * 34))
      : 0;
  }
  const sag = demoSim.pwr ? +(w * 0.015).toFixed(2) : 0;
  const voltRaw = clamp(Math.round((demoSim.baseVolt - sag) * 10), 40, 210);
  const rawTemp = cfg?.tempEncoding === 'int8'
    ? (Math.round(demoSim.tempC) & 0xFF)
    : clamp(Math.round(demoSim.tempC + 40), 0, 255);
  const pkt = buildPacket(0xB1, [
    0x00,
    demoSim.pwr ? 1 : 0,
    demoSim.mode,
    rawTemp,
    demoSim.level,
    voltRaw,
    0x00,
    clamp(w, 0, 45)
  ]);
  onRawPacket(pkt);
}

function emitDemoB9() {
  const ordered = typeof ordCol === 'function' ? ordCol(demoSim.ledRgb, cfg.ord) : demoSim.ledRgb;
  const pkt = buildPacket(0xB9, [demoSim.ledB0, demoSim.ledId, demoSim.ledB2, ordered[0], ordered[1], ordered[2]]);
  onRawPacket(pkt);
}

function handleDemoTx(pkt) {
  const cmd = pkt[1] & 0xFF;
  if (cmd === 0xB4 && pkt.length >= 15) {
    demoSim.pwr = pkt[13] === 1;
    emitDemoB1();
  } else if (cmd === 0xB5 && pkt.length >= 15) {
    demoSim.mode = pkt[13];
    demoSim.pwr = true;
    emitDemoB1();
  } else if (cmd === 0xB6 && pkt.length >= 15) {
    demoSim.mode = 0x15;
    demoSim.level = clamp(pkt[13], 0, 100);
    demoSim.pwr = demoSim.level > 0;
    emitDemoB1();
  } else if (cmd === 0xB7 && pkt.length >= 17) {
    demoSim.ledB0 = pkt[13];
    demoSim.ledId = pkt[14];
    demoSim.ledB2 = pkt[15];
    if (pkt.length >= 20 && (demoSim.ledId === 3 || demoSim.ledId === 5 || demoSim.ledId === 6)) {
      const raw = [pkt[16], pkt[17], pkt[18]];
      demoSim.ledRgb = typeof unOrdCol === 'function' ? unOrdCol(raw, cfg.ord) : raw;
    }
  } else if (cmd === 0xB1) {
    emitDemoB1();
  } else if (cmd === 0xB9) {
    emitDemoB9();
  }
}

window.openBleSheet = openBleSheet;
window.closeBleSheet = closeBleSheet;
window.startBleScan = startBleScan;
window.stopBleScan = stopBleScan;
window.disconnectBle = disconnectBle;
window.quickReconnectLast = quickReconnectLast;
