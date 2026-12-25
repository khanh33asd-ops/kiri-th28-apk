/* =====================================================================
   KIRI TH28 PRO MAX — protocol.js (v2.1.0)
   Shared Protocol, LED Show Compiler, PD Classifier & Version Utilities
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
    { id: 2, vi: 'Đuổi màu động', en: 'Dynamic Chase', hasRgb: false, hasSpeed: true },
    { id: 3, vi: 'Đơn sắc tĩnh', en: 'Solid Color', hasRgb: true, hasSpeed: false },
    { id: 4, vi: 'Sóng đa sắc', en: 'Spectrum Wave', hasRgb: false, hasSpeed: true },
    { id: 5, vi: 'Nhịp thở 1 màu', en: 'Single Breath', hasRgb: true, hasSpeed: true },
    { id: 6, vi: 'Chuyển sắc êm', en: 'Smooth Glow', hasRgb: true, hasSpeed: true },
    { id: 7, vi: 'Bảy màu luân phiên', en: '7-Color Cycle', hasRgb: false, hasSpeed: true }
  ];

  // 10 Show phối màu T28 (tổng thời lượng chuẩn hóa, t28_dual_clash = 7.5s)
  const HYBRID_SHOWS = [
    {
      id: 't28_cyber_pulse',
      vi: 'Cyber Neon Pulse',
      en: 'Cyber Neon Pulse',
      descVi: 'Xanh neon & tím điện tử nhịp nhàng · 6,0s',
      descEn: 'Neon green & cyber violet pulse · 6.0s',
      accent: '#18D964',
      steps: [
        { led: 3, b0: 100, b2: 65, rgb: [24, 217, 100], ms: 1500, fade: 2 },
        { led: 3, b0: 95, b2: 65, rgb: [0, 230, 210], ms: 1500, fade: 2 },
        { led: 3, b0: 100, b2: 65, rgb: [138, 43, 226], ms: 1500, fade: 2 },
        { led: 3, b0: 95, b2: 65, rgb: [0, 200, 140], ms: 1500, fade: 2 }
      ],
      handoff: { led: 6, b0: 90, b2: 65, rgb: [24, 217, 100] }
    },
    {
      id: 't28_dual_clash',
      vi: 'Dual Clash Đỏ–Xanh',
      en: 'Dual Clash Red-Cyan',
      descVi: 'Đối lập Đỏ lửa & Xanh băng · 7,5s',
      descEn: 'Fiery red vs ice cyan clash · 7.5s',
      accent: '#FF3B30',
      steps: [
        { led: 3, b0: 100, b2: 80, rgb: [255, 40, 40], ms: 1250, fade: 1 },
        { led: 3, b0: 100, b2: 80, rgb: [0, 225, 255], ms: 1250, fade: 1 },
        { led: 3, b0: 100, b2: 80, rgb: [255, 95, 0], ms: 1250, fade: 1 },
        { led: 3, b0: 100, b2: 80, rgb: [0, 165, 255], ms: 1250, fade: 1 },
        { led: 3, b0: 100, b2: 80, rgb: [255, 20, 90], ms: 1250, fade: 1 },
        { led: 3, b0: 100, b2: 80, rgb: [20, 240, 180], ms: 1250, fade: 1 }
      ],
      handoff: { led: 5, b0: 90, b2: 70, rgb: [0, 225, 255] }
    },
    {
      id: 't28_aurora_wave',
      vi: 'Cực Quang Aurora',
      en: 'Northern Aurora',
      descVi: 'Dải cực quang lục – lam – tím · 9,0s',
      descEn: 'Emerald, cyan & violet aurora · 9.0s',
      accent: '#00E5A0',
      steps: [
        { led: 3, b0: 90, b2: 50, rgb: [16, 235, 130], ms: 2250, fade: 3 },
        { led: 3, b0: 90, b2: 50, rgb: [0, 195, 220], ms: 2250, fade: 3 },
        { led: 3, b0: 85, b2: 50, rgb: [120, 70, 255], ms: 2250, fade: 3 },
        { led: 3, b0: 90, b2: 50, rgb: [40, 240, 170], ms: 2250, fade: 3 }
      ],
      handoff: { led: 6, b0: 85, b2: 55, rgb: [16, 235, 130] }
    },
    {
      id: 't28_ice_frost',
      vi: 'Băng Giá Arctic',
      en: 'Arctic Frost',
      descVi: 'Trắng băng & xanh lạnh sâu · 7,2s',
      descEn: 'Glacier white & deep frost blue · 7.2s',
      accent: '#4CE0FF',
      steps: [
        { led: 3, b0: 95, b2: 55, rgb: [215, 248, 255], ms: 1800, fade: 2 },
        { led: 3, b0: 90, b2: 55, rgb: [60, 215, 255], ms: 1800, fade: 2 },
        { led: 3, b0: 85, b2: 55, rgb: [20, 130, 255], ms: 1800, fade: 2 },
        { led: 3, b0: 90, b2: 55, rgb: [120, 235, 255], ms: 1800, fade: 2 }
      ],
      handoff: { led: 5, b0: 85, b2: 55, rgb: [60, 215, 255] }
    },
    {
      id: 't28_plasma_storm',
      vi: 'Bão Plasma',
      en: 'Plasma Storm',
      descVi: 'Hồng magenta – tím – xanh điện · 6,4s',
      descEn: 'Magenta, electric violet & cyan · 6.4s',
      accent: '#E040FB',
      steps: [
        { led: 3, b0: 100, b2: 75, rgb: [255, 30, 170], ms: 1600, fade: 2 },
        { led: 3, b0: 100, b2: 75, rgb: [145, 45, 255], ms: 1600, fade: 2 },
        { led: 3, b0: 100, b2: 75, rgb: [0, 210, 255], ms: 1600, fade: 2 },
        { led: 3, b0: 100, b2: 75, rgb: [255, 70, 210], ms: 1600, fade: 2 }
      ],
      handoff: { led: 1, b0: 95, b2: 75, rgb: [255, 30, 170] }
    },
    {
      id: 't28_sunset_drift',
      vi: 'Hoàng Hôn Sunset',
      en: 'Sunset Drift',
      descVi: 'Cam cháy – vàng hổ phách – hồng · 8,4s',
      descEn: 'Warm amber, coral & sunset rose · 8.4s',
      accent: '#FF8A00',
      steps: [
        { led: 3, b0: 95, b2: 50, rgb: [255, 110, 20], ms: 2100, fade: 3 },
        { led: 3, b0: 95, b2: 50, rgb: [255, 185, 30], ms: 2100, fade: 3 },
        { led: 3, b0: 90, b2: 50, rgb: [255, 60, 100], ms: 2100, fade: 3 },
        { led: 3, b0: 90, b2: 50, rgb: [210, 50, 150], ms: 2100, fade: 3 }
      ],
      handoff: { led: 6, b0: 90, b2: 50, rgb: [255, 110, 20] }
    },
    {
      id: 't28_matrix_neon',
      vi: 'Matrix Xanh Neon',
      en: 'Matrix Neon',
      descVi: 'Xanh lá neon đặc trưng Piva/Kiri · 6,0s',
      descEn: 'Signature neon green matrix wave · 6.0s',
      accent: '#18D964',
      steps: [
        { led: 3, b0: 100, b2: 70, rgb: [24, 235, 95], ms: 1500, fade: 2 },
        { led: 3, b0: 65, b2: 70, rgb: [10, 160, 60], ms: 1500, fade: 2 },
        { led: 3, b0: 100, b2: 70, rgb: [110, 255, 80], ms: 1500, fade: 2 },
        { led: 3, b0: 85, b2: 70, rgb: [0, 215, 130], ms: 1500, fade: 2 }
      ],
      handoff: { led: 5, b0: 90, b2: 65, rgb: [24, 235, 95] }
    },
    {
      id: 't28_rgb_cinema',
      vi: 'Điện Ảnh RGB',
      en: 'RGB Cinema',
      descVi: 'Kết hợp cầu vồng phần cứng & màu mượt · 9,6s',
      descEn: 'Hardware rainbow blended with smooth hues · 9.6s',
      accent: '#34D399',
      steps: [
        { led: 1, b0: 95, b2: 65, rgb: [24, 217, 100], ms: 3200, fade: 0 },
        { led: 4, b0: 95, b2: 60, rgb: [0, 210, 255], ms: 3200, fade: 0 },
        { led: 7, b0: 95, b2: 60, rgb: [255, 120, 40], ms: 3200, fade: 0 }
      ],
      handoff: { led: 1, b0: 90, b2: 65, rgb: [24, 217, 100] }
    },
    {
      id: 't28_ember_glow',
      vi: 'Than Hồng Ember',
      en: 'Ember Glow',
      descVi: 'Đỏ thẫm & vàng cam ấm áp · 8,0s',
      descEn: 'Deep crimson & warm ember gold · 8.0s',
      accent: '#F97316',
      steps: [
        { led: 3, b0: 95, b2: 45, rgb: [255, 45, 15], ms: 2000, fade: 2 },
        { led: 3, b0: 70, b2: 45, rgb: [180, 25, 10], ms: 2000, fade: 2 },
        { led: 3, b0: 95, b2: 45, rgb: [255, 135, 15], ms: 2000, fade: 2 },
        { led: 3, b0: 80, b2: 45, rgb: [220, 65, 10], ms: 2000, fade: 2 }
      ],
      handoff: { led: 5, b0: 85, b2: 45, rgb: [255, 75, 15] }
    },
    {
      id: 't28_zen_breath',
      vi: 'Thư Giãn Zen',
      en: 'Zen Breath',
      descVi: 'Ánh sáng dịu êm cho ban đêm · 10,0s',
      descEn: 'Calm low-glare night ambient · 10.0s',
      accent: '#10B981',
      steps: [
        { led: 3, b0: 45, b2: 35, rgb: [20, 185, 130], ms: 2500, fade: 3 },
        { led: 3, b0: 35, b2: 35, rgb: [45, 150, 200], ms: 2500, fade: 3 },
        { led: 3, b0: 45, b2: 35, rgb: [80, 195, 165], ms: 2500, fade: 3 },
        { led: 3, b0: 35, b2: 35, rgb: [30, 165, 145], ms: 2500, fade: 3 }
      ],
      handoff: { led: 5, b0: 40, b2: 35, rgb: [20, 185, 130] }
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

  // ================= NATIVE LED SHOW COMPILER =================

  function computeShowDurationMs(show) {
    if (!show || !Array.isArray(show.steps)) return 0;
    return show.steps.reduce((acc, st) => acc + Math.max(0, Number(st.ms || st.dur || 0)), 0);
  }

  function compileNativeShowPayload(show, opts) {
    const o = opts || {};
    const ord = o.ord || 'RGB';
    const devId = o.devId || '';
    const masterB0 = clamp(o.masterB0 !== undefined ? o.masterB0 : 100, 0, 100);
    const speed = clamp(o.speed !== undefined ? o.speed : 1.0, 0.4, 2.5);
    const noStrobe = Boolean(o.noStrobe);
    const loop = o.loop !== false;
    const startIdx = Math.max(0, Math.floor(Number(o.stepIdx || 0)));

    const srcSteps = Array.isArray(show?.steps) ? show.steps : [];
    const compiled = [];
    let seq = 1;

    for (let i = 0; i < srcSteps.length; i++) {
      const cur = srcSteps[i];
      const prev = i > 0 ? srcSteps[i - 1] : srcSteps[srcSteps.length - 1];
      const ledId = clamp(cur.led ?? 3, 0, 255);
      const effB0 = clamp(Math.round((cur.b0 ?? 100) * (masterB0 / 100)), 0, 100);
      const effB2 = clamp(Math.round(cur.b2 ?? 65), 0, 100);
      const rawMs = Math.max(120, Math.round(Number(cur.ms || cur.dur || 1000) / speed));
      const totalStepMs = noStrobe ? Math.max(320, rawMs) : rawMs;

      const wantFade = Number(cur.fade || 0);
      const canFade = wantFade > 0
        && RGB_LED_IDS.has(ledId)
        && prev && RGB_LED_IDS.has(clamp(prev.led ?? 3, 0, 255))
        && Array.isArray(cur.rgb) && Array.isArray(prev.rgb);

      const fadeFrames = canFade ? Math.min(noStrobe ? 4 : 3, Math.max(1, Math.floor(wantFade))) : 0;
      const prevB0 = clamp(Math.round((prev?.b0 ?? 100) * (masterB0 / 100)), 0, 100);

      if (fadeFrames > 0) {
        const subCount = fadeFrames + 1;
        const perFrameMs = Math.max(noStrobe ? 240 : 120, Math.round(totalStepMs / subCount));
        for (let f = 1; f <= subCount; f++) {
          const ratio = f / subCount;
          const interpRgb = [
            Math.round(prev.rgb[0] + (cur.rgb[0] - prev.rgb[0]) * ratio),
            Math.round(prev.rgb[1] + (cur.rgb[1] - prev.rgb[1]) * ratio),
            Math.round(prev.rgb[2] + (cur.rgb[2] - prev.rgb[2]) * ratio)
          ];
          const interpB0 = Math.round(prevB0 + (effB0 - prevB0) * ratio);
          const pl = buildLedPayload(interpB0, ledId, effB2, interpRgb, ord);
          const pkt = buildPacket(0xB7, pl, { devId, seq: seq++, ts: seq * 17 });
          compiled.push({ hex: bytesToHex(pkt), ms: perFrameMs });
        }
      } else {
        const pl = buildLedPayload(effB0, ledId, effB2, cur.rgb || [24, 217, 100], ord);
        const pkt = buildPacket(0xB7, pl, { devId, seq: seq++, ts: seq * 17 });
        compiled.push({ hex: bytesToHex(pkt), ms: totalStepMs });
      }
    }

    let handoffHex = '';
    if (show?.handoff) {
      const h = show.handoff;
      const hb0 = clamp(Math.round((h.b0 ?? 90) * (masterB0 / 100)), 0, 100);
      const hPl = buildLedPayload(hb0, h.led ?? 6, h.b2 ?? 65, h.rgb || [24, 217, 100], ord);
      handoffHex = bytesToHex(buildPacket(0xB7, hPl, { devId, seq: seq++, ts: 0x1234 }));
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
