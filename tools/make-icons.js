// Generates icon-192.png and icon-512.png (dark square, amber play triangle). No dependencies.
const zlib = require('zlib'), fs = require('fs'), path = require('path');
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  // triangle (inside the maskable safe zone), SS x SS supersampling for smooth edges
  const A = [size * .38, size * .30], B = [size * .38, size * .70], C = [size * .72, size * .50];
  const sign = (p, a, b) => (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
  const inside = p => { const d1 = sign(p, A, B), d2 = sign(p, B, C), d3 = sign(p, C, A); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
  const SS = 3;
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1); raw[row] = 0;
    for (let x = 0; x < size; x++) {
      let hit = 0; for (let i = 0; i < SS; i++) for (let j = 0; j < SS; j++) if (inside([x + (i + .5) / SS, y + (j + .5) / SS])) hit++;
      const t = hit / (SS * SS), o = row + 1 + x * 4;
      raw[o] = Math.round(17 + (255 - 17) * t); raw[o + 1] = Math.round(17 + (159 - 17) * t); raw[o + 2] = Math.round(19 + (28 - 19) * t); raw[o + 3] = 255;
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(size, 0); ih.writeUInt32BE(size, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const out = path.join(__dirname, '..');
for (const s of [192, 512]) fs.writeFileSync(path.join(out, `icon-${s}.png`), png(s));
console.log('icons written');
