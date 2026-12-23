/* =====================================================================
   KIRI TH28 PRO MAX — ble.js (v1.0.3 · [XuanKhanh])
   Kết nối BLE (Capacitor / Web BLE / Native Bridge / Demo),
   hàng đợi TX (chống nghẽn B1 cho LED Show), giải mã B1/B9,
   tự nối lại, polling & điều phối chạy ngầm (visibilitychange).
   ===================================================================== */


const demoSim = { pwr: true, mode: 0x14, temp: 4, targetTemp: -2, lvl: 65, pwrW: 19, b18: 147, led: 6, b0: 100, b2: 74, rgb: [255, 255, 255], timer: null };

let webDev = null, wChar = null, nChar = null;
let capDeviceId = null, capListeners = [];
let userDisconnected = false, reconnAttempts = 0, reconnTimer = null;
let seq = 1, pollTimer = null, pollTog = false, pollYieldUntil = 0;
let rampTimer = null, rampToken = 0, nudgeTimer = null, ledDebounce = null, lastLedTx = 0;
let discArmUntil = 0, latestReleaseUrl = '', bleConnecting = false;

const txQueue = [];
let txBusy = false;
const MIN_TX_GAP_MS = 65;

function detectTransportLabel() {
  if (window.KiriNativeBridge && typeof window.KiriNativeBridge.connect === 'function') return { type: 'custom', label: 'Native Bridge' };
  if (window.Capacitor?.Plugins?.BluetoothLe) return { type: 'capacitor', label: 'Capacitor BLE' };
  if (navigator.bluetooth) return { type: 'web', label: 'Web BLE' };
  return { type: 'none', label: t('noBleLabel') };
}
function refreshTransportBadge() {
  const info = detectTransportLabel();
  const el = $('bridgeStatus');
  if (!el) return;
  if (state.demo) { el.textContent = t('demoBadge'); el.className = 'badge demo'; if ($('transportTag')) $('transportTag').textContent = '• Demo'; return; }
  el.textContent = info.label;
  el.className = 'badge ' + (info.type === 'none' ? 'warn' : 'info');
  if ($('transportTag')) $('transportTag').textContent = '• ' + info.label;
}

function parseHex(s) {
  const c = String(s || '').replace(/[^0-9a-fA-F]/g, '');
  if (!c) return [];
  if (c.length % 2) throw new Error(t('errHexEven'));
  const o = [];
  for (let i = 0; i < c.length; i += 2) o.push(parseInt(c.slice(i, i + 2), 16));
  return o;
}
function toUint8Array(val) {
  if (!val) return new Uint8Array(0);
  if (val instanceof Uint8Array) return val;
  if (val instanceof DataView) return new Uint8Array(val.buffer, val.byteOffset, val.byteLength);
  if (val instanceof ArrayBuffer) return new Uint8Array(val);
  if (Array.isArray(val)) return new Uint8Array(val);
  if (typeof val === 'string') {
    const clean = val.trim();
    if (/^[0-9a-fA-F\s:-]+$/.test(clean) && clean.replace(/[\s:-]/g, '').length % 2 === 0) return new Uint8Array(parseHex(clean));
    try {
      const bin = atob(clean), out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch (_) {}
  }
  if (val.value) return toUint8Array(val.value);
  return new Uint8Array(0);
}

// ================= HÀNG ĐỢI TX =================
function buildPacket(cmd, extra = [], overrideSeq = null) {
  const ts = Date.now() & 0xFFFF;
  const s = overrideSeq !== null ? (overrideSeq & 0xFF) : (seq & 0xFF);
  if (overrideSeq === null) seq = (seq + 1) & 0xFF;
  const pl = [0x01, s, (ts >> 8) & 0xFF, ts & 0xFF, ...extra.map(v => v & 0xFF)];
  const cs = (0xFF - pl.reduce((a, b) => (a + b) & 0xFF, 0)) & 0xFF;
  return new Uint8Array([0x6A, cmd & 0xFF, ...cfg.devId, pl.length, ...pl, cs]);
}

function enqueueCmd(cmd, extra = [], opts = {}) {
  const { priority = false, quiet = false, coalesce = true, noYield = false, tag = '' } = opts;
  return new Promise((resolve, reject) => {
    if (!state.connected && !state.demo) {
      if (!quiet) log(t('errNotConn'));
      return reject(new Error(t('connNone')));
    }
    if (!priority && txQueue.some(x => !x.priority && x.cmd === cmd)) return resolve(false);
    if (tag === 'show') {
      for (let i = txQueue.length - 1; i >= 0; i--) {
        if (txQueue[i].tag === 'show') { txQueue[i].resolve(false); txQueue.splice(i, 1); }
      }
    } else if (priority && coalesce && (cmd === 0xB5 || cmd === 0xB6 || cmd === 0xB7)) {
      for (let i = txQueue.length - 1; i >= 0; i--) {
        if (txQueue[i].priority && txQueue[i].cmd === cmd && txQueue[i].tag !== 'show') {
          txQueue[i].resolve(false); txQueue.splice(i, 1);
        }
      }
    }
    if (priority && !noYield && cmd !== 0xB1 && cmd !== 0xB9) pollYieldUntil = Date.now() + 600;
    const item = { cmd, extra, priority, quiet, tag, resolve, reject };
    if (priority) {
      const idx = txQueue.findIndex(x => !x.priority);
      if (idx === -1) txQueue.push(item); else txQueue.splice(idx, 0, item);
    } else txQueue.push(item);
    updateMetaStrip();
    drainQueue();
  });
}

async function writeRawPacket(pkt) {
  const mode = cfg.txWriteMode;
  if (state.demo) { handleDemoTx(pkt); return; }
  if (state.transport === 'custom') {
    const nb = window.KiriNativeBridge;
    const useNoResp = mode === 'writeWithoutResponse' || mode === 'auto';
    if (typeof nb.write === 'function') await nb.write(pkt, { mode, withoutResponse: useNoResp, service: cfg.svc, characteristic: cfg.wrt });
    else if (typeof nb.writeHex === 'function') await nb.writeHex(toHexCompact(pkt), { mode, withoutResponse: useNoResp, service: cfg.svc, characteristic: cfg.wrt });
    else throw new Error('KiriNativeBridge thiếu hàm write/writeHex');
    return;
  }
  if (state.transport === 'capacitor') {
    const ble = window.Capacitor.Plugins.BluetoothLe;
    const preferNoResp = mode !== 'writeWithResponse';
    const hexSpaced = toHexSpace(pkt), svc = cfg.svc.toLowerCase(), wrt = cfg.wrt.toLowerCase();
    const primaryFn = (preferNoResp && typeof ble.writeWithoutResponse === 'function') ? 'writeWithoutResponse' : 'write';
    const altFn = primaryFn === 'writeWithoutResponse' ? 'write' : 'writeWithoutResponse';
    try { await ble[primaryFn]({ deviceId: capDeviceId, service: svc, characteristic: wrt, value: hexSpaced }); }
    catch (e) {
      if (typeof ble[altFn] === 'function') await ble[altFn]({ deviceId: capDeviceId, service: svc, characteristic: wrt, value: hexSpaced });
      else throw e;
    }
    return;
  }
  if (!wChar) throw new Error('Mất kết nối GATT');
  const useNoResp = mode === 'writeWithResponse' ? false : !!wChar.properties.writeWithoutResponse;
  if (useNoResp && wChar.writeValueWithoutResponse) await wChar.writeValueWithoutResponse(pkt);
  else if (wChar.writeValueWithResponse) await wChar.writeValueWithResponse(pkt);
  else await wChar.writeValue(pkt);
}

async function writeWithRetry(pkt, tries = 2) {
  for (let i = 0; i < tries; i++) {
    try { await writeRawPacket(pkt); return; }
    catch (e) {
      if (i + 1 < tries && /in progress|busy|gatt/i.test(e.message || '')) { await sleep(85); continue; }
      throw e;
    }
  }
}

async function drainQueue() {
  if (txBusy) return;
  txBusy = true;
  while (txQueue.length > 0 && (state.connected || state.demo)) {
    const item = txQueue.shift();
    updateMetaStrip();
    try {
      const pkt = buildPacket(item.cmd, item.extra);
      await writeWithRetry(pkt, 2);
      if (!item.quiet) log('TX -> ' + toHex(pkt));
      item.resolve(true);
    } catch (e) {
      if (!item.quiet) log('LỖI TX: ' + (e.message || e));
      item.reject(e);
    }
    await sleep(MIN_TX_GAP_MS);
  }
  txBusy = false;
  updateMetaStrip();
}

// ================= RX GHÉP MẢNH & GIẢI MÃ =================
let rxBuf = [], rxLastChunkAt = 0;
function onRxBytes(chunk) {
  if (!chunk || !chunk.length) return;
  const now = Date.now();
  if (rxBuf.length > 0 && now - rxLastChunkAt > 600) { log(`Xả ${rxBuf.length}B mảnh RX quá hạn`); rxBuf = []; }
  rxLastChunkAt = now;
  if (rxBuf.length > 0) state.stats.frag++;
  for (let i = 0; i < chunk.length; i++) rxBuf.push(chunk[i] & 0xFF);
  processRxBuffer();
  updateMetaStrip();
}
function isDefaultDevId() { return DEFAULT_CFG.devId.every((v, i) => cfg.devId[i] === v); }
function verifyPacketChecksum(pkt) {
  const plen = pkt[8];
  if (pkt.length !== 9 + plen + 1) return false;
  let sumPl = 0;
  for (let i = 9; i < 9 + plen; i++) sumPl = (sumPl + pkt[i]) & 0xFF;
  if (pkt[pkt.length - 1] !== ((0xFF - sumPl) & 0xFF)) return false;
  if (pkt[1] === 0xB1 && pkt.length === 22 && isDefaultDevId()) {
    let sumAll = 0;
    for (let i = 0; i < 21; i++) sumAll = (sumAll + pkt[i]) & 0xFF;
    if (((0xF0 - sumAll) & 0xFF) !== pkt[21]) return false;
  }
  return true;
}
function processRxBuffer() {
  while (rxBuf.length >= 2) {
    if (rxBuf[0] !== 0x6A || !VALID_CMDS.has(rxBuf[1])) { rxBuf.shift(); continue; }
    if (rxBuf.length < 10) return;
    const plen = rxBuf[8];
    if (plen < 4 || plen > 32) { rxBuf.shift(); continue; }
    const totalLen = 9 + plen + 1;
    if (rxBuf.length < totalLen) return;
    const pkt = new Uint8Array(rxBuf.slice(0, totalLen));
    if (!verifyPacketChecksum(pkt)) {
      state.stats.badCs++;
      log(`BỎ GÓI LỖI CHECKSUM (${totalLen}B): ` + toHex(pkt));
      rxBuf.shift(); continue;
    }
    rxBuf.splice(0, totalLen);
    handleValidPacket(pkt);
  }
}
function handleValidPacket(pkt) {
  const cmd = pkt[1];
  if (cmd === 0xB1) { if (pkt.length !== 22) { state.stats.badCs++; return; } handleB1(pkt); }
  else if (cmd === 0xB9 && pkt.length >= 20) handleB9(pkt);
  else log(`RX ACK 0x${h2(cmd)}: ` + toHex(pkt));
}

function setOptimistic(patch, lockMs = 750) {
  state.optimistic = { ...patch, until: Date.now() + lockMs };
  renderFromTruth();
}
function getEffectiveB1() {
  const a = state.actual, o = state.optimistic;
  if (o && Date.now() < o.until) {
    return {
      hasB1: a.hasB1 || true,
      pwr: o.pwr !== undefined ? o.pwr : a.pwr,
      mode: o.mode !== undefined ? o.mode : a.mode,
      lvl: o.lvl !== undefined ? o.lvl : a.lvl,
      temp: a.temp, pwrW: a.pwrW, b18: a.b18
    };
  }
  state.optimistic = null;
  return a;
}

function handleB1(pkt) {
  const a = state.actual;
  a.prevB1 = a.b1 ? new Uint8Array(a.b1) : null;
  a.b1 = new Uint8Array(pkt);
  a.hasB1 = true; a.lastB1At = Date.now();
  a.pwr = pkt[14] === 1; a.mode = pkt[15]; a.temp = pkt[16] - 64;
  a.lvl = pkt[17]; a.b18 = pkt[18]; a.pwrW = pkt[20];
  state.stats.ok++;

  if (state.optimistic) {
    const o = state.optimistic;
    if ((o.pwr === undefined || a.pwr === o.pwr) && (o.mode === undefined || a.mode === o.mode) && (o.lvl === undefined || a.lvl === o.lvl)) {
      state.optimistic = null;
    }
  }
  if (!(a.mode === 0x15 && a.lvl === 100)) state.inferred = null;

  const st = state.stats;
  const dtHr = st.lastWhTs ? Math.min(10, Math.max(0, (a.lastB1At - st.lastWhTs) / 1000)) / 3600 : 0;
  st.lastWhTs = a.lastB1At;
  const dWh = a.pwrW * dtHr;
  st.wh += dWh;
  const volt = a.b18 / 10;
  if (volt > st.peakV) st.peakV = volt;

  if (st.minT === null || a.temp < st.minT) st.minT = a.temp;
  if (st.maxT === null || a.temp > st.maxT) st.maxT = a.temp;
  if (st.maxW === null || a.pwrW > st.maxW) st.maxW = a.pwrW;
  st.sumW += a.pwrW; st.cntW++;

  updateSessionMetrics(a, volt, dWh);
   
  state.history.push({ ts: a.lastB1At, temp: a.temp, pwrW: a.pwrW });
  if (state.history.length > 3600) state.history.shift();

  if (state.recording) {
    state.csvRows.push([
      new Date(a.lastB1At).toISOString(), a.pwr ? 1 : 0,
      MODE_NAME[a.mode] || ('0x' + h2(a.mode)), a.lvl, a.temp, a.pwrW,
      volt.toFixed(1), state.inferred || '', toHex(pkt)
    ]);
    $('bCsv').textContent = `${t('csvExport')} (${state.csvRows.length})`;
  }

  if ($('rawB1')) $('rawB1').textContent = `B1 (${pkt.length}B): ${toHex(pkt)}`;
  if (typeof checkSleepTimerConfirm === 'function') checkSleepTimerConfirm(a);
  checkPendingSatisfied();
  renderFromTruth();
  if (curTab === 'tx' && $('accB1')?.open) renderB1Table();
  if (curTab === 'chart') drawChart();
     if (typeof onLedPowerWatts === 'function') onLedPowerWatts(a.pwrW);
  runProtectionGuards(a, volt);
}

function handleB9(pkt) {
  const a = state.actual;
  a.hasB9 = true; a.b9 = new Uint8Array(pkt);
  a.b0 = pkt[13]; a.led = pkt[14]; a.b2 = pkt[15]; a.rgb = [pkt[16], pkt[17], pkt[18]];
  if (curTab === 'tx' && $('accB1')?.open) $('rawB9').textContent = `B9 (${pkt.length}B): ${Array.from(pkt).map((v, i) => i + ':' + h2(v)).join(' ')}`;
  const lName = (typeof ledName === 'function') ? ledName(a.led) : (LED_META[a.led]?.name || ('LED ' + a.led));
  $('ledSyncBadge').textContent = `${lName} · ${t('ledBrightShort')} ${a.b0} · ${t('ledSpeedShort')} ${a.b2}`;
  $('ledSyncBadge').className = 'badge on';

  const showOn = (typeof isLedShowActive === 'function') && isLedShowActive();
  if (!showOn && !state.ledUi.dragging && !ledSeqTimer && Date.now() - state.ledUi.lastInteract > 1800) {
    if (a.led >= 0 && a.led <= 7) state.ledUi.id = a.led;
    $('b0Slider').value = clamp(a.b0, 0, 100);
    $('b2Slider').value = clamp(a.b2, 0, 100);
    if (isLedCustom(a.led)) { state.ledUi.rgb = unOrdCol(a.rgb, cfg.ord); updColorUi(); }
    updLedUi();
  }
  applyAmbientLedTheme();
  checkPendingSatisfied();
}

// ================= CHẾ ĐỘ XEM THỬ (CHỈ TRONG CÀI ĐẶT) =================
function buildDemoB1(s) {
  const ts = Date.now() & 0xFFFF;
  const pl = [0x01, s & 0xFF, (ts >> 8) & 0xFF, ts & 0xFF, 0x03, demoSim.pwr ? 1 : 0, demoSim.mode & 0xFF, clamp(Math.round(demoSim.temp + 64), 0, 255), demoSim.lvl & 0xFF, demoSim.b18 & 0xFF, 0x00, demoSim.pwrW & 0xFF];
  const cs = (0xFF - pl.reduce((a, b) => (a + b) & 0xFF, 0)) & 0xFF;
  return new Uint8Array([0x6A, 0xB1, ...cfg.devId, pl.length, ...pl, cs]);
}
function buildDemoB9(s) {
  const ts = Date.now() & 0xFFFF, c = ordCol(demoSim.rgb, cfg.ord);
  const pl = [0x01, s & 0xFF, (ts >> 8) & 0xFF, ts & 0xFF, demoSim.b0 & 0xFF, demoSim.led & 0xFF, demoSim.b2 & 0xFF, c[0], c[1], c[2]];
  const cs = (0xFF - pl.reduce((a, b) => (a + b) & 0xFF, 0)) & 0xFF;
  return new Uint8Array([0x6A, 0xB9, ...cfg.devId, pl.length, ...pl, cs]);
}
function handleDemoTx(pkt) {
  const cmd = pkt[1], s = pkt[10], extra = pkt.slice(13, pkt.length - 1);
  if (cmd === 0xB1) setTimeout(() => onRxBytes(buildDemoB1(s)), 40);
  else if (cmd === 0xB9) setTimeout(() => onRxBytes(buildDemoB9(s)), 40);
  else if (cmd === 0xB4) { demoSim.pwr = extra[0] === 1; setTimeout(() => onRxBytes(buildDemoB1(s)), 65); }
  else if (cmd === 0xB5) { demoSim.mode = extra[0]; setTimeout(() => onRxBytes(buildDemoB1(s)), 65); }
  else if (cmd === 0xB6) { demoSim.lvl = clamp(extra[0], 0, 100); setTimeout(() => onRxBytes(buildDemoB1(s)), 65); }
  else if (cmd === 0xB7) {
    demoSim.b0 = clamp(extra[0] ?? 100, 0, 100);
    demoSim.led = clamp(extra[1] ?? 6, 0, 7);
    demoSim.b2 = clamp(extra[2] ?? 74, 0, 100);
    if (extra.length >= 6 && isLedCustom(demoSim.led)) demoSim.rgb = unOrdCol([extra[3], extra[4], extra[5]], cfg.ord);
    setTimeout(() => onRxBytes(buildDemoB9(s)), 60);
  }
}
function stepDemoPhysics() {
  if (!state.demo) return;
  if (!demoSim.pwr) { demoSim.targetTemp = 27; demoSim.pwrW = 0; demoSim.b18 = 122; }
  else {
    const map = { 0x11: [8, 12], 0x12: [1, 19], 0x13: [-6, 28], 0x14: [-2, 22] };
    if (demoSim.mode === 0x15) { const f = demoSim.lvl / 100; demoSim.targetTemp = 16 - f * 24; demoSim.pwrW = Math.round(6 + f * 30 + (Math.random() - 0.5) * 2); }
    else { const [tt, ww] = map[demoSim.mode] || [0, 18]; demoSim.targetTemp = tt; demoSim.pwrW = Math.max(0, Math.round(ww + (Math.random() - 0.5) * 2)); }
    demoSim.b18 = 147 + Math.round((Math.random() - 0.5) * 2);
  }
  demoSim.temp += (demoSim.targetTemp - demoSim.temp) * 0.22;
}
window.toggleDemo = () => {
  if (state.demo) { stopDemo(); toast(t('toastDemoOff')); return; }
  if (state.connected && state.transport !== 'demo') disconnectBle();
  state.demo = true; state.transport = 'demo'; state.connected = true;
  $('demoPill').style.display = 'inline-block';
  $('demoSwitch').classList.add('is-on');
  setConnUiKey('connDemo', 'demo', true);
  refreshTransportBadge();
  clearInterval(demoSim.timer); demoSim.timer = setInterval(stepDemoPhysics, 850);
  startPoll(); if (state.timer.active || state.timer.pendingOff) onTimerTick(); toast(t('toastDemoOn'));
};
function stopDemo() {
  state.demo = false; clearInterval(demoSim.timer); demoSim.timer = null;
  stopPoll(); stopRamp(); cancelSoftStop(); clearPending(); cancelModeLedSeq(); if (typeof stopLedShow === 'function') stopLedShow(true);
  state.connected = false; state.transport = 'none'; txQueue.length = 0; rxBuf = [];
  $('demoPill').style.display = 'none';
  $('demoSwitch').classList.remove('is-on');
  setConnUiKey('connNone', '', false); refreshTransportBadge();
}

// ================= BẢNG QUÉT BLUETOOTH + KẾT NỐI =================
let scanResults = new Map(), scanStopTimer = null, isScanning = false;
function getSavedDevice() { try { return JSON.parse(localStorage.getItem('th28_last_dev') || 'null'); } catch (_) { return null; } }
function saveLastDevice(deviceId, name) {
  const safeName = name || 'Kiri TH28 Pro Max';
  try { localStorage.setItem('th28_last_dev', JSON.stringify({ deviceId, name: safeName })); } catch (_) {}
  try { window.KiriAndroid?.setSavedDevice?.(deviceId, safeName); } catch (_) {}
}
function rssiBarsHtml(rssi) {
  const lv = rssi >= -60 ? 4 : rssi >= -72 ? 3 : rssi >= -84 ? 2 : 1;
  return `<div style="display:flex;flex-direction:column;align-items:flex-end"><div class="rssi">${[5,8,11,14].map((h,i)=>`<i style="height:${h}px" class="${i<lv?'on':''}"></i>`).join('')}</div><div class="rssi-txt">${rssi} dBm</div></div>`;
}
function openBleSheet() { $('bleSheet').classList.add('show'); renderSavedDevice(); startCapScan(); }
window.closeBleSheet = () => { stopCapScan(); $('bleSheet').classList.remove('show'); };
function renderSavedDevice() {
  const s = getSavedDevice();
  if (!s || !s.deviceId) { $('savedDevWrap').style.display = 'none'; return; }
  $('savedDevWrap').style.display = 'block';
  $('savedDevBox').innerHTML = `<button class="ble-item saved" onclick="haptic();quickConnectSaved()">
    <div><div class="ble-name">${escHtml(s.name)} <span class="badge on">${escHtml(t('bleQuickTag'))}</span></div><div class="ble-id">${escHtml(s.deviceId)}</div></div>
    <span style="font-size:.76rem;font-weight:700;color:#3b82f6">${escHtml(t('bleConnectNow'))}</span>
  </button>`;
}
window.quickConnectSaved = async () => {
  const s = getSavedDevice(); if (!s?.deviceId) return;
  await stopCapScan(); $('bleScanTitle').textContent = t('bleQuickConnecting');
  try { await connectCapDeviceById(s.deviceId, s.name, 5500); closeBleSheet(); toast(t('toastQuickConn', { name: s.name })); }
  catch (e) { log(t('logQuickFail', { msg: e.message || e })); toast(t('toastQuickRetry')); startCapScan(); }
};
window.startCapScan = async () => {
  const ble = window.Capacitor?.Plugins?.BluetoothLe; if (!ble) return;
  await stopCapScan(); scanResults.clear(); renderScanList();
  isScanning = true; $('bleRadar').classList.add('scanning');
  $('bleScanTitle').textContent = t('bleScanningTitle');
  $('bleScanSub').textContent = t('bleScanningSub');
  $('bRescan').textContent = t('bleScanningBtn'); $('bRescan').disabled = true;
  try {
    await ble.initialize({ androidNeverForLocation: true });
    const svc = cfg.svc.toLowerCase();
    const opts = cfg.scanAll ? { allowDuplicates: true } : { services: [svc], allowDuplicates: true };
    await ble.requestLEScan(opts, res => {
      const dev = res?.device || res; if (!dev?.deviceId) return;
      const uuids = (res?.uuids || dev?.uuids || []).map(u => String(u).toLowerCase());
      const isMatch = uuids.includes(svc) || /th28|kiri|piva/i.test(dev.name || res?.localName || '');
      const prev = scanResults.get(dev.deviceId);
      scanResults.set(dev.deviceId, {
        deviceId: dev.deviceId, name: dev.name || res?.localName || prev?.name || '',
        rssi: typeof res?.rssi === 'number' ? res.rssi : (prev?.rssi ?? -95),
        isMatch: isMatch || !!prev?.isMatch
      });
      renderScanList();
    });
    scanStopTimer = setTimeout(stopCapScan, 10000);
  } catch (e) {
    log('Lỗi requestLEScan: ' + (e.message || e)); await stopCapScan();
    $('bleScanTitle').textContent = t('bleScanFailTitle');
    $('bleScanSub').textContent = t('bleScanFailSub');
  }
};
async function stopCapScan() {
  clearTimeout(scanStopTimer); scanStopTimer = null;
  if (isScanning) { isScanning = false; try { await window.Capacitor?.Plugins?.BluetoothLe?.stopLEScan?.(); } catch (_) {} }
  $('bleRadar').classList.remove('scanning');
  $('bRescan').textContent = t('bleRescan'); $('bRescan').disabled = false;
  if (scanResults.size) $('bleScanTitle').textContent = t('bleFoundCount', { n: scanResults.size });
}
function renderScanList() {
  const hideWeak = $('chkHideWeak')?.checked;
  const arr = Array.from(scanResults.values())
    .filter(d => !hideWeak || d.isMatch || d.rssi > -82)
    .sort((a, b) => (b.isMatch - a.isMatch) || (b.rssi - a.rssi));
  if (!arr.length) {
    $('bleScanList').innerHTML = `<div style="text-align:center;padding:18px;font-size:.78rem;color:var(--mut)">${escHtml(isScanning ? t('bleEmptyScanning') : t('bleEmptyIdle'))}</div>`;
    return;
  }
  $('bleScanList').innerHTML = arr.map(d => {
    const tail = d.deviceId.slice(-5).toUpperCase();
    const dispName = d.name || (d.isMatch ? 'Kiri TH28 Pro Max' : t('bleGenericDev', { tail }));
    const tag = d.isMatch ? '<span class="badge on">Kiri TH28</span>' : '';
    return `<button class="ble-item ${d.isMatch ? 'match' : ''}" onclick="haptic();pickCapDevice('${escHtml(d.deviceId)}','${escHtml(dispName)}')">
      <div style="min-width:0"><div class="ble-name">${escHtml(dispName)} ${tag}</div><div class="ble-id">${escHtml(d.deviceId)}</div></div>
      ${rssiBarsHtml(d.rssi)}
    </button>`;
  }).join('');
}
window.pickCapDevice = async (deviceId, name) => {
  await stopCapScan(); $('bleScanTitle').textContent = t('blePairing', { name });
  try { await connectCapDeviceById(deviceId, name, 12000); closeBleSheet(); toast(t('toastConnOk')); }
  catch (e) { log(t('logPairErr', { msg: e.message || e })); toast(t('toastPairErr', { msg: e.message || e })); $('bleScanTitle').textContent = t('blePairFail'); }
};
window.fallbackSystemScan = async () => {
  await stopCapScan(); $('bleSheet').classList.remove('show');
  const info = detectTransportLabel();
  try {
    if (info.type === 'capacitor') await connectCapacitorSystemDialog();
    else if (info.type === 'web') await connectWebBle();
    toast(t('toastConnOk'));
  } catch (e) { setConnUiKey('connErr', 'err', false); log(t('logConnErr', { msg: e.message || e })); toast(t('toastErr', { msg: e.message || e })); }
};

let lastConnUi = { key: 'connNone', vars: null, rawTxt: null, dotCls: '', isConn: false };
function setConnUiKey(key, dotCls, isConn, vars = null) {
  lastConnUi = { key, vars, rawTxt: null, dotCls: dotCls || '', isConn: !!isConn };
  renderConnUi();
}
function setConnUi(txt, dotCls, isConn) {
  lastConnUi = { key: null, vars: null, rawTxt: txt, dotCls: dotCls || '', isConn: !!isConn };
  renderConnUi();
}
function renderConnUi() {
  const txt = lastConnUi.key ? t(lastConnUi.key, lastConnUi.vars) : lastConnUi.rawTxt;
  if ($('badgeTxt')) $('badgeTxt').textContent = txt;
  if ($('connDot')) $('connDot').className = 'dot' + (lastConnUi.dotCls ? ' ' + lastConnUi.dotCls : '');
  const realConn = lastConnUi.isConn && !state.demo;
  const btn = $('bConnTop');
  if (btn) {
    const armed = realConn && Date.now() <= discArmUntil;
    if (!armed) discArmUntil = 0;
    btn.textContent = armed ? t('btnConfirmDisc') : (realConn ? t('btnDisc') : t('btnConnect'));
    btn.classList.toggle('disc', realConn);
    btn.classList.toggle('arm', armed);
  }
}

function startPoll(intervalMs = 850) {
  stopPoll();
  if (!$('chkPoll').checked || (!state.connected && !state.demo)) return;
  enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { quiet: true }).catch(() => {});
  if (intervalMs <= 2000) enqueueCmd(cfg.pollCmdB9, cfg.pollExtB9, { quiet: true }).catch(() => {});
  pollTimer = setInterval(() => {
    if ((!state.connected && !state.demo) || !$('chkPoll').checked) return;
    if (Date.now() < pollYieldUntil) return;
    if (intervalMs > 2000) { enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { quiet: true }).catch(() => {}); return; }
    if (pollTog) enqueueCmd(cfg.pollCmdB9, cfg.pollExtB9, { quiet: true }).catch(() => {});
    else enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { quiet: true }).catch(() => {});
    pollTog = !pollTog;
  }, intervalMs);
}
function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
window.onPollToggle = () => $('chkPoll').checked ? startPoll() : stopPoll();

document.addEventListener('visibilitychange', () => {
  const hidden = document.hidden;
  document.body.classList.toggle('app-paused', hidden);
  if (typeof onLedShowVisibilityChange === 'function') onLedShowVisibilityChange(hidden);
  if (!hidden && typeof nativeConsumeTimerFired === 'function') {
    const nf = nativeConsumeTimerFired();
    if (nf?.confirmed) {
      cancelSleepTimer(true);
      log(t('logTimerNativeConfirmed'));
      toast(t('toastTimerDone'));
    } else if (nf?.fired) {
      state.timer.pendingOff = true;
      state.timer.active = false;
      persistTimer();
    }
  }
  if (!state.connected && !state.demo) {
    if (!hidden && (state.timer.active || state.timer.pendingOff)) onTimerTick();
    return;
  }
    if (hidden) {
    if (state.timer.active || state.timer.pendingOff) startPoll(3000);
    else if ($('chkPoll')?.checked) startPoll(3000);
  } else {
    if ($('chkPoll')?.checked) startPoll(850);
    if (state.timer.active || state.timer.pendingOff) onTimerTick();
  }
});

async function connectCustomBridge() {
  const nb = window.KiriNativeBridge; state.transport = 'custom';
  setConnUiKey('connScanning', 'warn', false);
  const res = await nb.connect({
    service: cfg.svc, writeChar: cfg.wrt, notifyChar: cfg.ntf, scanAll: cfg.scanAll,
    onNotify: data => onRxBytes(toUint8Array(data)), onDisconnect: () => onUnexpectedDisconnect()
  });
  state.connected = true; rxBuf = []; reconnAttempts = 0;
  setConnUiKey('connOk', 'on', true); log('Kết nối Native Bridge OK: ' + (res?.name || 'TH28 Pro Max')); startPoll(); if (state.timer.active || state.timer.pendingOff) onTimerTick();
}
async function cleanupCapListeners() { while (capListeners.length) { const l = capListeners.pop(); try { await l?.remove?.(); } catch (_) {} } }
async function connectCapDeviceById(deviceId, name, timeout = 12000) {
  const ble = window.Capacitor.Plugins.BluetoothLe;
  const svc = cfg.svc.toLowerCase(), ntf = cfg.ntf.toLowerCase();
  state.transport = 'capacitor'; capDeviceId = deviceId;
  await cleanupCapListeners();
  if (typeof ble.addListener === 'function') {
    capListeners.push(await ble.addListener(`disconnected|${capDeviceId}`, () => onUnexpectedDisconnect()));
    capListeners.push(await ble.addListener(`notification|${capDeviceId}|${svc}|${ntf}`, ev => onRxBytes(toUint8Array(ev?.value ?? ev))));
  }
  setConnUiKey('connPairing', 'warn', false);
  await ble.connect({ deviceId: capDeviceId, timeout });
  try { await ble.startNotifications({ deviceId: capDeviceId, service: svc, characteristic: ntf }); }
  catch (_) { await ble.startNotifications({ deviceId: capDeviceId, service: svc, characteristic: ntf }, val => onRxBytes(toUint8Array(val))); }
  state.connected = true; rxBuf = []; reconnAttempts = 0;
  saveLastDevice(capDeviceId, name);
     try {
    const sub = cfg.lang === 'en'
      ? `Connected: ${name || capDeviceId}`
      : `Đang kết nối: ${name || capDeviceId}`;
    window.KiriAndroid?.startKeepAlive?.('Kiri TH28 Pro Max', sub);
  } catch (_) {}
   
  setConnUiKey('connOk', 'on', true); log(`Kết nối Capacitor BLE OK: ${name || capDeviceId}`); startPoll(); if (state.timer.active || state.timer.pendingOff) onTimerTick();
}
async function connectCapacitorSystemDialog() {
  const ble = window.Capacitor.Plugins.BluetoothLe, svc = cfg.svc.toLowerCase();
  setConnUiKey('connScanning', 'warn', false);
  await ble.initialize({ androidNeverForLocation: true });
  const reqOpts = cfg.scanAll ? { optionalServices: [svc] } : { services: [svc], optionalServices: [svc] };
  const dev = await ble.requestDevice(reqOpts);
  if (!dev?.deviceId) throw new Error('Chưa chọn thiết bị');
  await connectCapDeviceById(dev.deviceId, dev.name || 'Kiri TH28 Pro Max', 12000);
}
async function attachWebGatt(device) {
  const srv = await device.gatt.connect(), svc = await srv.getPrimaryService(cfg.svc);
  wChar = await svc.getCharacteristic(cfg.wrt); nChar = await svc.getCharacteristic(cfg.ntf);
  nChar.removeEventListener('characteristicvaluechanged', onWebNotify);
  await nChar.startNotifications(); nChar.addEventListener('characteristicvaluechanged', onWebNotify);
  state.connected = true; state.transport = 'web'; rxBuf = []; reconnAttempts = 0;
  setConnUiKey('connOk', 'on', true); log('Kết nối Web BLE OK: ' + (device.name || 'TH28 Pro Max')); startPoll(); if (state.timer.active || state.timer.pendingOff) onTimerTick();
}
function onWebNotify(ev) { onRxBytes(toUint8Array(ev.target.value)); }
async function connectWebBle() {
  if (!navigator.bluetooth) throw new Error('Không hỗ trợ Web Bluetooth — mở bằng APK Android hoặc Chrome HTTPS');
  setConnUiKey('connScanning', 'warn', false);
  const reqOpts = cfg.scanAll ? { acceptAllDevices: true, optionalServices: [cfg.svc] } : { filters: [{ services: [cfg.svc] }], optionalServices: [cfg.svc] };
  webDev = await navigator.bluetooth.requestDevice(reqOpts);
  webDev.removeEventListener('gattserverdisconnected', onUnexpectedDisconnect);
  webDev.addEventListener('gattserverdisconnected', onUnexpectedDisconnect);
  await attachWebGatt(webDev);
}
function scheduleReconnect() {
  if (userDisconnected || !cfg.autoReconn || state.demo) return;
  const delays = [1500, 3000, 5000, 8000, 12000];
    if (reconnAttempts >= delays.length) {
    try { window.KiriAndroid?.stopKeepAlive?.(); } catch (_) {}
    setConnUiKey('connLost', 'err', false);
    return;
  }
  const wait = delays[reconnAttempts++];
  setConnUiKey('connReconn', 'warn', false, { a: reconnAttempts, b: delays.length });
  clearTimeout(reconnTimer);
  reconnTimer = setTimeout(async () => {
    try {
      if (state.transport === 'web' && webDev) await attachWebGatt(webDev);
      else if (state.transport === 'capacitor' && capDeviceId) await connectCapDeviceById(capDeviceId, getSavedDevice()?.name, 10000);
      else if (state.transport === 'custom' && window.KiriNativeBridge?.reconnect) {
        await window.KiriNativeBridge.reconnect(); state.connected = true; rxBuf = []; reconnAttempts = 0; setConnUiKey('connOk', 'on', true); startPoll(); if (state.timer.active || state.timer.pendingOff) onTimerTick();
      }
    } catch (e) { log('Tự kết nối lại lỗi: ' + (e.message || e)); scheduleReconnect(); }
  }, wait);
}
function onUnexpectedDisconnect() {
  stopPoll(); stopRamp(); cancelSoftStop(); clearPending(); cancelModeLedSeq(); if (typeof stopLedShow === 'function') stopLedShow(true);
  state.connected = false; wChar = null; nChar = null; txQueue.length = 0;
  if (userDisconnected) setConnUiKey('connDisc', '', false);
  else { log(t('logBleDropped')); scheduleReconnect(); }
}
async function disconnectBle() {
  userDisconnected = true; clearTimeout(reconnTimer);
  stopPoll(); stopRamp(); cancelSoftStop(); clearPending(); cancelModeLedSeq(); if (typeof stopLedShow === 'function') stopLedShow(true);
  try {
    if (state.transport === 'custom') await window.KiriNativeBridge?.disconnect?.();
    else if (state.transport === 'capacitor' && capDeviceId) { await cleanupCapListeners(); await window.Capacitor.Plugins.BluetoothLe.disconnect({ deviceId: capDeviceId }); }
    else if (webDev?.gatt?.connected) webDev.gatt.disconnect();
  } catch (_) {}
  state.connected = false; wChar = null; nChar = null; txQueue.length = 0;
     try { window.KiriAndroid?.stopKeepAlive?.(); } catch (_) {}

  setConnUiKey('connDisc', '', false); log(t('logBleDiscUser'));
}
window.onConnectClick = async () => {
  haptic();
  if (state.demo) stopDemo();
  if (state.connected) {
    if (Date.now() > discArmUntil) {
      discArmUntil = Date.now() + 2600;
      renderConnUi();
      setTimeout(() => { if (state.connected && Date.now() >= discArmUntil) renderConnUi(); }, 2700);
      return;
    }
    await disconnectBle(); toast(t('toastDisc')); return;
  }
  userDisconnected = false; clearTimeout(reconnTimer);
  const info = detectTransportLabel();
  try {
    if (info.type === 'capacitor') { openBleSheet(); return; }
    if (info.type === 'custom') await connectCustomBridge();
    else if (info.type === 'web') await connectWebBle();
    else throw new Error(t('errNoBridge'));
    toast(t('toastConnOk'));
  } catch (e) { setConnUiKey('connErr', 'err', false); log(t('logConnErr', { msg: e.message || e })); toast(t('toastErr', { msg: e.message || e })); }
};
window.addEventListener('kiri-native-timer-fired', () => {
  if (typeof onNativeTimerAlarm === 'function') {
    onNativeTimerAlarm();
    return;
  }
  if (state.connected || state.demo) {
    enqueueCmd(0xB4, [0], { priority: true, coalesce: false }).catch(() => {});
  }
  if (typeof cancelSleepTimer === 'function') cancelSleepTimer(true);
});
