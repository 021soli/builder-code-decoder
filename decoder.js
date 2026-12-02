/**
 * Base Builder Codes (ERC-8021) decoder and builder. No dependencies.
 * Works in the browser (window.BuilderCode) and in Node (require).
 *
 * Schema 0 layout, at the end of the data it is attached to:
 *
 *   [ codes (ASCII, comma-separated) ][ codesLength: 1 byte ][ schemaId: 1 byte = 0x00 ][ marker: 16 bytes ]
 *
 * The marker is 0x8021 repeated 8 times. Other schema ids exist for custom attribution;
 * this tool reports them as "found, not decoded" instead of guessing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BuilderCode = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MARKER = '8021'.repeat(8); // 16 bytes, as hex without 0x
  const hex2 = (n) => n.toString(16).padStart(2, '0');

  /** Accepts "0x..." or bare hex, with optional whitespace. Returns lowercase hex without 0x. */
  function normalizeHex(input) {
    if (typeof input !== 'string') throw new TypeError('Input must be a string');
    let s = input.replace(/\s+/g, '');
    if (s.startsWith('0x') || s.startsWith('0X')) s = s.slice(2);
    if (!/^[0-9a-fA-F]*$/.test(s)) throw new Error('Input is not hexadecimal. Use only 0-9 and a-f.');
    if (s.length % 2 !== 0) throw new Error('Input has an odd number of hex digits.');
    return s.toLowerCase();
  }

  function normalizeCodes(codes) {
    const list = (Array.isArray(codes) ? codes : String(codes).split(',')).map((c) => String(c).trim());
    if (!list.length || list.some((c) => c === '')) throw new Error('Enter at least one builder code, with no empty entries.');
    for (const c of list) {
      if (!/^[\x21-\x2b\x2d-\x7e]+$/.test(c)) throw new Error(`"${c}" has characters that are not allowed (use printable ASCII, no spaces or commas).`);
    }
    const joined = list.join(',');
    if (joined.length > 255) throw new Error('Codes are too long. The total must be 255 characters or fewer.');
    return list;
  }

  /** Build the suffix for one code or several. Returns 0x-prefixed hex. */
  function buildSuffix(codes) {
    const joined = normalizeCodes(codes).join(',');
    const codesHex = Array.from(joined, (ch) => hex2(ch.charCodeAt(0))).join('');
    return '0x' + codesHex + hex2(joined.length) + '00' + MARKER;
  }

  /** Append the suffix to calldata. Data that already ends with an ERC-8021 marker is returned unchanged. */
  function appendSuffix(data, codes) {
    const base = !data || data === '0x' ? '' : normalizeHex(data);
    if (base.endsWith(MARKER)) return '0x' + base;
    return '0x' + base + buildSuffix(codes).slice(2);
  }

  /**
   * Decode the suffix whose marker starts at hex index `markerStart`.
   * Returns null when the bytes before the marker cannot be a suffix.
   */
  function decodeAt(hex, markerStart) {
    const markerEnd = markerStart + MARKER.length;
    if (markerStart < 2) return null;
    const schemaId = parseInt(hex.slice(markerStart - 2, markerStart), 16);

    if (schemaId !== 0) {
      return { schemaId, supported: false, start: markerStart - 2, end: markerEnd, codes: [], raw: hex.slice(markerStart - 2, markerEnd) };
    }
    if (markerStart < 4) return null;
    const codesLength = parseInt(hex.slice(markerStart - 4, markerStart - 2), 16);
    const codesStart = markerStart - 4 - codesLength * 2;
    if (codesLength === 0 || codesStart < 0) return null;

    const codesHex = hex.slice(codesStart, markerStart - 4);
    let text = '';
    for (let i = 0; i < codesHex.length; i += 2) {
      const b = parseInt(codesHex.slice(i, i + 2), 16);
      if (b < 0x21 || b > 0x7e) { if (b !== 0x2c) return null; } // printable ASCII or the comma separator
      text += String.fromCharCode(b);
    }
    const codes = text.split(',');
    if (codes.some((c) => c === '')) return null;
    return { schemaId: 0, supported: true, codes, start: codesStart, end: markerEnd, raw: hex.slice(codesStart, markerEnd) };
  }

  /**
   * Find every ERC-8021 suffix in the data. It checks the very end first, then scans the whole
   * input, because a suffix inside a smart-wallet user operation is not at the end of the transaction input.
   * Positions are reported in bytes.
   */
  function findSuffixes(input) {
    const hex = normalizeHex(input);
    const found = [];
    for (let i = 0; i + MARKER.length <= hex.length; i += 2) {
      if (hex.startsWith(MARKER, i)) {
        const d = decodeAt(hex, i);
        if (d) {
          found.push({
            schemaId: d.schemaId, supported: d.supported, codes: d.codes,
            startByte: d.start / 2, endByte: d.end / 2, atEnd: d.end === hex.length,
            suffix: '0x' + d.raw
          });
          i = d.end - 2; // continue after this suffix
        }
      }
    }
    return found;
  }

  /** The 4-byte function selector at the start of the data, or null if the data is shorter than 4 bytes. */
  function selectorOf(input) {
    const hex = normalizeHex(input);
    return hex.length >= 8 ? '0x' + hex.slice(0, 8) : null;
  }

  return { MARKER, normalizeHex, normalizeCodes, buildSuffix, appendSuffix, decodeAt, findSuffixes, selectorOf };
});
