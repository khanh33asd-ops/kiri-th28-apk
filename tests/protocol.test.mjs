import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const proto = require('../www/protocol.js');

test('buildPacket + verifyPacketChecksum: valid & corrupted packets', () => {
  const pkt = proto.buildPacket(0xB4, [0x01], {
    devId: '0A0300002796',
    seq: 0x05,
    ts: 0x1234
  });
  assert.equal(pkt[0], 0x6A);
  assert.equal(pkt[1], 0xB4);
  assert.equal(pkt[8], 5);
  assert.equal(pkt.length, 15);
  assert.deepEqual(proto.verifyPacketChecksum(pkt), { ok: true, reason: '' });

  const badCs = Uint8Array.from(pkt);
  badCs[badCs.length - 1] ^= 0xFF;
  assert.deepEqual(proto.verifyPacketChecksum(badCs), { ok: false, reason: 'cs' });

  const badDev = proto.verifyPacketChecksum(pkt, {
    strictDevId: true,
    expectedDevId: '112233445566'
  });
  assert.deepEqual(badDev, { ok: false, reason: 'devId' });
});

test('extractRxPackets: reassembles fragmented chunks with leading noise', () => {
  const p1 = proto.buildPacket(0xB1, [0, 1, 0x12, 55, 65, 120, 0, 24], { seq: 1, ts: 10 });
  const p2 = proto.buildPacket(0xB9, [90, 6, 65, 24, 217, 100], { seq: 2, ts: 20 });

  const stream = new Uint8Array(3 + p1.length + p2.length);
  stream.set([0x00, 0xFF, 0x55], 0);
  stream.set(p1, 3);
  stream.set(p2, 3 + p1.length);

  // Tách luồng làm 2 mảnh cắt ngang giữa p1 và p2
  const cut = 3 + 12;
  const first = proto.extractRxPackets(stream.slice(0, cut));
  assert.equal(first.packets.length, 0);
  assert.ok(first.remainder.length > 0);

  const combined = new Uint8Array(first.remainder.length + (stream.length - cut));
  combined.set(first.remainder, 0);
  combined.set(stream.slice(cut), first.remainder.length);

  const second = proto.extractRxPackets(combined);
  assert.equal(second.packets.length, 2);
  assert.equal(second.remainder.length, 0);
  assert.equal(second.packets[0][1], 0xB1);
  assert.equal(second.packets[1][1], 0xB9);
});

test('decodeTempC & decodeB1Packet: offset40 (0x40 = 64), int8, tempCal', () => {
  assert.equal(proto.decodeTempC(64, { tempEncoding: 'offset40', tempCal: 0 }), 0);
  assert.equal(proto.decodeTempC(59, { tempEncoding: 'offset40', tempCal: 0 }), -5);
  assert.equal(proto.decodeTempC(65, { tempEncoding: 'offset40', tempCal: 1.5 }), 2.5);
  assert.equal(proto.decodeTempC(251, { tempEncoding: 'int8', tempCal: 0 }), -5);

  const b1 = proto.buildPacket(0xB1, [0x00, 0x01, 0x13, 70, 100, 121, 0x00, 34], {
    devId: 'AABBCCDDEEFF'
  });
  const dec = proto.decodeB1Packet(b1, { tempEncoding: 'offset40', tempCal: 0 });
  assert.equal(dec.ok, true);
  assert.equal(dec.devIdHex, 'AABBCCDDEEFF');
  assert.equal(dec.pwr, true);
  assert.equal(dec.mode, 0x13);
  assert.equal(dec.temp, 6);
  assert.equal(dec.level, 100);
  assert.equal(dec.volt, 12.1);
  assert.equal(dec.pwrW, 34);
});

test('buildLedPayload, decodeB9Packet & 6 color orders (supports hidden mode >= 0x08)', () => {
  const srcRgb = [10, 120, 240];
  for (const ord of proto.COLOR_ORDERS) {
    const mapped = proto.ordCol(srcRgb, ord);
    assert.deepEqual(proto.unOrdCol(mapped, ord), srcRgb);
  }

  const plRgb = proto.buildLedPayload(85, 3, 50, [24, 217, 100], 'GRB');
  assert.deepEqual(plRgb, [85, 3, 50, 217, 24, 100]);

  const plNonRgb = proto.buildLedPayload(85, 1, 70, [24, 217, 100], 'RGB');
  assert.deepEqual(plNonRgb, [85, 1, 70]);

  // Kiểm tra B9 không kẹp ledId >= 0x08 (mode ẩn)
  const b9Hidden = proto.buildPacket(0xB9, [80, 0x0E, 60]);
  const decHidden = proto.decodeB9Packet(b9Hidden, { ord: 'RGB' });
  assert.equal(decHidden.ok, true);
  assert.equal(decHidden.ledId, 0x0E);
  assert.equal(decHidden.b0, 80);
});

test('HYBRID_SHOWS durations & compileNativeShowPayload', () => {
  assert.equal(proto.HYBRID_SHOWS.length, 10);
  const dual = proto.HYBRID_SHOWS.find(s => s.id === 't28_dual_clash');
  assert.ok(dual);
  assert.equal(proto.computeShowDurationMs(dual), 7500);

  const compiled = proto.compileNativeShowPayload(dual, {
    ord: 'GRB',
    devId: '0A0300002796',
    masterB0: 50,
    speed: 1.0,
    noStrobe: true,
    loop: true
  });
  assert.equal(compiled.id, 't28_dual_clash');
  assert.ok(compiled.steps.length >= dual.steps.length);
  assert.ok(compiled.handoffHex.length > 0);

  for (const st of compiled.steps) {
    assert.ok(st.ms >= 240);
    const bytes = proto.parseHexBytes(st.hex);
    assert.equal(proto.verifyPacketChecksum(bytes).ok, true);
    assert.equal(bytes[1], 0xB7);
  }
  const handoffBytes = proto.parseHexBytes(compiled.handoffHex);
  assert.equal(proto.verifyPacketChecksum(handoffBytes).ok, true);
});

test('isNewerVersion handles standard semver and prerelease tags', () => {
  assert.equal(proto.isNewerVersion('2.1.0', '2.0.0'), true);
  assert.equal(proto.isNewerVersion('v2.1.0', '2.1.0'), false);
  assert.equal(proto.isNewerVersion('2.0.9', '2.1.0'), false);
  assert.equal(proto.isNewerVersion('2.1.0', '2.1.0-beta.1'), true);
  assert.equal(proto.isNewerVersion('2.1.0-beta.1', '2.1.0'), false);
  assert.equal(proto.isNewerVersion('2.1.0-beta.2', '2.1.0-beta.1'), true);
  assert.equal(proto.isNewerVersion('2.1.0-rc.1', '2.1.0-beta.9'), true);
});

test('classifyPdRail avoids 13.5V/13.6V false splitting between 12V and 15V PD', () => {
  assert.equal(proto.classifyPdRail(5.1, 0), 5);
  assert.equal(proto.classifyPdRail(9.0, 0), 9);
  assert.equal(proto.classifyPdRail(12.2, 0), 12);
  assert.equal(proto.classifyPdRail(13.5, 12), 12);
  assert.equal(proto.classifyPdRail(13.6, 12), 12);
  assert.equal(proto.classifyPdRail(15.0, 12), 15);
  assert.equal(proto.classifyPdRail(13.8, 15), 15);
  assert.equal(proto.classifyPdRail(19.8, 15), 20);
});

test('computeSoftStopSteps never jumps upward & parseLocaleNumber accepts comma', () => {
  assert.deepEqual(proto.computeSoftStopSteps(100), [60, 35, 15]);
  assert.deepEqual(proto.computeSoftStopSteps(50), [35, 15]);
  assert.deepEqual(proto.computeSoftStopSteps(20), []);
  assert.deepEqual(proto.computeSoftStopSteps(25), [15]);

  assert.equal(proto.parseLocaleNumber('0,6', 0.5), 0.6);
  assert.equal(proto.parseLocaleNumber('0.75', 0.5), 0.75);
  assert.equal(proto.normalizeUuid('ffe0'), '0000ffe0-0000-1000-8000-00805f9b34fb');
  assert.equal(proto.extractDevIdFromName('DS0a0300002796'), '0A0300002796');
});
