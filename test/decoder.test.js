const { test } = require('node:test');
const assert = require('node:assert/strict');
const BC = require('../decoder.js');

const MARKER = '80218021802180218021802180218021';

test('builds the known suffix for bc_7abs5d4z', () => {
  assert.equal(BC.buildSuffix('bc_7abs5d4z'), '0x62635f376162733564347a0b00' + MARKER);
});

test('matches the example in the public ERC-8021 explainer ("baseapp")', () => {
  assert.equal(BC.buildSuffix('baseapp'), '0x62617365617070070080218021802180218021802180218021');
});

test('encodes several codes with a comma and a combined length', () => {
  // baseapp,morpho = 7 + 1 + 6 = 14 bytes (0x0e)
  assert.equal(BC.buildSuffix(['baseapp', 'morpho']), '0x' + '62617365617070' + '2c' + '6d6f7270686f' + '0e' + '00' + MARKER);
  assert.equal(BC.buildSuffix('baseapp, morpho'), BC.buildSuffix(['baseapp', 'morpho']));
});

test('appends to calldata and never double-appends', () => {
  const call = '0xa9059cbb' + '0'.repeat(64);
  const once = BC.appendSuffix(call, 'bc_demo1234');
  assert.ok(once.startsWith(call));
  assert.equal(BC.appendSuffix(once, 'bc_demo1234'), once);
  assert.equal(BC.appendSuffix('0x', 'bc_demo1234'), BC.buildSuffix('bc_demo1234'));
  assert.equal(BC.appendSuffix(undefined, 'bc_demo1234'), BC.buildSuffix('bc_demo1234'));
});

test('decodes a suffix at the end of calldata', () => {
  const data = BC.appendSuffix('0xa9059cbb' + '1'.repeat(64), 'bc_7abs5d4z');
  const [s] = BC.findSuffixes(data);
  assert.deepEqual(s.codes, ['bc_7abs5d4z']);
  assert.equal(s.schemaId, 0);
  assert.equal(s.supported, true);
  assert.equal(s.atEnd, true);
  assert.equal(s.startByte, 4 + 32);            // right after the original call
  assert.equal(s.endByte, 4 + 32 + 11 + 2 + 16);
});

test('decodes several codes', () => {
  const [s] = BC.findSuffixes(BC.appendSuffix('0x1234', ['baseapp', 'morpho']));
  assert.deepEqual(s.codes, ['baseapp', 'morpho']);
});

test('decodes a suffix with no original calldata (plain transfer)', () => {
  const [s] = BC.findSuffixes(BC.buildSuffix('bc_demo1234'));
  assert.deepEqual(s.codes, ['bc_demo1234']);
  assert.equal(s.startByte, 0);
});

test('finds a suffix in the middle of larger data (for example a user operation)', () => {
  const inner = BC.appendSuffix('0xdeadbeef', 'bc_demo1234').slice(2);
  const padded = inner + '00'.repeat(32 - (inner.length / 2) % 32);   // ABI-style padding
  const data = '0x1fad948c' + '11'.repeat(64) + padded + 'ff'.repeat(65);
  const found = BC.findSuffixes(data);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].codes, ['bc_demo1234']);
  assert.equal(found[0].atEnd, false);
});

test('finds nothing in ordinary calldata', () => {
  assert.deepEqual(BC.findSuffixes('0xa9059cbb' + 'ab'.repeat(64)), []);
  assert.deepEqual(BC.findSuffixes('0x'), []);
});

test('reports an unknown schema instead of guessing', () => {
  const data = '0x1234' + '010203' + '01' + MARKER; // schemaId 0x01
  const [s] = BC.findSuffixes(data);
  assert.equal(s.schemaId, 1);
  assert.equal(s.supported, false);
  assert.deepEqual(s.codes, []);
});

test('ignores a marker with a nonsense length in front of it', () => {
  // length byte says 50 bytes of codes, but there is only a little data before it
  assert.deepEqual(BC.findSuffixes('0x6162' + '32' + '00' + MARKER), []);
  // zero-length codes
  assert.deepEqual(BC.findSuffixes('0x' + '00' + '00' + MARKER), []);
});

test('ignores a marker whose "codes" are not printable text', () => {
  assert.deepEqual(BC.findSuffixes('0x' + '0102030405' + '05' + '00' + MARKER), []);
});

test('accepts input with a 0x prefix, uppercase, and whitespace', () => {
  const s = BC.buildSuffix('bc_demo1234');
  assert.deepEqual(BC.findSuffixes('  ' + s.toUpperCase().replace('0X', '0x') + '\n')[0].codes, ['bc_demo1234']);
  assert.deepEqual(BC.findSuffixes(s.slice(2))[0].codes, ['bc_demo1234']);
});

test('rejects bad hex input with a clear message', () => {
  assert.throws(() => BC.findSuffixes('0xzz'), /not hexadecimal/);
  assert.throws(() => BC.findSuffixes('0xabc'), /odd number/);
});

test('rejects invalid codes', () => {
  assert.throws(() => BC.buildSuffix(''), /at least one/);
  assert.throws(() => BC.buildSuffix('bad code'), /not allowed/);
  assert.throws(() => BC.buildSuffix('bc_é'), /not allowed/);
  assert.throws(() => BC.buildSuffix('a,,b'), /empty/);
  assert.throws(() => BC.buildSuffix('x'.repeat(256)), /too long/);
  BC.buildSuffix('x'.repeat(255));
});

test('round trip for many codes', () => {
  for (const codes of [['a'], ['bc_7abs5d4z'], ['one', 'two', 'three'], ['x'.repeat(100), 'y'.repeat(100)]]) {
    const [s] = BC.findSuffixes(BC.appendSuffix('0xcafe', codes));
    assert.deepEqual(s.codes, codes);
  }
});
