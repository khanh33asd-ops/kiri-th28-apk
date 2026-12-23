/* =====================================================================
   KIRI TH28 PRO MAX — led.js (v1.0.4 · [XuanKhanh])
   Điều khiển đèn LED RGB, vòng màu 60fps, mở khóa chế độ ẩn 00 / 07,
   10 màn T28 mượt theo phần cứng chip, ô dò mode ẩn 08–1F
   & sửa bàn giao chạy nền NativeLedShowRunner (giữ sạch thông báo nền).
   ==================================================================== */

const MODE_LED_RGB = {
  0x11: [34, 197, 94],
  0x12: [37, 99, 235],
  0x13: [255, 42, 60],
  0x14: [255, 255, 255]
};

const LED_PRESETS = [1, 2, 4];
const LED_CUSTOM = [3, 5, 6];
const LED_HIDDEN = [0, 7];
const LED_META = {
  0: { name: 'Khởi động', sub: 'Mode ẩn 00', nameEn: 'Startup', subEn: 'Hidden 00' },
  1: { name: 'Cầu vồng', sub: 'Đa sắc xoay', nameEn: 'Rainbow', subEn: 'Spinning multi' },
  2: { name: 'Cánh bướm', sub: 'Vỗ cánh Turbo', nameEn: 'Butterfly', subEn: 'Turbo wings' },
  3: { name: 'Xoay nhịp', sub: 'Bánh xe + nhịp', nameEn: 'Beat Spin', subEn: 'Wheel + pulse' },
  4: { name: 'Vòng xoay', sub: 'Bánh xe màu', nameEn: 'Color Wheel', subEn: 'Rotating ring' },
  5: { name: 'Nhịp thở', sub: 'Đập theo màu', nameEn: 'Breathing', subEn: 'Pulsing glow' },
  6: { name: 'Đơn sắc', sub: 'Sáng tĩnh 1 màu', nameEn: 'Solid', subEn: 'Static single' },
  7: { name: 'Đỏ điểm vàng', sub: 'Mode ẩn 07', nameEn: 'Red Gold', subEn: 'Hidden 07' }
};
const ledName = id => (cfg.lang === 'en' ? LED_META[id]?.nameEn : LED_META[id]?.name) || ('LED ' + id);
const ledSub = id => (cfg.lang === 'en' ? LED_META[id]?.subEn : LED_META[id]?.sub) || '';
const showName = s => (cfg.lang === 'en' ? (s?.en || s?.name) : s?.name) || '';
const showSub = s => (cfg.lang === 'en' ? (s?.subEn || s?.sub) : s?.sub) || '';

const isLedCustom = id => LED_CUSTOM.includes(id);

const HYBRID_SHOWS = [
  {
    id: 't28_cyber_sunset',
    name: 'T28 Hoàng Hôn Đỏ Tím',
    en: 'Cyber Sunset',
    sub: '10,2s · Mode 07 → Xoay Magenta/Tím/Cam · Mẫu E2 lưu',
    subEn: '10.2s · Hidden 07 → Magenta/Violet/Amber spin · Saved E2',
    accent: '#ff0090',
    handoff: { led: 7, b2: 74 },
    steps: [
      { kind: 'set', dur: 2400, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 0, 40] },
      { kind: 'set', dur: 2000, led: 3, b0: 100, b2: 85, rgb: [255, 0, 170] },
      { kind: 'set', dur: 2000, led: 3, b0: 100, b2: 80, rgb: [120, 0, 255] },
      { kind: 'set', dur: 1800, led: 5, b0: 100, b2: 70, rgb: [255, 0, 32] },
      { kind: 'set', dur: 2000, led: 3, b0: 100, b2: 85, rgb: [255, 115, 0] }
    ]
  },
  {
    id: 't28_rainbow_4s',
    name: 'T28 Cầu Vồng Mượt',
    en: 'Smooth Rainbow',
    sub: '10,4s · Cầu vồng 01 → Vòng xoay 04 → Cánh bướm 02',
    subEn: '10.4s · Rainbow 01 → Wheel 04 → Butterfly 02',
    accent: '#ff5e00',
    handoff: { led: 1, b2: 65 },
    steps: [
      { kind: 'set', dur: 4000, led: 1, b0: 100, b2: 65, viewRgb: [255, 80, 0] },
      { kind: 'set', dur: 3600, led: 4, b0: 100, b2: 60, viewRgb: [0, 229, 255] },
      { kind: 'set', dur: 2800, led: 2, b0: 100, b2: 60, viewRgb: [168, 85, 247] }
    ]
  },
  {
    id: 't28_ice_cyan',
    name: 'T28 Băng Khởi Động',
    en: 'Ice Boot',
    sub: '8,6s · Mode ẩn 00 → Cyan → Thở Băng → Trắng Băng',
    subEn: '8.6s · Hidden 00 → Cyan → Ice Breath → Frost White',
    accent: '#00e5ff',
    handoff: { led: 0, b2: 74 },
    steps: [
      { kind: 'set', dur: 2600, led: 0, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [0, 229, 255] },
      { kind: 'set', dur: 2200, led: 3, b0: 100, b2: 75, rgb: [0, 229, 255] },
      { kind: 'set', dur: 2000, led: 5, b0: 95, b2: 60, rgb: [0, 120, 255] },
      { kind: 'set', dur: 1800, led: 3, b0: 95, b2: 65, rgb: [180, 240, 255] }
    ]
  },
  {
    id: 't28_crimson_pulse',
    name: 'T28 Nhịp Đỏ Chiến',
    en: 'Crimson Pulse',
    sub: '8,6s · Mode 07 → Thở Đỏ → Xoay Đỏ thẫm → Cam đỏ',
    subEn: '8.6s · Hidden 07 → Red Breath → Crimson Spin → Ember',
    accent: '#ff1a24',
    handoff: { led: 7, b2: 74 },
    steps: [
      { kind: 'set', dur: 2600, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 20, 20] },
      { kind: 'set', dur: 2200, led: 5, b0: 100, b2: 75, rgb: [255, 10, 16] },
      { kind: 'set', dur: 2000, led: 3, b0: 100, b2: 80, rgb: [220, 0, 25] },
      { kind: 'set', dur: 1800, led: 3, b0: 100, b2: 80, rgb: [255, 85, 0] }
    ]
  },
  {
    id: 't28_fire_ice',
    name: 'T28 Lửa & Băng',
    en: 'Fire & Ice',
    sub: '10,4s · Cam lửa → Mode 07 ↔ Mode 00 → Xanh điện → 04',
    subEn: '10.4s · Fire Amber → 07 ↔ 00 → Electric Blue → 04',
    accent: '#ff7300',
    handoff: { led: 2, b2: 80 },
    steps: [
      { kind: 'set', dur: 2000, led: 3, b0: 100, b2: 85, rgb: [255, 95, 0] },
      { kind: 'set', dur: 2200, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 92, 0] },
      { kind: 'set', dur: 2200, led: 0, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [0, 229, 255] },
      { kind: 'set', dur: 2000, led: 3, b0: 100, b2: 85, rgb: [0, 130, 255] },
      { kind: 'set', dur: 2000, led: 4, b0: 100, b2: 65, viewRgb: [0, 210, 255] }
    ]
  },
  {
    id: 't28_aurora_teal',
    name: 'T28 Cực Quang Ngọc',
    en: 'Aurora Teal',
    sub: '9,6s · Vòng xoay dịu → Ngọc → Dương → Thở Tím',
    subEn: '9.6s · Soft Wheel → Teal → Blue → Violet Breath',
    accent: '#00f0b5',
    handoff: { led: 4, b2: 50 },
    steps: [
      { kind: 'set', dur: 2800, led: 4, b0: 95, b2: 50, viewRgb: [0, 245, 200] },
      { kind: 'set', dur: 2400, led: 3, b0: 95, b2: 60, rgb: [0, 245, 200] },
      { kind: 'set', dur: 2200, led: 3, b0: 95, b2: 60, rgb: [30, 95, 255] },
      { kind: 'set', dur: 2200, led: 5, b0: 90, b2: 55, rgb: [135, 0, 255] }
    ]
  },
  {
    id: 't28_dual_clash',
    name: 'T28 Đấu Trường Đa Sắc',
    en: 'Arena Clash',
    sub: '9,0s · Cánh bướm → Đỏ/Lục/Dương → Cầu vồng Turbo',
    subEn: '9.0s · Butterfly → Red/Green/Blue → Turbo Rainbow',
    accent: '#00e676',
    handoff: { led: 2, b2: 85 },
    steps: [
      { kind: 'set', dur: 2000, led: 2, b0: 100, b2: 85, viewRgb: [0, 255, 110] },
      { kind: 'set', dur: 1600, led: 3, b0: 100, b2: 95, rgb: [255, 0, 20] },
      { kind: 'set', dur: 1600, led: 3, b0: 100, b2: 95, rgb: [0, 255, 80] },
      { kind: 'set', dur: 1600, led: 3, b0: 100, b2: 95, rgb: [0, 140, 255] },
      { kind: 'set', dur: 2200, led: 1, b0: 100, b2: 90, viewRgb: [255, 200, 0] }
    ]
  },
  {
    id: 't28_neon_emerald',
    name: 'T28 Lục Bảo Hô Hấp',
    en: 'Neon Emerald',
    sub: '9,6s · Thở Lục neon → Xoay Ngọc → Vàng chanh → 04',
    subEn: '9.6s · Neon Green Breath → Mint Spin → Lime → 04',
    accent: '#00ff66',
    handoff: { led: 5, b2: 60, rgb: [0, 255, 75] },
    steps: [
      { kind: 'set', dur: 2600, led: 5, b0: 95, b2: 60, rgb: [0, 255, 75] },
      { kind: 'set', dur: 2400, led: 3, b0: 95, b2: 65, rgb: [0, 240, 165] },
      { kind: 'set', dur: 2200, led: 5, b0: 95, b2: 55, rgb: [150, 255, 35] },
      { kind: 'set', dur: 2400, led: 4, b0: 90, b2: 45, viewRgb: [0, 255, 110] }
    ]
  },
  {
    id: 't28_lava_amber',
    name: 'T28 Dung Nham Cam',
    en: 'Lava Amber',
    sub: '8,8s · Mode 07 → Xoay Cam → Thở Vàng lửa → Đỏ cam',
    subEn: '8.8s · Hidden 07 → Amber Spin → Gold Breath → Magma',
    accent: '#ff8c00',
    handoff: { led: 7, b2: 74 },
    steps: [
      { kind: 'set', dur: 2400, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 115, 0] },
      { kind: 'set', dur: 2200, led: 3, b0: 100, b2: 75, rgb: [255, 115, 0] },
      { kind: 'set', dur: 2000, led: 5, b0: 100, b2: 65, rgb: [255, 200, 20] },
      { kind: 'set', dur: 2200, led: 3, b0: 100, b2: 80, rgb: [255, 45, 0] }
    ]
  },
  {
    id: 't28_frost_synth',
    name: 'T28 Trắng Băng Synth',
    en: 'Frost Synth',
    sub: '10,4s · Mode 00 → Tím pastel → Hồng → Trắng tím → 04',
    subEn: '10.4s · Hidden 00 → Violet → Pink → Lavender → 04',
    accent: '#d946ef',
    handoff: { led: 5, b2: 55, rgb: [165, 55, 255] },
    steps: [
      { kind: 'set', dur: 2000, led: 0, b0: 95, b2: 74, rgb: [0, 0, 0], viewRgb: [0, 229, 255] },
      { kind: 'set', dur: 2200, led: 3, b0: 95, b2: 60, rgb: [165, 55, 255] },
      { kind: 'set', dur: 2000, led: 5, b0: 95, b2: 55, rgb: [255, 55, 200] },
      { kind: 'set', dur: 1800, led: 3, b0: 95, b2: 55, rgb: [225, 220, 255] },
      { kind: 'set', dur: 2400, led: 4, b0: 90, b2: 50, viewRgb: [190, 90, 255] }
    ]
  }
];

let ledSeqToken = 0, ledSeqTimer = null;
let lastB0On = 100;
let wheelCtx = null, wheelW = 214, wheelCX = 107, wheelCY = 107, wheelR = 103;

const ledShow = {
  activeId: null,
  pausedHidden: false,
  nativeBg: false,
  token: 0,
  timer: null,
  worker: null,
  workerUrl: null,
  stepIdx: 0,
  lastStepIdx: 0,
  stepStartAt: 0,
  noStrobe: false,
  speed: 1.0,
  viewId: 6,
  viewB0: 100,
  viewB2: 74,
  viewRgb: [0, 229, 255]
};

function clearShowTimer() {
  if (ledShow.timer) { clearTimeout(ledShow.timer); ledShow.timer = null; }
  if (ledShow.worker) { try { ledShow.worker.terminate(); } catch (_) {} ledShow.worker = null; }
  if (ledShow.workerUrl) { try { URL.revokeObjectURL(ledShow.workerUrl); } catch (_) {} ledShow.workerUrl = null; }
}

function scheduleShowNext(ms, tok) {
  clearShowTimer();
  const minWait = document.hidden ? 240 : 140;
  const wait = Math.max(minWait, Math.round(ms));
  try {
    const code = `const t=setTimeout(()=>{postMessage(1);},${wait});onmessage=()=>{clearTimeout(t);};`;
    const blob = new Blob([code], { type: 'application/javascript' });
    ledShow.workerUrl = URL.createObjectURL(blob);
    ledShow.worker = new Worker(ledShow.workerUrl);
    ledShow.worker.onmessage = () => {
      clearShowTimer();
      if (tok === ledShow.token) runShowTick();
    };
    ledShow.worker.onerror = () => {
      clearShowTimer();
      ledShow.timer = setTimeout(() => {
        ledShow.timer = null;
        if (tok === ledShow.token) runShowTick();
      }, wait);
    };
  } catch (_) {
    ledShow.timer = setTimeout(() => {
      ledShow.timer = null;
      if (tok === ledShow.token) runShowTick();
    }, wait);
  }
}

function sendShowHandoff(show) {
  const b0 = scaleShowB0(100);
  if (b0 <= 0 || (!state.connected && !state.demo)) return;
  const h = show?.handoff || { led: 2, b2: 90 };
  const extra = buildLedPayload(b0, h.led, h.b2, h.rgb || [255, 255, 255]);
  enqueueCmd(0xB7, extra, { priority: true, quiet: true, noYield: true, tag: 'show' }).catch(() => {});
  log(t('logShowHandoff', { led: h2(h.led) }));
}

function tryNativeShowStart(show) {
  try {
    if (!state.connected || state.demo) return false;
    const fn = window.KiriAndroid?.startLedShow;
    if (typeof fn !== 'function') return false;
    const payload = JSON.stringify({
      id: show.id,
      speed: ledShow.speed,
      noStrobe: !!ledShow.noStrobe,
      masterB0: clamp($('b0Slider')?.value ?? 100, 0, 100),
      ord: cfg.ord,
      stepIdx: ledShow.lastStepIdx || 0,
      handoff: show.handoff || { led: 2, b2: 90 },
      steps: show.steps
    });
    const ok = fn.call(window.KiriAndroid, payload);
    return ok === true || ok === 'true' || ok === 1;
  } catch (_) { return false; }
}

function tryNativeShowStop() {
  try {
    if (typeof window.KiriAndroid?.stopLedShow === 'function') {
      window.KiriAndroid.stopLedShow();
    }
  } catch (_) {}
}

function isLedShowActive() { return !!ledShow.activeId; }
function getActiveShow() { return HYBRID_SHOWS.find(s => s.id === ledShow.activeId) || null; }

// ================= ĐỒNG BỘ MÔ HÌNH SÒ 3D =================
function applyAmbientLedTheme() {
  const showOn = !!ledShow.activeId;
  const r = showOn ? ledShow.viewRgb : state.ledUi.rgb;
  const rgbStr = `${r[0]},${r[1]},${r[2]}`;
  document.documentElement.style.setProperty('--led-rgb', rgbStr);

  const eff = getEffectiveB1();
  const id = showOn ? ledShow.viewId : state.ledUi.id;
  const b0 = showOn ? clamp(ledShow.viewB0, 0, 100) : clamp($('b0Slider').value, 0, 100);
  const b2 = showOn ? clamp(ledShow.viewB2, 0, 100) : clamp($('b2Slider').value, 0, 100);
  const pwrOn = !eff.hasB1 || eff.pwr !== false;
  const isTurbo = eff.hasB1 && eff.pwr && eff.mode === 0x15 && eff.lvl === 100;

  const durMap = {
    0: 1.8,
    1: Math.max(1.8, 8.5 - (b2 / 100) * 6.5),
    2: Math.max(0.55, 1.85 - (b2 / 100) * 1.15),
    3: Math.max(1.4, 6.2 - (b2 / 100) * 4.4),
    4: Math.max(1.4, 6.4 - (b2 / 100) * 4.6),
    5: Math.max(0.45, 2.6 - (b2 / 100) * 2.05),
    6: 2,
    7: 1.4
  };
  const durStr = (durMap[id] || 3).toFixed(2) + 's';
  const ledOp = b0 > 0 ? Math.max(0.28, b0 / 100).toFixed(2) : '0';
  const svgAttr = id === 0 ? 'boot' : String(id);

  ['mainWb', 'mainBr', 'mainSt', 'ledWb', 'ledBr', 'ledSt'].forEach(elId => {
    const el = $(elId); if (el) el.setAttribute('stroke', `rgb(${rgbStr})`);
  });

  const mainSvg = $('coolerSvg');
  if (mainSvg) {
    mainSvg.dataset.led = (pwrOn && b0 > 0) ? svgAttr : 'off';
    mainSvg.style.setProperty('--led-op', ledOp);
    mainSvg.style.setProperty('--led-dur', durStr);
    mainSvg.classList.toggle('turbo-fx', !!isTurbo);
  }
  const ledSvg = $('ledCoolerSvg');
  if (ledSvg) {
    ledSvg.dataset.led = b0 > 0 ? svgAttr : 'off';
    ledSvg.style.setProperty('--led-op', ledOp);
    ledSvg.style.setProperty('--led-dur', durStr);
    ledSvg.classList.toggle('turbo-fx', !!isTurbo);
  }

  if ($('dialGlow')) $('dialGlow').style.opacity = (pwrOn && b0 > 0) ? Math.max(0.25, b0 / 100).toFixed(2) : '0.06';
  if ($('ledHeroGlow')) $('ledHeroGlow').style.opacity = b0 > 0 ? Math.max(0.3, b0 / 100).toFixed(2) : '0.06';
  if ($('ledPreview')) $('ledPreview').style.opacity = Math.max(0.15, b0 / 100).toFixed(2);
  if (typeof syncPivaCards === 'function') syncPivaCards();
}

// ================= ĐÈN PHẢN HỒI THEO CHẾ ĐỘ =================
function cancelModeLedSeq() {
  ledSeqToken++;
  if (ledSeqTimer) { clearTimeout(ledSeqTimer); ledSeqTimer = null; }
}
function triggerModeLed(kind) {
  cancelModeLedSeq();
  if (!cfg.modeLedSync) return;
  stopLedShow(true);
  const b0 = clamp($('b0Slider').value, 0, 100);
  if (b0 <= 0) return;

  const tok = ledSeqToken;
  state.ledUi.lastInteract = Date.now() + 1800;

  if (kind === 'turbo') {
    state.ledUi.id = 2;
    $('b2Slider').value = 85;
    updLedUi();
    enqueueCmd(0xB7, [b0, 2, 85], { priority: true }).then(() => pollSoon('B9')).catch(() => {});
    return;
  }

  const rgb = MODE_LED_RGB[kind];
  if (!rgb) return;
  const ord = ordCol(rgb, cfg.ord);

  state.ledUi.id = 5; state.ledUi.rgb = rgb.slice();
  $('b2Slider').value = 100;
  updColorUi(); updLedUi();
  enqueueCmd(0xB7, [b0, 5, 100, ...ord], { priority: true }).catch(() => {});

  ledSeqTimer = setTimeout(() => {
    ledSeqTimer = null;
    if (tok !== ledSeqToken) return;
    const curB0 = clamp($('b0Slider').value, 0, 100);
    if (curB0 <= 0) return;
    state.ledUi.id = 6; state.ledUi.rgb = rgb.slice(); state.ledUi.lastInteract = Date.now();
    updColorUi(); updLedUi();
    enqueueCmd(0xB7, [curB0, 6, 74, ...ord], { priority: true }).then(() => pollSoon('B9')).catch(() => {});
  }, 1500);
}

// ================= HYBRID LED SHOW ENGINE =================
function buildLedPayload(b0, id, b2, rgb) {
  const vb0 = clamp(b0, 0, 100), vb2 = clamp(b2, 0, 100);
  if (isLedCustom(id)) return [vb0, id, vb2, ...ordCol(rgb || [255, 255, 255], cfg.ord)];
  if (id === 1) return [vb0, 1, vb2, 0x5C, 0x00, 0x00];
  if (id === 0 || id === 7) return [vb0, id, vb2, 0x00, 0x00, 0x00];
  return [vb0, id, vb2];
}
function lerpRgb(a, b, t) {
  return [0, 1, 2].map(i => clamp(a[i] + (b[i] - a[i]) * t, 0, 255));
}
function scaleShowB0(rawB0) {
  const master = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (master <= 0) return 0;
  return clamp((rawB0 * master) / 100, 0, 100);
}
function sendShowPacket(extra) {
  if (!state.connected && !state.demo) return;
  enqueueCmd(0xB7, extra, {
    priority: true,
    quiet: true,
    coalesce: true,
    noYield: true,
    tag: 'show'
  }).catch(() => {});
}
function updateShowUi() {
  const active = getActiveShow();
  document.querySelectorAll('[data-show]').forEach(btn => {
    btn.classList.toggle('show-on', btn.dataset.show === ledShow.activeId);
  });
  if ($('bStopShow')) $('bStopShow').disabled = !active;
  if ($('showStateBadge')) {
    if (active && ledShow.nativeBg) {
      $('showStateBadge').textContent = t('showBadgeNative');
      $('showStateBadge').className = 'badge warn';
    } else if (active && ledShow.pausedHidden) {
      $('showStateBadge').textContent = t('showBadgeChip');
      $('showStateBadge').className = 'badge warn';
    } else if (active && document.hidden && cfg.bgLedShow !== false) {
      $('showStateBadge').textContent = t('showBadgeBgWorker');
      $('showStateBadge').className = 'badge on';
    } else if (active) {
      $('showStateBadge').textContent = showName(active);
      $('showStateBadge').className = 'badge on';
    } else {
      $('showStateBadge').textContent = t('stateOff');
      $('showStateBadge').className = 'badge';
    }
  }
  if ($('chkNoStrobe')) $('chkNoStrobe').checked = !!ledShow.noStrobe;
  if ($('showSpeedVal')) $('showSpeedVal').textContent = ledShow.speed.toFixed(1) + 'x';
  if ($('showSpeedSlider')) {
    $('showSpeedSlider').value = Math.round(ledShow.speed * 10);
    if (typeof paintRangeRaf === 'function') paintRangeRaf($('showSpeedSlider'));
  }
}
function runShowTick() {
  const tok = ledShow.token;
  const show = getActiveShow();
  if (!show || ledShow.pausedHidden || ledShow.nativeBg) return;

  const step = show.steps[ledShow.stepIdx];
  const now = Date.now();
  const minTick = document.hidden ? 240 : 140;
  const scaledDur = Math.max(minTick, Math.round(step.dur / Math.max(0.5, ledShow.speed)));

  if (step.kind === 'fade') {
    const elapsed = now - ledShow.stepStartAt;
    const p = Math.min(1, Math.max(0, elapsed / scaledDur));
    const rgb = lerpRgb(step.from, step.to, p);
    const b0From = (ledShow.noStrobe && step.softB0From !== undefined) ? step.softB0From : step.b0From;
    const b0To = (ledShow.noStrobe && step.softB0To !== undefined) ? step.softB0To : step.b0To;
    const rawB0 = b0From + (b0To - b0From) * p;
    const b0 = scaleShowB0(rawB0);
    const extra = buildLedPayload(b0, step.led, step.b2, rgb);

    ledShow.viewId = step.led;
    ledShow.viewB0 = b0;
    ledShow.viewB2 = step.b2;
    ledShow.viewRgb = rgb;
    if ($('ledTx')) $('ledTx').textContent = 'TX B7 (Show): ' + toHex(extra);
    if (!document.hidden) applyAmbientLedTheme();
    sendShowPacket(extra);

    if (elapsed >= scaledDur) {
      ledShow.stepIdx = (ledShow.stepIdx + 1) % show.steps.length;
      ledShow.stepStartAt = now;
      scheduleShowNext(minTick, tok);
      return;
    }
    const nextMs = Math.max(minTick, Math.min(document.hidden ? 300 : 180, scaledDur - elapsed));
    scheduleShowNext(nextMs, tok);
    return;
  }

  const rawB0 = (step.kind === 'strobe' && ledShow.noStrobe && step.softB0 !== undefined) ? step.softB0 : step.b0;
  const b0 = scaleShowB0(rawB0);
  const rgbSend = step.rgb || [255, 255, 255];
  const rgbView = step.viewRgb || step.rgb || [255, 255, 255];
  const extra = buildLedPayload(b0, step.led, step.b2, rgbSend);

  ledShow.viewId = step.led;
  ledShow.viewB0 = b0;
  ledShow.viewB2 = step.b2;
  ledShow.viewRgb = rgbView.slice();
  if ($('ledTx')) $('ledTx').textContent = 'TX B7 (Show): ' + toHex(extra);
  if (!document.hidden) applyAmbientLedTheme();
  sendShowPacket(extra);

  ledShow.lastStepIdx = ledShow.stepIdx;
  ledShow.stepIdx = (ledShow.stepIdx + 1) % show.steps.length;
  ledShow.stepStartAt = now;
  scheduleShowNext(scaledDur, tok);
}

window.startLedShow = id => {
  const show = HYBRID_SHOWS.find(s => s.id === id);
  if (!show) return;
  if (ledShow.activeId === id) { stopLedShow(false); return; }
  cancelModeLedSeq();
  clearShowTimer();
  tryNativeShowStop();
  ledShow.nativeBg = false;
  if (clamp($('b0Slider').value, 0, 100) <= 0) $('b0Slider').value = lastB0On || 100;

  ledShow.token++;
  ledShow.activeId = id;
  ledShow.pausedHidden = false;
  ledShow.stepIdx = 0;
  ledShow.lastStepIdx = 0;
  ledShow.stepStartAt = Date.now();
  state.ledUi.lastInteract = Date.now();
  updateShowUi();
  updLedUi();
  const sLabel = showName(show);
  log(t('logShowStart', { name: `${show.name} (${show.en})` }));
  toast((state.connected || state.demo) ? t('toastShowRun', { name: sLabel }) : t('toastShowPreview', { name: sLabel }));
  runShowTick();
};

window.stopLedShow = (silent = false) => {
  const was = ledShow.activeId;
  ledShow.token++;
  clearShowTimer();
  tryNativeShowStop();
  ledShow.nativeBg = false;
  ledShow.activeId = null;
  ledShow.pausedHidden = false;
  updateShowUi();
  if (was && !silent) {
    updLedUi();
    if (state.connected || state.demo) {
      enqueueCmd(0xB7, buildLedExtra(), { priority: true }).then(() => pollSoon('B9')).catch(() => {});
    }
    toast(t('toastShowStop'));
    log(t('logShowStop'));
  } else {
    applyAmbientLedTheme();
  }
};

window.toggleNoStrobe = checked => {
  ledShow.noStrobe = !!checked;
  saveCfg();
  updateShowUi();
};

window.setShowSpeed = val => {
  ledShow.speed = Math.max(0.6, Math.min(1.5, Number(val) / 10));
  if ($('showSpeedVal')) $('showSpeedVal').textContent = ledShow.speed.toFixed(1) + 'x';
  if ($('showSpeedSlider') && typeof paintRangeRaf === 'function') paintRangeRaf($('showSpeedSlider'));
  saveCfg();
};

function onLedShowVisibilityChange(hidden) {
  const show = getActiveShow();
  if (!show) return;
  if (hidden) {
    if (tryNativeShowStart(show)) {
      ledShow.nativeBg = true;
      ledShow.pausedHidden = true;
      ledShow.token++;
      clearShowTimer();
      log(t('logShowNativeBg', { name: showName(show) }));
      updateShowUi();
      return;
    }
    if (cfg.bgLedShow !== false) {
      ledShow.pausedHidden = false;
      log(t('logShowWorkerBg', { name: showName(show) }));
      updateShowUi();
      return;
    }
    ledShow.pausedHidden = true;
    ledShow.token++;
    clearShowTimer();
    sendShowHandoff(show);
    updateShowUi();
  } else {
    if (ledShow.nativeBg) {
      tryNativeShowStop();
      ledShow.nativeBg = false;
    }
    if (ledShow.pausedHidden || (!ledShow.worker && !ledShow.timer)) {
      ledShow.pausedHidden = false;
      ledShow.stepStartAt = Date.now();
      updateShowUi();
      applyAmbientLedTheme();
      runShowTick();
      log(t('logShowResume', { name: showName(show) }));
    } else {
      updateShowUi();
      applyAmbientLedTheme();
    }
  }
}
function onWebViewSuspend() {
  const show = getActiveShow();
  if (!show || ledShow.nativeBg) return;
  if (tryNativeShowStart(show)) {
    ledShow.nativeBg = true;
    ledShow.pausedHidden = true;
    ledShow.token++;
    clearShowTimer();
    return;
  }
  sendShowHandoff(show);
}
window.addEventListener('pagehide', onWebViewSuspend);
document.addEventListener('freeze', onWebViewSuspend);

// ================= DỰNG NÚT LED & SHOW =================
function makeLedBtn(id) {
  const b = document.createElement('button');
  b.className = 'led-btn';
  b.dataset.led = id;
  b.innerHTML = `<b>${escHtml(ledName(id))}</b><small>${escHtml(ledSub(id))}</small>`;
  b.onclick = () => { haptic(); selectLed(id); };
  return b;
}
function buildLedButtons() {
  if ($('ledPresetGrid')) {
    $('ledPresetGrid').innerHTML = '';
    LED_PRESETS.forEach(id => $('ledPresetGrid').appendChild(makeLedBtn(id)));
  }
  if ($('ledCustomGrid')) {
    $('ledCustomGrid').innerHTML = '';
    LED_CUSTOM.forEach(id => $('ledCustomGrid').appendChild(makeLedBtn(id)));
  }
  if ($('ledHiddenGrid')) {
    $('ledHiddenGrid').innerHTML = '';
    LED_HIDDEN.forEach(id => $('ledHiddenGrid').appendChild(makeLedBtn(id)));
  }
  if ($('ledShowGrid')) {
    $('ledShowGrid').innerHTML = HYBRID_SHOWS.map(s => `
      <button class="show-card" data-show="${s.id}" style="--sh-acc:${s.accent}" onclick="haptic();startLedShow('${s.id}')">
        <b><i class="sh-dot"></i>${escHtml(showName(s))} <small>${escHtml(cfg.lang === 'en' ? s.name : s.en)}</small></b>
        <span>${escHtml(showSub(s))}</span>
      </button>
    `).join('');
  }
  updateShowUi();
}

// ================= VÒNG MÀU RGB 60FPS =================
function hsvToRgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [r, g, b].map(n => Math.round((n + m) * 255));
}
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) { if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; }
  return [h, mx ? d / mx : 0, mx];
}
function initStaticWheel() {
  const wc = $('colorWheel');
  if (!wc) return;
  wheelCtx = wc.getContext('2d');
  wheelW = wc.width; wheelCX = wheelW / 2; wheelCY = wheelW / 2; wheelR = wheelW / 2 - 4;
  const img = wheelCtx.createImageData(wheelW, wheelW);
  for (let y = 0; y < wheelW; y++) for (let x = 0; x < wheelW; x++) {
    const dx = x - wheelCX, dy = y - wheelCY, d = Math.hypot(dx, dy);
    if (d > wheelR) continue;
    const h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const [r, g, b] = hsvToRgb(h, d / wheelR, 1), i = (y * wheelW + x) * 4;
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b;
    img.data[i + 3] = d > wheelR - 1.5 ? Math.round((wheelR - d) / 1.5 * 255) : 255;
  }
  wheelCtx.putImageData(img, 0, 0);
}
function updColorUi() {
  const hx = rgbHex(state.ledUi.rgb);
  if ($('colorHex')) $('colorHex').textContent = hx;
  if ($('colorDot')) $('colorDot').style.background = hx;
  const [h, s] = rgbToHsv(...state.ledUi.rgb);
  const a = h * Math.PI / 180, d = s * wheelR;
  const cur = $('wheelCursor');
  if (cur) {
    cur.style.transform = `translate3d(${(wheelCX + Math.cos(a) * d).toFixed(1)}px,${(wheelCY + Math.sin(a) * d).toFixed(1)}px,0)`;
    cur.style.background = hx;
  }
  applyAmbientLedTheme();
}
function buildLedExtra() {
  return buildLedPayload($('b0Slider').value, state.ledUi.id, $('b2Slider').value, state.ledUi.rgb);
}
function updLedUi() {
  const id = state.ledUi.id, c = isLedCustom(id);
  document.querySelectorAll('[data-led]').forEach(el => {
    const eid = Number(el.dataset.led), on = eid === id && !isLedShowActive();
    el.classList.toggle('active', on && !c);
    el.classList.toggle('custom-on', on && c);
  });
  if ($('wheelArea')) $('wheelArea').classList.toggle('locked', !c);
  const m = ledName(id);
  if ($('wheelNote')) {
    $('wheelNote').textContent = isLedShowActive()
      ? t('wheelNoteShow')
      : (c
        ? t('wheelNoteCustom', { name: m, hex: h2(id) })
        : t('wheelNoteFixed', { name: m, hex: h2(id) }));
  }
  if ($('b0Val')) $('b0Val').textContent = $('b0Slider').value;
  if ($('b2Val')) $('b2Val').textContent = $('b2Slider').value;
  paintRangeRaf($('b0Slider')); paintRangeRaf($('b2Slider'));
  if (!isLedShowActive() && $('ledTx')) $('ledTx').textContent = 'TX B7: ' + toHex(buildLedExtra());
  applyAmbientLedTheme();
}
function sendLed(trackPending = true) {
  if (typeof stopHiddenProbe === 'function') stopHiddenProbe(true);
  stopLedShow(true);
  cancelModeLedSeq(); updLedUi(); saveCfg();
  const targetId = state.ledUi.id;
  if (trackPending && (state.connected || state.demo)) {
    startPending(ledName(targetId), a => a.hasB9 && a.led === targetId, () => sendLed(true));
  }
  enqueueCmd(0xB7, buildLedExtra(), { priority: true }).then(() => pollSoon('B9')).catch(() => {});
}
function schedLed() {
  updLedUi();
  const wait = 90 - (Date.now() - lastLedTx);
  if (wait <= 0) { clearTimeout(ledDebounce); ledDebounce = null; lastLedTx = Date.now(); sendLed(false); }
  else if (!ledDebounce) ledDebounce = setTimeout(() => { ledDebounce = null; lastLedTx = Date.now(); sendLed(false); }, wait);
}
function pickColor(ev, final) {
  if (!isLedCustom(state.ledUi.id)) return;
  const wc = $('colorWheel'); if (!wc) return;
  const rc = wc.getBoundingClientRect();
  const x = (ev.clientX - rc.left) * (wheelW / rc.width) - wheelCX;
  const y = (ev.clientY - rc.top) * (wheelW / rc.height) - wheelCY;
  const d = Math.min(wheelR, Math.hypot(x, y));
  const h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  state.ledUi.rgb = hsvToRgb(h, d / wheelR, 1);
  state.ledUi.lastInteract = Date.now();
  updColorUi();
  if (final) { clearTimeout(ledDebounce); ledDebounce = null; lastLedTx = Date.now(); sendLed(false); }
  else schedLed();
}
function initLedUi() {
  buildLedButtons();
  initStaticWheel();
  const wWrap = $('wheelWrap');
  if (wWrap) {
    wWrap.addEventListener('pointerdown', e => {
      if (!isLedCustom(state.ledUi.id)) return;
      stopLedShow(true); cancelModeLedSeq(); state.ledUi.dragging = true;
      try { wWrap.setPointerCapture(e.pointerId); } catch (_) {}
      pickColor(e, false);
    });
    wWrap.addEventListener('pointermove', e => { if (state.ledUi.dragging) pickColor(e, false); });
    wWrap.addEventListener('pointerup', e => { if (!state.ledUi.dragging) return; state.ledUi.dragging = false; pickColor(e, true); });
    wWrap.addEventListener('pointercancel', () => { state.ledUi.dragging = false; });
  }
  $('b0Slider')?.addEventListener('input', () => {
    state.ledUi.lastInteract = Date.now();
    if (isLedShowActive()) {
      $('b0Val').textContent = $('b0Slider').value;
      paintRangeRaf($('b0Slider'));
      ledShow.viewB0 = scaleShowB0(100);
      applyAmbientLedTheme();
      saveCfg();
      return;
    }
    schedLed();
  });
  $('b0Slider')?.addEventListener('change', () => {
    const show = getActiveShow();
    if (!show || ledShow.nativeBg || ledShow.pausedHidden) return;
    const st = show.steps[ledShow.lastStepIdx] || show.steps[0];
    if (!st) return;
    const rawB0 = st.b0 ?? 100;
    const b0 = scaleShowB0(rawB0);
    const extra = buildLedPayload(b0, st.led, st.b2, st.rgb || [255, 255, 255]);
    ledShow.viewB0 = b0;
    if ($('ledTx')) $('ledTx').textContent = 'TX B7 (Show): ' + toHex(extra);
    applyAmbientLedTheme();
    sendShowPacket(extra);
  });
  $('b2Slider')?.addEventListener('input', () => { state.ledUi.lastInteract = Date.now(); schedLed(); });
}

window.nudgeB = (i, d) => {
  const s = $(i === 0 ? 'b0Slider' : 'b2Slider');
  s.value = clamp(Number(s.value) + d, 0, 100);
  state.ledUi.lastInteract = Date.now();
  if (i === 0 && isLedShowActive()) {
    $('b0Val').textContent = s.value;
    paintRangeRaf(s);
    ledShow.viewB0 = scaleShowB0(100);
    applyAmbientLedTheme();
    saveCfg();
    return;
  }
  sendLed(false);
};
window.selectLed = id => { state.ledUi.id = id; state.ledUi.lastInteract = Date.now(); sendLed(true); };
window.setRgbPreset = rgb => {
  if (!isLedCustom(state.ledUi.id)) state.ledUi.id = 6;
  state.ledUi.rgb = rgb.slice(); state.ledUi.lastInteract = Date.now();
  updColorUi(); sendLed(false);
};
window.onOrdChange = () => { cfg.ord = $('colorOrd').value; state.ledUi.lastInteract = Date.now(); sendLed(false); };
window.toggleLedPower = () => {
  if (!state.connected && !state.demo) { toast(t('toastConnectFirst')); return; }
  const s = $('b0Slider'), cur = clamp(s.value, 0, 100);
  if (cur > 0) { lastB0On = cur; s.value = 0; stopLedShow(true); }
  else s.value = lastB0On || 100;
  state.ledUi.lastInteract = Date.now();
  sendLed(false);
};
const COLOR_PRESETS_10 = [
  { name: 'Băng Cực',     en: 'Ice Cyan',    rgb: [0, 210, 255] },
  { name: 'Xanh Cobalt',  en: 'Cobalt',      rgb: [20, 90, 255] },
  { name: 'Tím Neon',     en: 'Neon Purple', rgb: [160, 40, 255] },
  { name: 'Hồng Sakura',  en: 'Sakura',      rgb: [255, 70, 175] },
  { name: 'Đỏ Turbo',     en: 'Turbo Red',   rgb: [255, 25, 25] },
  { name: 'Cam Hổ Phách', en: 'Amber',       rgb: [255, 110, 0] },
  { name: 'Vàng Ấm',      en: 'Warm Gold',   rgb: [255, 195, 30] },
  { name: 'Xanh Ngọc',    en: 'Mint',        rgb: [0, 240, 140] },
  { name: 'Lục Gaming',   en: 'Acid Green',  rgb: [80, 255, 0] },
  { name: 'Trắng Lạnh',   en: 'Pure Frost',  rgb: [235, 245, 255] }
];

let powerReactiveOn = false, lastPowerRgb = null, lastPowerTxAt = 0;

function disablePowerReactive() {
  if (!powerReactiveOn) return;
  powerReactiveOn = false;
  lastPowerRgb = null;
  updatePowerReactiveBtn();
}

function updatePowerReactiveBtn() {
  const b = $('btnPowerReactive');
  if (!b) return;
  const lblOn = typeof t === 'function' ? t('ledPowerReactiveOn') : 'LED đổi màu theo công suất (W): ĐANG BẬT';
  const lblOff = typeof t === 'function' ? t('ledPowerReactiveOff') : 'LED đổi màu theo công suất (W): TẮT';
  b.textContent = powerReactiveOn ? lblOn : lblOff;
  b.style.borderColor = powerReactiveOn ? 'var(--acc)' : 'var(--bd)';
  b.style.background = powerReactiveOn ? 'var(--card-act)' : 'var(--card2)';
  b.style.color = powerReactiveOn ? 'var(--acc-ink)' : 'var(--txt)';
}

function renderColorPresets10() {
  const anchor = $('wheelArea');
  if (!anchor) return;
  const old = $('colorPresets10Bar');
  if (old) old.remove();
  const wrap = document.createElement('div');
  wrap.id = 'colorPresets10Bar';
  wrap.style.cssText = 'display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:10px;';
  wrap.innerHTML = COLOR_PRESETS_10.map((p, idx) => `
    <button type="button" onclick="haptic();window.applyPreset10(${idx})"
      style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:7px 3px;border-radius:11px;border:1px solid var(--bd);background:var(--card2);color:var(--txt2);font-size:.63rem;font-weight:600;cursor:pointer;">
      <span style="width:18px;height:18px;border-radius:50%;background:rgb(${p.rgb.join(',')});border:1.5px solid rgba(255,255,255,.75);box-shadow:0 0 8px rgba(${p.rgb.join(',')},.55);"></span>
      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${escHtml(cfg.lang === 'en' ? p.en : p.name)}</span>
    </button>
  `).join('') + `
    <button type="button" id="btnPowerReactive" onclick="haptic();window.togglePowerReactiveLed()"
      style="grid-column:span 5;margin-top:2px;padding:9px;border-radius:11px;border:1px solid var(--bd);background:var(--card2);color:var(--txt);font-size:.73rem;font-weight:700;cursor:pointer;"></button>`;
  anchor.insertAdjacentElement('afterend', wrap);
  updatePowerReactiveBtn();

  const wWrap = $('wheelWrap');
  if (wWrap && !wWrap.dataset.prBound) {
    wWrap.dataset.prBound = '1';
    wWrap.addEventListener('pointerdown', () => disablePowerReactive());
  }
}

window.applyPreset10 = idx => {
  const p = COLOR_PRESETS_10[idx];
  if (!p) return;
  disablePowerReactive();
  window.setRgbPreset(p.rgb);
};

window.togglePowerReactiveLed = () => {
  if (!powerReactiveOn) {
    if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0) $('b0Slider').value = lastB0On || 100;
    stopLedShow(true);
    cancelModeLedSeq();
    powerReactiveOn = true;
    lastPowerRgb = null;
    lastPowerTxAt = 0;
    updatePowerReactiveBtn();
    if (state.actual?.hasB1) onLedPowerWatts(state.actual.pwrW);
  } else {
    disablePowerReactive();
  }
};

function onLedPowerWatts(watts) {
  if (!powerReactiveOn || (!state.connected && !state.demo) || isLedShowActive()) return;
  if (state.ledUi.dragging || ledSeqTimer) return;
  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (b0 <= 0) return;
  const now = Date.now();
  if (now - lastPowerTxAt < 1500) return;
  const w = Number(watts) || 0;
  let rgb;
  if (w <= 12) rgb = [0, 210, 255];
  else if (w <= 22) rgb = lerpRgb([0, 210, 255], [0, 240, 140], (w - 12) / 10);
  else if (w <= 30) rgb = lerpRgb([0, 240, 140], [255, 110, 0], (w - 22) / 8);
  else rgb = lerpRgb([255, 110, 0], [255, 25, 25], Math.min(1, (w - 30) / 7));
  if (lastPowerRgb) {
    const delta = Math.abs(rgb[0] - lastPowerRgb[0]) + Math.abs(rgb[1] - lastPowerRgb[1]) + Math.abs(rgb[2] - lastPowerRgb[2]);
    if (delta < 12) return;
  }
  lastPowerRgb = rgb.slice();
  lastPowerTxAt = now;
  state.ledUi.id = 6;
  state.ledUi.rgb = rgb.slice();
  state.ledUi.lastInteract = now;
  updColorUi();
  enqueueCmd(0xB7, buildLedPayload(b0, 6, 74, rgb), { priority: true, quiet: true, noYield: true }).catch(() => {});
}


// ================= DÒ MODE ẨN TẠM THỜI (0x08 – 0x1F) =================
const PROBE_MIN_ID = 0x08;
const PROBE_MAX_ID = 0x1F;
const PROBE_STORAGE_KEY = 'kiri_probe_hits_v1';

let probeState = {
  id: PROBE_MIN_ID,
  fmt: '3b',      // '3b' | 'z3' | '5c' | 'rgb'
  autoTimer: null,
  hits: []
};

try {
  const savedHits = JSON.parse(localStorage.getItem(PROBE_STORAGE_KEY) || '[]');
  if (Array.isArray(savedHits)) probeState.hits = savedHits.filter(x => typeof x === 'string');
} catch (_) {}

function saveProbeHits() {
  try { localStorage.setItem(PROBE_STORAGE_KEY, JSON.stringify(probeState.hits)); } catch (_) {}
}

function probeHitKey(id = probeState.id, fmt = probeState.fmt) {
  return `0x${h2(id).toUpperCase()}(${fmt})`;
}

function buildProbePayload(id, fmt) {
  const vb0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  const vb2 = clamp($('b2Slider')?.value ?? 74, 0, 100);
  if (fmt === 'z3') return [vb0, id, vb2, 0x00, 0x00, 0x00];
  if (fmt === '5c') return [vb0, id, vb2, 0x5C, 0x00, 0x00];
  if (fmt === 'rgb') return [vb0, id, vb2, ...ordCol(state.ledUi.rgb || [255, 255, 255], cfg.ord)];
  return [vb0, id, vb2];
}

function stopHiddenProbe(silent = false) {
  if (probeState.autoTimer) {
    clearTimeout(probeState.autoTimer);
    probeState.autoTimer = null;
    if (!silent) updateHiddenProbeUi();
  }
}

function updateHiddenProbeUi(lastExtra) {
  const wrap = $('hiddenModeProbeBar');
  if (!wrap) return;
  const isEn = cfg.lang === 'en';
  const curHex = h2(probeState.id).toUpperCase();
  const titleEl = $('probeCurBadge');
  if (titleEl) titleEl.textContent = `0x${curHex} (${probeState.id})`;
  const sendBtn = $('btnProbeSend');
  if (sendBtn) sendBtn.textContent = isEn ? `Test 0x${curHex}` : `Gửi thử 0x${curHex}`;
  const fmtSel = $('probeFmtSel');
  if (fmtSel) fmtSel.value = probeState.fmt;
  const autoBtn = $('btnProbeAuto');
  if (autoBtn) {
    const running = !!probeState.autoTimer;
    autoBtn.textContent = running ? (isEn ? 'Stop Auto' : 'Dừng quét') : (isEn ? 'Auto 2.5s' : 'Tự quét');
    autoBtn.style.borderColor = running ? 'var(--acc)' : 'var(--bd)';
    autoBtn.style.background = running ? 'var(--card-act)' : 'var(--card2)';
    autoBtn.style.color = running ? 'var(--acc-ink)' : 'var(--txt)';
  }
  const markBtn = $('btnProbeMark');
  const marked = probeState.hits.includes(probeHitKey());
  if (markBtn) {
    markBtn.textContent = marked
      ? (isEn ? '★ Marked' : '★ Đã đánh dấu')
      : (isEn ? '☆ Mark hit' : '☆ Đánh dấu');
    markBtn.style.borderColor = marked ? 'var(--acc)' : 'var(--bd)';
    markBtn.style.color = marked ? 'var(--acc-ink)' : 'var(--txt2)';
  }
  const hitsBox = $('probeHitsList');
  if (hitsBox) {
    hitsBox.textContent = probeState.hits.length
      ? ((isEn ? 'Marked: ' : 'Đã lưu: ') + probeState.hits.join(', '))
      : (isEn ? 'No hidden modes marked yet.' : 'Chưa đánh dấu mode nào.');
  }
  const txEl = $('probeTxPreview');
  if (txEl) {
    const extra = lastExtra || buildProbePayload(probeState.id, probeState.fmt);
    txEl.textContent = 'TX B7: ' + toHex(extra);
  }
  wrap.querySelectorAll('[data-probe-id]').forEach(btn => {
    const bid = Number(btn.dataset.probeId);
    const active = bid === probeState.id;
    const hasHit = probeState.hits.some(k => k.startsWith(`0x${h2(bid).toUpperCase()}(`));
    btn.style.borderColor = active ? 'var(--acc)' : (hasHit ? '#f59e0b' : 'var(--bd)');
    btn.style.background = active ? 'var(--card-act)' : (hasHit ? 'rgba(245,158,11,.14)' : 'var(--card2)');
    btn.style.color = active ? 'var(--acc-ink)' : (hasHit ? '#fbbf24' : 'var(--txt2)');
  });
}

function sendProbeCurrent(fromAuto = false) {
  if (!fromAuto) stopHiddenProbe(true);
  disablePowerReactive();
  stopLedShow(true);
  cancelModeLedSeq();
  if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0) {
    if ($('b0Slider')) $('b0Slider').value = lastB0On || 100;
  }
  const extra = buildProbePayload(probeState.id, probeState.fmt);
  updateHiddenProbeUi(extra);
  if ($('ledTx')) $('ledTx').textContent = `TX B7 (Probe 0x${h2(probeState.id).toUpperCase()}): ` + toHex(extra);
  if (!state.connected && !state.demo) {
    if (!fromAuto) toast(t('toastConnectFirst'));
    return false;
  }
  enqueueCmd(0xB7, extra, { priority: true, quiet: fromAuto, coalesce: true, noYield: true, tag: 'probe' })
    .then(() => { if (!fromAuto) pollSoon('B9'); })
    .catch(() => {});
  return true;
}

window.probeSetId = id => {
  probeState.id = clamp(Number(id) || PROBE_MIN_ID, PROBE_MIN_ID, PROBE_MAX_ID);
  sendProbeCurrent(false);
};

window.probeStep = delta => {
  let next = probeState.id + delta;
  if (next > PROBE_MAX_ID) next = PROBE_MIN_ID;
  if (next < PROBE_MIN_ID) next = PROBE_MAX_ID;
  probeState.id = next;
  sendProbeCurrent(false);
};

window.probeSendNow = () => {
  sendProbeCurrent(false);
};

window.probeSetFmt = fmt => {
  if (!['3b', 'z3', '5c', 'rgb'].includes(fmt)) return;
  probeState.fmt = fmt;
  updateHiddenProbeUi();
};

window.probeToggleAuto = () => {
  if (probeState.autoTimer) {
    stopHiddenProbe(false);
    return;
  }
  if (!state.connected && !state.demo) {
    toast(t('toastConnectFirst'));
    return;
  }
  const tick = () => {
    const ok = sendProbeCurrent(true);
    if (!ok) { stopHiddenProbe(false); return; }
    if (probeState.id >= PROBE_MAX_ID) {
      stopHiddenProbe(false);
      toast(cfg.lang === 'en' ? 'Probe finished (0x08–0x1F)' : 'Đã quét xong 0x08–0x1F');
      return;
    }
    probeState.autoTimer = setTimeout(() => {
      probeState.autoTimer = null;
      probeState.id += 1;
      tick();
    }, 2500);
    updateHiddenProbeUi();
  };
  tick();
};

window.probeToggleMark = () => {
  const key = probeHitKey();
  const idx = probeState.hits.indexOf(key);
  if (idx >= 0) probeState.hits.splice(idx, 1);
  else probeState.hits.push(key);
  saveProbeHits();
  updateHiddenProbeUi();
};

window.probeCopyHits = () => {
  const txt = probeState.hits.join(', ');
  if (!txt) {
    toast(cfg.lang === 'en' ? 'Nothing marked yet' : 'Chưa có mode nào được đánh dấu');
    return;
  }
  const doneMsg = cfg.lang === 'en' ? 'Copied marked modes' : 'Đã sao chép danh sách mode';
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(txt).then(() => toast(doneMsg)).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;opacity:0;top:-999px;';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(doneMsg); } catch (_) {}
      ta.remove();
    });
  } else {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.cssText = 'position:fixed;opacity:0;top:-999px;';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(doneMsg); } catch (_) {}
    ta.remove();
  }
};

window.probeClearHits = () => {
  probeState.hits = [];
  saveProbeHits();
  updateHiddenProbeUi();
};

function renderHiddenModeProbe() {
  const anchor = $('ledHiddenGrid');
  if (!anchor) return;
  const old = $('hiddenModeProbeBar');
  if (old) old.remove();
  const isEn = cfg.lang === 'en';
  const chips = [];
  for (let id = PROBE_MIN_ID; id <= PROBE_MAX_ID; id++) {
    const hx = h2(id).toUpperCase();
    chips.push(
      `<button type="button" data-probe-id="${id}" onclick="haptic();window.probeSetId(${id})" ` +
      `style="padding:5px 0;border-radius:8px;border:1px solid var(--bd);background:var(--card2);color:var(--txt2);font-size:.66rem;font-weight:700;cursor:pointer;">${hx}</button>`
    );
  }
  const wrap = document.createElement('div');
  wrap.id = 'hiddenModeProbeBar';
  wrap.style.cssText = 'margin-top:10px;padding:10px;border-radius:12px;border:1px dashed var(--bd);background:var(--card2);display:flex;flex-direction:column;gap:8px;';
  wrap.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
      <b style="font-size:.74rem;color:var(--txt);">${isEn ? 'Hidden Mode Probe (08–1F)' : 'Dò mode ẩn (08–1F)'}</b>
      <span id="probeCurBadge" style="font-size:.68rem;font-weight:700;padding:2px 7px;border-radius:99px;border:1px solid var(--bd);color:var(--acc-ink);background:var(--card-act);"></span>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1.6fr 1fr;gap:6px;">
      <button type="button" onclick="haptic();window.probeStep(-1)" style="padding:7px 4px;border-radius:9px;border:1px solid var(--bd);background:var(--card2);color:var(--txt);font-size:.72rem;font-weight:700;cursor:pointer;">◀ ${isEn ? 'Prev' : 'Lùi'}</button>
      <button type="button" id="btnProbeSend" onclick="haptic();window.probeSendNow()" style="padding:7px 4px;border-radius:9px;border:1px solid var(--acc);background:var(--card-act);color:var(--acc-ink);font-size:.72rem;font-weight:700;cursor:pointer;"></button>
      <button type="button" onclick="haptic();window.probeStep(1)" style="padding:7px 4px;border-radius:9px;border:1px solid var(--bd);background:var(--card2);color:var(--txt);font-size:.72rem;font-weight:700;cursor:pointer;">${isEn ? 'Next' : 'Tiến'} ▶</button>
    </div>
    <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:6px;align-items:center;">
      <select id="probeFmtSel" onchange="window.probeSetFmt(this.value)" style="padding:6px 8px;border-radius:9px;border:1px solid var(--bd);background:var(--card2);color:var(--txt);font-size:.68rem;font-weight:600;">
        <option value="3b">${isEn ? '3 bytes [B0, ID, B2]' : '3 byte [B0, ID, B2]'}</option>
        <option value="z3">${isEn ? '6 bytes + 00 00 00 (like 00/07)' : '6 byte + 00 00 00 (kiểu 00/07)'}</option>
        <option value="5c">${isEn ? '6 bytes + 5C 00 00 (like 01)' : '6 byte + 5C 00 00 (kiểu 01)'}</option>
        <option value="rgb">${isEn ? '6 bytes + wheel RGB (like 03/05)' : '6 byte + RGB vòng (kiểu 03/05)'}</option>
      </select>
      <button type="button" id="btnProbeAuto" onclick="haptic();window.probeToggleAuto()" style="padding:6px 8px;border-radius:9px;border:1px solid var(--bd);background:var(--card2);color:var(--txt);font-size:.69rem;font-weight:700;cursor:pointer;"></button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(8,1fr);gap:4px;">${chips.join('')}</div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.66rem;color:var(--txt2);">
      <span id="probeTxPreview" style="font-family:monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></span>
      <button type="button" id="btnProbeMark" onclick="haptic();window.probeToggleMark()" style="flex-shrink:0;padding:4px 8px;border-radius:8px;border:1px solid var(--bd);background:var(--card2);color:var(--txt2);font-size:.65rem;font-weight:700;cursor:pointer;"></button>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.65rem;color:var(--txt2);">
      <span id="probeHitsList" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
      <span style="display:flex;gap:4px;flex-shrink:0;">
        <button type="button" onclick="haptic();window.probeCopyHits()" style="padding:3px 7px;border-radius:7px;border:1px solid var(--bd);background:var(--card2);color:var(--txt);font-size:.63rem;font-weight:600;cursor:pointer;">${isEn ? 'Copy' : 'Chép'}</button>
        <button type="button" onclick="haptic();window.probeClearHits()" style="padding:3px 7px;border-radius:7px;border:1px solid var(--bd);background:var(--card2);color:var(--txt2);font-size:.63rem;font-weight:600;cursor:pointer;">${isEn ? 'Clear' : 'Xóa'}</button>
      </span>
    </div>
  `;
  anchor.insertAdjacentElement('afterend', wrap);
  updateHiddenProbeUi();
}

const _origBuildLedButtons = buildLedButtons;
buildLedButtons = function () {
  _origBuildLedButtons();
  renderColorPresets10();
  renderHiddenModeProbe();
};

const _origSelectLed = window.selectLed;
window.selectLed = id => { stopHiddenProbe(false); disablePowerReactive(); return _origSelectLed(id); };

const _origSetRgbPreset = window.setRgbPreset;
window.setRgbPreset = rgb => { stopHiddenProbe(false); disablePowerReactive(); return _origSetRgbPreset(rgb); };

const _origStartLedShow = window.startLedShow;
window.startLedShow = id => { stopHiddenProbe(false); disablePowerReactive(); return _origStartLedShow(id); };

const _origToggleLedPower = window.toggleLedPower;
window.toggleLedPower = () => {
  stopHiddenProbe(false);
  const res = _origToggleLedPower();
  if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0) disablePowerReactive();
  return res;
};

const _origTriggerModeLed = triggerModeLed;
triggerModeLed = function (kind) {
  if (cfg.modeLedSync) { stopHiddenProbe(false); disablePowerReactive(); }
  return _origTriggerModeLed(kind);
};

const _origTogglePowerReactiveLed = window.togglePowerReactiveLed;
window.togglePowerReactiveLed = () => {
  stopHiddenProbe(false);
  return _origTogglePowerReactiveLed();
};
