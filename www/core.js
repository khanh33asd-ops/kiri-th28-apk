/* =====================================================================
   KIRI TH28 PRO MAX — core.js (v2.0.0)
   State Store 1 chiều (BLE -> Store -> UI), Điều khiển sò, Soft Stop,
   Hẹn giờ ngủ nền, Charger Analyzer (USB-PD 5/9/12/15/20V + sụt áp),
   Chế độ AFK/Treo máy, Bảo vệ quá nhiệt độc lập, Biểu đồ 0°C + Tooltip,
   Developer Mode ẩn + Java Crash Log, Đa ngôn ngữ VI/EN, Liquid Glass.
   ===================================================================== */

const APP_VERSION = '2.0.0';
const GITHUB_REPO = 'khanh33asd-ops/kiri-th28-apk';
const CFG_KEY = 'kiri_th28_cfg_v3';
const PRESETS_KEY = 'kiri_th28_presets_v3';
const TIMER_KEY = 'kiri_th28_timer_v3';
const DEV_MODE_KEY = 'kiri_th28_dev_mode_v2';

const DEFAULT_CFG = {
  lang: 'vi',
  theme: 'system',
  oledBlack: true,
  haptic: true,
  svc: '0000ffe0-0000-1000-8000-00805f9b34fb',
  wrt: '0000ffe1-0000-1000-8000-00805f9b34fb',
  ntf: '0000ffe1-0000-1000-8000-00805f9b34fb',
  devId: '0A0300002796',
  txWriteMode: 'writeWithoutResponse',
  ord: 'RGB',
  tempEncoding: 'offset40',
  tempCal: 0,
  pollMs: 1200,
  scanAll: false,
  autoReconn: true,
  softStop: true,
  modeLedSync: true,
  bgLedShow: true,
  noStrobe: false,
  showSpeed: 1.0,
  overheatC: 38,
  iceWarnC: 2,
  sagWarnV: 0.9,
  looseCableWarn: true,
  alertEnabled: true,
  lastAddr: '',
  lastName: ''
};

const DEFAULT_PRESETS = [
  { id: 'p_afk',   name: 'Đêm / AFK',    mode: 0x15, level: 50,  ledB0: 0,   ledId: 6, rgb: [0, 210, 255] },
  { id: 'p_game',  name: 'Chiến Game',   mode: 0x13, level: 100, ledB0: 100, ledId: 2, rgb: [255, 42, 60] },
  { id: 'p_ai',    name: 'AI Thông minh',mode: 0x14, level: 70,  ledB0: 85,  ledId: 6, rgb: [0, 210, 255] },
  { id: 'p_quiet', name: 'Êm / Xem phim',mode: 0x11, level: 35,  ledB0: 40,  ledId: 5, rgb: [0, 240, 140] }
];

const MODE_LABELS = {
  0x11: { vi: 'Mức 1 · Êm',     en: 'L1 · Quiet',   short: 'L1', approxLvl: 35 },
  0x12: { vi: 'Mức 2 · Mát',    en: 'L2 · Cool',    short: 'L2', approxLvl: 65 },
  0x13: { vi: 'Turbo · Tối đa', en: 'Turbo · Max',  short: 'MAX',approxLvl: 100 },
  0x14: { vi: 'AI · Tự động',   en: 'AI · Smart',   short: 'AI', approxLvl: 70 },
  0x15: { vi: 'Tùy chỉnh %',    en: 'Custom %',     short: '%',  approxLvl: 50 }
};

const COLOR_ORDERS = ['RGB', 'GRB', 'BGR', 'RBG', 'GBR', 'BRG'];
const PD_RAILS = [5, 9, 12, 15, 20];

const I18N = {
  vi: {
    tabCtrl: 'Điều khiển',
    tabLed: 'Đèn LED',
    tabStats: 'Phân tích',
    tabSet: 'Cài đặt',
    connDisconnected: 'Chưa kết nối',
    connConnecting: 'Đang kết nối...',
    connReconnecting: 'Đang kết nối lại...',
    connDemo: 'Đang mô phỏng (Demo)',
    btnConnect: 'Kết nối',
    btnDisconnect: 'Ngắt',
    btnScan: 'Quét sò',
    btnDemo: 'Demo',
    pwrOn: 'ĐANG LÀM LẠNH',
    pwrOff: 'ĐANG TẮT',
    pwrStandby: 'CHỜ KẾT NỐI',
    needConnect: 'Hãy kết nối sò trước (hoặc bật Demo)',
    bleConnectedToast: 'Đã kết nối ',
    bleLostToast: 'Mất kết nối BLE',
    bleNoSupport: 'Trình duyệt không hỗ trợ Web Bluetooth',
    bleScanning: 'Đang quét thiết bị BLE...',
    bleFoundCount: 'Tìm thấy thiết bị:',
    bleTapScan: 'Nhấn Quét lại để tìm sò lạnh',
    bleScanningHint: 'Đang tìm DS / Kiri TH28 gần đây...',
    bleNoDevice: 'Chưa thấy thiết bị nào. Hãy cấp nguồn cho sò hoặc bật "Hiện mọi thiết bị".',
    bleConnectErr: 'Lỗi kết nối: ',
    demoOn: 'Đã bật chế độ Demo mô phỏng',
    demoOff: 'Đã tắt chế độ Demo',
    modeTitle: 'Chế độ làm lạnh',
    levelTitle: 'Công suất quạt / sò (0–100%)',
    afkTitle: 'Chế độ Treo máy / AFK qua đêm',
    afkDesc: 'Tắt LED, chạy mức êm 55%, tự bảo vệ quá nhiệt & báo lỏng cáp',
    afkOn: 'Đang bật AFK',
    afkOff: 'Bật AFK 1 chạm',
    presetsTitle: 'Cấu hình nhanh (Presets)',
    timerTitle: 'Hẹn giờ tắt ngủ',
    timerOff: 'Chưa hẹn giờ',
    timerRemaining: 'Tắt sau',
    softStopActive: 'Đang hạ tải Soft Stop...',
    chargerTitle: 'Phân tích Củ sạc & Cáp (USB-PD)',
    chartTitle: 'Biểu đồ Nhiệt độ & Công suất',
    alertTitle: 'Giám sát An toàn (4 lớp)',
    alertAck: 'Tắt báo',
    alertOverheatLock: 'Quá nhiệt nguy hiểm — không thể tắt báo khi nhiệt độ còn cao!',
    updCheck: 'Kiểm tra bản mới',
    updChecking: 'Đang kiểm tra...',
    updLatest: 'Bạn đang dùng bản mới nhất',
    updAvail: 'Có bản mới',
    updErr: 'Không kiểm tra được (lỗi mạng)',
    csvExported: 'Đã xuất CSV',
    csvCopied: 'Đã sao chép CSV',
    csvEmpty: 'Chưa có dữ liệu phiên để xuất',
    devUnlocked: 'Đã mở Developer Mode',
    devLocked: 'Đã ẩn Developer Mode',
    logTimerNativeConfirmed: 'Native đã xác nhận tắt sò (B1 pwr=false) thành công.'
  },
  en: {
    tabCtrl: 'Control',
    tabLed: 'LED',
    tabStats: 'Analytics',
    tabSet: 'Settings',
    connDisconnected: 'Disconnected',
    connConnecting: 'Connecting...',
    connReconnecting: 'Reconnecting...',
    connDemo: 'Demo Simulation',
    btnConnect: 'Connect',
    btnDisconnect: 'Disconnect',
    btnScan: 'Scan',
    btnDemo: 'Demo',
    pwrOn: 'COOLING ACTIVE',
    pwrOff: 'POWER OFF',
    pwrStandby: 'DISCONNECTED',
    needConnect: 'Connect cooler first (or enable Demo)',
    bleConnectedToast: 'Connected: ',
    bleLostToast: 'BLE connection lost',
    bleNoSupport: 'Browser does not support Web Bluetooth',
    bleScanning: 'Scanning BLE devices...',
    bleFoundCount: 'Devices found:',
    bleTapScan: 'Tap Rescan to find cooler',
    bleScanningHint: 'Looking for DS / Kiri TH28 nearby...',
    bleNoDevice: 'No devices found. Power on cooler or enable "Show all devices".',
    bleConnectErr: 'Connect error: ',
    demoOn: 'Demo simulation enabled',
    demoOff: 'Demo simulation stopped',
    modeTitle: 'Cooling Mode',
    levelTitle: 'Cooling Power (0–100%)',
    afkTitle: 'Overnight Game / AFK Mode',
    afkDesc: 'Dims LED to 0, quiet 55% balance, overheat & loose-cable guard',
    afkOn: 'AFK Active',
    afkOff: '1-Tap AFK',
    presetsTitle: 'Quick Presets',
    timerTitle: 'Sleep Timer',
    timerOff: 'No timer',
    timerRemaining: 'Off in',
    softStopActive: 'Soft Stop ramping down...',
    chargerTitle: 'Charger & Cable Analyzer (USB-PD)',
    chartTitle: 'Temperature & Power Chart',
    alertTitle: 'Safety Guard (4 Layers)',
    alertAck: 'Dismiss',
    alertOverheatLock: 'Critical overheat — cannot dismiss while temperature stays high!',
    updCheck: 'Check updates',
    updChecking: 'Checking...',
    updLatest: 'You are on the latest version',
    updAvail: 'Update available',
    updErr: 'Update check failed (network)',
    csvExported: 'CSV exported',
    csvCopied: 'CSV copied',
    csvEmpty: 'No session data to export',
    devUnlocked: 'Developer Mode unlocked',
    devLocked: 'Developer Mode hidden',
    logTimerNativeConfirmed: 'Native confirmed cooler OFF (B1 pwr=false).'
  }
};

// ================= SHARED STORE =================

const $ = id => document.getElementById(id);

function clamp(v, lo, hi) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function clampFloat(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function t(key) {
  const lang = cfg?.lang === 'en' ? 'en' : 'vi';
  return I18N[lang]?.[key] || I18N.vi[key] || key;
}

function tr(vi, en) {
  return cfg?.lang === 'en' ? en : vi;
}

window.toggleDemo = function () {
  if (state.demo) {
    if (typeof stopDemo === 'function') stopDemo();
  } else {
    if (typeof startDemo === 'function') startDemo();
  }
};

window.quickReconnectLast = function () {
  if (!cfg.lastAddr) {
    toast(tr('Chưa có thiết bị đã lưu — hãy quét mới', 'No saved device yet — scan first'));
    return;
  }
  if (typeof closeBleSheet === 'function') closeBleSheet();
  if (typeof connectBleDevice === 'function') connectBleDevice(cfg.lastAddr, cfg.lastName || 'Kiri TH28');
};

const cfg = Object.assign({}, DEFAULT_CFG);

const state = {
  tab: 'ctrl',
  connected: false,
  reconnecting: false,
  demo: false,
  scanning: false,
  bleStatus: 'disconnected',
  devAddr: '',
  devName: '',
  afkActive: false,
  devMode: false,
  actual: {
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
  },
  optimistic: null,
  lastB1Raw: null,
  prevB1Raw: null,
  turboSnapBefore: null,
  turboSnapAfter: null,
  lastB9Raw: null,
  csvRows: [],
  chartPts: [],
  ledUi: {
    id: 6,
    rgb: [0, 210, 255],
    dragging: false,
    lastInteract: 0
  },
  stats: {
    txCount: 0,
    rxCount: 0,
    badCs: 0,
    badLen: 0,
    badOther: 0,
    lastRttMs: 0,
    rttAvgMs: 0,
    minTemp: null,
    maxTemp: null,
    maxW: 0,
    avgWAcc: 0,
    avgWSamples: 0,
    activeSec: 0,
    lastTickTs: 0,
    whTotal: 0
  },
  charger: {
    rails: {},
    currentRail: null,
    lastVolt: 0,
    sagV: 0,
    grade: '--',
    looseTicks: 0
  },
  alerts: {
    overheat: false,
    ice: false,
    looseCable: false,
    voltSag: false,
    ackNonCritical: false,
    lastOverheatCutAt: 0
  },
  timer: {
    endAt: 0,
    fired: false,
    confirmed: false,
    lastRetryAt: 0
  },
  presets: DEFAULT_PRESETS.slice(),
  logs: []
};

// ================= 6 COLOR ORDERS (RGB/GRB/BGR/RBG/GBR/BRG) =================

function ordCol(rgb, ord = 'RGB') {
  const [r, g, b] = [clamp(rgb?.[0] ?? 0, 0, 255), clamp(rgb?.[1] ?? 0, 0, 255), clamp(rgb?.[2] ?? 0, 0, 255)];
  switch (String(ord || 'RGB').toUpperCase()) {
    case 'GRB': return [g, r, b];
    case 'BGR': return [b, g, r];
    case 'RBG': return [r, b, g];
    case 'GBR': return [g, b, r];
    case 'BRG': return [b, r, g];
    default:    return [r, g, b];
  }
}

function unOrdCol(raw, ord = 'RGB') {
  const [a, b, c] = [clamp(raw?.[0] ?? 0, 0, 255), clamp(raw?.[1] ?? 0, 0, 255), clamp(raw?.[2] ?? 0, 0, 255)];
  switch (String(ord || 'RGB').toUpperCase()) {
    case 'GRB': return [b, a, c];
    case 'BGR': return [c, b, a];
    case 'RBG': return [a, c, b];
    case 'GBR': return [c, a, b];
    case 'BRG': return [b, c, a];
    default:    return [a, b, c];
  }
}

// ================= VERSION & SEMVER =================

function parseSemver(v) {
  const clean = String(v || '').trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map(n => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(remote, local) {
  const r = parseSemver(remote);
  const l = parseSemver(local);
  for (let i = 0; i < 3; i++) {
    if (r[i] !== l[i]) return r[i] > l[i];
  }
  return false;
}

// ================= HAPTIC, TOAST, LOG, RANGE PAINT =================

function haptic(ms = 12) {
  if (!cfg.haptic) return;
  try { navigator.vibrate?.(ms); } catch (_) {}
}

let toastTimer = null;
function toast(msg, dur = 2400) {
  const el = $('toast');
  if (!el || !msg) return;
  el.textContent = String(msg);
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    toastTimer = null;
  }, dur);
}

function logMsg(msg, level = 'info') {
  const now = new Date();
  const ts = now.toTimeString().slice(0, 8);
  state.logs.push({ ts, msg: String(msg), level });
  if (state.logs.length > 180) state.logs.shift();
  const box = $('devLogBox');
  if (box && state.devMode) {
    box.textContent = state.logs.slice(-60).map(l => `[${l.ts}] ${l.msg}`).join('\n');
    box.scrollTop = box.scrollHeight;
  }
}

function paintRangeRaf(el) {
  if (!el) return;
  requestAnimationFrame(() => {
    const min = Number(el.min) || 0;
    const max = Number(el.max) || 100;
    const val = Number(el.value);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--pct', Math.max(0, Math.min(100, pct)).toFixed(1) + '%');
  });
}

// ================= CONFIG LOAD / SAVE =================

function numOrFallback(rawVal, fallback, lo, hi, asFloat = false) {
  if (rawVal === '' || rawVal === null || rawVal === undefined) return fallback;
  const n = Number(rawVal);
  if (!Number.isFinite(n)) return fallback;
  return asFloat ? clampFloat(n, lo, hi) : clamp(n, lo, hi);
}

function loadCfg() {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.assign(cfg, DEFAULT_CFG, parsed);
      }
    }
  } catch (_) {}

  if (!COLOR_ORDERS.includes(String(cfg.ord || '').toUpperCase())) cfg.ord = 'RGB';
  cfg.showSpeed = clampFloat(cfg.showSpeed ?? 1.0, 0.5, 1.5);
  cfg.pollMs = clamp(cfg.pollMs ?? 1200, 600, 5000);
  cfg.overheatC = clamp(cfg.overheatC ?? 38, 30, 55);
  cfg.iceWarnC = clamp(cfg.iceWarnC ?? 2, -10, 15);
  cfg.sagWarnV = clampFloat(cfg.sagWarnV ?? 0.9, 0.3, 3.0);
  cfg.tempCal = clampFloat(cfg.tempCal ?? 0, -10, 10);

  try {
    const rawP = localStorage.getItem(PRESETS_KEY);
    if (rawP) {
      const arr = JSON.parse(rawP);
      if (Array.isArray(arr) && arr.length) state.presets = arr;
    }
  } catch (_) {}

  try {
    state.devMode = localStorage.getItem(DEV_MODE_KEY) === '1';
  } catch (_) {
    state.devMode = false;
  }
}

function saveCfg(showToast = false) {
  try {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  } catch (_) {}
  if (typeof syncNativeConfig === 'function') syncNativeConfig();
  if (showToast) toast(tr('Đã lưu cài đặt', 'Settings saved'));
}

function savePresets() {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(state.presets));
  } catch (_) {}
}

function syncSettingsInputsFromCfg() {
  if ($('selLang')) $('selLang').value = cfg.lang;
  if ($('selTheme')) $('selTheme').value = cfg.theme;
  if ($('chkOled')) $('chkOled').checked = !!cfg.oledBlack;
  if ($('chkHaptic')) $('chkHaptic').checked = cfg.haptic !== false;
  if ($('chkAutoReconn')) $('chkAutoReconn').checked = cfg.autoReconn !== false;
  if ($('chkSoftStop')) $('chkSoftStop').checked = cfg.softStop !== false;
  if ($('chkModeLedSync')) $('chkModeLedSync').checked = cfg.modeLedSync !== false;
  if ($('chkBgLedShow')) $('chkBgLedShow').checked = cfg.bgLedShow !== false;
  if ($('chkScanAll')) $('chkScanAll').checked = !!cfg.scanAll;
  if ($('chkAlertOn')) $('chkAlertOn').checked = cfg.alertEnabled !== false;
  if ($('chkLooseWarn')) $('chkLooseWarn').checked = cfg.looseCableWarn !== false;
  if ($('inpOverheatC')) $('inpOverheatC').value = String(cfg.overheatC);
  if ($('inpIceWarnC')) $('inpIceWarnC').value = String(cfg.iceWarnC);
  if ($('inpSagWarnV')) $('inpSagWarnV').value = String(cfg.sagWarnV);
  if ($('inpTempCal')) $('inpTempCal').value = String(cfg.tempCal);
  if ($('selTempEnc')) $('selTempEnc').value = cfg.tempEncoding || 'offset40';
  if ($('inpPollMs')) $('inpPollMs').value = String(cfg.pollMs);
  if ($('selTxMode')) $('selTxMode').value = cfg.txWriteMode || 'writeWithoutResponse';
  if ($('inpDevId')) $('inpDevId').value = cfg.devId || '0A0300002796';
  if ($('inpSvcUuid')) $('inpSvcUuid').value = cfg.svc;
  if ($('inpWrtUuid')) $('inpWrtUuid').value = cfg.wrt;
  if ($('inpNtfUuid')) $('inpNtfUuid').value = cfg.ntf;
  if ($('colorOrd')) $('colorOrd').value = cfg.ord || 'RGB';
}

window.onSettingChange = function () {
  cfg.lang = $('selLang')?.value === 'en' ? 'en' : 'vi';
  cfg.theme = $('selTheme')?.value || 'system';
  cfg.oledBlack = !!$('chkOled')?.checked;
  cfg.haptic = $('chkHaptic')?.checked !== false;
  cfg.autoReconn = $('chkAutoReconn')?.checked !== false;
  cfg.softStop = $('chkSoftStop')?.checked !== false;
  cfg.modeLedSync = $('chkModeLedSync')?.checked !== false;
  cfg.bgLedShow = $('chkBgLedShow')?.checked !== false;
  cfg.scanAll = !!$('chkScanAll')?.checked;
  cfg.alertEnabled = $('chkAlertOn')?.checked !== false;
  cfg.looseCableWarn = $('chkLooseWarn')?.checked !== false;

  cfg.overheatC = numOrFallback($('inpOverheatC')?.value, cfg.overheatC, 30, 55, false);
  cfg.iceWarnC = numOrFallback($('inpIceWarnC')?.value, cfg.iceWarnC, -10, 15, false);
  cfg.sagWarnV = numOrFallback($('inpSagWarnV')?.value, cfg.sagWarnV, 0.3, 3.0, true);
  cfg.tempCal = numOrFallback($('inpTempCal')?.value, cfg.tempCal, -10, 10, true);
  cfg.tempEncoding = $('selTempEnc')?.value === 'int8' ? 'int8' : 'offset40';
  cfg.pollMs = numOrFallback($('inpPollMs')?.value, cfg.pollMs, 600, 5000, false);
  cfg.txWriteMode = $('selTxMode')?.value === 'writeWithResponse' ? 'writeWithResponse' : 'writeWithoutResponse';

  const rawId = String($('inpDevId')?.value || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (rawId.length === 12) cfg.devId = rawId;
  if ($('inpSvcUuid')?.value?.trim()) cfg.svc = $('inpSvcUuid').value.trim();
  if ($('inpWrtUuid')?.value?.trim()) cfg.wrt = $('inpWrtUuid').value.trim();
  if ($('inpNtfUuid')?.value?.trim()) cfg.ntf = $('inpNtfUuid').value.trim();

  applyTheme();
  applyI18n();
  saveCfg(false);
  if (state.connected && typeof startPollLoop === 'function') startPollLoop();
  if (typeof buildLedButtons === 'function') buildLedButtons();
  renderFromTruth();
};

window.toggleAlertCard = function () {
  cfg.alertEnabled = !cfg.alertEnabled;
  if ($('chkAlertOn')) $('chkAlertOn').checked = cfg.alertEnabled;
  saveCfg(false);
  renderSafetyUi();
};

// ================= THEME, LANGUAGE & NAVIGATION =================

function applyTheme() {
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = cfg.theme === 'dark' || (cfg.theme === 'system' && prefersDark);
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  document.documentElement.dataset.oled = (isDark && cfg.oledBlack) ? '1' : '0';
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const k = el.dataset.i18n;
    if (k) el.textContent = t(k);
  });
  updConnUi();
  updVersionDom();
  renderPresets();
  renderAfkUi();
  renderSafetyUi();
  renderChargerUi();
  updTimerUi();
}

function updVersionDom() {
  const vTxt = 'v' + APP_VERSION;
  if ($('hdrVer')) $('hdrVer').textContent = vTxt;
  if ($('verBadge')) $('verBadge').textContent = vTxt;
  if ($('footVer')) $('footVer').textContent = 'Kiri TH28 Pro Max · ' + vTxt;
  if ($('btnCheckUpd') && !$('btnCheckUpd').disabled) {
    $('btnCheckUpd').textContent = t('updCheck');
  }
}

window.switchTab = function (tab) {
  state.tab = tab;
  document.querySelectorAll('.tab-pane').forEach(p => {
    p.classList.toggle('active', p.id === 'tab-' + tab);
  });
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  if (tab === 'stats') {
    setTimeout(() => drawChart(), 40);
  }
  if (tab === 'led' && typeof updColorUi === 'function') {
    updColorUi();
  }
};

// ================= BATTERY OPTIMIZATION (TOP-LEVEL SCOPE!) =================

async function nativeIsIgnoringBattery() {
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (!native?.isIgnoringBatteryOptimizations) return null;
  try {
    const res = await native.isIgnoringBatteryOptimizations();
    return !!res?.ignoring;
  } catch (_) {
    return null;
  }
}

async function nativeRequestBatteryExemption() {
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (!native?.requestBatteryOptimizationExemption) return false;
  try {
    await native.requestBatteryOptimizationExemption();
    return true;
  } catch (_) {
    return false;
  }
}

window.openBatteryOptSettings = async function () {
  haptic();
  const ok = await nativeRequestBatteryExemption();
  if (!ok) {
    toast(tr(
      'Vào Cài đặt Android → Ứng dụng → Kiri TH28 → Pin → Không hạn chế',
      'Open Android Settings → Apps → Kiri TH28 → Battery → Unrestricted'
    ));
  }
  setTimeout(refreshBatteryOptUi, 1200);
};

async function refreshBatteryOptUi() {
  const ignoring = await nativeIsIgnoringBattery();
  const badge = $('batOptStatus');
  if (!badge) return;
  if (ignoring === null) {
    badge.textContent = tr('Chỉ dùng trên bản APK Android', 'Android APK only');
    badge.className = 'pill muted';
  } else if (ignoring) {
    badge.textContent = tr('✓ Đã bỏ tối ưu pin', '✓ Unrestricted');
    badge.className = 'pill ok';
  } else {
    badge.textContent = tr('⚠ Đang bị tối ưu pin (nên tắt)', '⚠ Restricted (tap to allow)');
    badge.className = 'pill warn';
  }
}

window.openExactAlarmSettings = async function () {
  haptic();
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (native?.openExactAlarmSettings) {
    try { await native.openExactAlarmSettings(); return; } catch (_) {}
  }
  toast(tr(
    'Bật quyền "Báo thức & lời nhắc" trong Cài đặt ứng dụng Android',
    'Allow Alarms & Reminders in Android App Settings'
  ));
};

// ================= OPTIMISTIC & TRUTH RENDER =================

function setOptimistic(patch, ms = 2200) {
  state.optimistic = Object.assign({}, patch, { until: Date.now() + ms });
}

function getEffectiveState() {
  const a = state.actual;
  if (!a.hasB1) return a;
  const opt = state.optimistic;
  if (!opt || Date.now() > opt.until) {
    state.optimistic = null;
    return a;
  }
  return Object.assign({}, a, opt);
}

function requireConn() {
  if (state.connected || state.demo) return true;
  toast(t('needConnect'));
  return false;
}

function updConnUi() {
  const dot = $('connDot');
  const txt = $('connText');
  const btn = $('btnMainConn');

  if (state.demo) {
    if (dot) dot.className = 'dot demo';
    if (txt) txt.textContent = t('connDemo');
    if (btn) btn.textContent = t('btnDisconnect');
  } else if (state.connected) {
    if (dot) dot.className = 'dot ok';
    if (txt) txt.textContent = state.devName || state.devAddr || 'Kiri TH28';
    if (btn) btn.textContent = t('btnDisconnect');
  } else if (state.bleStatus === 'reconnecting') {
    if (dot) dot.className = 'dot warn';
    if (txt) txt.textContent = t('connReconnecting');
    if (btn) btn.textContent = t('btnDisconnect');
  } else if (state.bleStatus === 'connecting') {
    if (dot) dot.className = 'dot warn';
    if (txt) txt.textContent = t('connConnecting');
    if (btn) btn.textContent = t('btnDisconnect');
  } else {
    if (dot) dot.className = 'dot off';
    if (txt) txt.textContent = t('connDisconnected');
    if (btn) btn.textContent = t('btnConnect');
  }

  const demoBtn = $('btnDemoToggle');
  if (demoBtn) demoBtn.classList.toggle('on', state.demo);
}

window.onMainConnClick = function () {
  haptic();
  if (state.demo) {
    window.toggleDemo();
  } else if (state.connected || state.bleStatus === 'connecting' || state.bleStatus === 'reconnecting') {
    disconnectBle();
  } else {
    openBleSheet();
  }
};

function renderFromTruth() {
  const eff = getEffectiveState();
  const isEn = cfg.lang === 'en';

  const miniTemp = $('miniTemp');
  const miniWatt = $('miniWatt');
  const miniVolt = $('miniVolt');
  const miniState = $('miniState');

  // Nếu chưa có gói B1 (mất kết nối / tắt Demo): xóa số liệu cũ & dừng quạt thay vì return sớm
  if (!eff.hasB1) {
    if ($('heroTemp')) $('heroTemp').textContent = '--°C';
    if ($('heroWatt')) $('heroWatt').textContent = '-- W';
    if ($('heroVolt')) $('heroVolt').textContent = '-- V';
    if ($('heroModeBadge')) $('heroModeBadge').textContent = t('pwrStandby');
    if ($('btnPower')) {
      $('btnPower').classList.remove('on');
      $('btnPower').textContent = isEn ? 'POWER' : 'BẬT / TẮT';
    }
    if ($('btnTurboQuick')) $('btnTurboQuick').classList.remove('on');
    document.querySelectorAll('[data-mode]').forEach(b => b.classList.remove('on'));
    if ($('lvlVal')) $('lvlVal').textContent = '--%';
    setFanSpin(0);
    if (miniTemp) miniTemp.textContent = '--°C';
    if (miniWatt) miniWatt.textContent = '--W';
    if (miniVolt) miniVolt.textContent = '--V';
    if (miniState) miniState.textContent = t('connDisconnected');
    updDevStatsUi();
    return;
  }

  const tempStr = (eff.temp !== null && eff.temp !== undefined) ? (eff.temp.toFixed(1) + '°C') : '--°C';
  const wattStr = (eff.pwrW ?? 0) + ' W';
  const voltStr = (eff.volt ?? 0).toFixed(1) + ' V';

  if ($('heroTemp')) {
    $('heroTemp').textContent = tempStr;
    $('heroTemp').className = 'hero-temp ' + (eff.temp > cfg.overheatC ? 'hot' : eff.temp <= 8 ? 'cold' : '');
  }
  if ($('heroWatt')) $('heroWatt').textContent = wattStr;
  if ($('heroVolt')) $('heroVolt').textContent = voltStr;

  const mMeta = MODE_LABELS[eff.mode] || { vi: '0x' + eff.mode.toString(16), en: '0x' + eff.mode.toString(16), short: '--' };
  const statusTxt = softStopRunning
    ? t('softStopActive')
    : (eff.pwr ? (isEn ? mMeta.en : mMeta.vi) : t('pwrOff'));

  if ($('heroModeBadge')) $('heroModeBadge').textContent = statusTxt;
  if ($('btnPower')) {
    $('btnPower').classList.toggle('on', !!eff.pwr);
    $('btnPower').textContent = eff.pwr ? t('pwrOn') : t('pwrOff');
  }
  if ($('btnTurboQuick')) $('btnTurboQuick').classList.toggle('on', eff.pwr && eff.mode === 0x13);

  document.querySelectorAll('[data-mode]').forEach(btn => {
    const m = parseInt(btn.dataset.mode, 16);
    btn.classList.toggle('on', eff.pwr && eff.mode === m);
  });

  if (!levelDragging && !levelNudgeBusy) {
    const shownLvl = eff.mode === 0x15
      ? clamp(eff.level, 0, 100)
      : (eff.pwr ? (mMeta.approxLvl ?? clamp(eff.level, 0, 100)) : 0);
    if ($('lvlSlider')) {
      $('lvlSlider').value = String(shownLvl);
      paintRangeRaf($('lvlSlider'));
    }
    if ($('lvlVal')) $('lvlVal').textContent = shownLvl + '%';
  }

  const spin = !eff.pwr ? 0 : (eff.mode === 0x13 ? 3 : eff.pwrW >= 20 ? 2 : 1);
  setFanSpin(spin);

  if (miniTemp) miniTemp.textContent = tempStr;
  if (miniWatt) miniWatt.textContent = (eff.pwrW ?? 0) + 'W';
  if (miniVolt) miniVolt.textContent = (eff.volt ?? 0).toFixed(1) + 'V';
  if (miniState) miniState.textContent = eff.pwr ? mMeta.short : 'OFF';

  updDevStatsUi();
}

function setFanSpin(level) {
  for (const id of ['ctrlFanBlades', 'ledFanBlades']) {
    const el = $(id);
    if (!el) continue;
    el.classList.remove('spin-1', 'spin-2', 'spin-3');
    if (level > 0 && !document.body.classList.contains('app-paused')) {
      el.classList.add('spin-' + level);
    }
  }
}

// ================= POWER, MODE, LEVEL, TURBO, SOFT STOP =================

let softStopRunning = false;
let softStopToken = 0;
let softStopWaitResolve = null;
let levelDragging = false;
let levelNudgeBusy = false;
let levelNudgeTimer = null;
let levelRampToken = 0;
let presetApplyTimer = null;

function sleepSoft(ms) {
  return new Promise(resolve => {
    const prev = softStopWaitResolve;
    if (prev) prev();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (softStopWaitResolve === finish) softStopWaitResolve = null;
      clearTimeout(tid);
      resolve();
    };
    const tid = setTimeout(finish, ms);
    softStopWaitResolve = finish;
  });
}

function cancelSoftStop() {
  if (!softStopRunning && !softStopWaitResolve) return;
  softStopToken++;
  softStopRunning = false;
  if (softStopWaitResolve) {
    const fn = softStopWaitResolve;
    softStopWaitResolve = null;
    fn();
  }
  renderFromTruth();
}

async function startSoftStop(fromTimer = false) {
  cancelSoftStop();
  const tok = ++softStopToken;
  softStopRunning = true;
  renderFromTruth();

  const steps = [60, 30, 15];
  const deadline = Date.now() + 26000;

  for (const lvl of steps) {
    if (tok !== softStopToken || (!state.connected && !state.demo)) return;
    if (Date.now() > deadline) break;
    setOptimistic({ pwr: true, mode: 0x15, level: lvl }, 4000);
    renderFromTruth();
    await enqueueCmd(0xB6, [lvl], { priority: true, tag: 'lvl' }).catch(() => {});
    await sleepSoft(3200);
    if (tok !== softStopToken) return;
  }

  softStopRunning = false;
  await reqPower(false, { forceImmediate: true, fromTimer });
}

window.reqPower = async function (on, opts = {}) {
  if (!requireConn()) return;
  if (!on && !opts.forceImmediate && cfg.softStop && state.actual.hasB1 && state.actual.pwr && state.actual.pwrW >= 12) {
    await startSoftStop(!!opts.fromTimer);
    return;
  }

  cancelSoftStop();
  if (!on) {
    state.afkActive = false;
    renderAfkUi();
  }

  setOptimistic({ pwr: !!on }, 2400);
  renderFromTruth();
  try {
    await enqueueCmd(0xB4, [on ? 1 : 0], { priority: true, tag: 'pwr' });
    pollSoon('B1');
  } catch (e) {
    toast(e?.message || 'TX error');
  }
};

window.togglePower = function () {
  haptic();
  const eff = getEffectiveState();
  reqPower(!eff.pwr);
};

window.reqMode = async function (modeHex) {
  if (!requireConn()) return;
  cancelSoftStop();
  levelRampToken++;
  const mode = Number(modeHex) & 0xFF;

  if (mode === 0x13 && state.lastB1Raw) {
    state.turboSnapBefore = state.lastB1Raw.slice();
  }

  if (mode !== 0x15) {
    state.afkActive = false;
    renderAfkUi();
  }

  setOptimistic({ pwr: true, mode }, 2600);
  renderFromTruth();

  try {
    if (!state.actual.pwr) {
      await enqueueCmd(0xB4, [1], { priority: true, tag: 'pwr' });
    }
    await enqueueCmd(0xB5, [mode], { priority: true, tag: 'mode' });
    if (typeof triggerModeLed === 'function') {
      triggerModeLed(mode === 0x13 ? 'turbo' : mode);
    }
    pollSoon('B1');
    if (mode === 0x13) {
      setTimeout(() => {
        if (state.lastB1Raw) state.turboSnapAfter = state.lastB1Raw.slice();
        renderB1Table();
      }, 1100);
    }
  } catch (e) {
    toast(e?.message || 'TX error');
  }
};

window.toggleTurbo = function () {
  haptic();
  if (!requireConn()) return;
  const eff = getEffectiveState();
  if (eff.pwr && eff.mode === 0x13) reqMode(0x14);
  else reqMode(0x13);
};

window.reqLevel = async function (targetLvl, opts = {}) {
  if (!requireConn()) return;
  cancelSoftStop();
  const lvl = clamp(targetLvl, 0, 100);
  const a = state.actual;

  if (lvl === 0) {
    if (a.pwr === true) await reqPower(false, { forceImmediate: true });
    return;
  }

  const myRamp = ++levelRampToken;
  const curApprox = a.mode === 0x15
    ? clamp(a.level, 0, 100)
    : (a.pwr ? (MODE_LABELS[a.mode]?.approxLvl ?? 50) : 0);
  const diff = Math.abs(lvl - curApprox);

  if (!opts.noRamp && diff > 35 && a.pwr) {
    const mid = Math.round((curApprox + lvl) / 2);
    setOptimistic({ pwr: true, mode: 0x15, level: lvl }, 3500);
    renderFromTruth();
    await enqueueCmd(0xB6, [mid], { priority: true, tag: 'lvl' }).catch(() => {});
    await new Promise(r => setTimeout(r, 380));
    if (myRamp !== levelRampToken) return;
  } else {
    setOptimistic({ pwr: true, mode: 0x15, level: lvl }, 2400);
    renderFromTruth();
  }

  try {
    if (!a.pwr) await enqueueCmd(0xB4, [1], { priority: true, tag: 'pwr' });
    await enqueueCmd(0xB6, [lvl], { priority: true, tag: 'lvl' });
    pollSoon('B1');
  } catch (e) {
    toast(e?.message || 'TX error');
  }
};

window.nudgeLvl = function (delta) {
  haptic();
  if (!requireConn()) return;
  cancelSoftStop();
  const eff = getEffectiveState();
  const base = eff.mode === 0x15
    ? clamp(eff.level, 0, 100)
    : (eff.pwr ? (MODE_LABELS[eff.mode]?.approxLvl ?? 50) : 0);
  const next = clamp(base + delta, 0, 100);

  levelNudgeBusy = true;
  if ($('lvlSlider')) {
    $('lvlSlider').value = String(next);
    paintRangeRaf($('lvlSlider'));
  }
  if ($('lvlVal')) $('lvlVal').textContent = next + '%';

  if (levelNudgeTimer) clearTimeout(levelNudgeTimer);
  levelNudgeTimer = setTimeout(() => {
    levelNudgeBusy = false;
    levelNudgeTimer = null;
  }, 900);

  reqLevel(next, { noRamp: true });
};

// ================= OVERNIGHT GAME / AFK MODE =================

window.toggleAfkMode = async function () {
  haptic();
  if (!requireConn()) return;

  if (state.afkActive) {
    state.afkActive = false;
    renderAfkUi();
    await reqMode(0x14);
    toast(tr('Đã tắt AFK → chuyển chế độ AI', 'AFK Mode off → AI Mode'));
    return;
  }

  state.afkActive = true;
  cfg.alertEnabled = true;
  cfg.looseCableWarn = true;
  saveCfg(false);
  renderAfkUi();

  if (typeof stopLedShow === 'function') stopLedShow(false);
  if (typeof disablePowerReactive === 'function') disablePowerReactive();
  if ($('b0Slider')) $('b0Slider').value = '0';
  if (typeof updLedUi === 'function') updLedUi();
  if (typeof sendLed === 'function') sendLed(true);

  await reqLevel(55, { noRamp: false });
  toast(tr(
    'Đã bật chế độ AFK: Tắt LED, chạy êm 55%, bật bảo vệ quá nhiệt & lỏng cáp',
    'AFK Mode active: LED 0%, quiet 55%, safety guards ON'
  ));
};

function renderAfkUi() {
  const btn = $('btnAfkToggle');
  const card = $('afkCard');
  if (btn) {
    btn.classList.toggle('on', state.afkActive);
    btn.textContent = state.afkActive ? t('afkOn') : t('afkOff');
  }
  if (card) card.classList.toggle('afk-on', state.afkActive);
}

// ================= PRESETS =================

function renderPresets() {
  const box = $('presetGrid');
  if (!box) return;
  box.innerHTML = state.presets.map((p, idx) => `
    <div class="preset-card">
      <button type="button" class="preset-main" onclick="haptic();applyPreset(${idx})">
        <b>${escapeHtml(p.name)}</b>
        <small>${p.mode === 0x15 ? p.level + '%' : (MODE_LABELS[p.mode]?.short || 'Mode')} · LED ${p.ledB0}%</small>
      </button>
      <button type="button" class="preset-del" aria-label="Delete" onclick="haptic();deletePreset(${idx})">×</button>
    </div>
  `).join('');
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

window.applyPreset = async function (idx) {
  if (!requireConn()) return;
  const p = state.presets[idx];
  if (!p) return;

  if (presetApplyTimer) { clearTimeout(presetApplyTimer); presetApplyTimer = null; }

  if (p.mode === 0x15) await reqLevel(p.level);
  else await reqMode(p.mode);

  presetApplyTimer = setTimeout(() => {
    presetApplyTimer = null;
    if (typeof stopLedShow === 'function') stopLedShow(false);
    if ($('b0Slider')) $('b0Slider').value = String(clamp(p.ledB0 ?? 100, 0, 100));
    state.ledUi.id = clamp(p.ledId ?? 6, 0, 7);
    if (Array.isArray(p.rgb) && p.rgb.length === 3) state.ledUi.rgb = p.rgb.slice();
    state.ledUi.lastInteract = Date.now();
    if (typeof updColorUi === 'function') updColorUi();
    if (typeof updLedUi === 'function') updLedUi();
    if (typeof sendLed === 'function') sendLed(true);
    saveCfg(false);
  }, 260);

  toast(tr('Đã áp dụng: ', 'Applied: ') + p.name);
};

window.openPresetModal = function () {
  if ($('inpPresetName')) $('inpPresetName').value = '';
  if ($('presetModal')) $('presetModal').classList.add('open');
};

window.closePresetModal = function () {
  if ($('presetModal')) $('presetModal').classList.remove('open');
};

window.saveCurrentAsPreset = function () {
  const name = String($('inpPresetName')?.value || '').trim();
  if (!name) {
    toast(tr('Hãy nhập tên cấu hình', 'Enter a preset name'));
    return;
  }
  const eff = getEffectiveState();
  state.presets.push({
    id: 'p_' + Date.now(),
    name,
    mode: eff.hasB1 ? eff.mode : 0x14,
    level: eff.hasB1 ? clamp(eff.level, 0, 100) : 60,
    ledB0: clamp($('b0Slider')?.value ?? 100, 0, 100),
    ledId: clamp(state.ledUi.id ?? 6, 0, 7),
    rgb: (state.ledUi.rgb || [0, 210, 255]).slice()
  });
  savePresets();
  renderPresets();
  closePresetModal();
  toast(tr('Đã lưu cấu hình mới', 'Preset saved'));
};

window.deletePreset = function (idx) {
  if (state.presets.length <= 1) return;
  state.presets.splice(idx, 1);
  savePresets();
  renderPresets();
};

// ================= SLEEP TIMER + NATIVE HANDOFF =================

let timerLoopId = null;

function persistTimer() {
  try {
    if (state.timer.endAt > 0) {
      localStorage.setItem(TIMER_KEY, JSON.stringify({ endAt: state.timer.endAt }));
    } else {
      localStorage.removeItem(TIMER_KEY);
    }
  } catch (_) {}
}

window.openTimerSheet = function () {
  refreshBatteryOptUi();
  if ($('timerSheet')) $('timerSheet').classList.add('open');
};

window.closeTimerSheet = function () {
  if ($('timerSheet')) $('timerSheet').classList.remove('open');
};

window.setSleepTimerMin = async function (mins) {
  haptic();
  const m = clamp(mins, 1, 720);
  const endAt = Date.now() + m * 60000;
  state.timer = { endAt, fired: false, confirmed: false, lastRetryAt: 0 };
  persistTimer();

  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (native?.scheduleTimer) {
    try {
      await native.scheduleTimer({ fireAtMs: endAt, softStop: cfg.softStop !== false });
    } catch (_) {}
  }

  startTimerLoop();
  updTimerUi();
  closeTimerSheet();
  toast(tr('Đã hẹn tắt sau ', 'Sleep timer: ') + m + tr(' phút', ' min'));
};

window.setSleepTimerCustom = function () {
  const raw = $('tCustomMin')?.value;
  const mins = clamp(raw, 1, 720);
  if (!raw || mins < 1) {
    toast(tr('Nhập số phút hợp lệ (1–720)', 'Enter minutes (1–720)'));
    return;
  }
  setSleepTimerMin(mins);
};

async function nativeCancelSleepTimer() {
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (native?.cancelTimer) {
    try { await native.cancelTimer(); } catch (_) {}
  }
}

window.cancelSleepTimer = async function () {
  haptic();
  stopTimerLoop();
  cancelSoftStop();
  state.timer = { endAt: 0, fired: false, confirmed: false, lastRetryAt: 0 };
  persistTimer();
  await nativeCancelSleepTimer();
  updTimerUi();
};

function startTimerLoop() {
  stopTimerLoop();
  timerLoopId = setInterval(onTimerTick, 1000);
}

function stopTimerLoop() {
  if (timerLoopId) { clearInterval(timerLoopId); timerLoopId = null; }
}

function onTimerTick() {
  const tm = state.timer;
  if (!tm.endAt) { stopTimerLoop(); updTimerUi(); return; }

  const rem = tm.endAt - Date.now();
  if (rem > 0) {
    updTimerUi();
    return;
  }

  if (!tm.fired) {
    tm.fired = true;
    tm.lastRetryAt = Date.now();
    if (state.connected || state.demo) {
      if (cfg.softStop && state.actual.pwr) startSoftStop(true);
      else reqPower(false, { forceImmediate: true, fromTimer: true });
    }
    updTimerUi();
    return;
  }

  if (state.actual.hasB1 && !state.actual.pwr) {
    onNativeTimerConfirmed();
    return;
  }

  const now = Date.now();
  if (!softStopRunning && (state.connected || state.demo) && now - tm.lastRetryAt >= 6000) {
    tm.lastRetryAt = now;
    enqueueCmd(0xB4, [0], { priority: true, tag: 'timerOff' }).then(() => pollSoon('B1')).catch(() => {});
  }

  if (now - tm.endAt > 35000) {
    stopTimerLoop();
    state.timer.endAt = 0;
    persistTimer();
    updTimerUi();
  }
}

function onNativeTimerAlarm() {
  state.timer.fired = true;
  if (!state.timer.endAt) state.timer.endAt = Date.now();
  startTimerLoop();
  onTimerTick();
}

function onNativeTimerConfirmed() {
  stopTimerLoop();
  state.timer = { endAt: 0, fired: false, confirmed: true, lastRetryAt: 0 };
  persistTimer();
  updTimerUi();
  logMsg(t('logTimerNativeConfirmed'), 'ok');
  toast(tr('Hết giờ hẹn — Sò đã tắt an toàn', 'Sleep timer finished — Cooler OFF'));
}

async function restoreSleepTimer() {
  let nf = null;
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (native?.getTimerStatus) {
    try { nf = await native.getTimerStatus(); } catch (_) {}
  }

  if (nf?.confirmed) {
    logMsg(t('logTimerNativeConfirmed'), 'ok');
    state.timer = { endAt: 0, fired: false, confirmed: true, lastRetryAt: 0 };
    persistTimer();
    updTimerUi();
    return;
  }
  if (nf?.fired) {
    state.timer = { endAt: Date.now(), fired: true, confirmed: false, lastRetryAt: 0 };
    startTimerLoop();
    onTimerTick();
    updTimerUi();
    return;
  }

  const raw = localStorage.getItem(TIMER_KEY);
  if (!raw) {
    if (nf?.fireAtMs && nf.fireAtMs > Date.now()) {
      state.timer = { endAt: nf.fireAtMs, fired: false, confirmed: false, lastRetryAt: 0 };
      persistTimer();
      startTimerLoop();
    }
    updTimerUi();
    return;
  }

  try {
    const parsed = JSON.parse(raw);
    if (parsed?.endAt > Date.now()) {
      state.timer = { endAt: parsed.endAt, fired: false, confirmed: false, lastRetryAt: 0 };
      startTimerLoop();
    } else {
      localStorage.removeItem(TIMER_KEY);
    }
  } catch (_) {}
  updTimerUi();
}

function updTimerUi() {
  const badge = $('timerBadge');
  const btnCancel = $('btnCancelTimer');
  if (!state.timer.endAt) {
    if (badge) badge.textContent = t('timerOff');
    if (btnCancel) btnCancel.style.display = 'none';
    return;
  }
  const remSec = Math.max(0, Math.ceil((state.timer.endAt - Date.now()) / 1000));
  const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
  const ss = String(remSec % 60).padStart(2, '0');
  if (badge) badge.textContent = state.timer.fired ? t('softStopActive') : `${t('timerRemaining')} ${mm}:${ss}`;
  if (btnCancel) btnCancel.style.display = '';
}

// ================= CHARGER ANALYZER (USB-PD 5/9/12/15/20V) =================

function detectPdRail(volt) {
  if (!Number.isFinite(volt) || volt < 3.5) return null;
  let best = PD_RAILS[0], bestDist = Infinity;
  for (const r of PD_RAILS) {
    const d = Math.abs(volt - r);
    if (d < bestDist) { bestDist = d; best = r; }
  }
  return best;
}

function onChargerSample(volt, pwrW, pwr) {
  if (!Number.isFinite(volt) || volt < 3.5) return;
  const rail = detectPdRail(volt);
  const ch = state.charger;
  ch.lastVolt = volt;

  if (rail !== null) {
    ch.currentRail = rail;
    if (!ch.rails[rail]) {
      ch.rails[rail] = { nominal: rail, maxIdleV: volt, minLoadV: volt, maxW: pwrW || 0, samples: 0 };
    }
    const bucket = ch.rails[rail];
    bucket.samples++;
    if (!pwr || pwrW <= 5) {
      if (volt > bucket.maxIdleV) bucket.maxIdleV = volt;
    } else {
      if (volt > bucket.maxIdleV && bucket.samples < 4) bucket.maxIdleV = volt;
      if (volt < bucket.minLoadV) bucket.minLoadV = volt;
      if (pwrW > bucket.maxW) bucket.maxW = pwrW;
    }

    const refV = Math.max(bucket.maxIdleV, rail);
    const sag = Math.max(0, +(refV - volt).toFixed(2));
    ch.sagV = sag;

    if (pwrW >= 15) {
      if (sag <= 0.35) ch.grade = 'A+';
      else if (sag <= 0.65) ch.grade = 'A';
      else if (sag <= 1.0) ch.grade = 'B';
      else ch.grade = 'C';
    } else if (ch.grade === '--') {
      ch.grade = 'OK';
    }
  }

  if (pwr && (pwrW ?? 0) <= 2) ch.looseTicks++;
  else ch.looseTicks = 0;

  renderChargerUi();
}

function renderChargerUi() {
  const ch = state.charger;
  if ($('chRailVal')) $('chRailVal').textContent = ch.currentRail ? (ch.currentRail + 'V PD') : '--';
  if ($('chSagVal')) $('chSagVal').textContent = ch.currentRail ? ('-' + ch.sagV.toFixed(2) + ' V') : '--';
  if ($('chGradeVal')) {
    $('chGradeVal').textContent = ch.grade;
    $('chGradeVal').className = 'grade-pill grade-' + String(ch.grade).replace('+', 'p').toLowerCase();
  }

  const list = $('chRailList');
  if (!list) return;
  const keys = Object.keys(ch.rails).map(Number).sort((a, b) => a - b);
  if (!keys.length) {
    list.textContent = tr('Đang chờ dữ liệu điện áp củ sạc...', 'Waiting for voltage samples...');
    return;
  }
  list.innerHTML = keys.map(k => {
    const b = ch.rails[k];
    const dV = Math.max(0, +(Math.max(b.maxIdleV, k) - b.minLoadV).toFixed(2));
    return `<div class="rail-row">
      <b>${k}V PD</b>
      <span>${b.minLoadV.toFixed(1)}V – ${b.maxIdleV.toFixed(1)}V</span>
      <span>ΔV ${dV.toFixed(2)}V · Max ${b.maxW}W</span>
    </div>`;
  }).join('');
}

window.resetChargerAnalyzer = function () {
  haptic();
  state.charger = { rails: {}, currentRail: null, lastVolt: 0, sagV: 0, grade: '--', looseTicks: 0 };
  renderChargerUi();
};

// ================= SAFETY GUARD (4 LAYERS — OVERHEAT INDEPENDENT!) =================

function onSafetyTick(a) {
  if (!a?.hasB1) return;
  const al = state.alerts;

  // 1. Quá nhiệt: kiểm tra ĐỘC LẬP với pwrW >= 20W ngay từ tick đầu tiên
  const isOverheat = a.temp !== null && a.temp > cfg.overheatC;
  al.overheat = isOverheat;

  if (isOverheat && cfg.alertEnabled && a.pwr) {
    const now = Date.now();
    if (now - al.lastOverheatCutAt > 8000) {
      al.lastOverheatCutAt = now;
      logMsg(`SAFETY OVERHEAT (${a.temp}°C > ${cfg.overheatC}°C) -> Emergency OFF`, 'err');
      reqPower(false, { forceImmediate: true });
      haptic(80);
    }
  }

  // 2. Cảnh báo đóng băng
  al.ice = cfg.alertEnabled && a.pwr && a.temp !== null && a.temp <= cfg.iceWarnC;

  // 3. Cảnh báo lỏng cáp (bật nguồn nhưng công suất <= 2W liên tiếp)
  al.looseCable = cfg.alertEnabled && cfg.looseCableWarn && state.charger.looseTicks >= 4;

  // 4. Cảnh báo sụt áp củ sạc dưới tải >= 15W
  al.voltSag = cfg.alertEnabled && a.pwr && a.pwrW >= 15 && state.charger.sagV >= cfg.sagWarnV;

  if (!al.ice && !al.looseCable && !al.voltSag) {
    al.ackNonCritical = false;
  }

  renderSafetyUi();
}

window.ackAlert = function () {
  haptic();
  if (state.alerts.overheat) {
    toast(t('alertOverheatLock'), 3200);
    return;
  }
  state.alerts.ackNonCritical = true;
  renderSafetyUi();
};

function renderSafetyUi() {
  const banner = $('alertBanner');
  const txt = $('alertText');
  const btn = $('btnAckAlert');
  const al = state.alerts;

  const badge = $('alertCardState');
  if (badge) {
    badge.textContent = cfg.alertEnabled ? tr('Đang bật 4 lớp', '4 Layers ON') : tr('Đang tắt', 'Paused');
    badge.className = 'pill ' + (cfg.alertEnabled ? 'ok' : 'muted');
  }

  const msgs = [];
  if (al.overheat) {
    msgs.push(tr(
      `🔥 QUÁ NHIỆT ${state.actual.temp}°C (> ${cfg.overheatC}°C)! Đã tự ngắt sò.`,
      `🔥 OVERHEAT ${state.actual.temp}°C (> ${cfg.overheatC}°C)! Cooler auto-cut.`
    ));
  }
  if (!al.ackNonCritical) {
    if (al.looseCable) {
      msgs.push(tr('🔌 Nghi lỏng cáp! Sò đang bật nhưng công suất ≤ 2W.', '🔌 Loose cable? Cooler ON but drawing ≤ 2W.'));
    }
    if (al.voltSag) {
      msgs.push(tr(
        `⚡ Sụt áp mạnh -${state.charger.sagV.toFixed(2)}V — nên đổi củ sạc/cáp PD tốt hơn.`,
        `⚡ Voltage sag -${state.charger.sagV.toFixed(2)}V — try better PD charger/cable.`
      ));
    }
    if (al.ice) {
      msgs.push(tr(`❄ Nhiệt độ đóng băng (${state.actual.temp}°C)`, `❄ Frost zone (${state.actual.temp}°C)`));
    }
  }

  if (!banner) return;
  if (!msgs.length) {
    banner.classList.remove('show', 'critical');
    return;
  }
  banner.classList.add('show');
  banner.classList.toggle('critical', al.overheat);
  if (txt) txt.textContent = msgs.join(' · ');
  if (btn) btn.style.display = al.overheat ? 'none' : '';
}

// ================= SESSION METRICS & CHART (WITH 0°C LINE & TOOLTIP) =================

function resetSessionStats() {
  state.stats = {
    txCount: 0, rxCount: 0, badCs: 0, badLen: 0, badOther: 0,
    lastRttMs: 0, rttAvgMs: 0,
    minTemp: null, maxTemp: null, maxW: 0,
    avgWAcc: 0, avgWSamples: 0, activeSec: 0, lastTickTs: 0, whTotal: 0
  };
  state.chartPts = [];
  state.csvRows = [];
  renderStatsUi();
  drawChart();
}

function updateSessionMetrics(a) {
  const st = state.stats;
  const now = a.ts || Date.now();

  if (a.temp !== null) {
    if (st.minTemp === null || a.temp < st.minTemp) st.minTemp = a.temp;
    if (st.maxTemp === null || a.temp > st.maxTemp) st.maxTemp = a.temp;
  }
  if ((a.pwrW ?? 0) > st.maxW) st.maxW = a.pwrW;

  if (a.pwr) {
    st.avgWAcc += (a.pwrW || 0);
    st.avgWSamples++;
    if (st.lastTickTs > 0) {
      const dt = Math.min(10, Math.max(0, (now - st.lastTickTs) / 1000));
      st.activeSec += dt;
      st.whTotal += ((a.pwrW || 0) * dt) / 3600;
    }
  }
  st.lastTickTs = now;

  state.chartPts.push({ ts: now, temp: a.temp, w: a.pwrW || 0, v: a.volt || 0 });
  if (state.chartPts.length > 240) state.chartPts.shift();

  renderStatsUi();
  if (state.tab === 'stats' && !document.hidden) drawChart();
}

function renderStatsUi() {
  const st = state.stats;
  if ($('stMinT')) $('stMinT').textContent = st.minTemp !== null ? st.minTemp.toFixed(1) + '°C' : '--';
  if ($('stMaxT')) $('stMaxT').textContent = st.maxTemp !== null ? st.maxTemp.toFixed(1) + '°C' : '--';
  if ($('stMaxW')) $('stMaxW').textContent = st.maxW + ' W';
  if ($('stAvgW')) $('stAvgW').textContent = st.avgWSamples ? (st.avgWAcc / st.avgWSamples).toFixed(1) + ' W' : '--';
  const m = Math.floor(st.activeSec / 60);
  const s = Math.floor(st.activeSec % 60);
  if ($('stDur')) $('stDur').textContent = `${m}m ${String(s).padStart(2, '0')}s`;
  if ($('stWh')) $('stWh').textContent = st.whTotal.toFixed(2) + ' Wh';
}

let chartHoverIdx = -1;

function drawChart() {
  const cv = $('statsChart');
  if (!cv) return;
  const rect = cv.getBoundingClientRect();
  if (!rect.width) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(rect.width * dpr);
  const H = Math.round(180 * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }

  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);

  const pts = state.chartPts;
  const padL = 34 * dpr, padR = 12 * dpr, padT = 14 * dpr, padB = 22 * dpr;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  if (pts.length < 2) {
    ctx.fillStyle = 'rgba(148,163,184,0.75)';
    ctx.font = `${12 * dpr}px system-ui`;
    ctx.fillText(tr('Đang thu thập dữ liệu biểu đồ...', 'Collecting telemetry...'), padL, H / 2);
    return;
  }

  const validTemps = pts.map(p => p.temp).filter(v => v !== null && Number.isFinite(v));
  const minT = validTemps.length ? Math.min(0, Math.floor(Math.min(...validTemps) - 2)) : -5;
  const maxT = validTemps.length ? Math.max(30, Math.ceil(Math.max(...validTemps) + 2)) : 35;
  const spanT = Math.max(10, maxT - minT);

  const xOf = i => padL + (i / (pts.length - 1)) * pw;
  const yTemp = temp => padT + (1 - (temp - minT) / spanT) * ph;
  const yWatt = w => padT + (1 - Math.min(45, Math.max(0, w)) / 45) * ph;

  if (minT <= 0 && maxT >= 0) {
    const y0 = yTemp(0);
    ctx.save();
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(padL, y0);
    ctx.lineTo(W - padR, y0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.font = `${10 * dpr}px system-ui`;
    ctx.fillText('0°C', 4 * dpr, y0 + 3 * dpr);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(148,163,184,0.85)';
  ctx.font = `${10 * dpr}px system-ui`;
  ctx.fillText(maxT + '°', 4 * dpr, padT + 6 * dpr);
  ctx.fillText(minT + '°', 4 * dpr, H - padB);

  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = xOf(i), y = yWatt(p.w);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
  ctx.lineWidth = 1.6 * dpr;
  ctx.stroke();

  ctx.beginPath();
  let started = false;
  pts.forEach((p, i) => {
    if (p.temp === null || !Number.isFinite(p.temp)) { started = false; return; }
    const x = xOf(i), y = yTemp(p.temp);
    if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.2 * dpr;
  ctx.stroke();

  if (chartHoverIdx >= 0 && chartHoverIdx < pts.length) {
    const pt = pts[chartHoverIdx];
    const x = xOf(chartHoverIdx);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke();
    const tip = `${pt.temp !== null ? pt.temp.toFixed(1) + '°C' : '--'} · ${pt.w}W · ${pt.v.toFixed(1)}V`;
    if ($('chartTip')) $('chartTip').textContent = tip;
    ctx.restore();
  }
}

function initChartPointer() {
  const cv = $('statsChart');
  if (!cv || cv.dataset.bound) return;
  cv.dataset.bound = '1';
  const onMove = e => {
    if (state.chartPts.length < 2) return;
    const rc = cv.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - rc.left) / Math.max(1, rc.width)));
    chartHoverIdx = Math.round(p * (state.chartPts.length - 1));
    drawChart();
  };
  cv.addEventListener('pointerdown', onMove);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerleave', () => { chartHoverIdx = -1; drawChart(); });
}

// ================= CSV EXPORT (NATIVE SHARE + FALLBACK) =================

function buildCsvText() {
  const header = 'timestamp,pwr,mode,tempC,level,volt,watts,flag0,flag1';
  const rows = state.csvRows.map(r => r.join(','));
  return [header, ...rows].join('\n');
}

window.exportCsvFile = async function () {
  haptic();
  if (!state.csvRows.length) { toast(t('csvEmpty')); return; }
  const csv = buildCsvText();
  const fname = 'kiri-th28-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.csv';

  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (native?.shareCsv) {
    try {
      await native.shareCsv({ filename: fname, content: csv });
      toast(t('csvExported'));
      return;
    } catch (e) {
      logMsg('shareCsv err: ' + (e?.message || e), 'warn');
    }
  }

  try {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(t('csvExported'));
  } catch (_) {
    window.copyCsvText();
  }
};

window.copyCsvText = function () {
  haptic();
  if (!state.csvRows.length) { toast(t('csvEmpty')); return; }
  const csv = buildCsvText();
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(csv).then(() => toast(t('csvCopied'))).catch(() => toast('Clipboard error'));
  }
};

// ================= HIDDEN DEVELOPER MODE + CRASH LOG =================

let verTapCount = 0;
let verTapTimer = null;

window.onVersionTap = function () {
  verTapCount++;
  if (verTapTimer) clearTimeout(verTapTimer);
  verTapTimer = setTimeout(() => { verTapCount = 0; }, 1600);
  if (verTapCount >= 5) {
    verTapCount = 0;
    state.devMode = !state.devMode;
    try { localStorage.setItem(DEV_MODE_KEY, state.devMode ? '1' : '0'); } catch (_) {}
    applyDevModeUi();
    toast(state.devMode ? t('devUnlocked') : t('devLocked'));
    if (state.devMode) refreshJavaCrashLog();
  }
};

function applyDevModeUi() {
  const panel = $('devModePanel');
  if (panel) panel.style.display = state.devMode ? '' : 'none';
  if (state.devMode) {
    updDevStatsUi();
    renderB1Table();
    refreshJavaCrashLog();
  }
}

function updDevStatsUi() {
  if (!state.devMode) return;
  const st = state.stats;
  if ($('devTxRx')) $('devTxRx').textContent = `TX ${st.txCount} · RX ${st.rxCount}`;
  if ($('devErrs')) $('devErrs').textContent = `CS ${st.badCs} · Len ${st.badLen} · Oth ${st.badOther}`;
  if ($('devRtt')) $('devRtt').textContent = st.rttAvgMs ? `${st.lastRttMs}ms (avg ${st.rttAvgMs}ms)` : '--';
}

function renderB1Table() {
  const body = $('b1TableBody');
  if (!body || !state.devMode) return;
  const cur = state.lastB1Raw;
  if (!Array.isArray(cur) || cur.length !== 22) {
    body.innerHTML = '<tr><td colspan="4">--</td></tr>';
    return;
  }
  const prev = state.prevB1Raw || [];
  const names = [
    '00 HDR', '01 CMD', '02 ID0', '03 ID1', '04 ID2', '05 ID3', '06 ID4', '07 ID5',
    '08 LEN', '09 VER', '10 SEQ', '11 TS_H', '12 TS_L', '13 FLG0', '14 PWR', '15 MODE',
    '16 TEMP', '17 LVL', '18 VOLT', '19 FLG1', '20 WATT', '21 CS'
  ];
  body.innerHTML = cur.map((b, i) => {
    const chg = prev.length === 22 && prev[i] !== b;
    const tDiff = (state.turboSnapBefore && state.turboSnapAfter && state.turboSnapBefore[i] !== state.turboSnapAfter[i])
      ? `${state.turboSnapBefore[i].toString(16).toUpperCase().padStart(2, '0')}→${state.turboSnapAfter[i].toString(16).toUpperCase().padStart(2, '0')}`
      : '';
    return `<tr class="${chg ? 'chg' : ''}">
      <td>${names[i]}</td>
      <td class="mono">${b.toString(16).toUpperCase().padStart(2, '0')}</td>
      <td>${b}</td>
      <td class="mono">${tDiff}</td>
    </tr>`;
  }).join('');

  if ($('b9RawHex')) {
    $('b9RawHex').textContent = Array.isArray(state.lastB9Raw)
      ? state.lastB9Raw.map(v => v.toString(16).toUpperCase().padStart(2, '0')).join(' ')
      : '--';
  }
}

window.manualPollPair = function () {
  haptic();
  if (!requireConn()) return;
  pollSoon('both');
};

window.sendCustomHex = async function () {
  haptic();
  if (!requireConn()) return;
  const raw = String($('inpCustomHex')?.value || '').trim();
  if (!raw) return;
  const tokens = raw.split(/[\s,]+/).filter(Boolean);
  if (!tokens.length || !tokens.every(tok => /^[0-9a-fA-F]{2}$/.test(tok))) {
    toast(tr('Chuỗi Hex sai (nhập các byte 00–FF cách nhau bằng dấu cách)', 'Invalid hex bytes (use 00–FF separated by spaces)'));
    return;
  }
  const bytes = Uint8Array.from(tokens.map(tok => parseInt(tok, 16)));
  try {
    if (bytes[0] === 0x6A) {
      await sendRawPacket(bytes, { priority: true });
    } else {
      await enqueueCmd(bytes[0], Array.from(bytes.slice(1)), { priority: true });
    }
    toast('TX OK');
  } catch (e) {
    toast('TX err: ' + (e?.message || e));
  }
};

async function refreshJavaCrashLog() {
  const box = $('crashLogBox');
  if (!box) return;
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (!native?.getCrashLog) {
    box.textContent = tr('(Chạy trên trình duyệt — không có Java Crash Log)', '(No Java bridge — running in browser)');
    return;
  }
  try {
    const res = await native.getCrashLog();
    const txt = String(res?.log || '').trim();
    box.textContent = txt || tr('Không có lỗi Crash Java nào được ghi nhận.', 'No Java crash recorded.');
  } catch (e) {
    box.textContent = 'getCrashLog err: ' + (e?.message || e);
  }
}

window.copyJavaCrashLog = function () {
  haptic();
  const txt = $('crashLogBox')?.textContent || '';
  if (!txt) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast(tr('Đã sao chép Crash Log', 'Crash log copied'))).catch(() => {});
  }
};

window.clearJavaCrashLog = async function () {
  haptic();
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (native?.clearCrashLog) {
    try { await native.clearCrashLog(); } catch (_) {}
  }
  refreshJavaCrashLog();
};

// ================= GITHUB UPDATE CHECK (HIGHEST SEMVER STABLE) =================

window.checkUpdates = async function () {
  haptic();
  const btn = $('btnCheckUpd');
  const st = $('updStatus');
  if (btn) { btn.disabled = true; btn.textContent = t('updChecking'); }

  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases`, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const list = await res.json();
    const stables = (Array.isArray(list) ? list : []).filter(r => !r.draft && !r.prerelease && r.tag_name);
    stables.sort((a, b) => {
      if (isNewerVersion(a.tag_name, b.tag_name)) return -1;
      if (isNewerVersion(b.tag_name, a.tag_name)) return 1;
      return 0;
    });
    const best = stables[0];
    if (best && isNewerVersion(best.tag_name, APP_VERSION)) {
      if (st) {
        st.innerHTML = `${t('updAvail')}: <b>${escapeHtml(best.tag_name)}</b> · <a href="${escapeHtml(best.html_url)}" target="_blank" rel="noopener">GitHub Releases</a>`;
      }
    } else {
      if (st) st.textContent = `${t('updLatest')} (v${APP_VERSION})`;
    }
  } catch (_) {
    if (st) st.textContent = t('updErr');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = t('updCheck'); }
  }
};

// ================= LIFECYCLE & INIT =================

function handleVisibilityChange() {
  const hidden = document.hidden;
  document.body.classList.toggle('app-paused', hidden);
  if (typeof onLedShowVisibilityChange === 'function') onLedShowVisibilityChange(hidden);
  if (!hidden) {
    renderFromTruth();
    if (state.connected) pollSoon('both');
  }
}

function initLevelSlider() {
  const sl = $('lvlSlider');
  if (!sl || sl.dataset.bound) return;
  sl.dataset.bound = '1';
  sl.addEventListener('pointerdown', () => { levelDragging = true; });
  sl.addEventListener('input', () => {
    if ($('lvlVal')) $('lvlVal').textContent = sl.value + '%';
    paintRangeRaf(sl);
  });
  const commit = () => {
    levelDragging = false;
    reqLevel(sl.value);
  };
  sl.addEventListener('change', commit);
  sl.addEventListener('pointercancel', () => { levelDragging = false; });
}

async function initApp() {
  loadCfg();
  applyTheme();
  syncSettingsInputsFromCfg();
  applyI18n();
  initLevelSlider();
  initChartPointer();
  applyDevModeUi();

  if (typeof initLedUi === 'function') initLedUi();
  if (typeof initBleBridge === 'function') await initBleBridge();
  await restoreSleepTimer();
  refreshBatteryOptUi();
  renderFromTruth();

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', () => {
    document.body.classList.add('app-paused');
    if (typeof onWebViewSuspend === 'function') onWebViewSuspend();
  });
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (cfg.theme === 'system') applyTheme();
  });
}

document.addEventListener('DOMContentLoaded', initApp);
