/* =====================================================================
   KIRI TH28 PRO MAX — protocol.js (v2.2.2)
   Shared Protocol, Smooth HSV LED Show Compiler, PD & Version Utilities
   Works in Capacitor WebView (<script>) AND Node.js (tests/protocol.test.mjs)
   ===================================================================== */

(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.KiriProtocol = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const DEFAULT_DEV_ID = [0x0A, 0x03, 0x00, 0x00, 0x27, 0x96];
  const COLOR_ORDERS = ['RGB', 'GRB', 'BGR', 'RBG', 'GBR', 'BRG'];
  const RGB_LED_IDS = new Set([3, 5, 6]);

  const LED_MODES = [
    { id: 0, vi: 'Tắt đèn', en: 'LED Off', hasRgb: false, hasSpeed: false },
    { id: 1, vi: 'Cầu vồng xoay', en: 'Rainbow Spin', hasRgb: false, hasSpeed: true },
    { id: 2, vi: 'Cánh bướm', en: 'Butterfly', hasRgb: false, hasSpeed: true },
    { id: 3, vi: 'Nhịp thở 1 màu (xoay)', en: 'Single Breath (Spin)', hasRgb: true, hasSpeed: true },
    { id: 4, vi: 'Chuyển sắc êm', en: 'Smooth Glow', hasRgb: false, hasSpeed: true },
    { id: 5, vi: 'Nhịp thở 1 màu', en: 'Single Breath', hasRgb: true, hasSpeed: true },
    { id: 6, vi: 'Đơn sắc tĩnh', en: 'Solid Color', hasRgb: true, hasSpeed: false }
  ];

  // Đúng 5 Show phối màu chọn lọc, nội suy HSV mượt (t28_dual_clash = 7.5s)
  // Dùng led: 6 (Đơn sắc tĩnh trên phần cứng TH28) để không bị xoay/thở khi chuyển màu
  const HYBRID_SHOWS = [
    {
      id: 't28_aurora_wave',
      vi: 'Cực Quang Aurora',
      en: 'Northern Aurora',
      descVi: 'Dải lục ngọc – lam băng – tím êm · 8,0s',
      descEn: 'Silky emerald, cyan & violet aurora · 8.0s',
      accent: '#00E5A0',
      steps: [
        { led: 6, b0: 95, b2: 60, rgb: [16, 235, 130], ms: 2000, fade: 1 },
        { led: 6, b0: 95, b2: 60, rgb: [0, 200, 255], ms: 2000, fade: 1 },
        { led: 6, b0: 90, b2: 60, rgb: [110, 80, 255], ms: 2000, fade: 1 },
        { led: 6, b0: 95, b2: 60, rgb: [40, 240, 180], ms: 2000, fade: 1 }
      ],
      handoff: { led: 6, b0: 90, b2: 60, rgb: [16, 235, 130] }
    },
    {
      id: 't28_dual_clash',
      vi: 'Dual Clash Đỏ–Xanh',
      en: 'Dual Clash Red-Cyan',
      descVi: 'Chuyển mượt Đỏ lửa – Xanh băng · 7,5s',
      descEn: 'Smooth fiery red & ice cyan flow · 7.5s',
      accent: '#FF3B30',
      steps: [
        { led: 6, b0: 100, b2: 75, rgb: [255, 40, 40], ms: 1250, fade: 1 },
        { led: 6, b0: 100, b2: 75, rgb: [255, 95, 0], ms: 1250, fade: 1 },
        { led: 6, b0: 100, b2: 75, rgb: [255, 25, 110], ms: 1250, fade: 1 },
        { led: 6, b0: 100, b2: 75, rgb: [0, 160, 255], ms: 1250, fade: 1 },
        { led: 6, b0: 100, b2: 75, rgb: [0, 240, 255], ms: 1250, fade: 1 },
        { led: 6, b0: 100, b2: 75, rgb: [24, 245, 176], ms: 1250, fade: 1 }
      ],
      handoff: { led: 5, b0: 90, b2: 70, rgb: [0, 225, 255] }
    },
    {
      id: 't28_sunset_drift',
      vi: 'Hoàng Hôn Sunset',
      en: 'Sunset Drift',
      descVi: 'Cam cháy – vàng hổ phách – hồng tím · 8,0s',
      descEn: 'Warm coral, amber & sunset magenta · 8.0s',
      accent: '#FF8A00',
      steps: [
        { led: 6, b0: 95, b2: 55, rgb: [255, 85, 34], ms: 2000, fade: 1 },
        { led: 6, b0: 100, b2: 55, rgb: [255, 180, 30], ms: 2000, fade: 1 },
        { led: 6, b0: 95, b2: 55, rgb: [255, 56, 120], ms: 2000, fade: 1 },
        { led: 6, b0: 90, b2: 55, rgb: [184, 40, 230], ms: 2000, fade: 1 }
      ],
      handoff: { led: 6, b0: 90, b2: 55, rgb: [255, 110, 20] }
    },
    {
      id: 't28_cyber_pulse',
      vi: 'Cyber Neon Pulse',
      en: 'Cyber Neon Pulse',
      descVi: 'Xanh neon & tím điện tử nhịp thở · 6,0s',
      descEn: 'Neon green & cyber violet breath · 6.0s',
      accent: '#18D964',
      steps: [
        { led: 6, b0: 100, b2: 70, rgb: [24, 255, 100], ms: 1500, fade: 1 },
        { led: 6, b0: 78, b2: 70, rgb: [0, 240, 210], ms: 1500, fade: 1 },
        { led: 6, b0: 100, b2: 70, rgb: [155, 45, 255], ms: 1500, fade: 1 },
        { led: 6, b0: 78, b2: 70, rgb: [0, 210, 140], ms: 1500, fade: 1 }
      ],
      handoff: { led: 6, b0: 90, b2: 65, rgb: [24, 217, 100] }
    },
    {
      id: 't28_ice_frost',
      vi: 'Băng Giá Arctic',
      en: 'Arctic Frost',
      descVi: 'Trắng băng – xanh tuyết – xanh sâu · 7,2s',
      descEn: 'Glacier white & deep frost blue · 7.2s',
      accent: '#4CE0FF',
      steps: [
        { led: 6, b0: 95, b2: 55, rgb: [215, 248, 255], ms: 1800, fade: 1 },
        { led: 6, b0: 95, b2: 55, rgb: [60, 215, 255], ms: 1800, fade: 1 },
        { led: 6, b0: 90, b2: 55, rgb: [20, 124, 255], ms: 1800, fade: 1 },
        { led: 6, b0: 95, b2: 55, rgb: [108, 238, 255], ms: 1800, fade: 1 }
      ],
      handoff: { led: 5, b0: 85, b2: 55, rgb: [60, 215, 255] }
    }
  ];

  // ================= BASIC HELPERS =================

  function clamp(v, min, max) {
    const n = Number(v);
    if (!Number.isFinite(n)) return min;
    return n < min ? min : (n > max ? max : n);
  }

  function normalizeUuid(raw) {
    if (!raw) return '';
    let s = String(raw).trim().toLowerCase();
    if (s.startsWith('0x')) s = s.slice(2);
    if (/^[0-9a-f]{4}$/.test(s)) return '0000' + s + '-0000-1000-8000-00805f9b34fb';
    if (/^[0-9a-f]{8}$/.test(s)) return s + '-0000-1000-8000-00805f9b34fb';
    return s;
  }

  function parseHexBytes(str) {
    if (!str) return new Uint8Array(0);
    const clean = String(str).replace(/[^0-9a-fA-F]/g, '');
    if (clean.length < 2 || (clean.length & 1) !== 0) return new Uint8Array(0);
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function bytesToHex(bytes, sep) {
    const spacer = sep || '';
    if (!bytes || !bytes.length) return '';
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      if (i > 0 && spacer) out += spacer;
      out += (bytes[i] & 0xFF).toString(16).padStart(2, '0');
    }
    return out;
  }

  function extractDevIdFromName(name) {
    if (!name) return '';
    const m = String(name).trim().match(/^DS([0-9a-fA-F]{12})$/i);
    return m ? m[1].toUpperCase() : '';
  }

  function parseDevIdBytes(devIdHex) {
    const parsed = parseHexBytes(devIdHex || '');
    return parsed.length === 6 ? parsed : Uint8Array.from(DEFAULT_DEV_ID);
  }

  // ================= COLOR ORDER & HSV =================

  function ordCol(rgb, order) {
    const r = clamp(Math.round(rgb?.[0] ?? 0), 0, 255);
    const g = clamp(Math.round(rgb?.[1] ?? 0), 0, 255);
    const b = clamp(Math.round(rgb?.[2] ?? 0), 0, 255);
    switch (String(order || 'RGB').toUpperCase()) {
      case 'GRB': return [g, r, b];
      case 'BGR': return [b, g, r];
      case 'RBG': return [r, b, g];
      case 'GBR': return [g, b, r];
      case 'BRG': return [b, r, g];
      default:    return [r, g, b];
    }
  }

  function unOrdCol(raw, order) {
    const a = clamp(Math.round(raw?.[0] ?? 0), 0, 255);
    const b = clamp(Math.round(raw?.[1] ?? 0), 0, 255);
    const c = clamp(Math.round(raw?.[2] ?? 0), 0, 255);
    switch (String(order || 'RGB').toUpperCase()) {
      case 'GRB': return [b, a, c];
      case 'BGR': return [c, b, a];
      case 'RBG': return [a, c, b];
      case 'GBR': return [c, a, b];
      case 'BRG': return [b, c, a];
      default:    return [a, b, c];
    }
  }

  function hsvToRgb(h, s, v) {
    const hh = ((Number(h) % 360) + 360) % 360;
    const ss = clamp(s, 0, 1);
    const vv = clamp(v, 0, 1);
    const c = vv * ss;
    const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
    const m = vv - c;
    let r = 0, g = 0, b = 0;
    if (hh < 60) { r = c; g = x; }
    else if (hh < 120) { r = x; g = c; }
    else if (hh < 180) { g = c; b = x; }
    else if (hh < 240) { g = x; b = c; }
    else if (hh < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255)
    ];
  }

  function rgbToHsv(r, g, b) {
    const rr = clamp(r, 0, 255) / 255;
    const gg = clamp(g, 0, 255) / 255;
    const bb = clamp(b, 0, 255) / 255;
    const max = Math.max(rr, gg, bb);
    const min = Math.min(rr, gg, bb);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === rr) h = 60 * (((gg - bb) / d) % 6);
      else if (max === gg) h = 60 * (((bb - rr) / d) + 2);
      else h = 60 * (((rr - gg) / d) + 4);
    }
    if (h < 0) h += 360;
    const s = max === 0 ? 0 : d / max;
    return [h, s, max];
  }

  function interpColorSmooth(rgbA, rgbB, ratio) {
    const [h1, s1, v1] = rgbToHsv(rgbA[0], rgbA[1], rgbA[2]);
    const [h2, s2, v2] = rgbToHsv(rgbB[0], rgbB[1], rgbB[2]);
    // Màu gần trắng/xám thì nội suy RGB để không bị nhảy sắc độ
    if (s1 < 0.18 || s2 < 0.18) {
      return [
        Math.round(rgbA[0] + (rgbB[0] - rgbA[0]) * ratio),
        Math.round(rgbA[1] + (rgbB[1] - rgbA[1]) * ratio),
        Math.round(rgbA[2] + (rgbB[2] - rgbA[2]) * ratio)
      ];
    }
    let dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
    const h = (h1 + dh * ratio + 360) % 360;
    const s = s1 + (s2 - s1) * ratio;
    const v = v1 + (v2 - v1) * ratio;
    return hsvToRgb(h, s, v);
  }

  function rgbToHex(rgb) {
    const r = clamp(Math.round(rgb?.[0] ?? 0), 0, 255).toString(16).padStart(2, '0');
    const g = clamp(Math.round(rgb?.[1] ?? 0), 0, 255).toString(16).padStart(2, '0');
    const b = clamp(Math.round(rgb?.[2] ?? 0), 0, 255).toString(16).padStart(2, '0');
    return ('#' + r + g + b).toUpperCase();
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
    if (clean.length !== 6) return [24, 217, 100];
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }

  // ================= PROTOCOL PACKETS =================

  let internalSeq = 1;

  function buildPacket(cmd, extra, opts) {
    const o = opts || {};
    const devId = o.devId instanceof Uint8Array && o.devId.length === 6
      ? o.devId
      : parseDevIdBytes(o.devId);
    const ts = (o.ts !== undefined ? Number(o.ts) : Date.now()) & 0xFFFF;
    const seq = (o.seq !== undefined ? Number(o.seq) : (internalSeq++)) & 0xFF;
    const ex = Array.isArray(extra) ? extra : Array.from(extra || []);

    const pl = new Uint8Array(4 + ex.length);
    pl[0] = 0x01;
    pl[1] = seq;
    pl[2] = (ts >> 8) & 0xFF;
    pl[3] = ts & 0xFF;
    for (let i = 0; i < ex.length; i++) pl[4 + i] = ex[i] & 0xFF;

    let sum = 0;
    for (let i = 0; i < pl.length; i++) sum = (sum + pl[i]) & 0xFF;
    const cs = (0xFF - sum) & 0xFF;

    const pkt = new Uint8Array(10 + pl.length);
    pkt[0] = 0x6A;
    pkt[1] = cmd & 0xFF;
    pkt.set(devId, 2);
    pkt[8] = pl.length;
    pkt.set(pl, 9);
    pkt[9 + pl.length] = cs;
    return pkt;
  }

  function verifyPacketChecksum(pkt, opts) {
    if (!pkt || pkt.length < 10 || (pkt[0] & 0xFF) !== 0x6A) {
      return { ok: false, reason: 'hdr' };
    }
    const plLen = pkt[8] & 0xFF;
    if (pkt.length !== 10 + plLen) {
      return { ok: false, reason: 'len' };
    }
    const o = opts || {};
    if (o.strictDevId && o.expectedDevId) {
      const exp = o.expectedDevId instanceof Uint8Array
        ? o.expectedDevId
        : parseDevIdBytes(o.expectedDevId);
      for (let i = 0; i < 6; i++) {
        if ((pkt[2 + i] & 0xFF) !== (exp[i] & 0xFF)) {
          return { ok: false, reason: 'devId' };
        }
      }
    }
    let sum = 0;
    for (let i = 9; i < 9 + plLen; i++) sum = (sum + (pkt[i] & 0xFF)) & 0xFF;
    const expect = (0xFF - sum) & 0xFF;
    if ((pkt[9 + plLen] & 0xFF) !== expect) {
      return { ok: false, reason: 'cs' };
    }
    return { ok: true, reason: '' };
  }

  function extractRxPackets(inputBuf) {
    let buf = inputBuf instanceof Uint8Array ? inputBuf : new Uint8Array(inputBuf || 0);
    const packets = [];
    while (buf.length >= 10) {
      const start = buf.indexOf(0x6A);
      if (start === -1) {
        buf = new Uint8Array(0);
        break;
      }
      if (start > 0) buf = buf.slice(start);
      if (buf.length < 10) break;
      const total = 10 + (buf[8] & 0xFF);
      if (total > 64) {
        buf = buf.slice(1);
        continue;
      }
      if (buf.length < total) break;
      packets.push(buf.slice(0, total));
      buf = buf.slice(total);
    }
    return { packets, remainder: buf };
  }

  function decodeTempC(rawByte, opts) {
    const o = opts || {};
    const raw = rawByte & 0xFF;
    const base = o.tempEncoding === 'int8'
      ? (raw > 127 ? raw - 256 : raw)
      : (raw - 64); // 0x40 (64) = 0°C, 0x41 (65) = 1°C
    const cal = Number.isFinite(Number(o.tempCal)) ? Number(o.tempCal) : 0;
    return +(base + cal).toFixed(1);
  }

  function decodeB1Packet(pkt, opts) {
    const chk = verifyPacketChecksum(pkt, opts);
    if (!chk.ok) return { ok: false, reason: chk.reason };
    if ((pkt[1] & 0xFF) !== 0xB1 || pkt.length !== 22) {
      return { ok: false, reason: 'len' };
    }
    const devIdHex = bytesToHex(pkt.slice(2, 8)).toUpperCase();
    const flag0 = pkt[13] & 0xFF;
    const pwr = (pkt[14] & 0xFF) === 1;
    const mode = pkt[15] & 0xFF;
    const tempRaw = pkt[16] & 0xFF;
    const temp = decodeTempC(tempRaw, opts);
    const level = pkt[17] & 0xFF;
    const volt = +((pkt[18] & 0xFF) / 10).toFixed(1);
    const flag1 = pkt[19] & 0xFF;
    const pwrW = pkt[20] & 0xFF;
    return {
      ok: true,
      devIdHex,
      flag0,
      pwr,
      mode,
      tempRaw,
      temp,
      level,
      volt,
      flag1,
      pwrW
    };
  }

  function decodeB9Packet(pkt, opts) {
    const chk = verifyPacketChecksum(pkt, opts);
    if (!chk.ok) return { ok: false, reason: chk.reason };
    if ((pkt[1] & 0xFF) !== 0xB9 || pkt.length < 17) {
      return { ok: false, reason: 'len' };
    }
    const o = opts || {};
    const b0 = clamp(pkt[13] & 0xFF, 0, 100);
    const ledId = pkt[14] & 0xFF; // Không kẹp 0..7 để hỗ trợ mode ẩn >= 0x08
    const b2 = clamp(pkt[15] & 0xFF, 0, 100);
    let rgb = null;
    if (pkt.length >= 20 && RGB_LED_IDS.has(ledId)) {
      rgb = unOrdCol([pkt[16] & 0xFF, pkt[17] & 0xFF, pkt[18] & 0xFF], o.ord || 'RGB');
    }
    return { ok: true, b0, ledId, b2, rgb };
  }

  function buildLedPayload(b0, ledId, b2, rgb, order) {
    const safeB0 = clamp(Math.round(b0), 0, 100);
    const safeId = clamp(Math.round(ledId), 0, 255);
    const safeB2 = clamp(Math.round(b2), 0, 100);
    if (RGB_LED_IDS.has(safeId) && Array.isArray(rgb) && rgb.length >= 3) {
      const c = ordCol(rgb, order || 'RGB');
      return [safeB0, safeId, safeB2, c[0], c[1], c[2]];
    }
    return [safeB0, safeId, safeB2];
  }

  // ================= NATIVE LED SHOW COMPILER (SMOOTH HSV) =================

  function computeShowDurationMs(show) {
    if (!show || !Array.isArray(show.steps)) return 0;
    return show.steps.reduce((acc, st) => acc + Math.max(0, Number(st.ms || st.dur || 0)), 0);
  }

  function compileNativeShowPayload(show, opts) {
    const o = opts || {};
    const ord = o.ord || 'RGB';
    const devId = o.devId || '';
    const masterB0 = clamp(Number.isFinite(Number(o.masterB0)) ? Number(o.masterB0) : 100, 0, 100);
    const rawSpeed = Number(o.speed);
    const speed = clamp(Number.isFinite(rawSpeed) && rawSpeed > 0 ? rawSpeed : 1.0, 0.4, 2.5);
    const noStrobe = Boolean(o.noStrobe);
    const loop = o.loop !== false;
    const startIdx = Math.max(0, Math.floor(Number(o.stepIdx || 0)));

    const srcSteps = Array.isArray(show?.steps) ? show.steps : [];
    const compiled = [];
    const minFrameMs = noStrobe ? 240 : 120;
    const targetFrameMs = noStrobe ? 250 : 140;
    let seq = (internalSeq++) & 0xFF;
    const baseTs = Date.now() & 0xFFFF;

    for (let i = 0; i < srcSteps.length; i++) {
      const cur = srcSteps[i];
      const prev = i > 0 ? srcSteps[i - 1] : srcSteps[srcSteps.length - 1];
      const ledId = clamp(cur.led ?? 6, 0, 255);
      const effB0 = clamp(Math.round((cur.b0 ?? 100) * (masterB0 / 100)), 0, 100);
      const effB2 = clamp(Math.round(cur.b2 ?? 65), 0, 100);
      const rawMs = Math.max(minFrameMs, Math.round(Number(cur.ms || cur.dur || 1000) / speed));
      const totalStepMs = noStrobe ? Math.max(320, rawMs) : rawMs;

      const wantFade = Number(cur.fade || 0) > 0;
      const canFade = wantFade
        && RGB_LED_IDS.has(ledId)
        && prev && RGB_LED_IDS.has(clamp(prev.led ?? 6, 0, 255))
        && Array.isArray(cur.rgb) && Array.isArray(prev.rgb);

      const prevB0 = clamp(Math.round((prev?.b0 ?? 100) * (masterB0 / 100)), 0, 100);

      if (canFade) {
        const maxSub = Math.max(1, Math.min(noStrobe ? 8 : 14, Math.floor(totalStepMs / minFrameMs)));
        const desiredSub = Math.max(2, Math.round(totalStepMs / targetFrameMs));
        const subCount = Math.min(maxSub, Math.max(1, desiredSub));
        const perFrameMs = Math.max(minFrameMs, Math.round(totalStepMs / subCount));

        for (let f = 1; f <= subCount; f++) {
          const ratio = f / subCount;
          const interpRgb = interpColorSmooth(prev.rgb, cur.rgb, ratio);
          const interpB0 = Math.round(prevB0 + (effB0 - prevB0) * ratio);
          const pl = buildLedPayload(interpB0, ledId, effB2, interpRgb, ord);
          const pkt = buildPacket(0xB7, pl, {
            devId,
            seq: (seq++) & 0xFF,
            ts: (baseTs + seq * 37) & 0xFFFF
          });
          compiled.push({
            hex: bytesToHex(pkt),
            ms: perFrameMs,
            led: ledId,
            b0: interpB0,
            b2: effB2,
            rgb: interpRgb
          });
        }
      } else {
        const rgb = cur.rgb || [24, 217, 100];
        const pl = buildLedPayload(effB0, ledId, effB2, rgb, ord);
        const pkt = buildPacket(0xB7, pl, {
          devId,
          seq: (seq++) & 0xFF,
          ts: (baseTs + seq * 37) & 0xFFFF
        });
        compiled.push({
          hex: bytesToHex(pkt),
          ms: totalStepMs,
          led: ledId,
          b0: effB0,
          b2: effB2,
          rgb
        });
      }
    }

    let handoffHex = '';
    if (show?.handoff) {
      const h = show.handoff;
      const hb0 = clamp(Math.round((h.b0 ?? 90) * (masterB0 / 100)), 0, 100);
      const hPl = buildLedPayload(hb0, h.led ?? 6, h.b2 ?? 65, h.rgb || [24, 217, 100], ord);
      handoffHex = bytesToHex(buildPacket(0xB7, hPl, {
        devId,
        seq: (seq++) & 0xFF,
        ts: (baseTs + 0x1234) & 0xFFFF
      }));
    }

    return {
      id: String(show?.id || ''),
      loop,
      stepIdx: startIdx < compiled.length ? startIdx : 0,
      steps: compiled,
      handoffHex
    };
  }

  // ================= VERSION, PD & SOFT-STOP =================

  function parseSemver(verStr) {
    const clean = String(verStr || '').trim().replace(/^v/i, '');
    const parts = clean.split('-');
    const core = parts[0].split('.').map(n => {
      const x = parseInt(n, 10);
      return Number.isFinite(x) ? x : 0;
    });
    while (core.length < 3) core.push(0);
    const pre = parts.length > 1 ? parts.slice(1).join('-').split('.') : [];
    return { core, pre };
  }

  function isNewerVersion(remoteVer, localVer) {
    const a = parseSemver(remoteVer);
    const b = parseSemver(localVer);
    for (let i = 0; i < 3; i++) {
      if (a.core[i] !== b.core[i]) return a.core[i] > b.core[i];
    }
    if (a.pre.length === 0 && b.pre.length === 0) return false;
    if (a.pre.length === 0 && b.pre.length > 0) return true;  // 2.1.0 > 2.1.0-beta.1
    if (a.pre.length > 0 && b.pre.length === 0) return false; // 2.1.0-beta.1 < 2.1.0
    const len = Math.max(a.pre.length, b.pre.length);
    for (let i = 0; i < len; i++) {
      if (i >= a.pre.length) return false;
      if (i >= b.pre.length) return true;
      const ai = a.pre[i];
      const bi = b.pre[i];
      const aNum = /^\d+$/.test(ai);
      const bNum = /^\d+$/.test(bi);
      if (aNum && bNum) {
        const na = parseInt(ai, 10);
        const nb = parseInt(bi, 10);
        if (na !== nb) return na > nb;
      } else if (aNum !== bNum) {
        return !aNum; // SemVer: numeric < alphanumeric
      } else if (ai !== bi) {
        return ai > bi;
      }
    }
    return false;
  }

  function classifyPdRail(volt, prevRail) {
    const v = Number(volt);
    if (!Number.isFinite(v) || v < 2.0) return 0;
    // Giữ vùng đệm (hysteresis) để không cắt sát 13.5V/13.6V giữa 12V PD và 15V PD
    if (prevRail === 5 && v >= 3.8 && v <= 6.8) return 5;
    if (prevRail === 9 && v >= 7.2 && v <= 10.8) return 9;
    if (prevRail === 12 && v >= 10.3 && v <= 13.9) return 12;
    if (prevRail === 15 && v >= 13.7 && v <= 17.6) return 15;
    if (prevRail === 20 && v >= 17.3) return 20;

    if (v < 6.6) return 5;
    if (v < 10.6) return 9;
    if (v < 13.85) return 12;
    if (v < 17.5) return 15;
    return 20;
  }

  function computeSoftStopSteps(currentPct) {
    const pct = clamp(Math.round(currentPct), 0, 100);
    return [60, 35, 15].filter(m => m < pct - 5);
  }

  function parseLocaleNumber(val, fallback) {
    const cleaned = String(val ?? '').trim().replace(',', '.');
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : fallback;
  }

  return {
    DEFAULT_DEV_ID,
    COLOR_ORDERS,
    LED_MODES,
    HYBRID_SHOWS,
    clamp,
    normalizeUuid,
    parseHexBytes,
    bytesToHex,
    extractDevIdFromName,
    parseDevIdBytes,
    ordCol,
    unOrdCol,
    hsvToRgb,
    rgbToHsv,
    rgbToHex,
    hexToRgb,
    buildPacket,
    verifyPacketChecksum,
    extractRxPackets,
    decodeTempC,
    decodeB1Packet,
    decodeB9Packet,
    buildLedPayload,
    computeShowDurationMs,
    compileNativeShowPayload,
    isNewerVersion,
    classifyPdRail,
    computeSoftStopSteps,
    parseLocaleNumber
  };
});
