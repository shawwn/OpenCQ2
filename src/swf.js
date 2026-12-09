// Minimal SWF reader: pulls embedded binary data and bitmaps out of a SWF the
// player supplies. Runs entirely on the player's device.

const TAG_END = 0;
const TAG_DEFINE_BITS_JPEG2 = 21;
const TAG_DEFINE_BITS_JPEG3 = 35;
const TAG_SYMBOL_CLASS = 76;
const TAG_DEFINE_BINARY_DATA = 87;
const TAG_DEFINE_SOUND = 14;

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress the SWF (no DecompressionStream).');
  }
  const ds = new DecompressionStream('deflate');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readSwf(buffer) {
  let bytes = new Uint8Array(buffer);
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
  if (sig === 'CWS') {
    const body = await inflate(bytes.subarray(8));
    const full = new Uint8Array(8 + body.length);
    full.set(bytes.subarray(0, 8));
    full.set(body, 8);
    bytes = full;
  } else if (sig === 'ZWS') {
    throw new Error('LZMA compressed SWFs are not supported. Re-save it as zlib (CWS) or uncompressed.');
  } else if (sig !== 'FWS') {
    throw new Error('That file is not a SWF.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8;
  const nbits = bytes[p] >> 3;
  p += Math.ceil((5 + nbits * 4) / 8);
  p += 4; // frame rate + frame count

  const blobsById = new Map();
  const classes = new Map(); // className -> charId
  while (p + 2 <= bytes.length) {
    const head = view.getUint16(p, true);
    p += 2;
    const code = head >> 6;
    let len = head & 0x3f;
    if (len === 0x3f) {
      len = view.getUint32(p, true);
      p += 4;
    }
    const start = p;
    p += len;
    if (code === TAG_END) break;
    if (code === TAG_DEFINE_BINARY_DATA) {
      const id = view.getUint16(start, true);
      blobsById.set(id, { kind: 'bin', data: bytes.subarray(start + 6, start + len) });
    } else if (code === TAG_DEFINE_BITS_JPEG2) {
      const id = view.getUint16(start, true);
      let data = bytes.subarray(start + 2, start + len);
      if (data[0] === 0xff && data[1] === 0xd9 && data[2] === 0xff && data[3] === 0xd8) data = data.subarray(4);
      blobsById.set(id, { kind: 'img', data });
    } else if (code === TAG_DEFINE_BITS_JPEG3) {
      const id = view.getUint16(start, true);
      const alphaOff = view.getUint32(start + 2, true);
      blobsById.set(id, { kind: 'img', data: bytes.subarray(start + 6, start + 6 + alphaOff) });
    } else if (code === TAG_DEFINE_SOUND) {
      const id = view.getUint16(start, true);
      const format = bytes[start + 2] >> 4;
      if (format === 2) blobsById.set(id, { kind: 'snd', data: bytes.subarray(start + 9, start + len) });
    } else if (code === TAG_SYMBOL_CLASS) {
      const n = view.getUint16(start, true);
      let q = start + 2;
      for (let i = 0; i < n; i++) {
        const id = view.getUint16(q, true);
        q += 2;
        let e = q;
        while (bytes[e] !== 0) e++;
        const name = new TextDecoder().decode(bytes.subarray(q, e));
        q = e + 1;
        classes.set(name, id);
      }
    }
  }

  const texts = {};
  const images = {};
  const sounds = {};
  const dec = new TextDecoder('utf-8');
  for (const [name, id] of classes) {
    const m = /^__ASSET__assets_(.+)$/.exec(name.split('.').pop());
    if (!m) continue;
    const entry = blobsById.get(id);
    if (!entry) continue;
    const key = m[1];
    if (entry.kind === 'bin' && key.endsWith('_txt')) {
      texts[key] = dec.decode(entry.data);
    } else if (entry.kind === 'snd') {
      sounds[key] = new Blob([entry.data.slice()], { type: 'audio/mpeg' });
    } else if (entry.kind === 'img') {
      const isPng = entry.data[0] === 0x89 && entry.data[1] === 0x50;
      images[key] = new Blob([entry.data.slice()], { type: isPng ? 'image/png' : 'image/jpeg' });
    }
  }
  if (!texts.txt_mobs_txt) throw new Error('This SWF does not look like Cardinal Quest 2 (no monster table found).');
  return { v: 2, texts, images, sounds };
}
