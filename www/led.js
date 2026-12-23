/* =====================================================================
   KIRI TH28 PRO MAX — led.js (v1.0.3 · [XuanKhanh])
   Điều khiển đèn LED RGB, vòng màu 60fps, mở khóa chế độ ẩn 00 / 07,
   3 màn Hybrid Show & bàn giao chạy cứng trên chip sò khi ẩn App.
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
     ,
  {
    id: 'sunset_glow',
    name: 'Hoàng Hôn Rực',
    en: 'Sunset Glow',
    sub: '7,2s · Đỏ → Cam hổ phách → Vàng → Hồng',
    subEn: '7.2s · Red → Amber → Gold → Rose fade',
    accent: '#ff7a00',
    handoff: { led: 6, b2: 74 },
    steps: [
      { kind: 'fade', dur: 1800, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 25, 25], to: [255, 110, 0] },
      { kind: 'fade', dur: 1800, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 110, 0], to: [255, 195, 30] },
      { kind: 'fade', dur: 1800, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 195, 30], to: [255, 90, 165] },
      { kind: 'fade', dur: 1800, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 90, 165], to: [255, 25, 25] }
    ]
  },
  {
    id: 'cyber_pulse',
    name: 'Cyber Băng Tím',
    en: 'Cyber Pulse',
    sub: '6,4s · Xanh băng ↔ Tím Neon ↔ Hồng dịu',
    subEn: '6.4s · Ice Cyan ↔ Neon Purple ↔ Pink',
    accent: '#38bdf8',
    handoff: { led: 5, b2: 65 },
    steps: [
      { kind: 'fade', dur: 1600, led: 6, b0From: 95, b0To: 95, b2: 74, from: [0, 210, 255], to: [160, 40, 255] },
      { kind: 'fade', dur: 1600, led: 6, b0From: 95, b0To: 95, b2: 74, from: [160, 40, 255], to: [255, 70, 175] },
      { kind: 'fade', dur: 1600, led: 6, b0From: 95, b0To: 95, b2: 74, from: [255, 70, 175], to: [20, 90, 255] },
      { kind: 'fade', dur: 1600, led: 6, b0From: 95, b0To: 95, b2: 74, from: [20, 90, 255], to: [0, 210, 255] }
    ]
  },

  {
    id: 'arc_surge',
    name: 'Lò Phản Ứng',
    en: 'Arc Surge',
    sub: '10s · Mở màn 00 → Xoay → Cánh bướm → Drop',
    subEn: '10s · Boot 00 → Spin → Butterfly → Drop',
    accent: '#00e5ff',
    handoff: { led: 2, b2: 100 },
    steps: [
      { kind: 'set', dur: 1800, led: 0, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [0, 229, 255] },
      { kind: 'set', dur: 700, led: 3, b0: 100, b2: 100, rgb: [0, 229, 255] },
      { kind: 'set', dur: 700, led: 3, b0: 100, b2: 100, rgb: [168, 85, 247] },
      { kind: 'set', dur: 700, led: 3, b0: 100, b2: 100, rgb: [255, 30, 142] },
      { kind: 'set', dur: 1600, led: 2, b0: 100, b2: 100, viewRgb: [168, 85, 247] },
      { kind: 'strobe', dur: 150, led: 6, b0: 0, b2: 74, rgb: [255, 30, 142], softB0: 35 },
      { kind: 'strobe', dur: 150, led: 6, b0: 100, b2: 74, rgb: [255, 255, 255] },
      { kind: 'strobe', dur: 160, led: 6, b0: 100, b2: 74, rgb: [0, 229, 255] },
      { kind: 'strobe', dur: 140, led: 6, b0: 0, b2: 74, rgb: [0, 229, 255], softB0: 35 },
      { kind: 'strobe', dur: 200, led: 6, b0: 100, b2: 74, rgb: [168, 85, 247] },
      { kind: 'strobe', dur: 200, led: 6, b0: 100, b2: 74, rgb: [250, 204, 21] },
      { kind: 'fade', dur: 900, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 42, 109], to: [255, 122, 0] },
      { kind: 'fade', dur: 900, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 122, 0], to: [0, 229, 255] },
      { kind: 'set', dur: 1700, led: 4, b0: 100, b2: 90, viewRgb: [0, 229, 255] }
    ]
  },
  {
    id: 'frostfire',
    name: 'Băng Hỏa Giao Tranh',
    en: 'Frostfire Clash',
    sub: '7,6s · Xanh băng → Sét trắng → Mode ẩn 07',
    subEn: '7.6s · Ice blue → White lightning → Hidden 07',
    accent: '#ff6a00',
    handoff: { led: 7, b2: 74 },
    steps: [
      { kind: 'set', dur: 1000, led: 3, b0: 100, b2: 95, rgb: [0, 212, 255] },
      { kind: 'set', dur: 1000, led: 3, b0: 100, b2: 95, rgb: [37, 99, 235] },
      { kind: 'strobe', dur: 160, led: 6, b0: 100, b2: 74, rgb: [255, 255, 255] },
      { kind: 'strobe', dur: 160, led: 6, b0: 0, b2: 74, rgb: [0, 212, 255], softB0: 35 },
      { kind: 'strobe', dur: 160, led: 6, b0: 100, b2: 74, rgb: [255, 255, 255] },
      { kind: 'strobe', dur: 160, led: 6, b0: 0, b2: 74, rgb: [255, 26, 26], softB0: 35 },
      { kind: 'strobe', dur: 160, led: 6, b0: 100, b2: 74, rgb: [0, 212, 255] },
      { kind: 'set', dur: 2000, led: 7, b0: 100, b2: 74, rgb: [0, 0, 0], viewRgb: [255, 92, 0] },
      { kind: 'fade', dur: 600, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 26, 26], to: [255, 106, 0] },
      { kind: 'fade', dur: 600, led: 6, b0From: 100, b0To: 100, b2: 74, from: [255, 106, 0], to: [255, 212, 0] },
      { kind: 'fade', dur: 600, led: 6, b0From: 100, b0To: 15, softB0To: 35, b2: 74, from: [255, 212, 0], to: [255, 106, 0] },
      { kind: 'fade', dur: 1000, led: 6, b0From: 15, softB0From: 35, b0To: 100, b2: 74, from: [0, 212, 255], to: [0, 212, 255] }
    ]
  },
  {
    id: 'prism_drift',
    name: 'Cực Quang Neon',
    en: 'Prism Drift',
    sub: '9s · Dịu mắt, chuyển mượt hợp chơi đêm',
    subEn: '9s · Soft & smooth glow for night gaming',
    accent: '#a855f7',
    handoff: { led: 4, b2: 45 },
    steps: [
      { kind: 'set', dur: 2400, led: 4, b0: 90, b2: 45, viewRgb: [0, 255, 200] },
      { kind: 'set', dur: 800, led: 3, b0: 95, b2: 55, rgb: [0, 255, 200] },
      { kind: 'set', dur: 800, led: 3, b0: 95, b2: 55, rgb: [0, 163, 255] },
      { kind: 'set', dur: 800, led: 3, b0: 95, b2: 55, rgb: [139, 92, 246] },
      { kind: 'set', dur: 800, led: 3, b0: 95, b2: 55, rgb: [255, 79, 216] },
      { kind: 'set', dur: 2000, led: 5, b0: 95, b2: 70, rgb: [124, 58, 237] },
      { kind: 'fade', dur: 1400, led: 6, b0From: 95, b0To: 95, b2: 74, from: [124, 58, 237], to: [0, 229, 255] }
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
  const extra = buildLedPayload(b0, h.led, h.b2, [255, 255, 255]);
  enqueueCmd(0xB7, extra, { priority: true, quiet: true, noYield: true, tag: 'show' }).catch(() => {});
  log(t('logShowHandoff', { led: h2(h.led) }));
}

function tryNativeShowStart(show) {
  try {
    const fn = window.KiriAndroid?.startLedShow;
    if (typeof fn !== 'function') return false;
    const payload = JSON.stringify({
      id: show.id,
      speed: ledShow.speed,
      noStrobe: !!ledShow.noStrobe,
      masterB0: clamp($('b0Slider')?.value ?? 100, 0, 100),
      ord: cfg.ord,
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
    coalesce: false,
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
  if (ledShow.nativeBg) { tryNativeShowStop(); ledShow.nativeBg = false; }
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

const _origBuildLedButtons = buildLedButtons;
buildLedButtons = function () {
  _origBuildLedButtons();
  renderColorPresets10();
};

const _origSelectLed = window.selectLed;
window.selectLed = id => { disablePowerReactive(); return _origSelectLed(id); };

const _origSetRgbPreset = window.setRgbPreset;
window.setRgbPreset = rgb => { disablePowerReactive(); return _origSetRgbPreset(rgb); };

const _origStartLedShow = window.startLedShow;
window.startLedShow = id => { disablePowerReactive(); return _origStartLedShow(id); };

const _origToggleLedPower = window.toggleLedPower;
window.toggleLedPower = () => {
  const res = _origToggleLedPower();
  if (clamp($('b0Slider')?.value ?? 100, 0, 100) <= 0) disablePowerReactive();
  return res;
};

const _origTriggerModeLed = triggerModeLed;
triggerModeLed = function (kind) {
  if (cfg.modeLedSync) disablePowerReactive();
  return _origTriggerModeLed(kind);
};
