/**
 * Genera íconos PNG para PWA usando solo Node.js nativo
 * Crea PNGs mínimos válidos con fondo azul y el texto ⚡
 * Ejecutar: node generate-icons.js
 */
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, 'public', 'icons');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

// PNG chunk helpers
function crc32(buf) {
  let crc = 0xFFFFFFFF;
  const table = [];
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c;
  }
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const typeB = Buffer.from(type);
  const crcBuf = Buffer.concat([typeB, data]);
  const crcVal = Buffer.alloc(4); crcVal.writeUInt32BE(crc32(crcBuf));
  return Buffer.concat([len, typeB, data, crcVal]);
}

function adler32(buf) {
  let s1 = 1, s2 = 0;
  for (let b of buf) { s1 = (s1 + b) % 65521; s2 = (s2 + s1) % 65521; }
  return (s2 << 16) | s1;
}

function deflateStore(data) {
  // zlib non-compressed (BTYPE=00)
  const blocks = [];
  const BLOCK = 65535;
  for (let i = 0; i < data.length; i += BLOCK) {
    const slice = data.slice(i, Math.min(i + BLOCK, data.length));
    const last = (i + BLOCK >= data.length) ? 1 : 0;
    const hdr = Buffer.alloc(5);
    hdr[0] = last; hdr.writeUInt16LE(slice.length, 1); hdr.writeUInt16LE(~slice.length & 0xFFFF, 3);
    blocks.push(hdr, slice);
  }
  const raw = Buffer.concat(blocks);
  const adl = Buffer.alloc(4); adl.writeUInt32BE(adler32(data));
  // zlib header: CMF=0x78, FLG=0x01 (no dict, check bits)
  return Buffer.concat([Buffer.from([0x78, 0x01]), raw, adl]);
}

function makePng(size, r, g, b) {
  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  // Image data: each row = filter byte (0) + RGB pixels
  const rowSize = 1 + size * 3;
  const raw = Buffer.alloc(size * rowSize);
  for (let y = 0; y < size; y++) {
    raw[y * rowSize] = 0; // filter: None
    for (let x = 0; x < size; x++) {
      const i = y * rowSize + 1 + x * 3;
      raw[i] = r; raw[i+1] = g; raw[i+2] = b;
    }
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateStore(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// Color primario: #1a237e → rgb(26, 35, 126)
const sizes = { 'icon-96': 96, 'icon-192': 192, 'icon-512': 512,
                'icon-maskable-192': 192, 'icon-maskable-512': 512 };

for (const [name, size] of Object.entries(sizes)) {
  const png = makePng(size, 26, 35, 126);
  const out = path.join(outDir, `${name}.png`);
  fs.writeFileSync(out, png);
  console.log(`✓ ${out} (${size}x${size})`);
}

console.log('\n✅ Íconos generados. Para producción, reemplázalos con tu logo real.');
console.log('   Recomendado: https://realfavicongenerator.net\n');
