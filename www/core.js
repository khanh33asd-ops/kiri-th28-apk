/* =====================================================================
   KIRI TH28 PRO MAX — core.js (v1.0.3 · [XuanKhanh])
   Cấu hình, tiện ích, giao diện, vận hành lạnh, Soft Stop,
   Hẹn giờ tắt bền bỉ (localStorage + Web Worker + xác nhận B1),
   Preset, bảng B1, biểu đồ, 4 lớp bảo vệ, phiên chơi & khởi tạo app.
   ===================================================================== */

const APP_VERSION = '1.0.3';


const DEFAULT_CFG = {
  svc: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  wrt: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  ntf: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
  devId: [0x0A, 0x03, 0x00, 0x00, 0x27, 0x96],
  txWriteMode: 'writeWithoutResponse',
  pollCmdB1: 0xB1, pollExtB1: [],
  pollCmdB9: 0xB9, pollExtB9: [],
  ord: 'RGB', ramp: true, autoReconn: true, scanAll: true,
  modeLedSync: true, theme: 'auto', lang: 'vi',
  alert: false, thHot: 20, thCold: -15, beep: true,
  voltGuard: true, voltAutoDrop: false,
  softStop: true, fanGuard: true, fanAutoCut: true,
  githubRepo: 'khanh33asd-ops/kiri-th28-apk'
};

const VALID_CMDS = new Set([0xB1, 0xB4, 0xB5, 0xB6, 0xB7, 0xB9]);
const MODE_NAME = { 0x11: 'L1', 0x12: 'L2', 0x13: 'L3', 0x14: 'AI', 0x15: 'Tùy chỉnh' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || 0)));
const $ = id => document.getElementById(id);
const h2 = v => (v & 0xFF).toString(16).padStart(2, '0').toUpperCase();
const toHex = a => Array.from(a).map(h2).join(' ');
const toHexSpace = a => Array.from(a).map(v => (v & 0xFF).toString(16).padStart(2, '0')).join(' ');
const toHexCompact = a => Array.from(a).map(v => (v & 0xFF).toString(16).padStart(2, '0')).join('');
const rgbHex = a => '#' + a.map(h2).join('');
const ordCol = ([r, g, b], o) => o === 'GRB' ? [g, r, b] : o === 'BGR' ? [b, g, r] : o === 'RBG' ? [r, b, g] : [r, g, b];
const unOrdCol = ([c0, c1, c2], o) => o === 'GRB' ? [c1, c0, c2] : o === 'BGR' ? [c2, c1, c0] : o === 'RBG' ? [c0, c2, c1] : [c0, c1, c2];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const escHtml = s => String(s).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

window.haptic = (ms = 12) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} };

// ================= THEME (SÁNG / TỐI / THEO HỆ THỐNG) =================
const sysDarkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function isDarkActive() {
  return cfg.theme === 'dark' || (cfg.theme === 'auto' && !!sysDarkMq?.matches);
}
function applyTheme() {
  const dark = isDarkActive();
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('active', b.dataset.themeOpt === cfg.theme));
  const lbl = cfg.theme === 'light' ? 'Sáng' : cfg.theme === 'dark' ? 'Tối' : `Hệ thống (${dark ? 'Tối' : 'Sáng'})`;
  if ($('themeNowBadge')) $('themeNowBadge').textContent = lbl;
  paintRange($('lvlSlider')); paintRange($('b0Slider')); paintRange($('b2Slider'));
  if (curTab === 'chart') drawChart();
}
window.setThemeMode = mode => {
  cfg.theme = ['light', 'dark', 'auto'].includes(mode) ? mode : 'auto';
  applyTheme(); saveCfg();
};

// ================= NGÔN NGỮ (VI / EN) =================
const I18N = {
  vi: {
    tabCtrl: 'Kiri TH28 Pro Max', tabLed: 'Điều chỉnh màu', tabChart: 'Biểu đồ & Bảo vệ', tabTx: 'Cài đặt & Kết nối',
    heroVoltLbl: 'Điện áp (b18)', cardProtect: 'Bảo vệ & Cảnh báo',
    rtTitle: 'Thông số thời gian thực (B1)', sTemp: 'Nhiệt độ sò (b16)', sPwr: 'Công suất (b20)', sVolt: 'Điện áp USB-C (b18)', sMode: 'Chế độ / Mức thật',
    protTitle: 'Bảo vệ sò & Cảnh báo', protTempT: 'Cảnh báo ngưỡng nhiệt độ', protTempS: 'Báo khi mặt lạnh quá nóng hoặc quá lạnh',
    hotLbl: 'Nóng >', coldLbl: 'Lạnh <', beepLbl: 'Bíp / Rung khi báo', testBeepBtn: 'Test bíp',
    protVoltT: 'Cảnh báo sụt áp bất thường', protVoltS: 'Phát hiện củ sạc / cáp tụt áp sâu khi tải cao (b18)', voltDropLbl: 'Tự hạ về 70% nếu sụt áp nặng',
    protSoftT: 'Tắt êm chống sốc nhiệt (Soft Stop)', protSoftS: 'Hạ bậc 60% → 30% → 15% (~10s) để xả nhiệt trước khi cắt nguồn',
    protFanT: 'Chống quá nhiệt / kẹt quạt', protFanS: 'Báo động khi ăn ≥20W liên tục 45s mà nhiệt tăng ngược hoặc >38°C', fanCutLbl: 'Tự ngắt nguồn (B4 00) khi quá nhiệt',
    chartTitle: 'Biểu đồ Nhiệt độ & Công suất', legTemp: '● Nhiệt độ (°C)', legPwr: '● Công suất (W)',
    sessTitle: 'Báo cáo phiên & So sánh hạ nhiệt', sessNew: 'Phiên mới', sessDur: 'Thời lượng', sessRange: 'Bắt đầu → Min',
    sessRate: 'Tốc độ hạ', sessT0: 'Chạm 0°C', sessT10: 'Chạm -10°C', sessWh: 'Điện năng', sessSave: 'Lưu phiên',
    themeTitle: 'Giao diện hiển thị', thLight: 'Sáng', thDark: 'Tối', thAuto: 'Hệ thống', langTitle: 'Ngôn ngữ / Language',
    bForceOff: 'Tắt ngay', bAckAlert: 'Tắt báo'
  },
  en: {
    tabCtrl: 'Kiri TH28 Pro Max', tabLed: 'LED Lighting', tabChart: 'Charts & Protection', tabTx: 'Settings & BLE',
    heroVoltLbl: 'Input Volt (b18)', cardProtect: 'Protection & Alerts',
    rtTitle: 'Real-time Telemetry (B1)', sTemp: 'Cold Plate (b16)', sPwr: 'Power (b20)', sVolt: 'USB-C Voltage (b18)', sMode: 'Mode / Actual Level',
    protTitle: 'Cooler Protection & Alerts', protTempT: 'Temperature Threshold Alert', protTempS: 'Alert when cold plate is too hot or too cold',
    hotLbl: 'Hot >', coldLbl: 'Cold <', beepLbl: 'Beep / Vibrate', testBeepBtn: 'Test Beep',
    protVoltT: 'Voltage Sag Guard', protVoltS: 'Detect weak charger/cable voltage drop under load (b18)', voltDropLbl: 'Auto drop to 70% on severe sag',
    protSoftT: 'Soft Stop (Anti Thermal Shock)', protSoftS: 'Step down 60% → 30% → 15% (~10s) to vent heat before power off',
    protFanT: 'Overheat / Fan Stall Guard', protFanS: 'Alarm if ≥20W for 45s with rising temp or >38°C', fanCutLbl: 'Auto cut power (B4 00) on overheat',
    chartTitle: 'Temperature & Power Chart', legTemp: '● Temp (°C)', legPwr: '● Power (W)',
    sessTitle: 'Session Report & Cooling Speed', sessNew: 'New', sessDur: 'Duration', sessRange: 'Start → Min',
    sessRate: 'Cool Rate', sessT0: 'Time to 0°C', sessT10: 'Time to -10°C', sessWh: 'Energy', sessSave: 'Save',
    themeTitle: 'Appearance', thLight: 'Light', thDark: 'Dark', thAuto: 'System', langTitle: 'Language / Ngôn ngữ',
    bForceOff: 'Cut Now', bAckAlert: 'Mute'
  }
};
function t(key) { return (I18N[cfg.lang] && I18N[cfg.lang][key]) || I18N.vi[key] || key; }
function applyLang() {
  const isEn = cfg.lang === 'en';
  document.documentElement.lang = isEn ? 'en' : 'vi';
  TAB_TITLES.ctrl = t('tabCtrl'); TAB_TITLES.led = t('tabLed'); TAB_TITLES.chart = t('tabChart'); TAB_TITLES.tx = t('tabTx');
  if ($('hTitle')) $('hTitle').textContent = TAB_TITLES[curTab] || TAB_TITLES.ctrl;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  if ($('bForceOff')) $('bForceOff').textContent = t('bForceOff');
  if ($('bAckAlert')) $('bAckAlert').textContent = t('bAckAlert');
  document.querySelectorAll('#langSeg button').forEach(b => b.classList.toggle('active', b.dataset.langOpt === cfg.lang));
  if ($('langNowBadge')) $('langNowBadge').textContent = isEn ? 'English' : 'Tiếng Việt';
  syncPivaCards();
}
window.setLang = lang => {
  cfg.lang = lang === 'en' ? 'en' : 'vi';
  applyLang(); saveCfg();
  toast(cfg.lang === 'en' ? 'Switched to English' : 'Đã chuyển sang Tiếng Việt');
};

if (sysDarkMq) {
  const onSysTheme = () => { if (cfg.theme === 'auto') applyTheme(); };
  if (sysDarkMq.addEventListener) sysDarkMq.addEventListener('change', onSysTheme);
  else if (sysDarkMq.addListener) sysDarkMq.addListener(onSysTheme);
}

let rangeRaf = null;
function paintRange(el) {
  if (!el) return;
  const min = Number(el.min || 0), max = Number(el.max || 100), val = Number(el.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  const track = isDarkActive() ? '#2a313e' : '#dfe2e6';
  el.style.background = `linear-gradient(90deg,#64d12a 0%,#64d12a ${pct}%,${track} ${pct}%,${track} 100%)`;
}
function paintRangeRaf(el) {
  if (rangeRaf) cancelAnimationFrame(rangeRaf);
  rangeRaf = requestAnimationFrame(() => { paintRange(el); rangeRaf = null; });
}

function buildColorRings(rbId, whId, r = 85) {
  const rb = $(rbId), wh = $(whId);
  if (rb) {
    const p = [];
    for (let i = 0; i < 36; i++) {
      const a1 = (i / 36) * Math.PI * 2, a2 = ((i + 1.2) / 36) * Math.PI * 2;
      p.push(`<path d="M${(120 + r * Math.cos(a1)).toFixed(1)} ${(120 + r * Math.sin(a1)).toFixed(1)}A${r} ${r} 0 0 1 ${(120 + r * Math.cos(a2)).toFixed(1)} ${(120 + r * Math.sin(a2)).toFixed(1)}" stroke="hsl(${Math.round(i * 10)},96%,54%)"/>`);
    }
    rb.innerHTML = p.join('');
  }
  if (wh) {
    const cols = ['#ff2a3c', '#f59e0b', '#64d12a', '#00d4ff', '#3b82f6', '#a855f7'];
    const p = [];
    for (let i = 0; i < 6; i++) {
      const a1 = (i / 6) * Math.PI * 2 + 0.08, a2 = ((i + 0.78) / 6) * Math.PI * 2;
      p.push(`<path d="M${(120 + r * Math.cos(a1)).toFixed(1)} ${(120 + r * Math.sin(a1)).toFixed(1)}A${r} ${r} 0 0 1 ${(120 + r * Math.cos(a2)).toFixed(1)} ${(120 + r * Math.sin(a2)).toFixed(1)}" stroke="${cols[i]}"/>`);
    }
    wh.innerHTML = p.join('');
  }
}
function buildFanBlades(elId, count = 11) {
  const g = $(elId);
  if (!g) return;
  const p = [];
  for (let i = 0; i < count; i++) {
    p.push(`<path d="M120 96C136 82 162 72 184 82C170 96 150 108 130 113Z" transform="rotate(${(i * 360 / count).toFixed(2)} 120 120)"/>`);
  }
  g.innerHTML = p.join('');
}

const cfg = { ...DEFAULT_CFG, devId: DEFAULT_CFG.devId.slice() };

const state = {
  demo: false, connected: false, transport: 'none',
  actual: {
    hasB1: false, pwr: null, mode: null, temp: null, lvl: null, b18: null, pwrW: null,
    b1: null, prevB1: null, lastB1At: 0,
    hasB9: false, led: null, b0: null, b2: null, rgb: null, b9: null
  },
  optimistic: null, inferred: null, pending: null,
  stats: { ok: 0, badCs: 0, frag: 0, minT: null, maxT: null, maxW: null, sumW: 0, cntW: 0, wh: 0, lastWhTs: 0, peakV: 0, lowVoltTicks: 0 },
  session: { active: false, startedAt: 0, startTemp: null, minTemp: null, t0Sec: null, t10Sec: null, sumW: 0, maxW: 0, sumV: 0, cnt: 0, wh: 0 },
  fanGuard: { highWStartAt: 0, baseTemp: null, tripped: false },
  softStop: { active: false, token: 0, timer: null },
  history: [], recording: false, csvRows: [], snaps: { c100: null, turbo: null },
  ledUi: { id: 6, rgb: [255, 42, 60], dragging: false, lastInteract: 0 },
  sliderDragging: false, alertMutedUntil: 0, lastBeepAt: 0,
  timer: { active: false, pendingOff: false, endAt: 0, choice: 15, lastMins: 15 }
};

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

const TAB_TITLES = { ctrl: 'Kiri TH28 Pro Max', led: 'Điều chỉnh màu', chart: 'Biểu đồ & cảnh báo', tx: 'Cài đặt & kết nối' };
let curTab = 'ctrl';
function showTab(name) {
  if (!TAB_TITLES[name]) name = 'ctrl';
  curTab = name;
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
  $('hTitle').textContent = TAB_TITLES[name];
  $('bBack').classList.toggle('hide', name === 'ctrl');
  $('bMenu').classList.toggle('hide', name === 'tx');
  if (name === 'led') { updColorUi(); updLedUi(); }
  if (name === 'chart') drawChart();
  if (name === 'tx' && $('accB1')?.open) renderB1Table();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
window.switchTab = name => {
  if (name === curTab) return;
  try {
    if (name === 'ctrl') { if (history.state && history.state.kiriTab) { history.back(); return; } }
    else if (curTab === 'ctrl') history.pushState({ kiriTab: name }, '');
    else history.replaceState({ kiriTab: name }, '');
  } catch (_) {}
  showTab(name);
};
window.goBack = () => window.switchTab('ctrl');
window.openTx = anchor => {
  const isChart = anchor === 'chart' || anchor === 'protectCard';
  window.switchTab(isChart ? 'chart' : 'tx');
  setTimeout(() => {
    const el = $(anchor === 'chart' ? 'protectCard' : anchor);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 80);
};
window.addEventListener('popstate', () => showTab(history.state && history.state.kiriTab ? history.state.kiriTab : 'ctrl'));

// ================= PENDING / TIMEOUT =================
function startPending(label, checkFn, retryFn, uiHint = {}, timeoutMs = 4500) {
  clearPending();
  state.pending = { label, checkFn, retryFn, uiHint, startedAt: Date.now(), failed: false, timerId: setTimeout(onPendingTimeout, timeoutMs) };
  renderPendingBar(); renderFromTruth();
}
function checkPendingSatisfied() {
  const p = state.pending;
  if (p && p.checkFn(state.actual)) { log(`Xác nhận OK: ${p.label}`); clearPending(); }
}
function onPendingTimeout() {
  if (!state.pending) return;
  state.pending.failed = true; state.optimistic = null;
  log(`HẾT THỜI GIAN CHỜ: ${state.pending.label}`);
  renderPendingBar(); renderFromTruth();
}
function clearPending() {
  if (state.pending && state.pending.timerId) clearTimeout(state.pending.timerId);
  state.pending = null; renderPendingBar(); renderFromTruth();
}
function renderPendingBar() {
  const bar = $('pendingBar'), p = state.pending;
  if (!p) { bar.className = 'banner'; return; }
  if (p.failed) {
    bar.className = 'banner show error';
    $('pendingSpin').style.display = 'none';
    $('pendingTxt').textContent = `Không thấy sò xác nhận: ${p.label}`;
    $('bRetry').style.display = 'inline-block'; $('bDismiss').style.display = 'inline-block';
  } else {
    bar.className = 'banner show pending';
    $('pendingSpin').style.display = 'block';
    $('pendingTxt').textContent = `Đang chuyển: ${p.label}…`;
    $('bRetry').style.display = 'none'; $('bDismiss').style.display = 'none';
  }
}
// (bRetry / bDismiss được gắn trong initApp())

// ================= RENDER UI =================
function renderFromTruth() {
  const a = state.actual, eff = getEffectiveB1(), st = state.stats, p = state.pending;

  document.querySelectorAll('.pending-btn').forEach(el => el.classList.remove('pending-btn'));
  if (p && !p.failed && p.uiHint) {
    if (p.uiHint.btnId && $(p.uiHint.btnId)) $(p.uiHint.btnId).classList.add('pending-btn');
    if (p.uiHint.mode !== undefined) {
      const mBtn = document.querySelector(`[data-mode="${p.uiHint.mode}"]`);
      if (mBtn) mBtn.classList.add('pending-btn');
    }
  }

  const fans = [$('fanBlades'), $('ledFanBlades')];
  if (!eff.hasB1) {
    $('pwrBadge').textContent = state.connected ? 'Chờ B1' : 'Chưa nối';
    $('pwrBadge').className = 'badge';
    fans.forEach(f => f && f.classList.remove('spinning'));
    return;
  }

  $('pwrBadge').textContent = eff.pwr ? 'Đang bật' : 'Đang tắt';
  $('pwrBadge').className = 'badge ' + (eff.pwr ? 'on' : 'err');

  const mName = MODE_NAME[eff.mode] || ('0x' + h2(eff.mode));
  const avgW = st.cntW ? (st.sumW / st.cntW).toFixed(1) : '--';

  if (a.hasB1) {
    const v = a.b18 / 10;
    const amp = v > 0.5 ? (a.pwrW / v).toFixed(2) : '--';
    $('heroTemp').textContent = a.temp;
    $('heroPwr').textContent = a.pwrW;
    $('heroVolt').textContent = `${v.toFixed(1)} V`;
    $('valTemp').textContent = `${a.temp} °C`;
    $('subTemp').textContent = `Min ${st.minT ?? '--'}° | Max ${st.maxT ?? '--'}°`;
    $('valPwr').textContent = `${a.pwrW} W`;
    $('subPwr').textContent = `Max ${st.maxW ?? '--'}W | TB ${avgW}W`;
    $('valVolt').textContent = `${v.toFixed(1)} V`;
    $('subVolt').textContent = `~${amp} A · ${st.wh.toFixed(2)} Wh`;
    updateChargerBadge(a, v);
  }

  $('heroLvl').textContent = eff.mode === 0x15 ? `${eff.lvl}%` : mName;
  $('heroMode').textContent = !eff.pwr ? 'Đã tắt nguồn' : (eff.mode === 0x15 ? `Tùy chỉnh ${eff.lvl}%` : `Chế độ ${mName}`);
  $('modeDot').style.background = eff.pwr ? 'var(--acc)' : '#52525b';
  $('valLvl').textContent = eff.mode === 0x15 ? `${eff.lvl}%` : mName;
  $('subMode').textContent = `mode=0x${h2(eff.mode)} | b17=${eff.lvl}`;

  $('bPwrToggle').classList.toggle('is-on', eff.pwr === true);
  if (eff.pwr) {
    let speedNorm = 0.55;
    if (eff.mode === 0x11) speedNorm = 0.3;
    else if (eff.mode === 0x12) speedNorm = 0.58;
    else if (eff.mode === 0x13) speedNorm = 0.88;
    else if (eff.mode === 0x14) speedNorm = clamp((a.pwrW || 18) / 32, 0.3, 0.9);
    else if (eff.mode === 0x15) speedNorm = clamp((eff.lvl || 50) / 100, 0.18, 1);
    const dur = (1.6 - speedNorm * 1.28).toFixed(2) + 's';
    fans.forEach(f => { if (f) { f.style.setProperty('--fan-dur', dur); f.classList.add('spinning'); } });
  } else {
    fans.forEach(f => f && f.classList.remove('spinning'));
  }

  $('inferWrap').innerHTML = (eff.mode === 0x15 && eff.lvl === 100)
    ? `<span class="tag-infer">${state.inferred === 'turbo' ? 'Turbo' : '100%'}</span>` : '';

  $('bPwrOn').classList.toggle('pwr-on', eff.pwr === true);
  $('bPwrOff').classList.toggle('pwr-off', eff.pwr === false);
  document.querySelectorAll('[data-mode]').forEach(btn => {
    btn.classList.toggle('active', eff.pwr && Number(btn.dataset.mode) === eff.mode);
  });

  const is100 = eff.pwr && eff.mode === 0x15 && eff.lvl === 100;
  $('bTurboOn').classList.toggle('turbo-on', is100);
  if ($('turboSwitch')) $('turboSwitch').classList.toggle('is-on', is100);

  document.querySelectorAll('#lvlChips button').forEach(btn => {
    const c = Number(btn.dataset.chip);
    btn.classList.toggle('chip-on', eff.pwr && ((c === 0 && eff.mode === 0x14) || (c > 0 && eff.mode === 0x15 && eff.lvl === c)));
  });

  if (!state.sliderDragging && !rampTimer) {
    $('lvlSlider').value = eff.mode === 0x15 ? eff.lvl : 0;
    paintRange($('lvlSlider'));
    $('lvlVal').textContent = eff.mode === 0x15 ? eff.lvl : mName;
    $('lvlInfo').textContent = eff.mode === 0x15 ? `Mức thật: ${eff.lvl}%` : `Đang ở ${mName}`;
  }
  if (typeof applyAmbientLedTheme === 'function') applyAmbientLedTheme();
}

// ================= ĐIỀU KHIỂN LẠNH =================
function stopRamp() { rampToken++; if (rampTimer) { clearTimeout(rampTimer); rampTimer = null; } }
function pollSoon(cmd = 'B1') {
  setTimeout(() => {
    if (cmd === 'B9') enqueueCmd(cfg.pollCmdB9, cfg.pollExtB9, { priority: true, quiet: true }).catch(() => {});
    else enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { priority: true, quiet: true }).catch(() => {});
  }, 240);
}
window.manualPollPair = () => {
  enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { priority: true }).catch(() => {});
  enqueueCmd(cfg.pollCmdB9, cfg.pollExtB9, { priority: true }).catch(() => {});
  toast('Đã gửi hỏi B1 + B9');
};
window.onMainPowerToggle = () => {
  if (!state.connected && !state.demo) { toast('Hãy bấm Kết nối trước nhé'); return; }
  const eff = getEffectiveB1();
  reqPower(eff.hasB1 ? !eff.pwr : true);
};
function cancelSoftStop() {
  state.softStop.token++;
  if (state.softStop.timer) { clearTimeout(state.softStop.timer); state.softStop.timer = null; }
  state.softStop.active = false;
  if ($('softStopBar')) $('softStopBar').classList.remove('show');
}
window.forcePowerOffNow = () => {
  cancelSoftStop();
  reqPower(false, { forceImmediate: true });
};
window.reqPower = (on, opts = {}) => {
  stopRamp(); clearTimeout(nudgeTimer);
  if (on) {
    cancelSoftStop();
    if (state.timer.pendingOff) cancelSleepTimer(true);
  } else {
    cancelModeLedSeq();
    if (typeof stopLedShow === 'function') stopLedShow(true);
    if (!opts.fromTimer && (state.timer.active || state.timer.pendingOff)) cancelSleepTimer(true);
    const a = state.actual;
    const isHeavy = a.hasB1 && a.pwr && (a.mode === 0x13 || (a.mode === 0x15 && a.lvl >= 70) || a.pwrW >= 24);
    if (!opts.forceImmediate && cfg.softStop && isHeavy && !state.softStop.active) {
      startSoftStop();
      return;
    }
    cancelSoftStop();
  }
  setOptimistic({ pwr: on }, 800);
  startPending(on ? 'Bật nguồn' : 'Tắt nguồn', a => a.hasB1 && a.pwr === on, () => reqPower(on, { forceImmediate: true }), { btnId: 'bPwrToggle' });
  enqueueCmd(0xB4, [on ? 1 : 0], { priority: true, coalesce: false }).then(() => pollSoon('B1')).catch(() => {});
};
function startSoftStop() {
  cancelSoftStop();
  const tok = state.softStop.token;
  state.softStop.active = true;
  const steps = [60, 30, 15];
  const bar = $('softStopBar'), txt = $('softStopTxt');
  if (bar) bar.classList.add('show');
  log('Bắt đầu Tắt êm (Soft Stop): 60% → 30% → 15% → Tắt');
  (async () => {
    try {
      if (!state.actual.hasB1 || state.actual.mode !== 0x15) {
        await enqueueCmd(0xB5, [0x15], { priority: true });
        await sleep(120);
      }
      for (let i = 0; i < steps.length; i++) {
        if (tok !== state.softStop.token || (!state.connected && !state.demo)) return;
        const lv = steps[i];
        if (txt) txt.textContent = cfg.lang === 'en'
          ? `Soft Stop: cooling down (${lv}%) — step ${i + 1}/3…`
          : `Tắt êm xả nhiệt: ${lv}% (bước ${i + 1}/3)…`;
        await enqueueCmd(0xB6, [lv], { priority: true });
        await new Promise(r => { state.softStop.timer = setTimeout(r, 3400); });
      }
      if (tok !== state.softStop.token) return;
      cancelSoftStop();
      reqPower(false, { forceImmediate: true });
    } catch (_) { cancelSoftStop(); }
  })();
}
window.reqMode = (modeCode, opts = {}) => {
  stopRamp(); clearTimeout(nudgeTimer); state.inferred = null;
  setOptimistic({ pwr: true, mode: modeCode }, 800);
  const label = `Chế độ ${MODE_NAME[modeCode] || h2(modeCode)}`;
  startPending(label, a => a.hasB1 && a.pwr && a.mode === modeCode, () => reqMode(modeCode, opts), { mode: modeCode });
  (async () => {
    if (state.actual.hasB1 && !state.actual.pwr) { await enqueueCmd(0xB4, [1], { priority: true, coalesce: false }); await sleep(110); }
    await enqueueCmd(0xB5, [modeCode & 0xFF], { priority: true });
    if (!opts.skipModeLed) triggerModeLed(modeCode);
    pollSoon('B1');
  })().catch(() => {});
};
window.reqLevel = (targetLvl, source = 'custom', opts = {}) => {
  clearTimeout(nudgeTimer); stopRamp();
  const tok = rampToken, lvl = clamp(targetLvl, 0, 100);
  if (lvl === 0) {
    state.inferred = null;
    setOptimistic({ pwr: true, mode: 0x14 }, 850);
    startPending('Tắt Turbo → AI', a => a.hasB1 && a.mode === 0x14, () => reqLevel(0, 'ai', opts), { btnId: 'bTurboOn', mode: 0x14 });
    (async () => {
      await enqueueCmd(0xB6, [0x03], { priority: true }); await sleep(120);
      if (tok !== rampToken) return;
      await enqueueCmd(0xB5, [0x14], { priority: true });
      if (!opts.skipModeLed) triggerModeLed(0x14);
      pollSoon('B1');
    })().catch(() => {});
    return;
  }
  state.inferred = lvl === 100 ? source : 'custom';
  setOptimistic({ pwr: true, mode: 0x15, lvl }, 850);
  const curActual = (state.actual.hasB1 && state.actual.mode === 0x15) ? state.actual.lvl : 10;
  const useRamp = $('chkRamp').checked && Math.abs(lvl - curActual) > 15;
  const steps = useRamp ? Math.ceil(Math.abs(lvl - curActual) / 15) : 1;
  const label = (lvl === 100 && source === 'turbo') ? 'Turbo (100%)' : `Mức tùy chỉnh ${lvl}%`;

  startPending(label, a => a.hasB1 && a.pwr && a.mode === 0x15 && a.lvl === lvl, () => reqLevel(lvl, source, opts), { btnId: source === 'turbo' ? 'bTurboOn' : null }, 4500 + steps * 550);
  if (lvl === 100 && source === 'turbo' && !opts.skipModeLed) triggerModeLed('turbo');

  (async () => {
    if (state.actual.hasB1 && !state.actual.pwr) { await enqueueCmd(0xB4, [1], { priority: true, coalesce: false }); await sleep(110); }
    if (!state.actual.hasB1 || state.actual.mode !== 0x15) { await enqueueCmd(0xB5, [0x15], { priority: true }); await sleep(120); }
    if (tok !== rampToken) return;
    if (!useRamp) { $('wSub').textContent = `Đã gửi mức ${lvl}% — chờ B1 xác nhận…`; await enqueueCmd(0xB6, [lvl], { priority: true }); pollSoon('B1'); return; }
    let cur = curActual;
    const step = async () => {
      if (tok !== rampToken) return;
      const rem = lvl - cur; cur += Math.sign(rem) * Math.min(15, Math.abs(rem));
      $('wSub').textContent = `Tăng/giảm êm: ${cur}% → ${lvl}%`;
      await enqueueCmd(0xB6, [cur], { priority: true }).catch(() => {});
      if (cur !== lvl) rampTimer = setTimeout(step, 450);
      else { rampTimer = null; $('wSub').textContent = `Đã gửi ${lvl}% — chờ B1 xác nhận…`; pollSoon('B1'); }
    };
    step();
  })().catch(() => {});
};
window.nudgeLvl = d => {
  const nx = clamp((Number($('lvlSlider').value) || 0) + d, 0, 100);
  $('lvlSlider').value = nx; paintRangeRaf($('lvlSlider'));
  $('lvlVal').textContent = nx; $('wSub').textContent = nx === 0 ? 'Sẽ chuyển về AI…' : `Sẽ gửi mức ${nx}%…`;
  clearTimeout(nudgeTimer); nudgeTimer = setTimeout(() => reqLevel(nx, 'custom'), 420);
};

// ================= HẸN GIỜ TẮT BỀN BỈ (LOCALSTORAGE + WEB WORKER + XÁC NHẬN B1) =================
const TIMER_KEY = 'th28_sleep_timer_v1';
let timerTick = null, timerWorker = null, timerWorkerUrl = null;
let lastOffRetryAt = 0;

function fmtDuration(totalSec) {
  const s = Math.max(0, Math.ceil(totalSec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = n => String(n).padStart(2, '0');
  return h > 0 ? `${p(h)}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}
function fmtMinsVi(mins) {
  const m = Math.max(1, Math.round(mins)), h = Math.floor(m / 60), rem = m % 60;
  if (h > 0 && rem > 0) return `${h} giờ ${rem} phút`;
  return h > 0 ? `${h} giờ` : `${rem} phút`;
}
function fmtEta(ms) { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

function persistTimer() {
  try {
    if (!state.timer.active && !state.timer.pendingOff) {
      localStorage.removeItem(TIMER_KEY);
      return;
    }
    localStorage.setItem(TIMER_KEY, JSON.stringify({
      active: !!state.timer.active,
      pendingOff: !!state.timer.pendingOff,
      endAt: state.timer.endAt || 0,
      lastMins: state.timer.lastMins || 15
    }));
  } catch (_) {}
}
function startTimerLoop() {
  stopTimerLoop();
  try {
    const blob = new Blob(['setInterval(()=>postMessage(1),1000);'], { type: 'application/javascript' });
    timerWorkerUrl = URL.createObjectURL(blob);
    timerWorker = new Worker(timerWorkerUrl);
    timerWorker.onmessage = onTimerTick;
  } catch (_) {
    timerTick = setInterval(onTimerTick, 1000);
  }
}
function stopTimerLoop() {
  if (timerWorker) { try { timerWorker.terminate(); } catch (_) {} timerWorker = null; }
  if (timerWorkerUrl) { try { URL.revokeObjectURL(timerWorkerUrl); } catch (_) {} timerWorkerUrl = null; }
  if (timerTick) { clearInterval(timerTick); timerTick = null; }
}

window.openTimerSheet = () => { $('timerSheet').classList.add('show'); updateTimerPreview(); renderTimerUi(); };
window.closeTimerSheet = () => $('timerSheet').classList.remove('show');
window.selectTimerPreset = val => {
  state.timer.choice = val;
  document.querySelectorAll('#timerPills .t-pill').forEach(b => b.classList.toggle('active', String(b.dataset.min) === String(val)));
  $('tCustomBox').classList.toggle('show', val === 'custom');
  updateTimerPreview();
};
window.nudgeTimerMin = d => {
  const el = $('tCustomMin');
  el.value = clamp((Number(el.value) || 0) + d, 0, 720);
  updateTimerPreview();
};
window.updateTimerPreview = () => {
  const raw = Number($('tCustomMin').value);
  const pv = $('tCustomPreview');
  if (!raw || raw <= 0) {
    pv.className = 't-preview hint';
    pv.textContent = 'Ví dụ: 1 giờ 11 phút = 71 phút';
    return;
  }
  const m = clamp(raw, 1, 720);
  pv.className = 't-preview';
  pv.textContent = `= ${fmtMinsVi(m)} · Dự kiến tắt lúc ${fmtEta(Date.now() + m * 60000)}`;
};
window.confirmSleepTimer = () => {
  if (!state.connected && !state.demo) { toast('Hãy kết nối sò lạnh trước nhé'); return; }
  let mins = Number(state.timer.choice);
  if (state.timer.choice === 'custom') {
    const raw = Number($('tCustomMin').value);
    if (!raw || raw <= 0) { toast('Nhập số phút lớn hơn 0 trước nhé'); $('tCustomMin').focus(); return; }
    mins = clamp(raw, 1, 720);
  }
  startSleepTimer(mins);
  closeTimerSheet();
};
window.toggleTimerQuick = () => {
  if (state.timer.active || state.timer.pendingOff) cancelSleepTimer();
  else openTimerSheet();
};
function startSleepTimer(mins) {
  state.timer.active = true;
  state.timer.pendingOff = false;
  state.timer.lastMins = mins;
  state.timer.endAt = Date.now() + mins * 60000;
  lastOffRetryAt = 0;
  persistTimer();
  startTimerLoop();
  renderTimerUi();
  toast(`Đã hẹn tắt sau ${fmtMinsVi(mins)}`);
  log(`Bật hẹn giờ tắt: ${fmtMinsVi(mins)} (lúc ${fmtEta(state.timer.endAt)})`);
}
window.cancelSleepTimer = (silent = false) => {
  state.timer.active = false;
  state.timer.pendingOff = false;
  state.timer.endAt = 0;
  lastOffRetryAt = 0;
  persistTimer();
  stopTimerLoop();
  renderTimerUi();
  if (!silent) toast('Đã hủy hẹn giờ tắt');
};
function restoreSleepTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && (saved.active || saved.pendingOff) && Number(saved.endAt) > 0) {
      state.timer.active = !!saved.active;
      state.timer.pendingOff = !!saved.pendingOff;
      state.timer.endAt = Number(saved.endAt);
      state.timer.lastMins = Number(saved.lastMins) || 15;
      startTimerLoop();
      renderTimerUi();
      log(`Khôi phục hẹn giờ tắt (mốc ${fmtEta(state.timer.endAt)})`);
      if (state.timer.pendingOff || state.timer.endAt <= Date.now()) onTimerTick();
    }
  } catch (_) {}
}
function checkSleepTimerConfirm(a) {
  if (!state.timer.pendingOff) return;
  if (a.hasB1 && a.pwr === false) {
    cancelSleepTimer(true);
    log('Xác nhận B1: Đã tắt sò lạnh theo hẹn giờ');
    toast('Sò lạnh đã tắt theo hẹn giờ');
  }
}
function onTimerTick() {
  if (!state.timer.active && !state.timer.pendingOff) return;
  const now = Date.now();
  if (state.timer.pendingOff || state.timer.endAt - now <= 0) {
    if (!state.timer.pendingOff) {
      state.timer.pendingOff = true;
      state.timer.active = false;
      persistTimer();
      log('HẾT GIỜ HẸN -> Gửi lệnh tắt nguồn đến khi B1 xác nhận');
      toast('Hết giờ hẹn — đang tắt sò lạnh');
      if ($('chkBeep').checked) { playBeep(); haptic(180); }
    }
    const overdueMs = Math.max(0, now - state.timer.endAt);
    if ((state.connected || state.demo) && now - lastOffRetryAt >= 1500) {
      const waitSoftStop = state.softStop.active && !document.hidden && overdueMs < 18000;
      if (!waitSoftStop) {
        lastOffRetryAt = now;
        const forceImmediate = document.hidden || overdueMs >= 18000 || (!cfg.softStop);
        reqPower(false, { forceImmediate, fromTimer: true });
        if (!$('chkPoll').checked || document.hidden) {
          enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { quiet: true }).catch(() => {});
        }
      }
    }
    renderTimerUi();
    return;
  }
  renderTimerUi();
}
function renderTimerUi() {
  const on = state.timer.active || state.timer.pendingOff;
  const pending = !!state.timer.pendingOff;
  const str = pending
    ? 'Đang tắt…'
    : fmtDuration(on ? Math.max(0, (state.timer.endAt - Date.now()) / 1000) : 0);
  $('timerSwitch').classList.toggle('is-on', on);
  $('timerCard').classList.toggle('active', on);
  $('timerCardSub').textContent = pending
    ? 'Chờ B1 xác nhận tắt nguồn…'
    : (on ? `Còn ${str} (tắt ${fmtEta(state.timer.endAt)})` : 'Đang tắt');
  $('heroTimerPill').classList.toggle('show', on);
  $('heroTimerTxt').textContent = str;
  $('tLiveBox').classList.toggle('show', on);
  $('tLiveClock').textContent = pending ? '00:00:00' : str;
  $('tLiveEta').textContent = pending
    ? (state.connected || state.demo ? 'Đang gửi lệnh tắt nguồn…' : 'Chờ kết nối BLE để gửi lệnh tắt…')
    : (on ? `Dự kiến tắt lúc ${fmtEta(state.timer.endAt)}` : '');
  $('bCancelTimer').disabled = !on;
}


// ================= PRESETS =================
const DEFAULT_PRESETS = [
  { name: 'Chơi game (85%)', type: 'level', lvl: 85, source: 'custom', led: 6, b0: 85, b2: 74, rgb: [255, 42, 60] },
  { name: 'Mát êm (AI)', type: 'mode', mode: 0x14, led: 1, b0: 55, b2: 50, rgb: [92, 0, 0] },
  { name: 'Đóng băng (Turbo)', type: 'level', lvl: 100, source: 'turbo', led: 2, b0: 100, b2: 85, rgb: [0, 212, 255] }
];
let presets = [];
function loadPresets() {
  try { const raw = localStorage.getItem('th28_presets_v2'); presets = raw ? JSON.parse(raw) : DEFAULT_PRESETS.slice(); }
  catch (_) { presets = DEFAULT_PRESETS.slice(); }
  renderPresets();
}
function savePresets() { try { localStorage.setItem('th28_presets_v2', JSON.stringify(presets)); } catch (_) {} renderPresets(); }
function renderPresets() {
  $('presetList').innerHTML = presets.map((p, i) =>
    `<div class="preset-chip"><button class="p-apply" onclick="haptic();applyPreset(${i})">${escHtml(p.name)}</button><button class="p-del" onclick="delPreset(${i})" aria-label="Xóa">×</button></div>`
  ).join('');
}
window.openPresetModal = () => { $('presetNameInput').value = ''; $('presetModal').classList.add('show'); setTimeout(() => $('presetNameInput').focus(), 80); };
window.closePresetModal = () => $('presetModal').classList.remove('show');
window.confirmSavePreset = () => {
  const name = $('presetNameInput').value.trim();
  if (!name) { toast('Nhập tên preset trước nhé'); return; }
  const a = state.actual;
  presets.push({
    name, type: a.mode === 0x15 ? 'level' : 'mode',
    mode: a.mode || 0x14, lvl: a.lvl || 50, source: state.inferred || 'custom',
    led: state.ledUi.id, b0: Number($('b0Slider').value), b2: Number($('b2Slider').value), rgb: state.ledUi.rgb.slice()
  });
  savePresets(); closePresetModal(); toast(`Đã lưu "${name}"`);
};
window.delPreset = i => { presets.splice(i, 1); savePresets(); };
window.applyPreset = i => {
  const p = presets[i]; if (!p) return;
  cancelModeLedSeq(); log(`Áp dụng preset: ${p.name}`); toast(`Preset: ${p.name}`);
  if (p.type === 'level') reqLevel(p.lvl, p.source || 'custom', { skipModeLed: true });
  else reqMode(p.mode, { skipModeLed: true });
  if (typeof stopLedShow === "function") stopLedShow(true);
  if (p.led >= 0 && p.led <= 7) {
    state.ledUi.id = p.led;
    if (Array.isArray(p.rgb)) state.ledUi.rgb = p.rgb.slice();
    $('b0Slider').value = clamp(p.b0 ?? 100, 0, 100);
    $('b2Slider').value = clamp(p.b2 ?? 74, 0, 100);
    state.ledUi.lastInteract = Date.now();
    updColorUi(); updLedUi();
    setTimeout(() => enqueueCmd(0xB7, buildLedExtra(), { priority: true }).then(() => pollSoon('B9')).catch(() => {}), 260);
  }
};

// ================= BẢNG SOI 22 BYTE B1 =================
const B1_META = [
  { idx:0, st:'ok', desc: () => 'Header (0x6A)' }, { idx:1, st:'ok', desc: () => 'Lệnh B1' },
  { idx:2, st:'ok', desc: () => 'DEV_ID [0]' }, { idx:3, st:'ok', desc: () => 'DEV_ID [1]' },
  { idx:4, st:'ok', desc: () => 'DEV_ID [2]' }, { idx:5, st:'ok', desc: () => 'DEV_ID [3]' },
  { idx:6, st:'ok', desc: () => 'DEV_ID [4]' }, { idx:7, st:'ok', desc: () => 'DEV_ID [5]' },
  { idx:8, st:'ok', desc: v => `Payload = ${v}B` }, { idx:9, st:'ok', desc: () => 'Version (0x01)' },
  { idx:10, st:'ok', desc: () => 'Echo seq' }, { idx:11, st:'ok', desc: () => 'TS cao' },
  { idx:12, st:'ok', desc: () => 'TS thấp' }, { idx:13, st:'ok', desc: v => `Cờ firmware (0x${h2(v)})` },
  { idx:14, st:'ok', desc: v => `Nguồn: ${v === 1 ? 'BẬT' : v === 0 ? 'TẮT' : 'khác'}` },
  { idx:15, st:'ok', desc: v => `Chế độ: ${MODE_NAME[v] || 'khác'}` },
  { idx:16, st:'ok', desc: v => `Nhiệt độ: ${v - 64} °C` },
  { idx:17, st:'ok', desc: v => `Mức chạy: ${v}` },
  { idx:18, st:'ok', desc: v => `Điện áp USB-C: ${(v / 10).toFixed(1)} V` },
  { idx:19, st:'ok', desc: v => v === 0 ? 'Dự phòng / Lỗi = 0' : `Cờ/Lỗi (0x${h2(v)})` },
  { idx:20, st:'ok', desc: v => `Công suất: ${v} W` },
  { idx:21, st:'ok', desc: () => 'Checksum' }
];
const ST_LABEL = { ok: ['hiểu','st-ok'], unc: ['chưa XN','st-unc'], unk: ['chưa rõ','st-unk'] };
function initB1Table() {
  $('b1Tbody').innerHTML = B1_META.map(m => {
    const [txt, cls] = ST_LABEL[m.st];
    return `<tr id="b1r_${m.idx}"><td class="mono">b${String(m.idx).padStart(2,'0')}</td><td class="mono" id="b1h_${m.idx}">--</td><td id="b1d_${m.idx}">--</td><td id="b1m_${m.idx}">${m.desc(0)}</td><td><span class="st ${cls}">${txt}</span></td></tr>`;
  }).join('');
}
function renderB1Table() {
  const cur = state.actual.b1, prev = state.actual.prevB1;
  if (!cur) return;
  $('rawB1').textContent = `B1 (${cur.length}B): ${toHex(cur)}`;
  B1_META.forEach(m => {
    const i = m.idx, v = cur[i], changed = prev && prev[i] !== v;
    $('b1h_' + i).textContent = h2(v); $('b1d_' + i).textContent = v;
    $('b1m_' + i).textContent = m.desc(v) + (changed ? ` [${h2(prev[i])}→${h2(v)}]` : '');
    $('b1r_' + i).classList.toggle('changed', !!changed);
  });
}
window.snapB1 = key => {
  if (!state.actual.b1) { toast('Chưa có gói B1 hợp lệ'); return; }
  state.snaps[key] = new Uint8Array(state.actual.b1);
  renderDiffBox(); toast(`Đã chụp ${key === 'c100' ? 'Mức 100' : 'Turbo'}`);
};
function renderDiffBox() {
  const a = state.snaps.c100, b = state.snaps.turbo;
  const fmt = (pkt, other) => !pkt ? '<span style="color:var(--dim)">chưa chụp</span>' :
    Array.from(pkt).map((v, i) => (other && other[i] !== v && !(i >= 10 && i <= 12) && i !== 21) ? `<span class="diff-hi">${h2(v)}</span>` : h2(v)).join(' ');
  let summary = '';
  if (a && b) {
    const diffs = [];
    for (let i = 0; i < 22; i++) { if ((i >= 10 && i <= 12) || i === 21) continue; if (a[i] !== b[i]) diffs.push(`b${i}: ${h2(a[i])} vs ${h2(b[i])}`); }
    summary = diffs.length ? `<div style="margin-top:6px;color:#ef4444">Khác biệt: ${diffs.join(', ')}</div>` : `<div style="margin-top:6px;color:var(--acc-ink)">Giống hệt nhau (trừ seq/ts/cs).</div>`;
  }
  $('diffBox').innerHTML = `<div><b>Mức 100:</b> ${fmt(a, b)}</div><div style="margin-top:4px"><b>Turbo  :</b> ${fmt(b, a)}</div>${summary}`;
}
window.copyDiff = () => {
  copyText(`B1 Custom 100: ${state.snaps.c100 ? toHex(state.snaps.c100) : '(chưa chụp)'}\nB1 Turbo     : ${state.snaps.turbo ? toHex(state.snaps.turbo) : '(chưa chụp)'}`, 'Đã copy so sánh');
};

// ================= BIỂU ĐỒ & CSV & CẢNH BÁO =================
function drawChart() {
  const cv = $('teleChart'), ctx = cv.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = cv.clientWidth || 320, cssH = 190;
  if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const dark = isDarkActive();
  const winSec = Number($('chartWin').value), now = Date.now();
  const data = winSec > 0 ? state.history.filter(d => now - d.ts <= winSec * 1000) : state.history;
  $('chartPts').textContent = `${data.length} mẫu`;

  const pad = { l: 34, r: 34, t: 10, b: 18 }, pw = cssW - pad.l - pad.r, ph = cssH - pad.t - pad.b;
  ctx.strokeStyle = dark ? '#2d3545' : '#dfe2e6'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = pad.t + (ph * i / 4); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke(); }
  if (data.length < 2) { ctx.fillStyle = dark ? '#8d96a5' : '#8a9099'; ctx.font = '12px system-ui'; ctx.fillText('Chờ dữ liệu B1 để vẽ biểu đồ…', pad.l + 8, pad.t + ph / 2); return; }

  const temps = data.map(d => d.temp), pwrs = data.map(d => d.pwrW);
  const minT = Math.min(-20, Math.floor(Math.min(...temps) - 2)), maxT = Math.max(25, Math.ceil(Math.max(...temps) + 2));
  const maxW = Math.max(40, Math.ceil(Math.max(...pwrs) + 5));
  const t0 = data[0].ts, tSpan = Math.max(1000, data[data.length - 1].ts - t0);
  const xOf = ts => pad.l + ((ts - t0) / tSpan) * pw, yOfT = t => pad.t + (1 - (t - minT) / (maxT - minT)) * ph, yOfW = w => pad.t + (1 - w / maxW) * ph;

  ctx.font = '10px monospace';
  ctx.fillStyle = '#4cc91f'; ctx.textAlign = 'right';
  ctx.fillText(maxT + '°', pad.l - 4, pad.t + 8); ctx.fillText(Math.round((maxT + minT) / 2) + '°', pad.l - 4, pad.t + ph / 2 + 3); ctx.fillText(minT + '°', pad.l - 4, pad.t + ph);
  ctx.fillStyle = '#3b82f6'; ctx.textAlign = 'left';
  ctx.fillText(maxW + 'W', cssW - pad.r + 4, pad.t + 8); ctx.fillText(Math.round(maxW / 2) + 'W', cssW - pad.r + 4, pad.t + ph / 2 + 3); ctx.fillText('0W', cssW - pad.r + 4, pad.t + ph);

  if ($('chkAlert').checked) {
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,42,60,.5)';
    [Number($('thHot').value), Number($('thCold').value)].forEach(v => { if (v >= minT && v <= maxT) { const y = yOfT(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke(); } });
    ctx.restore();
  }
  ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2; ctx.beginPath();
  data.forEach((d, i) => { const x = xOf(d.ts), y = yOfW(d.pwrW); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
  ctx.strokeStyle = '#4cc91f'; ctx.lineWidth = 2.2; ctx.beginPath();
  data.forEach((d, i) => { const x = xOf(d.ts), y = yOfT(d.temp); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
}
window.resetStats = () => { state.history = []; Object.assign(state.stats, { minT: null, maxT: null, maxW: null, sumW: 0, cntW: 0, wh: 0, lastWhTs: 0, peakV: 0, lowVoltTicks: 0 }); renderFromTruth(); drawChart(); };
function buildCsvString() {
  return 'timestamp,power,mode,level,temp_c,power_w,input_voltage_v,inferred_flag,raw_b1_hex\n' +
    state.csvRows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
}
window.toggleRec = () => { state.recording = !state.recording; $('bRec').textContent = state.recording ? '■ Dừng ghi CSV' : '● Ghi CSV'; $('bRec').classList.toggle('pwr-off', state.recording); };
window.clearRec = () => { state.csvRows = []; $('bCsv').textContent = 'Xuất CSV (0)'; toast('Đã xóa log CSV'); };
window.copyCsv = () => { if (!state.csvRows.length) { toast('Chưa có mẫu CSV'); return; } copyText(buildCsvString(), `Đã copy ${state.csvRows.length} dòng CSV`); };
window.exportCsv = () => {
  if (!state.csvRows.length) { toast('Chưa có mẫu CSV'); return; }
  const blob = new Blob([buildCsvString()], { type: 'text/csv;charset=utf-8' }), url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `th28_log_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2500);
};
let sharedAudioCtx = null;
function playBeep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AC();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    const osc = sharedAudioCtx.createOscillator(), g = sharedAudioCtx.createGain();
    osc.type = 'sine'; osc.frequency.value = 880; g.gain.value = 0.12;
    osc.connect(g); g.connect(sharedAudioCtx.destination);
    osc.start(); osc.stop(sharedAudioCtx.currentTime + 0.18);
  } catch (_) {}
}
window.ackAlert = () => { state.alertMutedUntil = Date.now() + 60000; $('alertBar').classList.remove('show'); };
window.testBeep = () => { playBeep(); haptic(120); toast(cfg.lang === 'en' ? 'Beep / vibrate tested' : 'Đã test bíp / rung'); };

function triggerAlertBanner(msg) {
  if (Date.now() < state.alertMutedUntil) return;
  $('alertTxt').textContent = msg;
  $('alertBar').classList.add('show');
  if ($('chkBeep').checked && Date.now() - state.lastBeepAt > 4000) {
    state.lastBeepAt = Date.now(); playBeep(); haptic(180);
  }
}

function updateChargerBadge(a, volt) {
  const el = $('chargerBadge'); if (!el) return;
  if (!a.pwr) {
    el.textContent = `${volt.toFixed(1)}V · Chờ tải`;
    el.className = 'badge info';
    return;
  }
  const highDemand = a.mode === 0x13 || (a.mode === 0x15 && a.lvl >= 85);
  const weak = highDemand && (volt <= 9.5 || a.pwrW < 22);
  if (weak) {
    el.textContent = cfg.lang === 'en' ? `Weak Charger (${volt.toFixed(1)}V · ${a.pwrW}W)` : `Củ sạc / Cáp yếu (${volt.toFixed(1)}V · ${a.pwrW}W)`;
    el.className = 'badge warn';
  } else {
    el.textContent = cfg.lang === 'en' ? `Power OK (${volt.toFixed(1)}V)` : `Nguồn ổn định (${volt.toFixed(1)}V)`;
    el.className = 'badge on';
  }
}

function runProtectionGuards(a, volt) {
  let msg = '';
  const now = Date.now();

  // 1. Ngưỡng nhiệt độ
  if ($('chkAlert').checked) {
    const hot = Number($('thHot').value), cold = Number($('thCold').value);
    if (!Number.isNaN(hot) && a.temp > hot) msg = `CẢNH BÁO NÓNG: ${a.temp}°C > ${hot}°C`;
    else if (!Number.isNaN(cold) && a.temp < cold) msg = `CẢNH BÁO LẠNH: ${a.temp}°C < ${cold}°C`;
  }

  // 2. Sụt áp bất thường (b18)
  if (cfg.voltGuard && a.pwr && a.pwrW >= 12) {
    const sagDrop = state.stats.peakV >= 11 && (state.stats.peakV - volt) >= 1.5;
    const lowRail = state.stats.peakV >= 11 && volt <= 8.2;
    if (sagDrop || lowRail) {
      state.stats.lowVoltTicks++;
      if (state.stats.lowVoltTicks >= 3) {
        if (!msg) msg = `SỤT ÁP BẤT THƯỜNG: ${volt.toFixed(1)}V (đỉnh ${state.stats.peakV.toFixed(1)}V)`;
        if (cfg.voltAutoDrop && (a.mode === 0x13 || (a.mode === 0x15 && a.lvl > 70))) {
          state.stats.lowVoltTicks = 0;
          log(`BẢO VỆ SỤT ÁP (${volt.toFixed(1)}V) -> Tự hạ về 70%`);
          reqLevel(70, 'custom');
        }
      }
    } else {
      state.stats.lowVoltTicks = 0;
    }
  } else {
    state.stats.lowVoltTicks = 0;
  }

  // 3. Chống quá nhiệt / kẹt quạt
  const fg = state.fanGuard;
  if (cfg.fanGuard && a.pwr && a.pwrW >= 20) {
    if (!fg.highWStartAt) { fg.highWStartAt = now; fg.baseTemp = a.temp; fg.tripped = false; }
    else {
      const elapsed = (now - fg.highWStartAt) / 1000;
      const risingAnomaly = elapsed >= 45 && (a.temp - fg.baseTemp >= 4);
      const overheat = a.temp > 38;
      if (risingAnomaly || overheat) {
        msg = overheat ? `QUÁ NHIỆT NGUY HIỂM: ${a.temp}°C!` : `NGHI KẸT QUẠT / BÍ GIÓ: ${a.pwrW}W nhưng tăng +${a.temp - fg.baseTemp}°C!`;
        if (cfg.fanAutoCut && !fg.tripped) {
          fg.tripped = true;
          log('BẢO VỆ QUÁ NHIỆT/KẸT QUẠT -> Tự ngắt nguồn (B4 00)');
          reqPower(false, { forceImmediate: true });
        }
      }
    }
  } else {
    fg.highWStartAt = 0; fg.baseTemp = null; fg.tripped = false;
  }

  if (msg) triggerAlertBanner(msg);
  else $('alertBar').classList.remove('show');
}

// ================= BÁO CÁO PHIÊN CHƠI & SO SÁNH =================
let savedSessions = [];
function loadSessions() {
  try { savedSessions = JSON.parse(localStorage.getItem('th28_sessions_v1') || '[]'); }
  catch (_) { savedSessions = []; }
  renderSessionList();
}
function persistSessions() {
  try { localStorage.setItem('th28_sessions_v1', JSON.stringify(savedSessions.slice(0, 12))); } catch (_) {}
  renderSessionList();
}
function updateSessionMetrics(a, volt, dWh) {
  const s = state.session;
  if (a.pwr) {
    if (!s.active) {
      s.active = true; s.startedAt = a.lastB1At; s.startTemp = a.temp; s.minTemp = a.temp;
      s.t0Sec = a.temp <= 0 ? 0 : null; s.t10Sec = a.temp <= -10 ? 0 : null;
      s.sumW = 0; s.maxW = 0; s.sumV = 0; s.cnt = 0; s.wh = 0;
    }
    if (s.minTemp === null || a.temp < s.minTemp) s.minTemp = a.temp;
    const elapsedSec = Math.max(0, Math.round((a.lastB1At - s.startedAt) / 1000));
    if (s.t0Sec === null && a.temp <= 0) s.t0Sec = elapsedSec;
    if (s.t10Sec === null && a.temp <= -10) s.t10Sec = elapsedSec;
    s.sumW += a.pwrW; if (a.pwrW > s.maxW) s.maxW = a.pwrW;
    s.sumV += volt; s.cnt++; s.wh += dWh;
  }
  renderSessionLive();
}
function renderSessionLive() {
  const s = state.session;
  if (!s.active || !s.startedAt) {
    if ($('ssDur')) { $('ssDur').textContent = '00:00'; $('ssRange').textContent = '-- → --'; $('ssRate').textContent = '-- °C/p'; $('ssT0').textContent = '--'; $('ssT10').textContent = '--'; $('ssWh').textContent = '0.00 Wh'; }
    return;
  }
  const sec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
  const drop = (s.startTemp ?? 0) - (s.minTemp ?? 0);
  const rate = sec >= 10 ? (drop / (sec / 60)).toFixed(1) : '--';
  $('ssDur').textContent = fmtDuration(sec);
  $('ssRange').textContent = `${s.startTemp}° → ${s.minTemp}°`;
  $('ssRate').textContent = `${rate} °C/p`;
  $('ssT0').textContent = s.t0Sec !== null ? `${s.t0Sec}s` : '--';
  $('ssT10').textContent = s.t10Sec !== null ? `${s.t10Sec}s` : '--';
  $('ssWh').textContent = `${s.wh.toFixed(2)} Wh`;
}
window.resetSession = () => {
  state.session = { active: false, startedAt: 0, startTemp: null, minTemp: null, t0Sec: null, t10Sec: null, sumW: 0, maxW: 0, sumV: 0, cnt: 0, wh: 0 };
  renderSessionLive();
  toast(cfg.lang === 'en' ? 'Started new session' : 'Đã tạo phiên đo mới');
};
window.saveCurrentSession = () => {
  const s = state.session;
  if (!s.active || !s.cnt) { toast(cfg.lang === 'en' ? 'No active session data' : 'Chưa có dữ liệu phiên để lưu'); return; }
  const sec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
  const avgW = (s.sumW / s.cnt).toFixed(1), avgV = (s.sumV / s.cnt).toFixed(1);
  const label = ($('sessLabelInput').value || '').trim() || `Phiên ${new Date().toTimeString().slice(0, 5)} (${avgV}V)`;
  savedSessions.unshift({
    label, dur: fmtDuration(sec), startT: s.startTemp, minT: s.minTemp,
    t0: s.t0Sec, t10: s.t10Sec, avgW, maxW: s.maxW, avgV, wh: s.wh.toFixed(2)
  });
  $('sessLabelInput').value = '';
  persistSessions();
  toast(cfg.lang === 'en' ? 'Session saved' : 'Đã lưu báo cáo phiên');
};
window.delSession = i => { savedSessions.splice(i, 1); persistSessions(); };
function renderSessionList() {
  const el = $('sessList'); if (!el) return;
  if (!savedSessions.length) { el.innerHTML = ''; return; }
  el.innerHTML = savedSessions.map((x, i) => `<div class="sess-item">
    <div style="min-width:0">
      <b>${escHtml(x.label)} · ${x.dur}</b>
      <small>${x.startT}°→${x.minT}° · 0°C:${x.t0 ?? '--'}s · -10°C:${x.t10 ?? '--'}s · ${x.avgV}V · TB ${x.avgW}W · ${x.wh}Wh</small>
    </div>
    <button class="sm ghost" onclick="delSession(${i})" aria-label="Xóa">×</button>
  </div>`).join('');
}

// ================= KIỂM TRA CẬP NHẬT (GITHUB RELEASES) =================
function parseSemver(v) {
  const clean = String(v || '').trim().replace(/^v/i, '');
  const [core, pre = ''] = clean.split('-');
  const nums = core.split('.').map(n => parseInt(n, 10) || 0);
  while (nums.length < 3) nums.push(0);
  return { nums, pre };
}
function isNewerVersion(remote, local) {
  const a = parseSemver(remote), b = parseSemver(local);
  for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] > b.nums[i];
  if (b.pre && !a.pre) return true;
  if (!b.pre && a.pre) return false;
  return a.pre > b.pre;
}
window.checkUpdates = async () => {
  const repo = $('cfgRepo').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!repo || !repo.includes('/')) { toast('Nhập đúng dạng owner/repo'); return; }
  cfg.githubRepo = repo; saveCfg();
  const btn = $('bCheckUpd'), box = $('updStatus');
  btn.disabled = true; btn.textContent = 'Đang kiểm tra…';
  box.className = 'upd-box'; box.textContent = `Đang kiểm tra phát hành từ ${repo}…`;
  $('bOpenRel').style.display = 'none';
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(res.status === 404 ? 'Không thấy kho GitHub hoặc chưa có Release' : `HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list) || !list.length) {
      box.innerHTML = `Chưa có bản Release nào trên <b>${escHtml(repo)}</b>. Hiện tại: <b>v${APP_VERSION}</b>.`;
    } else {
      const latest = list[0], tag = latest.tag_name || latest.name || '';
      const apk = (latest.assets || []).find(a => /\.apk$/i.test(a.name || ''));
      latestReleaseUrl = apk?.browser_download_url || latest.html_url || `https://github.com/${repo}/releases`;
      if (isNewerVersion(tag, APP_VERSION)) {
        box.className = 'upd-box has-new';
        box.innerHTML = `Có bản mới <b>${escHtml(tag)}</b> (hiện tại v${APP_VERSION}).${latest.body ? '<br>' + escHtml(latest.body.slice(0, 140)) : ''}`;
        $('bOpenRel').textContent = apk ? 'Tải APK mới' : 'Mở trang phát hành';
        $('bOpenRel').style.display = 'block';
        toast(`Có bản mới ${tag}!`);
      } else {
        box.innerHTML = `Bạn đang ở bản mới nhất (<b>v${APP_VERSION}</b> · GitHub: ${escHtml(tag)}).`;
        toast('Đã là bản mới nhất');
      }
    }
  } catch (e) {
    box.textContent = 'Không kiểm tra được cập nhật: ' + (e.message || 'Kiểm tra kết nối mạng');
    toast('Lỗi kiểm tra cập nhật');
  } finally { btn.disabled = false; btn.textContent = 'Kiểm tra cập nhật'; }
};
window.openReleaseUrl = () => { if (latestReleaseUrl) window.open(latestReleaseUrl, '_blank', 'noopener'); };

// ================= CẤU HÌNH, LOG & KHỞI TẠO =================
function applyCfgToForm() {
  $('txWriteMode').value = cfg.txWriteMode;
  $('chkAutoReconn').checked = !!cfg.autoReconn;
  $('chkScanAll').checked = !!cfg.scanAll;
  $('chkRamp').checked = !!cfg.ramp;
  $('chkModeLed').checked = cfg.modeLedSync !== false;
  $('chkAlert').checked = !!cfg.alert;
  $('chkBeep').checked = !!cfg.beep;
  $('chkVoltGuard').checked = cfg.voltGuard !== false;
  $('chkVoltAutoDrop').checked = !!cfg.voltAutoDrop;
  $('chkSoftStop').checked = cfg.softStop !== false;
  $('chkFanGuard').checked = cfg.fanGuard !== false;
  $('chkFanAutoCut').checked = cfg.fanAutoCut !== false;
  $('thHot').value = cfg.thHot; $('thCold').value = cfg.thCold;
  $('colorOrd').value = cfg.ord; $('cfgRepo').value = cfg.githubRepo || '';
  $('cfgDevId').value = toHex(cfg.devId);
  $('cfgSvc').value = cfg.svc; $('cfgWrt').value = cfg.wrt; $('cfgNtf').value = cfg.ntf;
  $('txCfgB1').value = h2(cfg.pollCmdB1) + (cfg.pollExtB1.length ? ' ' + toHex(cfg.pollExtB1) : '');
  $('txCfgB9').value = h2(cfg.pollCmdB9) + (cfg.pollExtB9.length ? ' ' + toHex(cfg.pollExtB9) : '');
}
function parsePollField(str, defCmd) { const b = parseHex(str); return b.length ? { cmd: b[0], ext: b.slice(1) } : { cmd: defCmd, ext: [] }; }
window.saveTxConfig = () => {
  try {
    const devId = parseHex($('cfgDevId').value);
    if (devId.length !== 6) throw new Error('DEV_ID phải đúng 6 byte hex');
    const b1 = parsePollField($('txCfgB1').value, 0xB1), b9 = parsePollField($('txCfgB9').value, 0xB9);
    cfg.devId = devId;
    cfg.svc = $('cfgSvc').value.trim() || DEFAULT_CFG.svc;
    cfg.wrt = $('cfgWrt').value.trim() || DEFAULT_CFG.wrt;
    cfg.ntf = $('cfgNtf').value.trim() || DEFAULT_CFG.ntf;
    cfg.pollCmdB1 = b1.cmd; cfg.pollExtB1 = b1.ext; cfg.pollCmdB9 = b9.cmd; cfg.pollExtB9 = b9.ext;
    cfg.txWriteMode = $('txWriteMode').value;
    saveCfg(); toast('Đã lưu cấu hình TX');
  } catch (e) { toast(e.message); log('LỖI LƯU TX: ' + e.message); }
};
window.resetTxConfig = () => {
  Object.assign(cfg, DEFAULT_CFG, { devId: DEFAULT_CFG.devId.slice(), pollExtB1: [], pollExtB9: [] });
  applyCfgToForm(); applyTheme(); saveCfg(); toast('Đã khôi phục mặc định');
};
window.sendCustomHex = () => {
  try {
    const cmd = parseInt($('cCmd').value.trim(), 16);
    if (Number.isNaN(cmd)) throw new Error('CMD không hợp lệ');
    enqueueCmd(cmd, parseHex($('cExt').value), { priority: true, coalesce: false });
    toast(`Đã gửi 0x${h2(cmd)}`);
  } catch (e) { log('LỖI: ' + e.message); toast(e.message); }
};
function copyText(txt, msg) {
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(() => toast(msg)).catch(() => fallbackCopy(txt, msg));
  else fallbackCopy(txt, msg);
}
function fallbackCopy(txt, msg) {
  const ta = document.createElement('textarea');
  ta.value = txt; ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
  document.body.appendChild(ta); ta.focus(); ta.select();
  try { ta.setSelectionRange(0, txt.length); } catch (_) {}
  try { const ok = document.execCommand('copy'); toast(ok ? msg : 'Không copy được'); } catch (_) { toast('Không copy được'); }
  ta.remove();
}
function log(s) { const t = new Date().toTimeString().slice(0, 8), el = $('log'); el.textContent = `[${t}] ${s}\n` + el.textContent.slice(0, 6000); }
function updateMetaStrip() { $('stOk').textContent = state.stats.ok; $('stBad').textContent = state.stats.badCs; $('stFrag').textContent = state.stats.frag; $('stQ').textContent = txQueue.length; }
// (B1 age ticker khởi chạy trong initApp())

function loadCfg() {
  try {
    const s = { ...JSON.parse(localStorage.getItem('th28_cfg_v2') || '{}'), ...JSON.parse(localStorage.getItem('th28_cfg_v3') || '{}') };
    if (s.led >= 0 && s.led <= 7) state.ledUi.id = s.led;
    if (typeof ledShow !== 'undefined') {
      if (typeof s.noStrobe === 'boolean') ledShow.noStrobe = s.noStrobe;
      if (typeof s.showSpeed === 'number' && !Number.isNaN(s.showSpeed)) ledShow.speed = Math.max(0.6, Math.min(1.5, s.showSpeed));
    }
    if (Array.isArray(s.rgb) && s.rgb.length === 3) state.ledUi.rgb = s.rgb.map(v => clamp(v, 0, 255));
    if (s.b0 !== undefined) $('b0Slider').value = clamp(s.b0, 0, 100);
    if (s.b2 !== undefined) $('b2Slider').value = clamp(s.b2, 0, 100);
    if (['RGB', 'GRB', 'BGR', 'RBG'].includes(s.ord)) cfg.ord = s.ord;
    if (['light', 'dark', 'auto'].includes(s.theme)) cfg.theme = s.theme;
    if (s.lang === 'en' || s.lang === 'vi') cfg.lang = s.lang;
    ['ramp', 'autoReconn', 'scanAll', 'modeLedSync', 'alert', 'beep', 'voltGuard', 'voltAutoDrop', 'softStop', 'fanGuard', 'fanAutoCut'].forEach(k => { if (typeof s[k] === 'boolean') cfg[k] = s[k]; });
    if (s.thHot !== undefined) cfg.thHot = s.thHot;
    if (s.thCold !== undefined) cfg.thCold = s.thCold;
    if (['writeWithoutResponse', 'writeWithResponse', 'auto'].includes(s.txWriteMode)) cfg.txWriteMode = s.txWriteMode;
    if (typeof s.svc === 'string' && s.svc) cfg.svc = s.svc;
    if (typeof s.wrt === 'string' && s.wrt) cfg.wrt = s.wrt;
    if (typeof s.ntf === 'string' && s.ntf) cfg.ntf = s.ntf;
    if (typeof s.githubRepo === 'string' && s.githubRepo) cfg.githubRepo = s.githubRepo;
    if (Array.isArray(s.devId) && s.devId.length === 6) cfg.devId = s.devId;
    if (typeof s.pollCmdB1 === 'number') cfg.pollCmdB1 = s.pollCmdB1;
    if (Array.isArray(s.pollExtB1)) cfg.pollExtB1 = s.pollExtB1;
    if (typeof s.pollCmdB9 === 'number') cfg.pollCmdB9 = s.pollCmdB9;
    if (Array.isArray(s.pollExtB9)) cfg.pollExtB9 = s.pollExtB9;
  } catch (_) {}
  applyCfgToForm();
}
window.saveCfg = () => {
  try {
    cfg.txWriteMode = $('txWriteMode').value; cfg.ord = $('colorOrd').value;
    cfg.ramp = $('chkRamp').checked; cfg.modeLedSync = $('chkModeLed').checked;
    cfg.autoReconn = $('chkAutoReconn').checked; cfg.scanAll = $('chkScanAll').checked;
    cfg.alert = $('chkAlert').checked; cfg.thHot = Number($('thHot').value);
    cfg.thCold = Number($('thCold').value); cfg.beep = $('chkBeep').checked;
    cfg.voltGuard = $('chkVoltGuard').checked; cfg.voltAutoDrop = $('chkVoltAutoDrop').checked;
    cfg.softStop = $('chkSoftStop').checked; cfg.fanGuard = $('chkFanGuard').checked;
    cfg.fanAutoCut = $('chkFanAutoCut').checked;
    cfg.githubRepo = $('cfgRepo').value.trim();
    localStorage.setItem('th28_cfg_v3', JSON.stringify({
      ...cfg, led: state.ledUi.id, rgb: state.ledUi.rgb,
      b0: Number($('b0Slider').value), b2: Number($('b2Slider').value),
      noStrobe: typeof ledShow !== 'undefined' ? !!ledShow.noStrobe : false,
      showSpeed: typeof ledShow !== 'undefined' ? Number(ledShow.speed) : 1.0
    }));
  } catch (_) {}
  syncPivaCards();
};

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('bInstall').style.display = 'block'; });
window.installPwa = async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('bInstall').style.display = 'none'; };
const isCapacitorNative = !!(window.Capacitor?.isNativePlatform?.());
if (!isCapacitorNative && 'serviceWorker' in navigator && /^https?:/.test(location.protocol) && !location.hostname.includes('localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

window.toggleTurbo = () => {
  const eff = getEffectiveB1();
  if (eff.hasB1 && eff.pwr && eff.mode === 0x15 && eff.lvl === 100) reqLevel(0, 'ai');
  else reqLevel(100, 'turbo');
};
window.toggleAlertCard = () => { $('chkAlert').checked = !$('chkAlert').checked; saveCfg(); if (curTab === 'chart') drawChart(); };
window.toggleAutoReconnCard = () => {
  $('chkAutoReconn').checked = !$('chkAutoReconn').checked; saveCfg();
  toast($('chkAutoReconn').checked ? 'Đã bật tự kết nối lại' : 'Đã tắt tự kết nối lại');
};
function syncPivaCards() {
  const eff = getEffectiveB1(), st = state.stats;
  const id = state.ledUi.id, b0 = clamp($('b0Slider').value, 0, 100);
  const name = LED_META[id]?.name || ('LED ' + id);
  const showActive = (typeof getActiveShow === 'function') ? getActiveShow() : null;
  const ledDesc = showActive
    ? `Show: ${showActive.name}`
    : (b0 === 0 ? 'Đã tắt đèn (độ sáng 0)' : `${name} · ${isLedCustom(id) ? rgbHex(state.ledUi.rgb) : 'đa sắc'}`);
  $('ledCardSub').textContent = ledDesc;
  if ($('ledHeroCap')) $('ledHeroCap').textContent = ledDesc;
  const ledOnUi = b0 > 0 || !!showActive;
  $('ledSwitch').classList.toggle('is-on', ledOnUi);
  if ($('ledMasterSwitch')) $('ledMasterSwitch').classList.toggle('is-on', ledOnUi);

  const activeGuards = [
    $('chkAlert').checked, $('chkVoltGuard').checked, $('chkSoftStop').checked, $('chkFanGuard').checked
  ].filter(Boolean).length;
  $('alertSwitch').classList.toggle('is-on', activeGuards > 0);
  $('alertCardSub').textContent = activeGuards > 0
    ? (cfg.lang === 'en' ? `${activeGuards}/4 guards active` : `Đang bật ${activeGuards}/4 lớp bảo vệ`)
    : (cfg.lang === 'en' ? 'All off' : 'Đang tắt');
  if ($('protStateBadge')) {
    $('protStateBadge').textContent = activeGuards > 0 ? `${activeGuards}/4 Bật` : 'Đang tắt';
    $('protStateBadge').className = 'badge ' + (activeGuards > 0 ? 'on' : '');
  }

  const autoR = $('chkAutoReconn').checked;
  if ($('reconnCardSwitch')) $('reconnCardSwitch').classList.toggle('is-on', autoR);
  if ($('reconnCardSub')) $('reconnCardSub').textContent = autoR ? 'Tự nối lại: Bật · Giao diện' : 'Tự nối lại: Tắt · Giao diện';

  $('heroMinT').textContent = (st.minT !== null && st.minT !== undefined) ? `${st.minT}°C` : '--';
  const is100 = eff.hasB1 && eff.pwr && eff.mode === 0x15 && eff.lvl === 100;
  $('turboSub').textContent = is100 ? 'Đang chạy tối đa 100%' : 'Siêu tốc 100% · Cánh bướm';
  if ($('turboSwitch')) $('turboSwitch').classList.toggle('is-on', is100);
}

// ================= GẮN SỰ KIỆN & KHỞI TẠO ỨNG DỤNG =================
function initTouchGestures() {
  let sx = 0, sy = 0, edge = false;
  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    edge = sx < 26 && curTab !== 'ctrl';
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!edge || !e.changedTouches.length) return;
    edge = false;
    const dx = e.changedTouches[0].clientX - sx, dy = Math.abs(e.changedTouches[0].clientY - sy);
    if (dx > 75 && dy < 60) goBack();
  }, { passive: true });

  [['bleSheet', closeBleSheet], ['timerSheet', closeTimerSheet]].forEach(([id, closeFn]) => {
    const bg = $(id), sheet = bg?.querySelector('.bs');
    if (!sheet) return;
    let by = 0;
    sheet.addEventListener('touchstart', e => { if (sheet.scrollTop <= 0) by = e.touches[0].clientY; else by = 0; }, { passive: true });
    sheet.addEventListener('touchend', e => { if (by && e.changedTouches[0].clientY - by > 85) closeFn(); by = 0; }, { passive: true });
  });
}

function bindCoreControls() {
  $('bRetry').onclick = () => { if (state.pending?.retryFn) { const fn = state.pending.retryFn; clearPending(); fn(); } };
  $('bDismiss').onclick = clearPending;
$('lvlSlider').addEventListener('pointerdown', () => { state.sliderDragging = true; });
$('lvlSlider').addEventListener('input', e => {
  clearTimeout(nudgeTimer); paintRangeRaf(e.target);
  const n = Number(e.target.value);
  $('lvlVal').textContent = n; $('wSub').textContent = n === 0 ? 'Thả tay để Tắt Turbo → AI' : `Thả tay gửi mức ${n}%`;
});
$('lvlSlider').addEventListener('change', e => { state.sliderDragging = false; reqLevel(Number(e.target.value), 'custom'); });
$('lvlSlider').addEventListener('pointercancel', () => { state.sliderDragging = false; });
$('lvlSlider').addEventListener('blur', () => { state.sliderDragging = false; });
}

let b1AgeTimer = null;
function initApp() {
  $('hdrVer').textContent = 'v' + APP_VERSION;
  $('verBadge').textContent = 'v' + APP_VERSION;
  buildColorRings('mainRb', 'mainWh');
  buildColorRings('ledRb', 'ledWh');
  buildFanBlades('fanBlades');
  buildFanBlades('ledFanBlades');
  initB1Table();
  loadCfg();
  if (typeof initLedUi === 'function') initLedUi();
  applyTheme();
  applyLang();
  loadPresets();
  loadSessions();
  bindCoreControls();
  initTouchGestures();
  refreshTransportBadge();
  if (typeof updColorUi === 'function') updColorUi();
  if (typeof updLedUi === 'function') updLedUi();
  renderFromTruth();
  renderTimerUi();
  restoreSleepTimer();
  showTab('ctrl');
  syncPivaCards();
  clearInterval(b1AgeTimer);
  b1AgeTimer = setInterval(() => {
    if (!state.actual.lastB1At) return;
    const sec = Math.floor((Date.now() - state.actual.lastB1At) / 1000);
    $('stAge').textContent = sec + 's';
    const hAge = $('heroAge'); hAge.textContent = `B1: ${sec}s trước`;
    hAge.classList.toggle('stale-warn', state.connected && sec >= 6 && sec < 12);
    hAge.classList.toggle('stale-err', state.connected && sec >= 12);
  }, 1000);
  log(`Khởi động Kiri TH28 Pro Max v${APP_VERSION} [XuanKhanh] — DEV_ID: ${toHex(cfg.devId)}`);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
