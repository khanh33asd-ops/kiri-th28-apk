import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const protoCode = fs.readFileSync(new URL('../www/protocol.js', import.meta.url), 'utf8');
const sandbox = { console };
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
new Function('window', 'self', 'globalThis', protoCode).call(sandbox, sandbox, sandbox, sandbox);
const P = sandbox.KiriProtocol || sandbox.window.KiriProtocol;

test('buildPacket creates valid frame with checksum', () => {
  const pkt = P.buildPacket(0xB4, [0x01]);
  assert.equal(pkt.length, 15);
  assert.equal(pkt[0], 0x6A);
  assert.equal(pkt[1], 0xB4);
  assert.equal(pkt[8], 5);
  let sum = 0;
  for (let i = 9; i < 14; i++) sum = (sum + pkt[i]) & 0xFF;
  assert.equal(pkt[14], (0xFF - sum) & 0xFF);
  assert.equal(P.verifyPacketChecksum(pkt).ok, true);
});

test('decodeB1Packet parses temp, volt, power and mode', () => {
  // 19°C theo offset 0x40 (-64) => 19 + 64 = 83 (0x53)
  const pkt = P.buildPacket(0xB1, [0x00, 0x01, 0x12, 83, 65, 121, 0x00, 24]);
  assert.equal(pkt.length, 22);
  const d = P.decodeB1Packet(pkt, { tempEncoding: 'offset40', tempCal: 0 });
  assert.equal(d.ok, true);
  assert.equal(d.pwr, true);
  assert.equal(d.mode, 0x12);
  assert.equal(d.temp, 19);
  assert.equal(d.level, 65);
  assert.equal(d.volt, 12.1);
  assert.equal(d.pwrW, 24);
});

test('decodeB1Packet supports int8 temp encoding', () => {
  const pkt = P.buildPacket(0xB1, [0x00, 0x01, 0x13, 252, 100, 120, 0x00, 30]);
  const d = P.decodeB1Packet(pkt, { tempEncoding: 'int8', tempCal: 0 });
  assert.equal(d.ok, true);
  assert.equal(d.temp, -4);
});

test('ordCol maps RGB to GRB/BGR correctly', () => {
  assert.deepEqual(P.ordCol([10, 20, 30], 'RGB'), [10, 20, 30]);
  assert.deepEqual(P.ordCol([10, 20, 30], 'GRB'), [20, 10, 30]);
  assert.deepEqual(P.ordCol([10, 20, 30], 'BGR'), [30, 20, 10]);
});

test('classifyPdRail classifies 5V/9V/12V with hysteresis', () => {
  assert.equal(P.classifyPdRail(5.1, 0), 5);
  assert.equal(P.classifyPdRail(9.0, 0), 9);
  assert.equal(P.classifyPdRail(12.1, 0), 12);
  assert.equal(P.classifyPdRail(11.2, 12), 12);
});

test('computeSoftStopSteps only steps down below current power', () => {
  assert.deepEqual(P.computeSoftStopSteps(100), [60, 35, 15]);
  assert.deepEqual(P.computeSoftStopSteps(65), [35, 15]);
  assert.deepEqual(P.computeSoftStopSteps(35), [15]);
  assert.deepEqual(P.computeSoftStopSteps(10), []);
});

test('parseLocaleNumber handles comma and dot decimals', () => {
  assert.equal(P.parseLocaleNumber('0,6', 1), 0.6);
  assert.equal(P.parseLocaleNumber('4.5', 1), 4.5);
  assert.equal(P.parseLocaleNumber('abc', 9), 9);
});

test('isNewerVersion compares semver properly', () => {
  assert.equal(P.isNewerVersion('v2.2.0', '2.1.0'), true);
  assert.equal(P.isNewerVersion('2.1.0', '2.1.0'), false);
  assert.equal(P.isNewerVersion('2.0.9', '2.1.0'), false);
});
