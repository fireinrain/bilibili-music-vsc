// Rasterizes media/icon.png deterministically so the mark is exactly centered.
// Run with: node scripts/generate-icon.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SIZE = 256;
const pixels = new Uint8Array(SIZE * SIZE * 4);

const BACKGROUND = { r: 14, g: 15, b: 20 };
const PINK = { r: 251, g: 114, b: 153 };
const BLUE = { r: 78, g: 166, b: 234 };
const WHITE = { r: 246, g: 246, b: 250 };

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function sdRoundedBox(px, py, cx, cy, halfW, halfH, radius) {
  const qx = Math.abs(px - cx) - (halfW - radius);
  const qy = Math.abs(py - cy) - (halfH - radius);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - radius;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const lengthSquared = bax * bax + bay * bay;
  const h = lengthSquared === 0 ? 0 : clamp((pax * bax + pay * bay) / lengthSquared, 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function coverage(signedDistance) {
  return clamp(0.5 - signedDistance, 0, 1);
}

function blend(x, y, color, alpha) {
  if (alpha <= 0) {
    return;
  }
  const index = (y * SIZE + x) * 4;
  const srcA = clamp(alpha, 0, 1);
  const dstA = pixels[index + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) {
    return;
  }
  pixels[index] = Math.round((color.r * srcA + pixels[index] * dstA * (1 - srcA)) / outA);
  pixels[index + 1] = Math.round(
    (color.g * srcA + pixels[index + 1] * dstA * (1 - srcA)) / outA,
  );
  pixels[index + 2] = Math.round(
    (color.b * srcA + pixels[index + 2] * dstA * (1 - srcA)) / outA,
  );
  pixels[index + 3] = Math.round(outA * 255);
}

function draw() {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;

      blend(x, y, BACKGROUND, coverage(sdRoundedBox(px, py, 128, 128, 128, 128, 52)));

      // Solid TV body, then a dark screen cut-out.
      const tv = sdRoundedBox(px, py, 128, 150, 94, 66, 30);
      if (tv <= 0) {
        blend(x, y, PINK, 1);
      }
      const screen = sdRoundedBox(px, py, 128, 150, 78, 50, 20);
      if (screen <= 0) {
        blend(x, y, BACKGROUND, 1);
      }

      // Antennae.
      blend(x, y, PINK, coverage(sdSegment(px, py, 96, 96, 72, 48) - 9));
      blend(x, y, PINK, coverage(sdSegment(px, py, 160, 96, 184, 48) - 9));

      // Music note: head, stem, and a code-chevron flag.
      blend(x, y, WHITE, coverage(Math.hypot(px - 104, py - 172) - 18));
      blend(x, y, WHITE, coverage(sdSegment(px, py, 120, 172, 120, 112) - 9));
      blend(x, y, BLUE, coverage(sdSegment(px, py, 120, 112, 150, 128) - 9));
      blend(x, y, BLUE, coverage(sdSegment(px, py, 150, 128, 120, 144) - 9));
    }
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng() {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    const rowStart = y * (SIZE * 4 + 1);
    raw[rowStart] = 0;
    Buffer.from(pixels.buffer, y * SIZE * 4, SIZE * 4).copy(raw, rowStart + 1);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function preview() {
  const chars = ' .:-=+*#%@';
  const rows = [];
  for (let by = 0; by < 32; by += 1) {
    let row = '';
    for (let bx = 0; bx < 32; bx += 1) {
      let luminance = 0;
      for (let y = by * 8; y < by * 8 + 8; y += 1) {
        for (let x = bx * 8; x < bx * 8 + 8; x += 1) {
          const index = (y * SIZE + x) * 4;
          luminance +=
            (0.2126 * (pixels[index] ?? 0) +
              0.7152 * (pixels[index + 1] ?? 0) +
              0.0722 * (pixels[index + 2] ?? 0)) /
            255;
        }
      }
      const normalized = luminance / 64;
      row += chars[Math.min(chars.length - 1, Math.round(normalized * (chars.length - 1)))];
    }
    rows.push(row);
  }
  return rows.join('\n');
}

draw();
const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(here, '..', 'media', 'icon.png'), encodePng());
process.stdout.write(`${preview()}\n`);
