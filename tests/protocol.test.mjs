import test from 'node:test';
import assert from 'node:assert/strict';

const DEFAULT_DEV_ID = [0x0A, 0x03, 0x00, 0x00, 0x27, 0x96];
const COLOR_ORDERS = ['RGB', 'GRB', 'BGR', 'RBG', 'GBR', 'BRG'];

function ordCol([r, g, b], o) {
  switch (o) {
    case 'GRB': return [g, r, b];
    case 'BGR': return [b, g, r];
    case 'RBG': return [r, b, g];
    case 'GBR': return [g, b, r];
    case 'BRG': return [b, r, g];
    default: return [r, g, b];
  }
}

function unOrdCol([c0, c1, c2], o) {
  switch (o) {
    case 'GRB': return [c1, c0, c2];
    case 'BGR': return [c2, c1, c0];
    case 'RBG': return [c0, c2, c1];
    case 'GBR': return [c2, c0, c1];
    case 'BRG': return [c1, c2, c0];
    default: return [c0, c1, c2];
  }
}

function buildPacket(cmd, extra = [], devId = DEFAULT_DEV_ID, seq = 1, ts = 0x1234) {
  const pl = [0x01, seq & 0xFF, (ts >> 8) & 0xFF, ts & 0xFF, ...extra.map(v => v & 0xFF)];
  const sum = pl.reduce((acc, v) => (acc + v) & 0xFF, 0);
  const cs = (0xFF - sum) & 0xFF;
  return new Uint8Array([0x6A, cmd & 0xFF, ...devId, pl.length, ...pl, cs]);
}

function verifyPacketChecksum(pkt, devId = DEFAULT_DEV_ID) {
  if (!pkt || pkt.length < 10 || pkt[0] !== 0x6A) return false;
  const plLen = pkt[8];
  if (pkt.length !== 10 + plLen) return false;
  for (let i = 0; i < 6; i++) {
    if (pkt[2 + i] !== devId[i]) return false;
  }
  let sum = 0;
  for (let i = 9; i < 9 + plLen; i++) sum = (sum + pkt[i]) & 0xFF;
  return pkt[9 + plLen] === ((0xFF - sum) & 0xFF);
}

const COOLER_NAME_RE = /th28|kiri|piva|^DS[0-9a-fA-F]{12}$/i;

function parseSemver(v) {
  const clean = String(v || '').trim().replace(/^v/i, '');
  const [core, pre = ''] = clean.split('-');
  const nums = core.split('.').map(n => parseInt(n, 10) || 0);
  while (nums.length < 3) nums.push(0);
  return { nums, pre };
}

function isNewerVersion(remote, local) {
  const a = parseSemver(remote), b = parseSemver(local);
  for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] > b.nums[i];
  if (b.pre && !a.pre) return true;
  if (!b.pre && a.pre) return false;
  return a.pre > b.pre;
}

test('buildPacket & verifyPacketChecksum for B1, B9, custom devId', () => {
  const b1 = buildPacket(0xB1, [0x00, 0x01, 0x15, 58, 85, 120, 0x00, 27]);
  assert.equal(b1.length, 22);
  assert.equal(verifyPacketChecksum(b1), true);

  const b9 = buildPacket(0xB9, [100, 6, 74, 255, 42, 60]);
  assert.equal(b9.length, 20);
  assert.equal(verifyPacketChecksum(b9), true);

  const tamperedCs = new Uint8Array(b1);
  tamperedCs[tamperedCs.length - 1] ^= 0x01;
  assert.equal(verifyPacketChecksum(tamperedCs), false);

  const wrongDevId = new Uint8Array(b1);
  wrongDevId[7] ^= 0xFF;
  assert.equal(verifyPacketChecksum(wrongDevId), false);

  const customDev = [0x11, 0x22, 0x33, 0x44, 0x55, 0x66];
  const pktCustom = buildPacket(0xB4, [0x01], customDev);
  assert.equal(verifyPacketChecksum(pktCustom, customDev), true);
  assert.equal(verifyPacketChecksum(pktCustom, DEFAULT_DEV_ID), false);
});

test('ordCol / unOrdCol round-trip for all 6 RGB byte orders', () => {
  const sample = [17, 134, 249];
  for (const ord of COLOR_ORDERS) {
    const encoded = ordCol(sample, ord);
    assert.deepEqual(unOrdCol(encoded, ord), sample, `Failed round-trip for ${ord}`);
  }
});

test('BLE cooler name matching includes DS<12hex>', () => {
  assert.equal(COOLER_NAME_RE.test('DS0A0300002796'), true);
  assert.equal(COOLER_NAME_RE.test('ds0a0300002796'), true);
  assert.equal(COOLER_NAME_RE.test('Kiri TH28 Pro'), true);
  assert.equal(COOLER_NAME_RE.test('Piva-Cooler'), true);
  assert.equal(COOLER_NAME_RE.test('DS12345'), false);
  assert.equal(COOLER_NAME_RE.test('Mi Band 8'), false);
});

test('isNewerVersion handles semver and prerelease tags', () => {
  assert.equal(isNewerVersion('v2.0.1', '2.0.0'), true);
  assert.equal(isNewerVersion('v2.0.0', '2.0.0-beta.1'), true);
  assert.equal(isNewerVersion('v2.0.0-beta.2', '2.0.0'), false);
  assert.equal(isNewerVersion('v1.9.9', '2.0.0'), false);
});
