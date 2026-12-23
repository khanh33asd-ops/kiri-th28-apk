// www/led-effects.js — Dành cho dự án Capacitor Kiri TH28 Pro Max
window.TH28Led = (() => {
  const DEFAULT_CUSTOM_RGB_MODE = 0x03; // đổi thành 0x05 hoặc 0x06 nếu bản gốc dùng mã khác
  const DEFAULT_BRIGHTNESS = 100;       // kiểm tra lại bản ghi gốc: thang 0..100 hay 0..255
  const DEFAULT_SPEED = 50;
  const MIN_INTERVAL_MS = 250;
  const TIMER_STORAGE_KEY = "th28_timer_end_ms";

  const PRESETS = [
    { id: "ice_cyan",     name: "Băng Cực",     r: 0,   g: 210, b: 255 },
    { id: "cobalt_blue",  name: "Xanh Cobalt",  r: 20,  g: 90,  b: 255 },
    { id: "neon_purple",  name: "Tím Neon",     r: 160, g: 40,  b: 255 },
    { id: "sakura_pink",  name: "Hồng Sakura",  r: 255, g: 70,  b: 175 },
    { id: "turbo_red",    name: "Đỏ Turbo",     r: 255, g: 25,  b: 25  },
    { id: "amber_orange", name: "Cam Hổ Phách", r: 255, g: 110, b: 0   },
    { id: "warm_gold",    name: "Vàng Ấm",      r: 255, g: 195, b: 30  },
    { id: "mint_emerald", name: "Xanh Ngọc",    r: 0,   g: 240, b: 140 },
    { id: "acid_green",   name: "Lục Gaming",   r: 80,  g: 255, b: 0   },
    { id: "pure_frost",   name: "Trắng Lạnh",   r: 235, g: 245, b: 255 }
  ];

  const SUNSET_STOPS = [
    { r: 255, g: 25,  b: 25  },
    { r: 255, g: 110, b: 0   },
    { r: 255, g: 195, b: 30  },
    { r: 255, g: 110, b: 175 }
  ];

  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));

  function lerpRgb(a, b, t) {
    const k = Math.max(0, Math.min(1, t));
    return {
      r: clamp255(a.r + (b.r - a.r) * k),
      g: clamp255(a.g + (b.g - a.g) * k),
      b: clamp255(a.b + (b.b - a.b) * k)
    };
  }

  function hsvToRgb(hueDeg, sat = 1, val = 1) {
    const h = ((hueDeg % 360) + 360) % 360;
    const c = val * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = val - c;
    let r1 = 0, g1 = 0, b1 = 0;
    if (h < 60)       { r1 = c; g1 = x; }
    else if (h < 120) { r1 = x; g1 = c; }
    else if (h < 180) { g1 = c; b1 = x; }
    else if (h < 240) { g1 = x; b1 = c; }
    else if (h < 300) { r1 = x; b1 = c; }
    else              { r1 = c; b1 = x; }
    return {
      r: clamp255((r1 + m) * 255),
      g: clamp255((g1 + m) * 255),
      b: clamp255((b1 + m) * 255)
    };
  }

  function samplePalette(stops, progress) {
    const p = ((progress % 1) + 1) % 1;
    const scaled = p * stops.length;
    const iA = Math.floor(scaled) % stops.length;
    const iB = (iA + 1) % stops.length;
    return lerpRgb(stops[iA], stops[iB], scaled - Math.floor(scaled));
  }

  function colorForWatts(watts) {
    const ice = PRESETS[0], mint = PRESETS[7], amber = PRESETS[5], red = PRESETS[4];
    if (watts <= 12) return { r: ice.r, g: ice.g, b: ice.b };
    if (watts <= 22) return lerpRgb(ice, mint, (watts - 12) / 10);
    if (watts <= 30) return lerpRgb(mint, amber, (watts - 22) / 8);
    return lerpRgb(amber, red, Math.min(1, (watts - 30) / 7));
  }

  function sameFrame(a, b) {
    return a && b &&
      a.brightness === b.brightness &&
      a.mode === b.mode &&
      a.speed === b.speed &&
      a.r === b.r && a.g === b.g && a.b === b.b;
  }

  // Các hàm nối tới index.html
  let hooks = {
    sendLedFrame: async (_frame) => {},  // gửi gói 0xB7: [b0, mode, b2, r, g, b]
    powerOff: async () => {},            // gửi gói 0xB4 = 0x00
    syncStatus: async () => {},          // gửi gói 0xB1 đọc lại trạng thái
    onTimerTick: (_remainMs) => {},      // cập nhật chữ đếm ngược trên UI
    getWatts: () => 0                    // trả về công suất W hiện tại (Byte 16 / 4)
  };

  let activeCfg = null;
  let effectStartMs = 0;
  let effectTimerId = null;
  let uiTimerId = null;
  let lastSentFrame = null;
  let isSending = false;
  let pendingFrame = null;

  let timerEndMs = Number(localStorage.getItem(TIMER_STORAGE_KEY) || 0);

  function init(customHooks) {
    hooks = { ...hooks, ...customHooks };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        checkTimer();
        hooks.syncStatus();
      }
    });
    if (timerEndMs > 0) startUiTimerLoop();
  }

  async function enqueueFrame(frame, force = false) {
    if (!force && sameFrame(frame, lastSentFrame)) return;
    pendingFrame = frame;
    if (isSending) return;

    while (pendingFrame) {
      const next = pendingFrame;
      pendingFrame = null;
      isSending = true;
      try {
        await hooks.sendLedFrame(next);
        lastSentFrame = next;
      } catch (err) {
        console.warn("LED send failed:", err);
      } finally {
        isSending = false;
      }
    }
  }

  function computeFrame(nowMs) {
    if (!activeCfg) return null;
    const elapsed = Math.max(0, nowMs - effectStartMs);
    const period = Math.max(1500, activeCfg.cyclePeriodMs || 6000);
    const p = (elapsed % period) / period;
    const brightness = activeCfg.brightness ?? DEFAULT_BRIGHTNESS;
    const speed = activeCfg.speed ?? DEFAULT_SPEED;
    const rgbMode = activeCfg.rgbMode ?? DEFAULT_CUSTOM_RGB_MODE;

    switch (activeCfg.type) {
      case "STATIC":
        return { brightness, mode: rgbMode, speed, r: activeCfg.primary.r, g: activeCfg.primary.g, b: activeCfg.primary.b };
      case "BUILTIN_HARDWARE":
        return { brightness, mode: activeCfg.builtinMode || 0x01, speed, r: 0, g: 0, b: 0 };
      case "RAINBOW":
        return { brightness, mode: rgbMode, speed, ...hsvToRgb(p * 360, 1, 1) };
      case "BREATH": {
        const wave = (Math.sin(p * Math.PI * 2) + 1) / 2;
        const scale = 0.12 + 0.88 * wave;
        return {
          brightness, mode: rgbMode, speed,
          r: clamp255(activeCfg.primary.r * scale),
          g: clamp255(activeCfg.primary.g * scale),
          b: clamp255(activeCfg.primary.b * scale)
        };
      }
      case "DUAL_FADE": {
        const t = (Math.sin(p * Math.PI * 2 - Math.PI / 2) + 1) / 2;
        return { brightness, mode: rgbMode, speed, ...lerpRgb(activeCfg.primary, activeCfg.secondary, t) };
      }
      case "SUNSET":
        return { brightness, mode: rgbMode, speed, ...samplePalette(SUNSET_STOPS, p) };
      case "POWER_REACTIVE":
        return { brightness, mode: rgbMode, speed, ...colorForWatts(hooks.getWatts()) };
      default:
        return null;
    }
  }

  function stopEffect() {
    if (effectTimerId) {
      clearInterval(effectTimerId);
      effectTimerId = null;
    }
    pendingFrame = null;
    activeCfg = null;
  }

  function startEffect(cfg) {
    stopEffect();
    lastSentFrame = null;
    activeCfg = {
      ...cfg,
      primary: cfg.primary || PRESETS[0],
      secondary: cfg.secondary || PRESETS[2],
      intervalMs: Math.max(MIN_INTERVAL_MS, cfg.intervalMs || MIN_INTERVAL_MS)
    };
    effectStartMs = Date.now();

    const first = computeFrame(effectStartMs);
    if (first) enqueueFrame(first, true);

    if (["RAINBOW", "BREATH", "DUAL_FADE", "SUNSET"].includes(activeCfg.type)) {
      effectTimerId = setInterval(() => {
        if (document.visibilityState !== "visible") return;
        const frame = computeFrame(Date.now());
        if (frame) enqueueFrame(frame, false);
      }, activeCfg.intervalMs);
    }
  }

  function applyPreset(presetId, brightness = DEFAULT_BRIGHTNESS, speed = DEFAULT_SPEED) {
    const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
    startEffect({ type: "STATIC", primary: preset, brightness, speed });
  }

  function applyBuiltinMode(modeByte, brightness = DEFAULT_BRIGHTNESS, speed = DEFAULT_SPEED) {
    startEffect({ type: "BUILTIN_HARDWARE", builtinMode: modeByte, brightness, speed });
  }

  // Gọi mỗi khi nhận được gói 0xB1 mới để hiệu ứng POWER_REACTIVE tự đổi màu
  function onWattsUpdated() {
    if (activeCfg?.type === "POWER_REACTIVE") {
      const frame = computeFrame(Date.now());
      if (frame) enqueueFrame(frame, false);
    }
  }

  // Hẹn giờ không bị trôi khi thoát app
  function startUiTimerLoop() {
    if (uiTimerId) clearInterval(uiTimerId);
    uiTimerId = setInterval(checkTimer, 1000);
  }

  function setTimerMinutes(minutes) {
    if (!minutes || minutes <= 0) {
      cancelTimer();
      return;
    }
    timerEndMs = Date.now() + minutes * 60_000;
    localStorage.setItem(TIMER_STORAGE_KEY, String(timerEndMs));
    startUiTimerLoop();
    checkTimer();
  }

  function cancelTimer() {
    timerEndMs = 0;
    localStorage.removeItem(TIMER_STORAGE_KEY);
    if (uiTimerId) {
      clearInterval(uiTimerId);
      uiTimerId = null;
    }
    hooks.onTimerTick(0);
  }

  async function checkTimer() {
    if (!timerEndMs) return;
    const remain = timerEndMs - Date.now();
    if (remain <= 0) {
      cancelTimer();
      stopEffect();
      try { await hooks.powerOff(); } catch (e) { console.warn(e); }
    } else {
      hooks.onTimerTick(remain);
    }
  }

  return {
    PRESETS,
    init,
    applyPreset,
    applyBuiltinMode,
    startEffect,
    stopEffect,
    onWattsUpdated,
    setTimerMinutes,
    cancelTimer,
    checkTimer
  };
})();
