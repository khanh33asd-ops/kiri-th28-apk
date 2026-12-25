/* =====================================================================
   KIRI TH28 PRO MAX — led.js (v2.1.0)
   HSV Color Wheel, Mode Wheel Picker, 10 T28 Shows, AI Reactive LED
   ===================================================================== */

(function () {
  'use strict';

  const P = window.KiriProtocol;
  const SWATCH_PRESETS = [
    '#18D964', '#00E5FF', '#2563EB', '#8B5CF6',
    '#EC4899', '#EF4444', '#F97316', '#FACC15', '#FFFFFF'
  ];

  let wheelDrawn = false;
  let pickedWheelModeId = 6;
  let lastIdOn = 6;
  let jsShowTimer = null;
  let jsShowCompiled = null;
  let lastReactiveAt = 0;
  let probeModeId = 0x08;
  let probeTimer = null;

  function app() {
    return window.KiriApp;
  }

  function $(id) {
    return document.getElementById(id);
  }

  // ================= CORE LED COMMAND =================

  function sendLedCommand(opts) {
    const A = app();
    if (!A) return;
    const { cfg, state } = A;
    const o = opts || {};

    const nextId = o.id !== undefined ? P.clamp(Math.round(o.id), 0, 255) : state.led.id;
    const nextB0 = o.b0 !== undefined ? P.clamp(Math.round(o.b0), 0, 100) : state.led.b0;
    const nextB2 = o.b2 !== undefined ? P.clamp(Math.round(o.b2), 0, 100) : state.led.b2;
    const nextRgb = Array.isArray(o.rgb) && o.rgb.length >= 3 ? [...o.rgb] : [...state.led.rgb];

    state.led.id = nextId;
    state.led.b0 = nextB0;
    state.led.b2 = nextB2;
    state.led.rgb = nextRgb;
    if (nextId > 0) lastIdOn = nextId;
    if (nextB0 > 0) state.led.lastB0On = nextB0;
    if (!o.fromReactive) state.led.lastInteract = Date.now();

    const pl = P.buildLedPayload(nextB0, nextId, nextB2, nextRgb, cfg.ord);
    if (state.bleState === 'connected' || state.demo) {
      window.KiriBle?.sendPacket?.(0xB7, pl, {
        tag: 'led',
        coalesce: !o.priority,
        priority: Boolean(o.priority)
      });
    } else if (!o.silent) {
      A.showToast(A.tr('Chưa kết nối sò lạnh', 'Cooler not connected'));
    }

    renderLedUi();
    A.renderDashboard();
  }

  function onB9Decoded(d) {
    const A = app();
    if (!A || !d || !d.ok) return;
    const { state } = A;
    if (Date.now() - state.led.lastInteract < 1800) return;

    state.led.b0 = d.b0;
    state.led.id = d.ledId;
    state.led.b2 = d.b2;
    if (d.ledId > 0) lastIdOn = d.ledId;
    if (d.b0 > 0) state.led.lastB0On = d.b0;
    if (Array.isArray(d.rgb) && d.rgb.length >= 3) {
      state.led.rgb = [...d.rgb];
    }
    renderLedUi();
    A.renderDashboard();
  }

  // ================= MASTER TOGGLE =================

  async function toggleLedMaster() {
    const A = app();
    if (!A || !A.requireConnected()) return;
    const { state } = A;
    const isOn = (state.led.id !== 0 && state.led.b0 > 0) || state.led.showRunning;

    if (isOn) {
      await stopShow(false);
      if (state.led.b0 > 0) state.led.lastB0On = state.led.b0;
      if (state.led.id > 0) lastIdOn = state.led.id;
      sendLedCommand({ id: 0, b0: 0, priority: true });
      A.showToast(A.tr('Đã tắt đèn LED', 'LED turned OFF'));
    } else {
      const restoreB0 = state.led.lastB0On > 0 ? state.led.lastB0On : 90;
      const restoreId = lastIdOn > 0 ? lastIdOn : 6;
      sendLedCommand({ id: restoreId, b0: restoreB0, priority: true });
      A.showToast(A.tr('Đã bật đèn LED', 'LED turned ON'));
    }
  }

  // ================= COLOR WHEEL =================

  function drawColorWheel() {
    const canvas = $('colorWheelCanvas');
    if (!canvas) return;
    if (!wheelDrawn) {
      const size = canvas.width;
      const r = size / 2;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(size, size);
      const data = img.data;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x - r;
          const dy = y - r;
          const dist = Math.hypot(dx, dy);
          if (dist <= r) {
            const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
            const sat = P.clamp(dist / r, 0, 1);
            const [rr, gg, bb] = P.hsvToRgb(hue, sat, 1);
            const idx = (y * size + x) * 4;
            data[idx] = rr;
            data[idx + 1] = gg;
            data[idx + 2] = bb;
            data[idx + 3] = dist > r - 1.5 ? Math.round(Math.max(0, (r - dist) / 1.5) * 255) : 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      wheelDrawn = true;
    }
    syncWheelCursorFromRgb();
  }

  function syncWheelCursorFromRgb() {
    const A = app();
    const wrap = $('wheelWrap');
    const cursor = $('wheelCursor');
    if (!A || !wrap || !cursor) return;
    const [r, g, b] = A.state.led.rgb;
    const [h, s] = P.rgbToHsv(r, g, b);
    const rad = (h * Math.PI) / 180;
    const half = (wrap.clientWidth || 236) / 2;
    const dist = P.clamp(s, 0, 1) * (half - 4);
    cursor.style.left = `${half + Math.cos(rad) * dist}px`;
    cursor.style.top = `${half + Math.sin(rad) * dist}px`;
    cursor.style.background = P.rgbToHex([r, g, b]);
  }

  let wheelSendTimer = null;
  function pickWheelColorAt(clientX, clientY, commitNow) {
    const A = app();
    const wrap = $('wheelWrap');
    if (!A || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const half = rect.width / 2;
    const dx = clientX - rect.left - half;
    const dy = clientY - rect.top - half;
    const dist = Math.min(half, Math.hypot(dx, dy));
    const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const sat = P.clamp(dist / half, 0, 1);
    const rgb = P.hsvToRgb(hue, sat, 1);

    A.state.led.rgb = rgb;
    if (A.state.led.showRunning) stopShow(false);

    // Nếu mode hiện tại không dùng RGB (hoặc đang tắt), tự chuyển sang Đơn sắc tĩnh (3)
    const curMode = P.LED_MODES.find(m => m.id === A.state.led.id);
    const targetId = curMode && curMode.hasRgb ? A.state.led.id : 3;
    const targetB0 = A.state.led.b0 > 0 ? A.state.led.b0 : (A.state.led.lastB0On || 90);

    syncWheelCursorFromRgb();
    renderHexDisplay();

    clearTimeout(wheelSendTimer);
    if (commitNow) {
      sendLedCommand({ id: targetId, b0: targetB0, rgb });
    } else {
      wheelSendTimer = setTimeout(() => {
        sendLedCommand({ id: targetId, b0: targetB0, rgb, silent: true });
      }, 65);
    }
  }

  function renderSwatches() {
    const A = app();
    const row = $('colorSwatches');
    if (!A || !row) return;
    row.innerHTML = '';
    SWATCH_PRESETS.forEach((hex) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.background = hex;
      btn.setAttribute('aria-label', hex);
      btn.addEventListener('click', () => {
        if (!A.requireConnected()) return;
        const rgb = P.hexToRgb(hex);
        if (A.state.led.showRunning) stopShow(false);
        const curMode = P.LED_MODES.find(m => m.id === A.state.led.id);
        const targetId = curMode && curMode.hasRgb ? A.state.led.id : 3;
        const targetB0 = A.state.led.b0 > 0 ? A.state.led.b0 : (A.state.led.lastB0On || 90);
        sendLedCommand({ id: targetId, b0: targetB0, rgb });
      });
      row.appendChild(btn);
    });
  }

  function renderHexDisplay() {
    const A = app();
    if (!A) return;
    const hex = P.rgbToHex(A.state.led.rgb);
    if ($('hexColorVal')) $('hexColorVal').textContent = hex;
    if ($('hexSwatch')) $('hexSwatch').style.background = hex;
  }

  // ================= MODE WHEEL PICKER =================

  function renderLedWheelPicker() {
    const A = app();
    const list = $('ledWheelList');
    if (!A || !list) return;
    list.innerHTML = '';

    P.LED_MODES.forEach((m, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wheel-opt';
      btn.dataset.modeId = String(m.id);
      btn.textContent = A.cfg.lang === 'en' ? m.en : m.vi;
      btn.addEventListener('click', () => {
        pickedWheelModeId = m.id;
        list.scrollTo({ top: idx * 44, behavior: 'smooth' });
        highlightWheelSelection(m.id);
      });
      list.appendChild(btn);
    });

    const curIdx = Math.max(0, P.LED_MODES.findIndex(m => m.id === A.state.led.id));
    pickedWheelModeId = P.LED_MODES[curIdx]?.id ?? 6;
    requestAnimationFrame(() => {
      list.scrollTop = curIdx * 44;
      highlightWheelSelection(pickedWheelModeId);
    });
  }

  function highlightWheelSelection(modeId) {
    const list = $('ledWheelList');
    if (!list) return;
    list.querySelectorAll('.wheel-opt').forEach((el) => {
      el.classList.toggle('selected', Number(el.dataset.modeId) === modeId);
    });
  }

  // ================= 10 SHOW T28 =================

  function renderShowList() {
    const A = app();
    const box = $('showList');
    if (!A || !box) return;
    box.innerHTML = '';

    P.HYBRID_SHOWS.forEach((sh) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'show-item' + (A.state.led.showRunning && A.state.led.activeShowId === sh.id ? ' active' : '');
      const title = A.cfg.lang === 'en' ? sh.en : sh.vi;
      const desc = A.cfg.lang === 'en' ? sh.descEn : sh.descVi;
      btn.innerHTML = `
        <div class="row-left">
          <span class="row-label">${title}</span>
          <span class="row-note">${desc}</span>
        </div>
        <span class="show-dot" style="background:${sh.accent}"></span>
      `;
      btn.addEventListener('click', () => startShow(sh.id));
      box.appendChild(btn);
    });
  }

  function stopJsShowLoop() {
    clearTimeout(jsShowTimer);
    jsShowTimer = null;
    jsShowCompiled = null;
  }

  async function startShow(showId) {
    const A = app();
    if (!A || !A.requireConnected()) return;
    const { cfg, state } = A;
    const show = P.HYBRID_SHOWS.find(s => s.id === showId);
    if (!show) return;

    await stopShow(false);

    const masterB0 = state.led.b0 > 0 ? state.led.b0 : (state.led.lastB0On || 90);
    state.led.b0 = masterB0;
    state.led.lastB0On = masterB0;
    state.led.activeShowId = show.id;
    state.led.showRunning = true;
    state.led.showStepIdx = 0;

    const compiled = P.compileNativeShowPayload(show, {
      ord: cfg.ord,
      devId: state.activeDevId,
      masterB0,
      speed: cfg.showSpeed,
      noStrobe: cfg.noStrobe,
      loop: true,
      stepIdx: 0
    });

    const native = window.KiriBle?.getNative?.();
    let startedNative = false;
    if (native && !state.demo) {
      try {
        if (typeof native.startNativeLedShow === 'function') {
          await native.startNativeLedShow({ payloadJson: JSON.stringify(compiled) });
          startedNative = true;
        } else if (typeof native.startLedShow === 'function') {
          await native.startLedShow({ payloadJson: JSON.stringify(compiled) });
          startedNative = true;
        }
      } catch (err) {
        A.addLog('Native show err: ' + (err?.message || err));
      }
    }

    if (!startedNative) {
      jsShowCompiled = compiled;
      runJsShowStep(0);
    }

    renderShowList();
    renderLedUi();
    A.renderDashboard();
    A.showToast(A.tr(`Đang chạy: ${show.vi}`, `Playing: ${show.en}`));
    A.closeSheet('presetModal');
  }

  function runJsShowStep(idx) {
    const A = app();
    if (!A || !A.state.led.showRunning || !jsShowCompiled || !jsShowCompiled.steps.length) return;
    const step = jsShowCompiled.steps[idx % jsShowCompiled.steps.length];
    A.state.led.showStepIdx = idx % jsShowCompiled.steps.length;
    if (step.hex) {
      window.KiriBle?.sendCustomHex?.(step.hex, { silent: true });
    }
    jsShowTimer = setTimeout(() => {
      runJsShowStep((idx + 1) % jsShowCompiled.steps.length);
    }, Math.max(120, step.ms || 800));
  }

  async function stopShow(sendHandoff) {
    const A = app();
    if (!A) return;
    const { state } = A;
    const wasRunning = state.led.showRunning;
    const prevShow = P.HYBRID_SHOWS.find(s => s.id === state.led.activeShowId);

    stopJsShowLoop();
    state.led.showRunning = false;
    state.led.activeShowId = '';

    const native = window.KiriBle?.getNative?.();
    if (native && !state.demo) {
      try {
        if (typeof native.stopNativeLedShow === 'function') {
          await native.stopNativeLedShow({ sendHandoff: Boolean(sendHandoff) });
        } else if (typeof native.stopLedShow === 'function') {
          await native.stopLedShow({ sendHandoff: Boolean(sendHandoff) });
        }
      } catch (_) {}
    }

    if (wasRunning && sendHandoff && prevShow?.handoff && (state.bleState === 'connected' || state.demo)) {
      const h = prevShow.handoff;
      sendLedCommand({ id: h.led, b0: h.b0, b2: h.b2, rgb: h.rgb, silent: true });
    }

    renderShowList();
    renderLedUi();
    A.renderDashboard();
  }

  // ================= AI POWER/TEMP REACTIVE LED =================

  function onTelemetryUpdate(d) {
    const A = app();
    if (!A || !d || !d.ok) return;
    const { cfg, state } = A;
    if (!cfg.powerReactiveOn || !state.pwr || state.mode !== 0x14) return;
    if (state.led.showRunning || state.afkActive || state.led.id === 0 || state.led.b0 <= 0) return;

    const now = Date.now();
    if (now - state.led.lastInteract < 4500 || now - lastReactiveAt < 2500) return;
    lastReactiveAt = now;

    // Ánh xạ nhiệt độ -> màu: lạnh sâu xanh băng -> mát xanh lá -> nóng cam/đỏ
    let rgb = [24, 217, 100];
    if (d.temp <= 5) rgb = [0, 215, 255];
    else if (d.temp <= 15) rgb = [24, 217, 100];
    else if (d.temp <= 25) rgb = [250, 204, 21];
    else rgb = [255, 65, 45];

    const speed = P.clamp(Math.round(35 + d.pwrW * 1.8), 30, 95);
    sendLedCommand({ id: 5, b0: state.led.b0, b2: speed, rgb, silent: true, fromReactive: true });
  }

  // ================= RENDER LED SUBPAGE =================

  function renderLedUi() {
    const A = app();
    if (!A) return;
    const { cfg, state } = A;
    const isOn = (state.led.id !== 0 && state.led.b0 > 0) || state.led.showRunning;

    $('ledMasterToggle')?.classList.toggle('on', isOn);

    const modeObj = P.LED_MODES.find(m => m.id === state.led.id);
    if ($('ledModeName')) {
      $('ledModeName').textContent = modeObj
        ? (cfg.lang === 'en' ? modeObj.en : modeObj.vi)
        : `Mode 0x${state.led.id.toString(16).toUpperCase()}`;
    }

    const showObj = state.led.showRunning
      ? P.HYBRID_SHOWS.find(s => s.id === state.led.activeShowId)
      : null;
    if ($('ledShowName')) {
      $('ledShowName').textContent = showObj
        ? (cfg.lang === 'en' ? showObj.en : showObj.vi)
        : A.trKey('showNone');
    }

    if ($('b2Slider')) $('b2Slider').value = String(state.led.b2);
    if ($('b2Val')) $('b2Val').textContent = `${state.led.b2}%`;
    if ($('b0Slider')) $('b0Slider').value = String(state.led.b0);
    if ($('b0Val')) $('b0Val').textContent = `${state.led.b0}%`;

    renderHexDisplay();
    syncWheelCursorFromRgb();
  }

  // ================= INIT & EVENT BINDING =================

  function initLedUi() {
    const A = app();
    if (!A) return;

    renderSwatches();
    renderShowList();
    drawColorWheel();
    renderLedUi();

    // Master Toggle
    $('ledMasterToggle')?.addEventListener('click', toggleLedMaster);

    // LED Mode Wheel Sheet
    $('rowLedMode')?.addEventListener('click', () => {
      renderLedWheelPicker();
      A.openSheet('ledModeSheet');
    });
    $('btnCloseLedModeSheet')?.addEventListener('click', () => A.closeSheet('ledModeSheet'));
    $('ledModeSheet')?.addEventListener('click', (e) => {
      if (e.target.id === 'ledModeSheet') A.closeSheet('ledModeSheet');
    });

    const wheelList = $('ledWheelList');
    let wheelScrollDebounce = null;
    wheelList?.addEventListener('scroll', () => {
      clearTimeout(wheelScrollDebounce);
      wheelScrollDebounce = setTimeout(() => {
        const idx = P.clamp(Math.round(wheelList.scrollTop / 44), 0, P.LED_MODES.length - 1);
        pickedWheelModeId = P.LED_MODES[idx]?.id ?? 6;
        highlightWheelSelection(pickedWheelModeId);
      }, 60);
    });

    $('btnConfirmLedWheel')?.addEventListener('click', async () => {
      if (!A.requireConnected()) return;
      await stopShow(false);
      if (pickedWheelModeId === 0) {
        if (A.state.led.b0 > 0) A.state.led.lastB0On = A.state.led.b0;
        sendLedCommand({ id: 0, b0: 0, priority: true });
      } else {
        const nextB0 = A.state.led.b0 > 0 ? A.state.led.b0 : (A.state.led.lastB0On || 90);
        sendLedCommand({ id: pickedWheelModeId, b0: nextB0, priority: true });
      }
      A.closeSheet('ledModeSheet');
    });

    // 10 Show T28 Sheet
    $('rowLedShow')?.addEventListener('click', () => {
      renderShowList();
      A.openSheet('presetModal');
    });
    $('btnClosePresetModal')?.addEventListener('click', () => A.closeSheet('presetModal'));
    $('presetModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'presetModal') A.closeSheet('presetModal');
    });
    $('btnStopShow')?.addEventListener('click', async () => {
      await stopShow(true);
      A.showToast(A.tr('Đã dừng Show đèn', 'LED Show stopped'));
      A.closeSheet('presetModal');
    });

    $('setPowerReactive')?.addEventListener('click', () => {
      A.onSettingChange('powerReactiveOn', !A.cfg.powerReactiveOn);
      A.syncSettingsInputsFromCfg();
    });
    $('setNoStrobe')?.addEventListener('click', () => {
      A.onSettingChange('noStrobe', !A.cfg.noStrobe);
      A.syncSettingsInputsFromCfg();
      if (A.state.led.showRunning && A.state.led.activeShowId) {
        startShow(A.state.led.activeShowId);
      }
    });
    let showSpeedTimer = null;
    $('showSpeedSlider')?.addEventListener('input', (e) => {
      const sp = Number(e.target.value) / 100;
      if ($('showSpeedVal')) $('showSpeedVal').textContent = `${sp.toFixed(1)}x`;
      clearTimeout(showSpeedTimer);
      showSpeedTimer = setTimeout(() => {
        A.onSettingChange('showSpeed', sp);
        if (A.state.led.showRunning && A.state.led.activeShowId) {
          startShow(A.state.led.activeShowId);
        }
      }, 140);
    });

    // B2 Speed & B0 Brightness Sliders
    let b2Debounce = null;
    $('b2Slider')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if ($('b2Val')) $('b2Val').textContent = `${v}%`;
      A.state.led.b2 = v;
      clearTimeout(b2Debounce);
      b2Debounce = setTimeout(() => {
        if (!A.requireConnected()) return;
        sendLedCommand({ b2: v, silent: true });
      }, 65);
    });

    let b0Debounce = null;
    $('b0Slider')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if ($('b0Val')) $('b0Val').textContent = `${v}%`;
      A.state.led.b0 = v;
      clearTimeout(b0Debounce);
      b0Debounce = setTimeout(() => {
        if (!A.requireConnected()) return;
        const targetId = v === 0 ? 0 : (A.state.led.id === 0 ? (lastIdOn || 6) : A.state.led.id);
        sendLedCommand({ id: targetId, b0: v, silent: true });
      }, 65);
    });

    // Color Wheel Pointer (chạm ngoài hình tròn -> nhường cho vuốt cuộn trang)
    const wrap = $('wheelWrap');
    let wheelDragging = false;
    wrap?.addEventListener('pointerdown', (e) => {
      const rect = wrap.getBoundingClientRect();
      const r = rect.width / 2;
      const dist = Math.hypot(e.clientX - rect.left - r, e.clientY - rect.top - r);
      if (dist > r) return;

      wheelDragging = true;
      wrap.setPointerCapture?.(e.pointerId);
      pickWheelColorAt(e.clientX, e.clientY, false);
    });
    wrap?.addEventListener('pointermove', (e) => {
      if (!wheelDragging) return;
      pickWheelColorAt(e.clientX, e.clientY, false);
    });
    const endWheelDrag = (e) => {
      if (!wheelDragging) return;
      wheelDragging = false;
      pickWheelColorAt(e.clientX, e.clientY, true);
    };
    wrap?.addEventListener('pointerup', endWheelDrag);
    wrap?.addEventListener('pointercancel', endWheelDrag);

    // Dev Mode: Hidden LED Mode Probe (0x08 - 0x1F)
    const sendProbe = (id) => {
      probeModeId = P.clamp(id, 0x08, 0x1F);
      const hexLabel = `0x${probeModeId.toString(16).toUpperCase().padStart(2, '0')}`;
      if ($('btnProbeAuto')) {
        $('btnProbeAuto').textContent = probeTimer ? `Dừng (${hexLabel})` : `Tự dò (${hexLabel})`;
      }
      if (!A.requireConnected()) return;
      sendLedCommand({ id: probeModeId, b0: A.state.led.lastB0On || 90, silent: true });
      A.showToast(`Probe LED ${hexLabel}`, 1200);
    };

    $('btnProbePrev')?.addEventListener('click', () => sendProbe(probeModeId - 1));
    $('btnProbeNext')?.addEventListener('click', () => sendProbe(probeModeId + 1));
    $('btnProbeAuto')?.addEventListener('click', () => {
      if (probeTimer) {
        clearInterval(probeTimer);
        probeTimer = null;
        const hexLabel = `0x${probeModeId.toString(16).toUpperCase().padStart(2, '0')}`;
        if ($('btnProbeAuto')) $('btnProbeAuto').textContent = `Tự dò (${hexLabel})`;
        return;
      }
      sendProbe(probeModeId);
      probeTimer = setInterval(() => {
        const next = probeModeId >= 0x1F ? 0x08 : probeModeId + 1;
        sendProbe(next);
      }, 2200);
    });
  }

  window.KiriLed = {
    initLedUi,
    renderLedUi,
    drawColorWheel,
    sendLedCommand,
    onB9Decoded,
    onTelemetryUpdate,
    startShow,
    stopShow
  };
})();
