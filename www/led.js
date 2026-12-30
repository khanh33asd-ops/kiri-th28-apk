/* =====================================================================
   KIRI TH28 PRO MAX — led.js (v2.2.2)
   Real-Time HSV Color Wheel, Mode Picker, 5 Smooth Shows, Reactive LED
   ===================================================================== */

(function () {
  'use strict';

  const P = window.KiriProtocol;
  const SWATCH_PRESETS = [
    '#18D964', '#00E5FF', '#2563EB', '#8B5CF6',
    '#EC4899', '#EF4444', '#F97316', '#FACC15', '#FFFFFF'
  ];

  const WHEEL_SEND_INTERVAL_MS = 55;
  const SLIDER_SEND_INTERVAL_MS = 60;

  let wheelDrawn = false;
  let wheelDragging = false;
  let dragOriginModeId = 6;
  let wheelRafId = 0;
  let pendingCursorPos = null;
  let lastWheelSendAt = 0;
  let wheelFlushTimer = null;
  let pendingWheelSend = null;

  let b2LastSendAt = 0;
  let b2FlushTimer = null;
  let b2PendingVal = null;

  let b0LastSendAt = 0;
  let b0FlushTimer = null;
  let b0PendingVal = null;

  let pickedWheelModeId = 6;
  let lastIdOn = 6;
  let showSessionToken = 0;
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

  function safeNumber(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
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
    if (!o.fromReactive && !o.fromShow) state.led.lastInteract = Date.now();

    const pl = P.buildLedPayload(nextB0, nextId, nextB2, nextRgb, cfg.ord);
    if (state.bleState === 'connected' || state.demo) {
      window.KiriBle?.sendPacket?.(0xB7, pl, {
        tag: o.tag || 'led',
        coalesce: !o.priority,
        priority: Boolean(o.priority)
      });
    } else if (!o.silent) {
      A.showToast(A.tr('Chưa kết nối sò lạnh', 'Cooler not connected'));
    }

    if (!o.skipUi) {
      renderLedUi();
      A.renderDashboard();
    }
  }

  function onB9Decoded(d) {
    const A = app();
    if (!A || !d || !d.ok) return;
    const { state } = A;
    // Không cho gói phản hồi 0xB9 cũ làm giật con trỏ khi đang kéo màu hoặc đang chạy Show
    if (wheelDragging || state.led.showRunning) return;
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

  function handleB9(pkt) {
    const A = app();
    if (!A || !pkt) return;
    if (pkt.ok !== undefined) {
      onB9Decoded(pkt);
      return;
    }
    if (typeof P?.decodeB9Packet === 'function') {
      const d = P.decodeB9Packet(pkt, { ord: A.cfg.ord });
      if (d && d.ok) onB9Decoded(d);
    }
  }

  function onNativeShowState(ev) {
    const A = app();
    if (!A || !ev) return;
    const { state } = A;
    const running = Boolean(ev.running);
    const id = typeof ev.id === 'string' ? ev.id : (typeof ev.showId === 'string' ? ev.showId : '');
    const stepIdx = Number.isFinite(Number(ev.stepIdx))
      ? Number(ev.stepIdx)
      : Number(ev.showStepIdx || 0);

    state.led.showRunning = running;
    state.led.activeShowId = running ? (id || state.led.activeShowId) : '';
    state.led.showStepIdx = stepIdx;
    if (running) {
      stopJsShowLoop();
    }
    if (Array.isArray(ev.rgb) && ev.rgb.length >= 3) {
      state.led.rgb = [...ev.rgb];
    }
    renderShowList();
    renderLedUi();
    A.renderDashboard();
  }

  function onBleDisconnected() {
    const A = app();
    showSessionToken++;
    stopJsShowLoop();
    if (!A) return;
    A.state.led.showRunning = false;
    A.state.led.activeShowId = '';
    renderShowList();
    renderLedUi();
  }

  // ================= MASTER TOGGLE =================

  async function toggleLedMaster() {
    const A = app();
    if (!A || !A.requireConnected()) return;
    A.haptic?.('medium');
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

    // Ngăn WebView Android chiếm thao tác vuốt thành cuộn trang khi chạm trên hình tròn
    canvas.style.touchAction = 'none';
    canvas.style.borderRadius = '50%';
    const cursor = $('wheelCursor');
    if (cursor) {
      cursor.style.pointerEvents = 'none';
      cursor.style.touchAction = 'none';
    }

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
    if (!wheelDragging) {
      syncWheelCursorFromRgb();
    }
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

  function applyCursorDirect(x, y, hex) {
    pendingCursorPos = { x, y, hex };
    if (wheelRafId) return;
    wheelRafId = requestAnimationFrame(() => {
      wheelRafId = 0;
      const pos = pendingCursorPos;
      pendingCursorPos = null;
      if (!pos) return;
      const cursor = $('wheelCursor');
      if (cursor) {
        cursor.style.left = `${pos.x}px`;
        cursor.style.top = `${pos.y}px`;
        cursor.style.background = pos.hex;
      }
      if ($('hexColorVal')) $('hexColorVal').textContent = pos.hex;
      if ($('hexSwatch')) $('hexSwatch').style.background = pos.hex;
    });
  }

  function scheduleWheelBleSend(targetId, targetB0, rgb, commitNow) {
    const now = Date.now();
    pendingWheelSend = { id: targetId, b0: targetB0, rgb };

    if (commitNow) {
      clearTimeout(wheelFlushTimer);
      wheelFlushTimer = null;
      const payload = pendingWheelSend;
      pendingWheelSend = null;
      lastWheelSendAt = now;
      sendLedCommand({
        id: payload.id,
        b0: payload.b0,
        rgb: payload.rgb,
        priority: true
      });
      return;
    }

    const elapsed = now - lastWheelSendAt;
    if (elapsed >= WHEEL_SEND_INTERVAL_MS) {
      clearTimeout(wheelFlushTimer);
      wheelFlushTimer = null;
      const payload = pendingWheelSend;
      pendingWheelSend = null;
      lastWheelSendAt = now;
      sendLedCommand({
        id: payload.id,
        b0: payload.b0,
        rgb: payload.rgb,
        silent: true,
        skipUi: true,
        tag: 'led'
      });
    } else if (!wheelFlushTimer) {
      wheelFlushTimer = setTimeout(() => {
        wheelFlushTimer = null;
        if (!pendingWheelSend) return;
        const payload = pendingWheelSend;
        pendingWheelSend = null;
        lastWheelSendAt = Date.now();
        sendLedCommand({
          id: payload.id,
          b0: payload.b0,
          rgb: payload.rgb,
          silent: true,
          skipUi: true,
          tag: 'led'
        });
      }, WHEEL_SEND_INTERVAL_MS - elapsed);
    }
  }

  function pickWheelColorAt(clientX, clientY, commitNow) {
    const A = app();
    const wrap = $('wheelWrap');
    if (!A || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const half = rect.width / 2;
    if (half <= 0) return;

    const dx = clientX - rect.left - half;
    const dy = clientY - rect.top - half;
    const rawDist = Math.hypot(dx, dy);
    const maxRadius = Math.max(1, half - 4);
    const cursorDist = Math.min(maxRadius, rawDist);
    const ux = rawDist > 0.001 ? dx / rawDist : 0;
    const uy = rawDist > 0.001 ? dy / rawDist : 0;

    const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const sat = P.clamp(rawDist / half, 0, 1);
    const rgb = P.hsvToRgb(hue, sat, 1);
    const hex = P.rgbToHex(rgb);

    A.state.led.rgb = rgb;
    if (A.state.led.showRunning) {
      stopShow(false);
    }

    // Lúc đang kéo luôn phát Đơn sắc tĩnh (6) để đèn bám sát ngón tay ngay tức thì
    const originIsRgb = dragOriginModeId === 3 || dragOriginModeId === 5 || dragOriginModeId === 6;
    const targetId = commitNow ? (originIsRgb ? dragOriginModeId : 6) : 6;
    const targetB0 = A.state.led.b0 > 0 ? A.state.led.b0 : (A.state.led.lastB0On || 90);

    applyCursorDirect(half + ux * cursorDist, half + uy * cursorDist, hex);
    scheduleWheelBleSend(targetId, targetB0, rgb, commitNow);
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
        const targetId = curMode && curMode.hasRgb ? A.state.led.id : 6;
        const targetB0 = A.state.led.b0 > 0 ? A.state.led.b0 : (A.state.led.lastB0On || 90);
        sendLedCommand({ id: targetId, b0: targetB0, rgb, priority: true });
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

  // ================= 5 SHOW CHỌN LỌC =================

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

    const myToken = ++showSessionToken;
    stopJsShowLoop();

    // Dừng show native cũ nếu có trước khi nạp show mới
    const native = window.KiriBle?.getNative?.();
    if (native && !state.demo && state.led.showRunning) {
      try {
        if (typeof native.stopLedShow === 'function') {
          await native.stopLedShow({ handoff: false, sendHandoff: false });
        } else if (typeof native.stopNativeLedShow === 'function') {
          await native.stopNativeLedShow({ handoff: false, sendHandoff: false });
        }
      } catch (_) {}
      if (myToken !== showSessionToken) return;
    }

    const masterB0 = state.led.b0 > 0 ? state.led.b0 : (state.led.lastB0On || 90);
    const showSpeed = P.clamp(safeNumber(cfg.showSpeed, 1.0) > 0 ? safeNumber(cfg.showSpeed, 1.0) : 1.0, 0.4, 2.5);
    state.led.b0 = masterB0;
    state.led.lastB0On = masterB0;
    state.led.activeShowId = show.id;
    state.led.showRunning = true;
    state.led.showStepIdx = 0;
    state.led.lastInteract = Date.now();

    const compiled = P.compileNativeShowPayload(show, {
      ord: cfg.ord,
      devId: state.activeDevId || state.devId || cfg.devId || '',
      masterB0,
      speed: showSpeed,
      noStrobe: Boolean(cfg.noStrobe),
      loop: true,
      stepIdx: 0
    });

    let startedNative = false;
    if (native && !state.demo) {
      const payloadJson = JSON.stringify(compiled);
      for (const fnName of ['startLedShow', 'startNativeLedShow']) {
        if (typeof native[fnName] !== 'function') continue;
        try {
          const res = await native[fnName]({ payload: payloadJson, payloadJson });
          if (myToken !== showSessionToken) return;
          if (res && (res.started === true || res.ok === true)) {
            startedNative = true;
            break;
          }
          if (res && res.started === false) {
            A.addLog?.(`Native ${fnName} refused: ${res.reason || 'unknown'}`);
          }
        } catch (err) {
          A.addLog?.(`Native ${fnName} err: ${err?.message || err}`);
        }
      }
    }

    if (myToken !== showSessionToken) return;

    if (!startedNative) {
      jsShowCompiled = compiled;
      runJsShowStep(0, myToken);
    }

    renderShowList();
    renderLedUi();
    A.renderDashboard();
    A.showToast(A.tr(`Đang chạy: ${show.vi}`, `Playing: ${show.en}`));
    A.closeSheet('presetModal');
  }

  function runJsShowStep(idx, token) {
    const A = app();
    if (!A || token !== showSessionToken || !A.state.led.showRunning) return;
    if (!jsShowCompiled || !jsShowCompiled.steps.length) return;

    const total = jsShowCompiled.steps.length;
    const step = jsShowCompiled.steps[idx % total];
    A.state.led.showStepIdx = idx % total;

    if (A.state.bleState === 'connected' || A.state.demo) {
      if (typeof window.KiriBle?.sendPacket === 'function' && Array.isArray(step.rgb)) {
        const pl = P.buildLedPayload(step.b0, step.led ?? 6, step.b2 ?? 65, step.rgb, A.cfg.ord);
        window.KiriBle.sendPacket(0xB7, pl, { tag: 'led_show', coalesce: true, priority: false });
        A.state.led.id = step.led ?? 6;
        A.state.led.rgb = [...step.rgb];
        const hex = P.rgbToHex(step.rgb);
        if ($('hexColorVal')) $('hexColorVal').textContent = hex;
        if ($('hexSwatch')) $('hexSwatch').style.background = hex;
      } else if (step.hex && typeof window.KiriBle?.sendCustomHex === 'function') {
        window.KiriBle.sendCustomHex(step.hex, { silent: true });
      }
    }

    jsShowTimer = setTimeout(() => {
      runJsShowStep((idx + 1) % total, token);
    }, Math.max(120, step.ms || 250));
  }

  async function stopShow(sendHandoff) {
    const A = app();
    if (!A) return;
    const { state } = A;
    showSessionToken++;
    const wasRunning = state.led.showRunning;
    const prevShow = P.HYBRID_SHOWS.find(s => s.id === state.led.activeShowId);

    stopJsShowLoop();
    state.led.showRunning = false;
    state.led.activeShowId = '';

    const native = window.KiriBle?.getNative?.();
    if (native && !state.demo) {
      try {
        const doHandoff = Boolean(sendHandoff);
        if (typeof native.stopLedShow === 'function') {
          await native.stopLedShow({ handoff: doHandoff, sendHandoff: doHandoff });
        } else if (typeof native.stopNativeLedShow === 'function') {
          await native.stopNativeLedShow({ handoff: doHandoff, sendHandoff: doHandoff });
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
    if (wheelDragging || state.led.showRunning || state.afkActive || (state.afkLevel || 0) > 0 || state.led.id === 0 || state.led.b0 <= 0) return;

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
    if (!wheelDragging) {
      syncWheelCursorFromRgb();
    }
  }

  // ================= SLIDER THROTTLE HELPERS =================

  function sendB2Throttled(v, commitNow) {
    const A = app();
    if (!A) return;
    b2PendingVal = v;
    const now = Date.now();

    const flush = (priority) => {
      if (b2PendingVal === null) return;
      const val = b2PendingVal;
      b2PendingVal = null;
      b2LastSendAt = Date.now();
      if (!A.requireConnected()) return;
      sendLedCommand({ b2: val, silent: !priority, skipUi: !priority, priority });
    };

    if (commitNow) {
      clearTimeout(b2FlushTimer);
      b2FlushTimer = null;
      flush(true);
      return;
    }

    const elapsed = now - b2LastSendAt;
    if (elapsed >= SLIDER_SEND_INTERVAL_MS) {
      clearTimeout(b2FlushTimer);
      b2FlushTimer = null;
      flush(false);
    } else if (!b2FlushTimer) {
      b2FlushTimer = setTimeout(() => {
        b2FlushTimer = null;
        flush(false);
      }, SLIDER_SEND_INTERVAL_MS - elapsed);
    }
  }

  function sendB0Throttled(v, commitNow) {
    const A = app();
    if (!A) return;
    b0PendingVal = v;
    const now = Date.now();

    const flush = (priority) => {
      if (b0PendingVal === null) return;
      const val = b0PendingVal;
      b0PendingVal = null;
      b0LastSendAt = Date.now();
      if (!A.requireConnected()) return;
      const targetId = val === 0 ? 0 : (A.state.led.id === 0 ? (lastIdOn || 6) : A.state.led.id);
      sendLedCommand({ id: targetId, b0: val, silent: !priority, skipUi: !priority, priority });
    };

    if (commitNow) {
      clearTimeout(b0FlushTimer);
      b0FlushTimer = null;
      flush(true);
      return;
    }

    const elapsed = now - b0LastSendAt;
    if (elapsed >= SLIDER_SEND_INTERVAL_MS) {
      clearTimeout(b0FlushTimer);
      b0FlushTimer = null;
      flush(false);
    } else if (!b0FlushTimer) {
      b0FlushTimer = setTimeout(() => {
        b0FlushTimer = null;
        flush(false);
      }, SLIDER_SEND_INTERVAL_MS - elapsed);
    }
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
        const nextId = P.LED_MODES[idx]?.id ?? 6;
        if (nextId !== pickedWheelModeId) {
          pickedWheelModeId = nextId;
          A.haptic?.('light');
        }
        highlightWheelSelection(pickedWheelModeId);
      }, 60);
    });

    $('btnConfirmLedWheel')?.addEventListener('click', async () => {
      if (!A.requireConnected()) return;
      A.haptic?.('light');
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

    // 5 Show chọn lọc Sheet
    $('rowLedShow')?.addEventListener('click', () => {
      renderShowList();
      A.openSheet('presetModal');
    });
    $('btnClosePresetModal')?.addEventListener('click', () => A.closeSheet('presetModal'));
    $('presetModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'presetModal') A.closeSheet('presetModal');
    });
    $('btnStopShow')?.addEventListener('click', async () => {
      A.haptic?.('light');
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

    // B2 Speed & B0 Brightness Sliders (leading-edge throttle mượt khi kéo)
    $('b2Slider')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if ($('b2Val')) $('b2Val').textContent = `${v}%`;
      A.state.led.b2 = v;
      sendB2Throttled(v, false);
    });
    $('b2Slider')?.addEventListener('change', (e) => {
      const v = Number(e.target.value);
      if ($('b2Val')) $('b2Val').textContent = `${v}%`;
      A.state.led.b2 = v;
      sendB2Throttled(v, true);
    });

    $('b0Slider')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if ($('b0Val')) $('b0Val').textContent = `${v}%`;
      A.state.led.b0 = v;
      sendB0Throttled(v, false);
    });
    $('b0Slider')?.addEventListener('change', (e) => {
      const v = Number(e.target.value);
      if ($('b0Val')) $('b0Val').textContent = `${v}%`;
      A.state.led.b0 = v;
      sendB0Throttled(v, true);
    });

    // Color Wheel Pointer (chạm ngoài hình tròn -> nhường cho vuốt cuộn trang)
    const wrap = $('wheelWrap');
    wrap?.addEventListener('pointerdown', (e) => {
      const rect = wrap.getBoundingClientRect();
      const r = rect.width / 2;
      const dist = Math.hypot(e.clientX - rect.left - r, e.clientY - rect.top - r);
      if (dist > r) return;

      e.preventDefault();
      wheelDragging = true;
      dragOriginModeId = A.state.led.id;
      try {
        wrap.setPointerCapture?.(e.pointerId);
      } catch (_) {}
      pickWheelColorAt(e.clientX, e.clientY, false);
    });
    wrap?.addEventListener('pointermove', (e) => {
      if (!wheelDragging) return;
      e.preventDefault();
      pickWheelColorAt(e.clientX, e.clientY, false);
    });
    wrap?.addEventListener('touchmove', (e) => {
      if (wheelDragging) e.preventDefault();
    }, { passive: false });

    const endWheelDrag = (e) => {
      if (!wheelDragging) return;
      wheelDragging = false;
      try {
        if (e?.pointerId !== undefined) wrap?.releasePointerCapture?.(e.pointerId);
      } catch (_) {}
      pickWheelColorAt(e.clientX, e.clientY, true);
    };
    wrap?.addEventListener('pointerup', endWheelDrag);
    wrap?.addEventListener('pointercancel', endWheelDrag);
    wrap?.addEventListener('lostpointercapture', () => {
      if (!wheelDragging) return;
      wheelDragging = false;
      if (pendingWheelSend) {
        const p = pendingWheelSend;
        pendingWheelSend = null;
        clearTimeout(wheelFlushTimer);
        wheelFlushTimer = null;
        const originIsRgb = dragOriginModeId === 3 || dragOriginModeId === 5 || dragOriginModeId === 6;
        sendLedCommand({
          id: originIsRgb ? dragOriginModeId : 6,
          b0: p.b0,
          rgb: p.rgb,
          priority: true
        });
      }
    });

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
    handleB9,
    onNativeShowState,
    onBleDisconnected,
    onTelemetryUpdate,
    startShow,
    stopShow
  };
})();
// Kiri TH28 Pro Max
