# Builder Code Decoder

A small web tool and library to **find and decode Base Builder Codes** ([ERC-8021](https://docs.base.org/specifications/builder-codes/overview)) in transaction data. Use it to check that your app really attaches its code, or to build the suffix for a code.

- Paste a **transaction hash** (it is looked up on Base or Base Sepolia) or the **calldata** itself.
- See the code(s), the schema, where the suffix sits, and the colour-coded bytes.
- Build the suffix for one or several codes, with or without existing calldata.
- Runs fully in the browser. No build step, no dependencies.

| File | What it is |
|------|------------|
| [`index.html`](index.html) | The web page |
| [`decoder.js`](decoder.js) | The decoder and builder (works in the browser and in Node) |
| [`test/decoder.test.js`](test/decoder.test.js) | 16 tests (`npm test`) |

## Use the page

Open `index.html` in a browser, or host the folder (for example with GitHub Pages). Keep `decoder.js` next to `index.html`.

You can link straight to a result: `index.html?tx=0x…&network=base` (or `baseSepolia`).

Where to find a transaction's input data: on the block explorer, open the transaction, then "More details" and "Input data" (choose the original, not the decoded view).

## Use the library

```js
const BC = require('./decoder.js');       // in a browser page: window.BuilderCode

BC.buildSuffix('bc_xxxxxxxx');            // '0x…' suffix for one code
BC.buildSuffix(['baseapp', 'morpho']);    // several codes
BC.appendSuffix(calldata, 'bc_xxxxxxxx'); // calldata + suffix (never appended twice)

BC.findSuffixes(calldataOrTxInput);
// [{ schemaId: 0, supported: true, codes: ['bc_xxxxxxxx'], startByte: 36, endByte: 65, atEnd: true, suffix: '0x…' }]
```

## What it decodes

Schema 0, the layout Base documents for Builder Codes, at the end of the data it is attached to:

```
[ codes ][ codes length: 1 byte ][ schemaId: 0x00 ][ marker: 0x8021 × 8 (16 bytes) ]
```

- Several codes are one comma-separated string (`baseapp,morpho`), with the total length in the length byte.
- A marker with another schema id is reported as "found, not decoded". The tool does not guess at layouts it does not know.
- It looks at the end of the data first, then **scans the whole input**. A suffix added to a smart-wallet user operation sits inside the call data, not at the end of the transaction input, so the scan finds it there too.
- Bytes before the marker must look like a real suffix (printable ASCII codes, a sensible length). Random data that happens to contain the marker is ignored.

Checked against: the example `baseapp` from the public ERC-8021 explainer, and the suffix for `bc_7abs5d4z` used in the Base Arcade games.

## Limits

- Only schema 0 is decoded.
- It shows what is in the data. It does not check that a code is registered on base.dev, or that Base counts the transaction for attribution.
- If a wallet adds its own suffix in front of yours, both are found when they sit in different places in the input. How wallets should combine suffixes is described in Base's [wallet developer guide](https://docs.base.org/specifications/builder-codes/for-wallet-developers).
- A transaction hash is looked up through public RPC endpoints, which can be slow or rate limited. If it fails, paste the calldata instead.

## Test

```bash
npm test
```

The tests cover known vectors, several codes, round trips, a suffix in the middle of larger data, ordinary calldata, an unknown schema, malformed lengths and non-text codes, input with `0x`, uppercase and spaces, and invalid codes. The page was also tested in a browser with a mocked RPC: examples, a transaction hash with and without a code, a missing transaction, bad input, the build section, share links, and a code made of HTML that is shown as text.

## License

[MIT](LICENSE)
