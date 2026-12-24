/* =====================================================================
   KIRI TH28 PRO MAX — led.js (v2.1.0)
   LED Subpage, Piva Wheel Picker, HSV Wheel, 10 Shows (Native), AI LED & Probe
   ===================================================================== */

(function () {
  'use strict';

  const P = window.KiriProtocol;
  const App = window.KiriApp;
  const { cfg, state, $, tr, trKey, showToast, addLog } = App;

  const SWATCH_PRESETS = [
    '#18D964', '#00E5FF', '#2979FF', '#9D4EDD',
    '#FF2E93', '#FF3B30', '#FF8A00', '#FFD60A', '#FFFFFF'
  ];

  let wheelSelectedId = state.led.id;
  let jsShowTimer = null;
  let jsShowSpec = null;
  let jsShowIdx = 0;
  let ledTxThrottle = null;
  let lastAiReactiveAt = 0;

  // Hidden LED Mode Probe (0x08..0x1F inside Dev Mode)
  let probeVal = 0x08;
  let probeAutoTimer = null;

  // ================= HARDWARE LED SEND & B9 SYNC =================

  async function tryNativeShowStop(handoff) {
    const native = window.KiriBle?.getNative?.();
    if (native && typeof native.stopLedShow === 'function') {
      try {
        await native.stopLedShow({ handoff: Boolean(handoff) });
      } catch (err) {
        addLog('stopLedShow err: ' + (err?.message || err));
      }
    }
  }

  function clearJsShowTimer() {
    if (jsShowTimer) {
      clearTimeout(jsShowTimer);
      jsShowTimer = null;
    }
    jsShowSpec = null;
    jsShowIdx = 0;
  }

  async function stopShow(handoff) {
    clearJsShowTimer();
    const wasRunning = state.led.showRunning;
    state.led.showRunning = false;
    state.led.activeShowId = '';
    await tryNativeShowStop(handoff);
    if (wasRunning) {
      renderLedUi();
      App.renderDashboard();
    }
  }

  async function sendLedCommand(opts) {
    const o = opts || {};
    const id = o.id !== undefined ? o.id : state.led.id;
    const b0 = o.b0 !== undefined ? P.clamp(Math.round(o.b0), 0, 100) : state.led.b0;
    const b2 = o.b2 !== undefined ? P.clamp(Math.round(o.b2), 0, 100) : state.led.b2;
    const rgb = Array.isArray(o.rgb) ? o.rgb : state.led.rgb;

    if (!o.keepShow && state.led.showRunning) {
      await stopShow(false);
    }

    state.led.id = id;
    state.led.b0 = b0;
    if (b0 > 0) state.led.lastB0On = b0;
    state.led.b2 = b2;
    state.led.rgb = [rgb[0], rgb[1], rgb[2]];
    state.led.lastInteract = Date.now();

    const pl = P.buildLedPayload(b0, id, b2, state.led.rgb, cfg.ord);
    window.KiriBle?.sendPacket?.(0xB7, pl, { tag: 'led_ctrl', coalesce: true });

    renderLedUi();
    App.renderDashboard();
  }

  function scheduleLedSendThrottled() {
    if (ledTxThrottle) return;
    ledTxThrottle = setTimeout(() => {
      ledTxThrottle = null;
      sendLedCommand({ silent: true });
    }, 70);
  }

  function handleB9(pkt) {
    const d = P.decodeB9Packet(pkt, { ord: cfg.ord });
    if (!d.ok) return;

    // Giảm thời gian khóa lastInteract xuống 700ms để không lag phản hồi thật
    if (Date.now() - state.led.lastInteract < 700) return;
    if (state.led.showRunning) return;

    state.led.b0 = d.b0;
    if (d.b0 > 0) state.led.lastB0On = d.b0;
    state.led.id = d.ledId; // Không kẹp 0..7 để hỗ trợ mode ẩn >= 0x08
    state.led.b2 = d.b2;
    if (d.rgb) state.led.rgb = d.rgb;

    renderLedUi();
    App.renderDashboard();
  }

  // ================= 10 SHOWS T28 (PRE-COMPILED NATIVE PAYLOAD) =================

  async function startShow(showId) {
    if (!App.requireConnected()) return;
    const show = P.HYBRID_SHOWS.find(s => s.id === showId);
    if (!show) return;

    await stopShow(false);
    if (state.led.b0 <= 0) state.led.b0 = state.led.lastB0On || 90;

    const payload = P.compileNativeShowPayload(show, {
      ord: cfg.ord,
      devId: state.activeDevId || cfg.devId,
      masterB0: state.led.b0,
      speed: cfg.showSpeed,
      noStrobe: cfg.noStrobe,
      loop: true,
      stepIdx: 0
    });

    if (!payload.steps.length) return;

    const native = window.KiriBle?.getNative?.();
    if (native && typeof native.startLedShow === 'function' && !state.demo) {
      try {
        const res = await native.startLedShow({ payload: JSON.stringify(payload) });
        if (res?.started) {
          state.led.showRunning = true;
          state.led.activeShowId = show.id;
          state.led.showStepIdx = 0;
          renderLedUi();
          App.renderDashboard();
          showToast(tr(`Đang chạy Show: ${show.vi}`, `Running Show: ${show.en}`));
          return;
        }
      } catch (err) {
        addLog('startLedShow err: ' + (err?.message || err));
      }
    }

    // Fallback JS loop (dùng cho chế độ Demo hoặc xem trước trên trình duyệt)
    jsShowSpec = { show, steps: show.steps };
    jsShowIdx = 0;
    state.led.showRunning = true;
    state.led.activeShowId = show.id;
    runJsShowStep();
    renderLedUi();
    App.renderDashboard();
    showToast(tr(`Đang chạy Show: ${show.vi}`, `Running Show: ${show.en}`));
  }

  function runJsShowStep() {
    if (!state.led.showRunning || !jsShowSpec) return;
    const step = jsShowSpec.steps[jsShowIdx % jsShowSpec.steps.length];
    jsShowIdx = (jsShowIdx + 1) % jsShowSpec.steps.length;
    if (step.rgb) state.led.rgb = [...step.rgb];
    state.led.id = step.led ?? 3;
    App.renderDashboard();
    renderLedUi();
    const delay = Math.max(200, Math.round((step.ms || 1500) / cfg.showSpeed));
    jsShowTimer = setTimeout(runJsShowStep, delay);
  }

  function onNativeShowState(ev) {
    if (!ev) return;
    state.led.showRunning = Boolean(ev.running);
    if (ev.id) state.led.activeShowId = ev.running ? ev.id : '';
    else if (!ev.running) state.led.activeShowId = '';
    state.led.showStepIdx = Number(ev.stepIdx || 0);
    renderLedUi();
    App.renderDashboard();
  }

  function onBleDisconnected() {
    clearJsShowTimer();
    stopProbeAuto();
    state.led.showRunning = false;
    state.led.activeShowId = '';
    renderLedUi();
  }

  // ================= AI POWER / TEMP REACTIVE LED =================
  // Chỉ chạy khi đang ở chế độ AI (0x14), bật reactive, không AFK và không chạy Show

  function onTelemetryUpdate(d) {
    if (!d || !d.pwr) return;
    if (state.mode !== 0x14 || !cfg.powerReactiveOn || state.afkActive || state.led.showRunning) return;
    const now = Date.now();
    if (now - lastAiReactiveAt < 2500 || now - state.led.lastInteract < 2500) return;
    lastAiReactiveAt = now;

    let targetRgb;
    if (d.temp >= 34 || d.pwrW >= 30) targetRgb = [255, 55, 45];      // Nóng / tải cao -> Đỏ cam
    else if (d.temp <= 10) targetRgb = [0, 225, 255];                 // Lạnh sâu -> Xanh băng
    else if (d.pwrW >= 20) targetRgb = [24, 217, 100];                // Hiệu năng tốt -> Xanh lá neon
    else targetRgb = [80, 235, 175];                                  // Êm dịu -> Ngọc bích

    const b0 = state.led.b0 > 0 ? state.led.b0 : (state.led.lastB0On || 85);
    const pl = P.buildLedPayload(b0, 6, 65, targetRgb, cfg.ord);
    state.led.id = 6;
    state.led.rgb = targetRgb;
    window.KiriBle?.sendPacket?.(0xB7, pl, { tag: 'ai_led', coalesce: true });
    App.renderDashboard();
  }

  // ================= HSV COLOR WHEEL =================

  function drawColorWheel() {
    const canvas = $('colorWheelCanvas');
    if (!canvas) return;
    const size = 236;
    const ctx = canvas.getContext('2d');
    const r = size / 2;
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - r;
        const dy = y - r;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * size + x) * 4;
        if (dist <= r) {
          let angle = Math.atan2(dy, dx) * (180 / Math.PI);
          if (angle < 0) angle += 360;
          const sat = Math.min(1, dist / r);
          const [cr, cg, cb] = P.hsvToRgb(angle, sat, 1);
          data[idx] = cr;
          data[idx + 1] = cg;
          data[idx + 2] = cb;
          data[idx + 3] = dist > r - 1.5 ? Math.round(Math.max(0, (r - dist) / 1.5) * 255) : 255;
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    updateWheelCursorFromRgb(state.led.rgb);
  }

  function updateWheelCursorFromRgb(rgb) {
    const cursor = $('wheelCursor');
    if (!cursor) return;
    const [h, s] = P.rgbToHsv(rgb[0], rgb[1], rgb[2]);
    const r = 118;
    const rad = (h * Math.PI) / 180;
    const dist = s * (r - 6);
    cursor.style.left = `${r + Math.cos(rad) * dist}px`;
    cursor.style.top = `${r + Math.sin(rad) * dist}px`;
    cursor.style.background = P.rgbToHex(rgb);
  }

  function pickWheelColorAt(clientX, clientY, commitNow) {
    const wrap = $('wheelWrap');
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const r = rect.width / 2;
    const dx = clientX - rect.left - r;
    const dy = clientY - rect.top - r;
    const dist = Math.min(r, Math.sqrt(dx * dx + dy * dy));
    let angle = Math.atan2(dy, dx) * (180 / Math.PI);
    if (angle < 0) angle += 360;
    const sat = P.clamp(dist / r, 0, 1);
    const rgb = P.hsvToRgb(angle, sat, 1);

    // Nếu đang ở mode không nhận RGB (như 0, 1, 2, 4, 7) thì tự chuyển sang Đơn sắc tĩnh (3)
    if (![3, 5, 6].includes(state.led.id)) {
      state.led.id = 3;
    }
    if (state.led.b0 <= 0) state.led.b0 = state.led.lastB0On || 90;
    state.led.rgb = rgb;

    updateWheelCursorFromRgb(rgb);
    renderLedUi();
    App.renderDashboard();

    if (commitNow) sendLedCommand({ rgb, id: state.led.id, b0: state.led.b0 });
    else scheduleLedSendThrottled();
  }

  // ================= PIVA VERTICAL WHEEL PICKER =================

  function openLedModeSheet() {
    const list = $('ledWheelList');
    if (!list) return;
    list.innerHTML = '';
    wheelSelectedId = state.led.id <= 7 ? state.led.id : 3;

    P.LED_MODES.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wheel-opt' + (m.id === wheelSelectedId ? ' selected' : '');
      btn.dataset.modeId = String(m.id);
      btn.textContent = cfg.lang === 'en' ? m.en : m.vi;
      btn.addEventListener('click', () => {
        wheelSelectedId = m.id;
        list.scrollTo({ top: m.id * 44, behavior: 'smooth' });
        updateWheelSelectionHighlight();
      });
      list.appendChild(btn);
    });

    App.openSheet('ledModeSheet');
    requestAnimationFrame(() => {
      list.scrollTop = wheelSelectedId * 44;
      updateWheelSelectionHighlight();
    });
  }

  function updateWheelSelectionHighlight() {
    const list = $('ledWheelList');
    if (!list) return;
    list.querySelectorAll('.wheel-opt').forEach((el) => {
      el.classList.toggle('selected', Number(el.dataset.modeId) === wheelSelectedId);
    });
  }

  function renderShowList() {
    const box = $('showList');
    if (!box) return;
    box.innerHTML = '';
    P.HYBRID_SHOWS.forEach((sh) => {
      const active = state.led.showRunning && state.led.activeShowId === sh.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'show-item' + (active ? ' active' : '');
      btn.innerHTML = `
        <div class="row-left">
          <span class="row-label">${cfg.lang === 'en' ? sh.en : sh.vi}</span>
          <span class="row-note">${cfg.lang === 'en' ? sh.descEn : sh.descVi}</span>
        </div>
        <span class="show-dot" style="background:${sh.accent}"></span>
      `;
      btn.addEventListener('click', () => {
        startShow(sh.id);
        App.closeSheet('presetModal');
      });
      box.appendChild(btn);
    });
  }

  // ================= HIDDEN MODE PROBE (0x08..0x1F) =================

  function updateProbeButtonLabel() {
    const btn = $('btnProbeAuto');
    if (!btn) return;
    const hex = '0x' + probeVal.toString(16).toUpperCase().padStart(2, '0');
    btn.textContent = probeAutoTimer ? tr(`Dừng (${hex})`, `Stop (${hex})`) : tr(`Tự dò (${hex})`, `Auto (${hex})`);
  }

  function probeSendCurrent() {
    if (!App.requireConnected()) return;
    const b0 = state.led.b0 > 0 ? state.led.b0 : (state.led.lastB0On || 90);
    sendLedCommand({ id: probeVal, b0, b2: state.led.b2, rgb: state.led.rgb });
    updateProbeButtonLabel();
    addLog(`Probe LED mode 0x${probeVal.toString(16).toUpperCase().padStart(2, '0')}`);
  }

  function probeStep(delta) {
    probeVal = 0x08 + (((probeVal - 0x08 + delta) % 24) + 24) % 24;
    probeSendCurrent();
  }

  function stopProbeAuto() {
    if (probeAutoTimer) {
      clearInterval(probeAutoTimer);
      probeAutoTimer = null;
      updateProbeButtonLabel();
    }
  }

  function probeToggleAuto() {
    if (probeAutoTimer) {
      stopProbeAuto();
      return;
    }
    if (!App.requireConnected()) return;
    probeSendCurrent();
    probeAutoTimer = setInterval(() => {
      if (document.hidden) {
        stopProbeAuto();
        return;
      }
      probeStep(1);
    }, 2400);
    updateProbeButtonLabel();
  }

  // ================= RENDER LED UI =================

  function renderLedUi() {
    const ledOn = state.led.id !== 0 && state.led.b0 > 0;
    $('ledMasterToggle')?.classList.toggle('on', ledOn || state.led.showRunning);

    const modeObj = P.LED_MODES.find(m => m.id === state.led.id);
    if ($('ledModeName')) {
      $('ledModeName').textContent = modeObj
        ? (cfg.lang === 'en' ? modeObj.en : modeObj.vi)
        : `Hidden 0x${state.led.id.toString(16).toUpperCase().padStart(2, '0')}`;
    }

    if ($('ledShowName')) {
      if (state.led.showRunning && state.led.activeShowId) {
        const sh = P.HYBRID_SHOWS.find(s => s.id === state.led.activeShowId);
        $('ledShowName').textContent = sh ? (cfg.lang === 'en' ? sh.en : sh.vi) : 'Show';
      } else {
        $('ledShowName').textContent = trKey('showNone');
      }
    }

    if ($('b2Slider')) $('b2Slider').value = String(state.led.b2);
    if ($('b2Val')) $('b2Val').textContent = `${state.led.b2}%`;
    if ($('b0Slider')) $('b0Slider').value = String(state.led.b0);
    if ($('b0Val')) $('b0Val').textContent = `${state.led.b0}%`;

    const hex = P.rgbToHex(state.led.rgb);
    if ($('hexColorVal')) $('hexColorVal').textContent = hex;
    if ($('hexSwatch')) $('hexSwatch').style.background = hex;
    updateWheelCursorFromRgb(state.led.rgb);
  }

  // ================= INIT LED UI =================

  function initLedUi() {
    // Swatches
    const swRow = $('colorSwatches');
    if (swRow) {
      swRow.innerHTML = '';
      SWATCH_PRESETS.forEach((hex) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch-btn';
        b.style.background = hex;
        b.setAttribute('aria-label', hex);
        b.addEventListener('click', () => {
          const rgb = P.hexToRgb(hex);
          const id = [3, 5, 6].includes(state.led.id) ? state.led.id : 3;
          const b0 = state.led.b0 > 0 ? state.led.b0 : (state.led.lastB0On || 90);
          sendLedCommand({ id, b0, rgb });
        });
        swRow.appendChild(b);
      });
    }

    // Master LED Switch
    $('ledMasterToggle')?.addEventListener('click', async () => {
      if (!App.requireConnected()) return;
      const isOn = (state.led.id !== 0 && state.led.b0 > 0) || state.led.showRunning;
      if (isOn) {
        if (state.led.b0 > 0) state.led.lastB0On = state.led.b0;
        await stopShow(false);
        sendLedCommand({ id: 0, b0: 0 });
      } else {
        const restoreB0 = state.led.lastB0On > 0 ? state.led.lastB0On : 90;
        const restoreId = state.led.id === 0 ? 6 : state.led.id;
        sendLedCommand({ id: restoreId, b0: restoreB0 });
      }
    });

    // Mode Wheel Sheet
    $('rowLedMode')?.addEventListener('click', openLedModeSheet);
    $('btnCloseLedModeSheet')?.addEventListener('click', () => App.closeSheet('ledModeSheet'));
    $('ledModeSheet')?.addEventListener('click', (e) => {
      if (e.target.id === 'ledModeSheet') App.closeSheet('ledModeSheet');
    });

    const wheelList = $('ledWheelList');
    let scrollEndTimer = null;
    wheelList?.addEventListener('scroll', () => {
      clearTimeout(scrollEndTimer);
      const idx = P.clamp(Math.round(wheelList.scrollTop / 44), 0, P.LED_MODES.length - 1);
      if (idx !== wheelSelectedId) {
        wheelSelectedId = idx;
        updateWheelSelectionHighlight();
      }
      scrollEndTimer = setTimeout(() => {
        wheelList.scrollTo({ top: wheelSelectedId * 44, behavior: 'smooth' });
      }, 90);
    });

    $('btnConfirmLedWheel')?.addEventListener('click', () => {
      const b0 = wheelSelectedId === 0 ? 0 : (state.led.b0 > 0 ? state.led.b0 : (state.led.lastB0On || 90));
      sendLedCommand({ id: wheelSelectedId, b0 });
      App.closeSheet('ledModeSheet');
    });

    // Show Sheet
    $('rowLedShow')?.addEventListener('click', () => {
      renderShowList();
      App.openSheet('presetModal');
    });
    $('btnClosePresetModal')?.addEventListener('click', () => App.closeSheet('presetModal'));
    $('presetModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'presetModal') App.closeSheet('presetModal');
    });
    $('btnStopShow')?.addEventListener('click', async () => {
      await stopShow(true);
      App.closeSheet('presetModal');
      showToast(tr('Đã dừng Show', 'Show stopped'));
    });

    $('setPowerReactive')?.addEventListener('click', () => {
      App.onSettingChange('powerReactiveOn', !cfg.powerReactiveOn);
      App.syncSettingsInputsFromCfg();
    });
    $('setNoStrobe')?.addEventListener('click', () => {
      App.onSettingChange('noStrobe', !cfg.noStrobe);
      App.syncSettingsInputsFromCfg();
      if (state.led.showRunning && state.led.activeShowId) startShow(state.led.activeShowId);
    });
    $('showSpeedSlider')?.addEventListener('input', (e) => {
      const sp = +(Number(e.target.value) / 100).toFixed(1);
      if ($('showSpeedVal')) $('showSpeedVal').textContent = `${sp.toFixed(1)}x`;
      App.onSettingChange('showSpeed', sp);
    });
    $('showSpeedSlider')?.addEventListener('change', () => {
      if (state.led.showRunning && state.led.activeShowId) startShow(state.led.activeShowId);
    });

    // Sliders B2 & B0
    $('b2Slider')?.addEventListener('input', (e) => {
      state.led.b2 = P.clamp(Number(e.target.value), 0, 100);
      if ($('b2Val')) $('b2Val').textContent = `${state.led.b2}%`;
      scheduleLedSendThrottled();
    });
    $('b0Slider')?.addEventListener('input', (e) => {
      state.led.b0 = P.clamp(Number(e.target.value), 0, 100);
      if (state.led.b0 > 0) state.led.lastB0On = state.led.b0;
      if ($('b0Val')) $('b0Val').textContent = `${state.led.b0}%`;
      if (state.led.showRunning && state.led.activeShowId) return;
      scheduleLedSendThrottled();
    });
    $('b0Slider')?.addEventListener('change', () => {
      if (state.led.showRunning && state.led.activeShowId) {
        startShow(state.led.activeShowId);
      }
    });

    // Color Wheel Pointer
    const wrap = $('wheelWrap');
    let wheelDragging = false;
    wrap?.addEventListener('pointerdown', (e) => {
      wheelDragging = true;
      wrap.setPointerCapture?.(e.pointerId);
      pickWheelColorAt(e.clientX, e.clientY, false);
    });
    wrap?.addEventListener('pointermove', (e) => {
      if (!wheelDragging) return;
      pickWheelColorAt(e.clientX, e.clientY, false);
    });
    const endWheel = (e) => {
      if (!wheelDragging) return;
      wheelDragging = false;
      pickWheelColorAt(e.clientX, e.clientY, true);
    };
    wrap?.addEventListener('pointerup', endWheel);
    wrap?.addEventListener('pointercancel', endWheel);

    // Hidden Probe buttons (in Dev Panel)
    $('btnProbePrev')?.addEventListener('click', () => probeStep(-1));
    $('btnProbeNext')?.addEventListener('click', () => probeStep(1));
    $('btnProbeAuto')?.addEventListener('click', probeToggleAuto);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopProbeAuto();
    });

    drawColorWheel();
    renderLedUi();
  }

  window.KiriLed = {
    initLedUi,
    renderLedUi,
    drawColorWheel,
    sendLedCommand,
    handleB9,
    startShow,
    stopShow,
    onNativeShowState,
    onBleDisconnected,
    onTelemetryUpdate
  };
})();
