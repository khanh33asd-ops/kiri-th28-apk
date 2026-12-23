/* =====================================================================
   KIRI TH28 PRO MAX — led.js (v2.0.0)
   Điều khiển LED RGB, vòng màu 60fps, Ambient LED Liquid Glass,
   10 màn T28 mượt (gồm fade & strobe thật), đồng bộ 2 chiều KiriBleService,
   LED đổi màu theo công suất (chỉ kích hoạt ở chế độ AI 0x14),
   và ô dò mode ẩn 08–1F.
   ===================================================================== */

const MODE_LED_RGB = {
  0x11: [34, 197, 94],
  0x12: [37, 99, 235],
  0x13: [255, 42, 60],
  0x14: [0, 210, 255]
};

const LED_PRESETS = [1, 2, 4];
const LED_CUSTOM = [3, 5, 6];
const LED_HIDDEN = [0, 7];

const LED_META = {
  0: { name: 'Khởi động',    sub: 'Mode ẩn 00',     nameEn: 'Startup',     subEn: 'Hidden 00' },
  1: { name: 'Cầu vồng',     sub: 'Đa sắc xoay',    nameEn: 'Rainbow',     subEn: 'Spinning multi' },
  2: { name: 'Cánh bướm',    sub: 'Vỗ cánh Turbo',  nameEn: 'Butterfly',   subEn: 'Turbo wings' },
  3: { name: 'Xoay nhịp',    sub: 'Bánh xe + nhịp', nameEn: 'Beat Spin',   subEn: 'Wheel + pulse' },
  4: { name: 'Vòng xoay',    sub: 'Bánh xe màu',    nameEn: 'Color Wheel', subEn: 'Rotating ring' },
  5: { name: 'Nhịp thở',     sub: 'Đập theo màu',   nameEn: 'Breathing',   subEn: 'Pulsing glow' },
  6: { name: 'Đơn sắc',      sub: 'Sáng tĩnh 1 màu',nameEn: 'Solid',       subEn: 'Static single' },
  7: { name: 'Đỏ điểm vàng', sub: 'Mode ẩn 07',     nameEn: 'Red Gold',    subEn: 'Hidden 07' }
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

const HYBRID_SHOWS = [
  {
    id: 't28_cyber_sunset',
    name: 'T28 Hoàng Hôn Đỏ Tím',
    en: 'Cyber Sunset',
    sub: '10,4s · Mode 07 → Chuyển mượt Magenta/Tím → Cam',
    subEn: '10.4s · Hidden 07 → Smooth Magenta/Violet fade → Amber',
    accent: '#ff0090',
    handoff: { led: 7, b2: 74 },
    steps: [
      { kind: 'set',  dur: 2400, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 0, 40] },
      { kind: 'fade', dur: 2400, led: 6, b0: 100, b2: 74, from: [255, 0, 170], to: [120, 0, 255] },
      { kind: 'set',  dur: 1800, led: 3, b0: 100, b2: 82, rgb: [120, 0, 255] },
      { kind: 'set',  dur: 1800, led: 5, b0: 100, b2: 70, rgb: [255, 0, 32] },
      { kind: 'set',  dur: 2000, led: 3, b0: 100, b2: 85, rgb: [255, 115, 0] }
    ]
  },
  {
    id: 't28_rainbow_smooth',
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
    sub: '8,8s · Mode ẩn 00 → Fade Băng → Thở Xanh → Trắng Băng',
    subEn: '8.8s · Hidden 00 → Ice Fade → Deep Breath → Frost White',
    accent: '#00e5ff',
    handoff: { led: 0, b2: 74 },
    steps: [
      { kind: 'set',  dur: 2400, led: 0, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [0, 229, 255] },
      { kind: 'fade', dur: 2400, led: 6, b0: 100, b2: 74, from: [0, 229, 255], to: [0, 110, 255] },
      { kind: 'set',  dur: 2000, led: 5, b0: 95,  b2: 60, rgb: [0, 120, 255] },
      { kind: 'set',  dur: 2000, led: 3, b0: 95,  b2: 65, rgb: [180, 240, 255] }
    ]
  },
  {
    id: 't28_crimson_pulse',
    name: 'T28 Nhịp Đỏ Chiến',
    en: 'Crimson Pulse',
    sub: '8,4s · Mode 07 → Nháy xung Đỏ → Xoay Đỏ thẫm → Cam',
    subEn: '8.4s · Hidden 07 → Red Pulse Strobe → Crimson Spin → Ember',
    accent: '#ff1a24',
    handoff: { led: 7, b2: 74 },
    steps: [
      { kind: 'set',    dur: 2400, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 20, 20] },
      { kind: 'strobe', dur: 650,  led: 6, b0: 100, softB0: 78, b2: 74, rgb: [255, 16, 20] },
      { kind: 'strobe', dur: 650,  led: 6, b0: 25,  softB0: 65, b2: 74, rgb: [160, 0, 16] },
      { kind: 'set',    dur: 2200, led: 5, b0: 100, b2: 75, rgb: [255, 10, 16] },
      { kind: 'set',    dur: 2500, led: 3, b0: 100, b2: 82, rgb: [255, 85, 0] }
    ]
  },
  {
    id: 't28_fire_ice',
    name: 'T28 Lửa & Băng',
    en: 'Fire & Ice',
    sub: '10,4s · Cam lửa → Fade sang Băng → 07 ↔ 00 → Vòng 04',
    subEn: '10.4s · Fire Amber → Ice Fade → 07 ↔ 00 → Wheel 04',
    accent: '#ff7300',
    handoff: { led: 2, b2: 80 },
    steps: [
      { kind: 'set',  dur: 2000, led: 3, b0: 100, b2: 85, rgb: [255, 95, 0] },
      { kind: 'fade', dur: 2200, led: 6, b0: 100, b2: 74, from: [255, 95, 0], to: [0, 229, 255] },
      { kind: 'set',  dur: 2100, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 92, 0] },
      { kind: 'set',  dur: 2100, led: 0, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [0, 229, 255] },
      { kind: 'set',  dur: 2000, led: 4, b0: 100, b2: 65, viewRgb: [0, 210, 255] }
    ]
  },
  {
    id: 't28_aurora_teal',
    name: 'T28 Cực Quang Ngọc',
    en: 'Aurora Teal',
    sub: '9,6s · Vòng xoay dịu → Fade Ngọc/Dương → Thở Tím',
    subEn: '9.6s · Soft Wheel → Teal/Blue Fade → Violet Breath',
    accent: '#00f0b5',
    handoff: { led: 4, b2: 50 },
    steps: [
      { kind: 'set',  dur: 2600, led: 4, b0: 95, b2: 50, viewRgb: [0, 245, 200] },
      { kind: 'fade', dur: 2600, led: 6, b0: 95, b2: 60, from: [0, 245, 200], to: [30, 95, 255] },
      { kind: 'set',  dur: 2200, led: 3, b0: 95, b2: 60, rgb: [30, 95, 255] },
      { kind: 'set',  dur: 2200, led: 5, b0: 90, b2: 55, rgb: [135, 0, 255] }
    ]
  },
  {
    id: 't28_dual_clash',
    name: 'T28 Đấu Trường Đa Sắc',
    en: 'Arena Clash',
    sub: '8,8s · Cánh bướm → Nháy Đỏ/Lục/Dương → Cầu vồng Turbo',
    subEn: '8.8s · Butterfly → RGB Clash Strobe → Turbo Rainbow',
    accent: '#00e676',
    handoff: { led: 2, b2: 85 },
    steps: [
      { kind: 'set',    dur: 2000, led: 2, b0: 100, b2: 85, viewRgb: [0, 255, 110] },
      { kind: 'strobe', dur: 1100, led: 3, b0: 100, softB0: 80, b2: 95, rgb: [255, 0, 20] },
      { kind: 'strobe', dur: 1100, led: 3, b0: 100, softB0: 80, b2: 95, rgb: [0, 255, 80] },
      { kind: 'strobe', dur: 1100, led: 3, b0: 100, softB0: 80, b2: 95, rgb: [0, 140, 255] },
      { kind: 'set',    dur: 2200, led: 1, b0: 100, b2: 90, viewRgb: [255, 200, 0] }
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

const ledName = id => (cfg?.lang === 'en' ? LED_META[id]?.nameEn : LED_META[id]?.name) || ('LED ' + id);
const ledSub = id => (cfg?.lang === 'en' ? LED_META[id]?.subEn : LED_META[id]?.sub) || '';
const showName = s => (cfg?.lang === 'en' ? (s?.en || s?.name) : s?.name) || '';
const showSub = s => (cfg?.lang === 'en' ? (s?.subEn || s?.sub) : s?.sub) || '';
const isLedCustom = id => LED_CUSTOM.includes(id);

let ledSeqToken = 0;
let ledSeqTimer = null;
let ledSendTimer = null;
let lastB0On = 100;
let wheelCtx = null, wheelW = 214, wheelCX = 107, wheelCY = 107, wheelR = 103;

// LED đổi màu theo công suất (chỉ kích hoạt ở chế độ AI 0x14)
let powerReactiveOn = false;
let lastPowerRgb = null;
let lastPowerTxAt = 0;

// Tái sử dụng 1 Web Worker duy nhất cho lịch Show (không tạo/hủy Blob mỗi tick)
let showWorker = null;
let showWorkerUrl = null;
let showWorkerCb = null;

function ensureShowWorker() {
  if (showWorker) return showWorker;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const code = 'let t=null;self.onmessage=e=>{if(t){clearTimeout(t);t=null;}if(e.data&&e.data.ms>0){const k=e.data.tok;t=setTimeout(()=>self.postMessage(k),e.data.ms);}};';
    showWorkerUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    showWorker = new Worker(showWorkerUrl);
    showWorker.onmessage = e => {
      if (showWorkerCb) showWorkerCb(e.data);
    };
  } catch (_) {
    showWorker = null;
  }
  return showWorker;
}

const ledShow = {
  activeId: null,
  pausedHidden: false,
  nativeBg: false,
  token: 0,
  timer: null,
  stepIdx: 0,
  lastStepIdx: -1,
  stepStartAt: 0,
  noStrobe: false,
  speed: 1.0
};

function isLedShowActive() {
  return !!ledShow.activeId;
}

function getActiveShow() {
  return HYBRID_SHOWS.find(s => s.id === ledShow.activeId) || null;
}

function clearShowTimer() {
  if (ledShow.timer) { clearTimeout(ledShow.timer); ledShow.timer = null; }
  if (showWorker) {
    try { showWorker.postMessage({ ms: 0 }); } catch (_) {}
  }
  showWorkerCb = null;
}

function scheduleShowNext(ms, tok, fn) {
  clearShowTimer();
  const delay = Math.max(120, Math.round(ms));
  const w = ensureShowWorker();
  if (w) {
    showWorkerCb = msgTok => {
      if (msgTok === tok && tok === ledShow.token) fn();
    };
    try {
      w.postMessage({ ms: delay, tok });
      return;
    } catch (_) {}
  }
  ledShow.timer = setTimeout(() => {
    ledShow.timer = null;
    if (tok === ledShow.token) fn();
  }, delay);
}

// ================= AMBIENT LED LIQUID GLASS =================

function applyAmbientLedTheme(rgb, brightness) {
  const root = document.documentElement;
  if (!root) return;
  const b0 = brightness !== undefined ? brightness : clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (!rgb || b0 <= 0 || document.body.classList.contains('app-paused')) {
    root.style.setProperty('--amb-alpha', '0');
    return;
  }
  const r = clamp(rgb[0], 0, 255), g = clamp(rgb[1], 0, 255), b = clamp(rgb[2], 0, 255);
  root.style.setProperty('--amb-r', String(r));
  root.style.setProperty('--amb-g', String(g));
  root.style.setProperty('--amb-b', String(b));
  const alpha = Math.min(0.28, (b0 / 100) * 0.24).toFixed(3);
  root.style.setProperty('--amb-alpha', alpha);
}

// ================= LED PAYLOAD & SHOW ENGINE =================

function buildLedPayload(b0, id, b2, rgb) {
  const vb0 = clamp(b0, 0, 100);
  const vb2 = clamp(b2, 0, 100);
  if (isLedCustom(id)) {
    const ordered = typeof ordCol === 'function' ? ordCol(rgb || [255, 255, 255], cfg.ord) : (rgb || [255, 255, 255]);
    return [vb0, id, vb2, ordered[0], ordered[1], ordered[2]];
  }
  if (id === 1) return [vb0, 1, vb2, 0x5C, 0x00, 0x00];
  if (id === 0 || id === 7) return [vb0, id, vb2, 0x00, 0x00, 0x00];
  return [vb0, id, vb2];
}

function lerpRgb(a, b, p) {
  return [0, 1, 2].map(i => clamp(Math.round(a[i] + (b[i] - a[i]) * p), 0, 255));
}

function scaleShowB0(rawB0) {
  const master = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (master <= 0) return 0;
  return clamp(Math.round((rawB0 * master) / 100), 0, 100);
}

function sendShowPacket(extra) {
  if (!state.connected && !state.demo) return;
  enqueueCmd(0xB7, extra, { priority: true, quiet: true, coalesce: true, tag: 'show' }).catch(() => {});
}

function sendShowHandoff(show) {
  if (!show?.handoff || (!state.connected && !state.demo)) return;
  const master = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (master <= 0) return;
  const h = show.handoff;
  const extra = buildLedPayload(master, h.led, h.b2 ?? 74, h.rgb || [255, 255, 255]);
  sendShowPacket(extra);
}

async function tryNativeShowStart(show) {
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  if (!native || !state.connected || !show) return false;
  const masterB0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (masterB0 <= 0) return false;

  const nextIdx = ledShow.lastStepIdx >= 0
    ? (ledShow.lastStepIdx + 1) % show.steps.length
    : (ledShow.stepIdx % show.steps.length);

  try {
    const payload = JSON.stringify({
      id: show.id,
      steps: show.steps,
      handoff: show.handoff || null,
      stepIdx: nextIdx,
      speed: clampFloat(ledShow.speed, 0.5, 1.5),
      masterB0,
      noStrobe: !!ledShow.noStrobe
    });
    await native.startLedShow({ payload });
    ledShow.nativeBg = true;
    return true;
  } catch (_) {
    return false;
  }
}

async function tryNativeShowStop(sendHandoff = false) {
  const native = typeof getNativePlugin === 'function' ? getNativePlugin() : null;
  const wasBg = ledShow.nativeBg;
  ledShow.nativeBg = false;
  if (!native || !wasBg) return null;
  try {
    const res = await native.stopLedShow({ handoff: !!sendHandoff });
    return Number.isFinite(Number(res?.stepIdx)) ? Number(res.stepIdx) : null;
  } catch (_) {
    return null;
  }
}

function onNativeShowState(ev) {
  if (!ev) return;
  if (ev.running && ev.id) {
    ledShow.activeId = ev.id;
    ledShow.stepIdx = Number(ev.stepIdx) || 0;
    ledShow.nativeBg = true;
  } else if (!ev.running && ledShow.nativeBg) {
    ledShow.nativeBg = false;
  }
  updateShowUi();
}

function runShowTick(tok) {
  if (tok !== ledShow.token || !ledShow.activeId || ledShow.pausedHidden) return;
  const show = getActiveShow();
  if (!show || !show.steps.length) { window.stopLedShow(false); return; }

  const master = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (master <= 0 || (!state.connected && !state.demo)) {
    window.stopLedShow(false);
    return;
  }

  const idx = ledShow.stepIdx % show.steps.length;
  const step = show.steps[idx];
  const speed = clampFloat(ledShow.speed, 0.5, 1.5);
  const scaledDur = Math.max(180, Math.round((step.dur || 1500) / speed));
  const led = clamp(step.led ?? 6, 0, 7);
  const b2 = clamp(step.b2 ?? 74, 0, 100);

  if (step.kind === 'fade') {
    const now = Date.now();
    if (!ledShow.stepStartAt) ledShow.stepStartAt = now;
    const elapsed = now - ledShow.stepStartAt;
    const p = Math.max(0, Math.min(1, elapsed / scaledDur));
    const rgb = lerpRgb(step.from || [255, 255, 255], step.to || [0, 210, 255], p);
    const b0 = scaleShowB0(step.b0 ?? 100);

    ledShow.lastStepIdx = idx;
    state.ledUi.id = led;
    state.ledUi.rgb = rgb.slice();
    state.ledUi.lastInteract = now;
    applyAmbientLedTheme(rgb, b0);
    updColorUi();
    sendShowPacket(buildLedPayload(b0, led, b2, rgb));

    if (elapsed >= scaledDur) {
      ledShow.stepIdx = (idx + 1) % show.steps.length;
      ledShow.stepStartAt = 0;
      scheduleShowNext(140, tok, () => runShowTick(tok));
    } else {
      scheduleShowNext(Math.min(220, Math.max(140, scaledDur - elapsed)), tok, () => runShowTick(tok));
    }
    return;
  }

  const rawB0 = (step.kind === 'strobe' && ledShow.noStrobe && step.softB0 != null)
    ? step.softB0
    : (step.b0 ?? 100);
  const b0 = scaleShowB0(rawB0);
  const rgb = step.rgb || [255, 255, 255];
  const viewRgb = step.viewRgb || rgb;

  ledShow.lastStepIdx = idx;
  state.ledUi.id = led;
  if (isLedCustom(led)) state.ledUi.rgb = rgb.slice();
  state.ledUi.lastInteract = Date.now();
  applyAmbientLedTheme(viewRgb, b0);
  updColorUi();
  updLedUi();
  sendShowPacket(buildLedPayload(b0, led, b2, rgb));

  ledShow.stepIdx = (idx + 1) % show.steps.length;
  ledShow.stepStartAt = 0;
  scheduleShowNext(scaledDur, tok, () => runShowTick(tok));
}

function updateShowUi() {
  const active = getActiveShow();
  document.querySelectorAll('[data-show]').forEach(btn => {
    btn.classList.toggle('show-on', btn.dataset.show === ledShow.activeId);
  });
  const stopBtn = $('bStopShow');
  if (stopBtn) stopBtn.disabled = !active;
  const pill = $('showNowBadge');
  if (pill) {
    pill.textContent = active ? showName(active) : (cfg?.lang === 'en' ? 'Off' : 'Đang tắt');
    pill.classList.toggle('active', !!active);
  }
}

window.startLedShow = function (id) {
  stopHiddenProbe(false);
  disablePowerReactive();
  cancelModeLedSeq();

  if (!state.connected && !state.demo) {
    if (typeof toast === 'function') toast(tr('needConnect', 'Hãy kết nối sò trước'));
    return;
  }
  const show = HYBRID_SHOWS.find(s => s.id === id);
  if (!show) return;

  if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0 && $('b0Slider')) {
    $('b0Slider').value = lastB0On || 100;
  }

  tryNativeShowStop(false);
  clearShowTimer();
  ledShow.token++;
  ledShow.activeId = show.id;
  ledShow.pausedHidden = false;
  ledShow.stepIdx = 0;
  ledShow.lastStepIdx = -1;
  ledShow.stepStartAt = 0;
  updateShowUi();
  runShowTick(ledShow.token);
};

window.stopLedShow = function (sendHandoff = false) {
  const show = getActiveShow();
  ledShow.token++;
  clearShowTimer();
  tryNativeShowStop(sendHandoff);
  ledShow.activeId = null;
  ledShow.pausedHidden = false;
  ledShow.stepIdx = 0;
  ledShow.lastStepIdx = -1;
  ledShow.stepStartAt = 0;
  if (sendHandoff && show) sendShowHandoff(show);
  updateShowUi();
};

window.toggleNoStrobe = function () {
  const chk = $('chkNoStrobe');
  ledShow.noStrobe = !!chk?.checked;
  cfg.noStrobe = ledShow.noStrobe;
  if (typeof saveCfg === 'function') saveCfg(false);
};

window.setShowSpeed = function (val) {
  const spd = clampFloat(val, 0.5, 1.5);
  ledShow.speed = spd;
  cfg.showSpeed = spd;
  if ($('showSpeedVal')) $('showSpeedVal').textContent = spd.toFixed(1) + 'x';
  if (typeof paintRangeRaf === 'function' && $('showSpeedSlider')) paintRangeRaf($('showSpeedSlider'));
  if (typeof saveCfg === 'function') saveCfg(false);
};

// ================= BACKGROUND / VISIBILITY HANDOFF =================

async function onLedShowVisibilityChange(hidden) {
  const show = getActiveShow();
  if (!show) return;

  if (hidden) {
    if (ledShow.pausedHidden) return;
    ledShow.pausedHidden = true;
    clearShowTimer();
    if (cfg.bgLedShow !== false && state.connected && isNativeBle()) {
      const ok = await tryNativeShowStart(show);
      if (!ok) sendShowHandoff(show);
    } else {
      sendShowHandoff(show);
    }
  } else {
    if (!ledShow.pausedHidden) return;
    ledShow.pausedHidden = false;
    const resumedIdx = await tryNativeShowStop(false);
    if (resumedIdx !== null && show.steps.length) {
      ledShow.stepIdx = resumedIdx % show.steps.length;
    }
    if (ledShow.activeId && (state.connected || state.demo)) {
      ledShow.token++;
      ledShow.stepStartAt = 0;
      runShowTick(ledShow.token);
    }
  }
}

async function onWebViewSuspend() {
  const show = getActiveShow();
  if (!show || ledShow.pausedHidden) return;
  ledShow.pausedHidden = true;
  clearShowTimer();
  if (cfg.bgLedShow !== false && state.connected && isNativeBle()) {
    const ok = await tryNativeShowStart(show);
    if (!ok) sendShowHandoff(show);
  } else {
    sendShowHandoff(show);
  }
}

// ================= MODE LED SYNC =================

function cancelModeLedSeq() {
  ledSeqToken++;
  if (ledSeqTimer) { clearTimeout(ledSeqTimer); ledSeqTimer = null; }
}

function triggerModeLed(kind) {
  if (!cfg.modeLedSync) return;
  if (!state.connected && !state.demo) return;

  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (b0 <= 0) return;

  stopHiddenProbe(false);
  disablePowerReactive();
  cancelModeLedSeq();
  window.stopLedShow(false);

  const tok = ledSeqToken;
  state.ledUi.lastInteract = Date.now() + 1800;

  if (kind === 'turbo') {
    state.ledUi.id = 2;
    if ($('b2Slider')) $('b2Slider').value = 85;
    applyAmbientLedTheme([255, 42, 60], b0);
    updLedUi();
    enqueueCmd(0xB7, [b0, 2, 85], { priority: true, tag: 'led' }).then(() => pollSoon('B9')).catch(() => {});
    return;
  }

  const rgb = MODE_LED_RGB[kind];
  if (!rgb) return;
  const ordered = typeof ordCol === 'function' ? ordCol(rgb, cfg.ord) : rgb;

  state.ledUi.id = 5;
  state.ledUi.rgb = rgb.slice();
  if ($('b2Slider')) $('b2Slider').value = 100;
  applyAmbientLedTheme(rgb, b0);
  updColorUi();
  updLedUi();
  enqueueCmd(0xB7, [b0, 5, 100, ...ordered], { priority: true, tag: 'led' }).catch(() => {});

  ledSeqTimer = setTimeout(() => {
    ledSeqTimer = null;
    if (tok !== ledSeqToken) return;
    if (!state.connected && !state.demo) return;
    const curB0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
    if (curB0 <= 0) return;
    state.ledUi.id = 6;
    state.ledUi.rgb = rgb.slice();
    state.ledUi.lastInteract = Date.now();
    updColorUi();
    updLedUi();
    enqueueCmd(0xB7, [curB0, 6, 74, ...ordered], { priority: true, tag: 'led' }).then(() => pollSoon('B9')).catch(() => {});
  }, 1500);
}

// ================= POWER-REACTIVE LED (AI 0x14 ONLY) =================

function disablePowerReactive() {
  if (!powerReactiveOn) return;
  powerReactiveOn = false;
  lastPowerRgb = null;
  updatePowerReactiveBtn();
}

function updatePowerReactiveBtn() {
  const btn = $('btnPowerReactive');
  if (!btn) return;
  const inAi = state.actual?.hasB1 && state.actual.pwr && state.actual.mode === 0x14;
  const isEn = cfg?.lang === 'en';
  if (powerReactiveOn) {
    btn.classList.add('on');
    btn.textContent = inAi
      ? (isEn ? '⚡ AI Power LED: Active' : '⚡ LED theo công suất (AI): Đang chạy')
      : (isEn ? '⚡ AI Power LED: Waiting for AI mode' : '⚡ LED theo công suất: Chờ chuyển chế độ AI');
  } else {
    btn.classList.remove('on');
    btn.textContent = isEn ? '⚡ Power-Reactive LED (AI mode only)' : '⚡ LED đổi màu theo công suất (chỉ chế độ AI)';
  }
}

window.togglePowerReactiveLed = function () {
  stopHiddenProbe(false);
  if (!powerReactiveOn) {
    if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0 && $('b0Slider')) {
      $('b0Slider').value = lastB0On || 100;
    }
    window.stopLedShow(false);
    cancelModeLedSeq();
    powerReactiveOn = true;
    lastPowerRgb = null;
    lastPowerTxAt = 0;
    updatePowerReactiveBtn();
    if (state.actual?.hasB1 && state.actual.mode === 0x14 && state.actual.pwr) {
      onLedPowerWatts(state.actual.pwrW);
    } else if (typeof toast === 'function') {
      toast(cfg?.lang === 'en'
        ? 'Enabled — LED will auto-react when in AI mode'
        : 'Đã bật — LED sẽ tự đổi màu khi sò đang ở chế độ AI');
    }
  } else {
    disablePowerReactive();
  }
};

function onLedPowerWatts(watts) {
  updatePowerReactiveBtn();
  if (!powerReactiveOn || (!state.connected && !state.demo) || isLedShowActive()) return;
  if (!state.actual?.hasB1 || !state.actual.pwr || state.actual.mode !== 0x14) return;
  if (state.ledUi?.dragging || ledSeqTimer) return;

  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (b0 <= 0) return;

  const now = Date.now();
  if (now - lastPowerTxAt < 1400) return;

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
  applyAmbientLedTheme(rgb, b0);
  updColorUi();
  updLedUi();
  enqueueCmd(0xB7, buildLedPayload(b0, 6, 74, rgb), { priority: true, quiet: true, coalesce: true, tag: 'led' }).catch(() => {});
}

// ================= COLOR WHEEL & LED UI =================

function hsvToRgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, max ? d / max : 0, max];
}

function initStaticWheel() {
  const cv = $('colorWheel');
  if (!cv) return;
  wheelCtx = cv.getContext('2d');
  if (!wheelCtx) return;
  wheelW = cv.width || 214;
  wheelCX = wheelW / 2;
  wheelCY = wheelW / 2;
  wheelR = wheelCX - 4;

  const img = wheelCtx.createImageData(wheelW, wheelW);
  const d = img.data;
  for (let y = 0; y < wheelW; y++) {
    for (let x = 0; x < wheelW; x++) {
      const dx = x - wheelCX, dy = y - wheelCY;
      const dist = Math.hypot(dx, dy);
      if (dist <= wheelR) {
        let ang = Math.atan2(dy, dx) * (180 / Math.PI);
        if (ang < 0) ang += 360;
        const [r, g, b] = hsvToRgb(ang, Math.min(1, dist / wheelR), 1);
        const i = (y * wheelW + x) * 4;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
      }
    }
  }
  wheelCtx.putImageData(img, 0, 0);
}

function pickColor(clientX, clientY, commit) {
  const cv = $('colorWheel');
  if (!cv) return;
  const rc = cv.getBoundingClientRect();
  if (!rc.width || !rc.height) return;

  const x = (clientX - rc.left) * (wheelW / rc.width);
  const y = (clientY - rc.top) * (wheelW / rc.height);
  const dx = x - wheelCX, dy = y - wheelCY;
  const dist = Math.min(wheelR, Math.hypot(dx, dy));
  let ang = Math.atan2(dy, dx) * (180 / Math.PI);
  if (ang < 0) ang += 360;

  const rgb = hsvToRgb(ang, dist / wheelR, 1);
  stopHiddenProbe(false);
  disablePowerReactive();
  if (isLedShowActive()) window.stopLedShow(false);
  cancelModeLedSeq();

  if (!isLedCustom(state.ledUi.id)) state.ledUi.id = 6;
  state.ledUi.rgb = rgb;
  state.ledUi.lastInteract = Date.now();
  updColorUi();
  updLedUi();
  if (commit) sendLed(true);
  else schedLed();
}

function updColorUi() {
  const [r, g, b] = state.ledUi.rgb || [0, 210, 255];
  const hex = '#' + [r, g, b].map(v => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  if ($('hexVal')) $('hexVal').textContent = hex;
  if ($('colorSwatch')) $('colorSwatch').style.background = hex;

  const dot = $('wheelDot');
  if (dot) {
    const [h, s] = rgbToHsv(r, g, b);
    const rad = h * Math.PI / 180;
    const px = 50 + (s * 47) * Math.cos(rad);
    const py = 50 + (s * 47) * Math.sin(rad);
    dot.style.left = px + '%';
    dot.style.top = py + '%';
    dot.style.background = hex;
  }

  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (isLedCustom(state.ledUi.id)) applyAmbientLedTheme([r, g, b], b0);

  for (const rid of ['ledPreviewRing', 'ctrlLedRing']) {
    const ring = $(rid);
    if (!ring) continue;
    ring.style.opacity = b0 > 0 ? String(Math.max(0.25, b0 / 100)) : '0.06';
    ring.setAttribute('stroke', isLedCustom(state.ledUi.id) ? hex : (state.ledUi.id === 7 ? '#ff3b30' : 'url(#rimBlue)'));
  }
}

function updLedUi() {
  const id = state.ledUi.id;
  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  const b2 = clamp($('b2Slider')?.value ?? 74, 0, 100);

  if ($('b0Val')) $('b0Val').textContent = b0 + '%';
  if ($('b2Val')) $('b2Val').textContent = b2 + '%';
  if (typeof paintRangeRaf === 'function') {
    if ($('b0Slider')) paintRangeRaf($('b0Slider'));
    if ($('b2Slider')) paintRangeRaf($('b2Slider'));
  }

  const pwrBtn = $('btnLedPwr');
  if (pwrBtn) {
    pwrBtn.classList.toggle('on', b0 > 0);
    pwrBtn.textContent = b0 > 0
      ? (cfg?.lang === 'en' ? 'LED ON' : 'ĐÈN BẬT')
      : (cfg?.lang === 'en' ? 'LED OFF' : 'ĐÈN TẮT');
  }

  document.querySelectorAll('[data-led-id]').forEach(btn => {
    btn.classList.toggle('on', Number(btn.dataset.ledId) === id && !isLedShowActive());
  });

  if (b0 <= 0) applyAmbientLedTheme(null, 0);
  else if (!isLedCustom(id)) {
    const fallbackRgb = id === 7 ? [255, 50, 30] : id === 0 ? [0, 229, 255] : [99, 102, 241];
    applyAmbientLedTheme(fallbackRgb, b0);
  }
}

function sendLed(immediate = false) {
  if (ledSendTimer) { clearTimeout(ledSendTimer); ledSendTimer = null; }
  if (!state.connected && !state.demo) return;
  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  const b2 = clamp($('b2Slider')?.value ?? 74, 0, 100);
  const id = clamp(state.ledUi.id ?? 6, 0, 7);
  const extra = buildLedPayload(b0, id, b2, state.ledUi.rgb);
  enqueueCmd(0xB7, extra, { priority: immediate, quiet: !immediate, coalesce: true, tag: 'led' }).catch(() => {});
}

function schedLed() {
  if (ledSendTimer) return;
  ledSendTimer = setTimeout(() => {
    ledSendTimer = null;
    sendLed(false);
  }, 95);
}

window.selectLed = function (id) {
  stopHiddenProbe(false);
  disablePowerReactive();
  cancelModeLedSeq();
  if (isLedShowActive()) window.stopLedShow(false);

  if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0 && $('b0Slider')) {
    $('b0Slider').value = lastB0On || 100;
  }
  state.ledUi.id = clamp(id, 0, 7);
  state.ledUi.lastInteract = Date.now();
  updColorUi();
  updLedUi();
  sendLed(true);
};

window.setRgbPreset = function (rgb) {
  stopHiddenProbe(false);
  disablePowerReactive();
  cancelModeLedSeq();
  if (isLedShowActive()) window.stopLedShow(false);
  if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0 && $('b0Slider')) {
    $('b0Slider').value = lastB0On || 100;
  }
  if (!isLedCustom(state.ledUi.id)) state.ledUi.id = 6;
  state.ledUi.rgb = rgb.slice();
  state.ledUi.lastInteract = Date.now();
  updColorUi();
  updLedUi();
  sendLed(true);
};

window.applyPreset10 = function (idx) {
  const p = COLOR_PRESETS_10[idx];
  if (p) window.setRgbPreset(p.rgb);
};

window.nudgeB = function (which, delta) {
  stopHiddenProbe(false);
  const el = which === 0 ? $('b0Slider') : $('b2Slider');
  if (!el) return;
  const next = clamp(Number(el.value) + delta, 0, 100);
  el.value = next;
  if (which === 0) onB0Input(true);
  else onB2Input(true);
};

function onB0Input(commit) {
  stopHiddenProbe(false);
  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  if (b0 > 0) lastB0On = b0;
  else {
    disablePowerReactive();
    if (isLedShowActive()) window.stopLedShow(false);
  }
  state.ledUi.lastInteract = Date.now();
  updColorUi();
  updLedUi();

  if (isLedShowActive()) {
    const show = getActiveShow();
    if (show && b0 > 0) {
      const idx = Math.max(0, ledShow.lastStepIdx) % show.steps.length;
      const step = show.steps[idx];
      sendShowPacket(buildLedPayload(scaleShowB0(step.b0 ?? 100), step.led ?? 6, step.b2 ?? 74, step.rgb || [255, 255, 255]));
    }
    return;
  }

  if (commit) sendLed(true);
  else schedLed();
}

function onB2Input(commit) {
  stopHiddenProbe(false);
  state.ledUi.lastInteract = Date.now();
  updLedUi();
  if (isLedShowActive()) return;
  if (commit) sendLed(true);
  else schedLed();
}

window.toggleLedPower = function () {
  stopHiddenProbe(false);
  const el = $('b0Slider');
  if (!el) return;
  const cur = clamp(el.value, 0, 100);
  if (cur > 0) {
    lastB0On = cur;
    el.value = 0;
    disablePowerReactive();
    if (isLedShowActive()) window.stopLedShow(false);
  } else {
    el.value = lastB0On || 100;
  }
  state.ledUi.lastInteract = Date.now();
  updColorUi();
  updLedUi();
  sendLed(true);
};

window.onOrdChange = function (val) {
  const valid = ['RGB', 'GRB', 'BGR', 'RBG', 'GBR', 'BRG'];
  if (!valid.includes(val)) return;
  stopHiddenProbe(false);
  disablePowerReactive();
  cfg.ord = val;
  if (typeof saveCfg === 'function') saveCfg(false);
  if (typeof syncNativeConfig === 'function') syncNativeConfig();
  if (!isLedShowActive()) sendLed(true);
};

// ================= DYNAMIC LED BUTTONS & SHOW GRID =================

function makeLedBtn(id, extraClass = '') {
  return `<button type="button" class="led-btn ${extraClass}" data-led-id="${id}" onclick="haptic();selectLed(${id})">
    <b>${ledName(id)}</b>
    <small>${ledSub(id)}</small>
  </button>`;
}

function buildLedButtons() {
  const gP = $('ledPresetGrid');
  if (gP) gP.innerHTML = LED_PRESETS.map(id => makeLedBtn(id)).join('');
  const gC = $('ledCustomGrid');
  if (gC) gC.innerHTML = LED_CUSTOM.map(id => makeLedBtn(id)).join('');
  const gH = $('ledHiddenGrid');
  if (gH) gH.innerHTML = LED_HIDDEN.map(id => makeLedBtn(id, 'hidden-chip')).join('');

  const showGrid = $('ledShowGrid');
  if (showGrid) {
    showGrid.innerHTML = HYBRID_SHOWS.map(s => `
      <button type="button" class="show-card" data-show="${s.id}" style="--sh-acc:${s.accent}" onclick="haptic();startLedShow('${s.id}')">
        <span class="show-dot" style="background:${s.accent}"></span>
        <span class="show-txt">
          <b>${showName(s)}</b>
          <small>${showSub(s)}</small>
        </span>
      </button>
    `).join('');
  }

  renderColorPresets10();
  renderHiddenModeProbe();
  updateShowUi();
  updLedUi();
}

function renderColorPresets10() {
  const bar = $('colorPresetBar');
  if (!bar) return;
  const isEn = cfg?.lang === 'en';
  bar.innerHTML = `
    <div class="preset10-grid">
      ${COLOR_PRESETS_10.map((p, idx) => `
        <button type="button" class="preset10-btn" onclick="haptic();applyPreset10(${idx})">
          <span class="p10-dot" style="background:rgb(${p.rgb.join(',')})"></span>
          <span>${isEn ? p.en : p.name}</span>
        </button>
      `).join('')}
    </div>
    <button type="button" id="btnPowerReactive" class="ai-react-btn" onclick="haptic();togglePowerReactiveLed()"></button>
  `;
  updatePowerReactiveBtn();
}

function initLedUi() {
  initStaticWheel();
  buildLedButtons();

  const cv = $('colorWheel');
  if (cv && !cv.dataset.bound) {
    cv.dataset.bound = '1';
    cv.addEventListener('pointerdown', e => {
      state.ledUi.dragging = true;
      cv.setPointerCapture?.(e.pointerId);
      pickColor(e.clientX, e.clientY, false);
    });
    cv.addEventListener('pointermove', e => {
      if (!state.ledUi.dragging) return;
      pickColor(e.clientX, e.clientY, false);
    });
    const endDrag = e => {
      if (!state.ledUi.dragging) return;
      state.ledUi.dragging = false;
      pickColor(e.clientX, e.clientY, true);
    };
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', () => { state.ledUi.dragging = false; });
  }

  const b0El = $('b0Slider');
  if (b0El && !b0El.dataset.bound) {
    b0El.dataset.bound = '1';
    b0El.addEventListener('input', () => onB0Input(false));
    b0El.addEventListener('change', () => onB0Input(true));
  }

  const b2El = $('b2Slider');
  if (b2El && !b2El.dataset.bound) {
    b2El.dataset.bound = '1';
    b2El.addEventListener('input', () => onB2Input(false));
    b2El.addEventListener('change', () => onB2Input(true));
  }

  const spdEl = $('showSpeedSlider');
  if (spdEl) {
    ledShow.speed = clampFloat(cfg.showSpeed ?? 1.0, 0.5, 1.5);
    spdEl.min = '0.5';
    spdEl.max = '1.5';
    spdEl.step = '0.1';
    spdEl.value = String(ledShow.speed);
    if ($('showSpeedVal')) $('showSpeedVal').textContent = ledShow.speed.toFixed(1) + 'x';
  }
  if ($('chkNoStrobe')) {
    ledShow.noStrobe = !!cfg.noStrobe;
    $('chkNoStrobe').checked = ledShow.noStrobe;
  }
  if ($('colorOrd')) $('colorOrd').value = cfg.ord || 'RGB';

  updColorUi();
  updLedUi();
}

// ================= HIDDEN MODE PROBE (0x08 – 0x1F) =================

const PROBE_MIN_ID = 0x08;
const PROBE_MAX_ID = 0x1F;
const PROBE_KEY = 'kiri_probe_hits_v2';

const probeState = {
  id: PROBE_MIN_ID,
  fmt: 'z3',
  autoTimer: null,
  hits: (() => {
    try { return JSON.parse(localStorage.getItem(PROBE_KEY) || '[]'); } catch (_) { return []; }
  })()
};

function saveProbeHits() {
  try { localStorage.setItem(PROBE_KEY, JSON.stringify(probeState.hits)); } catch (_) {}
}

function probeHitKey(id, fmt) {
  return id.toString(16).toUpperCase().padStart(2, '0') + ':' + fmt;
}

function buildProbePayload(b0, id, b2, fmt) {
  if (fmt === '3b') return [b0, id, b2];
  if (fmt === '5c') return [b0, id, b2, 0x5C, 0x00, 0x00];
  if (fmt === 'rgb') {
    const rgb = typeof ordCol === 'function' ? ordCol(state.ledUi.rgb || [0, 210, 255], cfg.ord) : [0, 210, 255];
    return [b0, id, b2, ...rgb];
  }
  return [b0, id, b2, 0x00, 0x00, 0x00];
}

function stopHiddenProbe() {
  if (probeState.autoTimer) {
    clearInterval(probeState.autoTimer);
    probeState.autoTimer = null;
  }
  updateHiddenProbeUi();
}

function sendProbeCurrent() {
  if (!state.connected && !state.demo) {
    stopHiddenProbe();
    if (typeof toast === 'function') toast(tr('needConnect', 'Hãy kết nối sò trước'));
    return;
  }
  if (isLedShowActive()) window.stopLedShow(false);
  disablePowerReactive();

  const b0El = $('b0Slider');
  let b0 = clamp(b0El?.value ?? 100, 0, 100);
  if (b0 <= 0) {
    b0 = lastB0On || 100;
    if (b0El) b0El.value = b0;
  }
  const b2 = clamp($('b2Slider')?.value ?? 74, 0, 100);

  state.ledUi.lastInteract = Date.now();
  if ($('b0Val')) $('b0Val').textContent = b0 + '%';
  if (typeof paintRangeRaf === 'function' && b0El) paintRangeRaf(b0El);

  const payload = buildProbePayload(b0, probeState.id, b2, probeState.fmt);
  enqueueCmd(0xB7, payload, { priority: true, coalesce: true, tag: 'probe' }).catch(() => {});
  updateHiddenProbeUi();
}

function updateHiddenProbeUi() {
  const hexId = probeState.id.toString(16).toUpperCase().padStart(2, '0');
  const isEn = cfg?.lang === 'en';
  if ($('probeCurBadge')) $('probeCurBadge').textContent = '0x' + hexId;
  if ($('btnProbeSend')) $('btnProbeSend').textContent = (isEn ? 'Send 0x' : 'Gửi 0x') + hexId;
  if ($('probeFmtSel')) $('probeFmtSel').value = probeState.fmt;

  const autoBtn = $('btnProbeAuto');
  if (autoBtn) {
    autoBtn.textContent = probeState.autoTimer
      ? (isEn ? '⏹ Stop scan' : '⏹ Dừng quét')
      : (isEn ? '▶ Auto scan' : '▶ Tự quét');
    autoBtn.classList.toggle('on', !!probeState.autoTimer);
  }

  const b0 = clamp($('b0Slider')?.value ?? 100, 0, 100) || 100;
  const b2 = clamp($('b2Slider')?.value ?? 74, 0, 100);
  const pl = buildProbePayload(b0, probeState.id, b2, probeState.fmt);
  if ($('probeTxPreview')) {
    $('probeTxPreview').textContent = 'B7: ' + pl.map(v => v.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  }

  const key = probeHitKey(probeState.id, probeState.fmt);
  const marked = probeState.hits.includes(key);
  if ($('btnProbeMark')) {
    $('btnProbeMark').textContent = marked ? (isEn ? '★ Marked' : '★ Đã đánh dấu') : (isEn ? '☆ Mark hit' : '☆ Đánh dấu');
    $('btnProbeMark').classList.toggle('on', marked);
  }
  if ($('probeHitsList')) {
    $('probeHitsList').textContent = probeState.hits.length
      ? (isEn ? 'Hits: ' : 'Đã ghi: ') + probeState.hits.join(', ')
      : (isEn ? 'No hits marked' : 'Chưa đánh dấu mode nào');
  }

  document.querySelectorAll('[data-probe-id]').forEach(el => {
    const id = Number(el.dataset.probeId);
    el.classList.toggle('cur', id === probeState.id);
    const hasHit = probeState.hits.some(k => k.startsWith(id.toString(16).toUpperCase().padStart(2, '0') + ':'));
    el.classList.toggle('hit', hasHit);
  });
}

window.probeSetId = function (id) {
  probeState.id = clamp(id, PROBE_MIN_ID, PROBE_MAX_ID);
  sendProbeCurrent();
};

window.probeStep = function (delta) {
  let next = probeState.id + delta;
  if (next > PROBE_MAX_ID) next = PROBE_MIN_ID;
  if (next < PROBE_MIN_ID) next = PROBE_MAX_ID;
  probeState.id = next;
  sendProbeCurrent();
};

window.probeSendNow = function () {
  sendProbeCurrent();
};

window.probeSetFmt = function (fmt) {
  probeState.fmt = fmt || 'z3';
  updateHiddenProbeUi();
};

window.probeToggleAuto = function () {
  if (probeState.autoTimer) {
    stopHiddenProbe();
    return;
  }
  if (!state.connected && !state.demo) {
    if (typeof toast === 'function') toast(tr('needConnect', 'Hãy kết nối sò trước'));
    return;
  }
  if (probeState.id >= PROBE_MAX_ID) probeState.id = PROBE_MIN_ID;
  sendProbeCurrent();
  probeState.autoTimer = setInterval(() => {
    if (probeState.id >= PROBE_MAX_ID) {
      stopHiddenProbe();
      return;
    }
    probeState.id++;
    sendProbeCurrent();
  }, 1800);
  updateHiddenProbeUi();
};

window.probeToggleMark = function () {
  const key = probeHitKey(probeState.id, probeState.fmt);
  const i = probeState.hits.indexOf(key);
  if (i >= 0) probeState.hits.splice(i, 1);
  else probeState.hits.push(key);
  saveProbeHits();
  updateHiddenProbeUi();
};

window.probeCopyHits = function () {
  const txt = probeState.hits.join(', ');
  if (!txt) return;
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).catch(() => {});
  if (typeof toast === 'function') toast(cfg?.lang === 'en' ? 'Copied hits' : 'Đã sao chép danh sách');
};

window.probeClearHits = function () {
  probeState.hits = [];
  saveProbeHits();
  updateHiddenProbeUi();
};

function renderHiddenModeProbe() {
  const box = $('hiddenProbeBox');
  if (!box) return;
  const isEn = cfg?.lang === 'en';
  const chips = [];
  for (let id = PROBE_MIN_ID; id <= PROBE_MAX_ID; id++) {
    const h = id.toString(16).toUpperCase().padStart(2, '0');
    chips.push(`<button type="button" class="probe-chip" data-probe-id="${id}" onclick="haptic();probeSetId(${id})">${h}</button>`);
  }
  box.innerHTML = `
    <div class="probe-head">
      <b>${isEn ? 'Hidden Mode Probe (08–1F)' : 'Dò mode ẩn (08–1F)'}</b>
      <span id="probeCurBadge" class="probe-badge"></span>
    </div>
    <div class="probe-nav">
      <button type="button" class="btn-s" onclick="haptic();probeStep(-1)">◀ ${isEn ? 'Prev' : 'Lùi'}</button>
      <button type="button" id="btnProbeSend" class="btn-p" onclick="haptic();probeSendNow()"></button>
      <button type="button" class="btn-s" onclick="haptic();probeStep(1)">${isEn ? 'Next' : 'Tiến'} ▶</button>
    </div>
    <div class="probe-row">
      <select id="probeFmtSel" class="inp" onchange="probeSetFmt(this.value)">
        <option value="3b">${isEn ? '3 bytes [B0, ID, B2]' : '3 byte [B0, ID, B2]'}</option>
        <option value="z3">${isEn ? '6 bytes + 00 00 00 (like 00/07)' : '6 byte + 00 00 00 (kiểu 00/07)'}</option>
        <option value="5c">${isEn ? '6 bytes + 5C 00 00 (like 01)' : '6 byte + 5C 00 00 (kiểu 01)'}</option>
        <option value="rgb">${isEn ? '6 bytes + wheel RGB (like 03/05)' : '6 byte + RGB vòng (kiểu 03/05)'}</option>
      </select>
      <button type="button" id="btnProbeAuto" class="btn-s" onclick="haptic();probeToggleAuto()"></button>
    </div>
    <div class="probe-grid">${chips.join('')}</div>
    <div class="probe-foot">
      <span id="probeTxPreview" class="mono"></span>
      <button type="button" id="btnProbeMark" class="btn-xs" onclick="haptic();probeToggleMark()"></button>
    </div>
    <div class="probe-foot">
      <span id="probeHitsList"></span>
      <span class="probe-acts">
        <button type="button" class="btn-xs" onclick="haptic();probeCopyHits()">${isEn ? 'Copy' : 'Chép'}</button>
        <button type="button" class="btn-xs" onclick="haptic();probeClearHits()">${isEn ? 'Clear' : 'Xóa'}</button>
      </span>
    </div>
  `;
  updateHiddenProbeUi();
}
