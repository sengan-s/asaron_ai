import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeAsaronIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const center = (size - 1) / 2;
  const radius = size * 0.44;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = Math.abs(x - center);
      const dy = Math.abs(y - center);
      const inRounded =
        dx <= radius && dy <= radius && !(dx > radius * 0.7 && dy > radius * 0.7 && (dx - radius * 0.7) ** 2 + (dy - radius * 0.7) ** 2 > (radius * 0.3) ** 2);

      if (!inRounded) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Diagonal violet-to-mint gradient + white geometric emblem
      const t = (x + y) / (2 * size);
      let r = Math.round(37 + t * 52);
      let g = Math.round(99 - t * 20);
      let b = Math.round(235 + t * 15);

      const ny = (y - size * 0.24) / (size * 0.52);
      const nx = Math.abs(x - center) / (size * 0.3);
      if (ny >= 0 && ny <= 1 && nx <= ny * 0.92 && !(ny > 0.72 && nx < 0.28)) {
        r = 248;
        g = 250;
        b = 252;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

const outDir = path.join(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(outDir, `icon${size}.png`), makeAsaronIconPng(size));
}
console.log("Generated PNG icons in public/icons/");
