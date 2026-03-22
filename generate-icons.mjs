// Run: node generate-icons.mjs
// Generates simple PWA icons for the weight tracker app
import { writeFileSync } from 'fs';
import { deflateSync } from 'zlib';

function createPNG(size, r, g, b) {
  // Create a simple solid-color PNG with a centered scale emoji-style design
  const width = size, height = size;
  
  // Build raw pixel data (RGBA)
  const rawData = [];
  const cx = width / 2, cy = height / 2;
  const outerR = size * 0.42;
  const innerR = size * 0.32;
  
  for (let y = 0; y < height; y++) {
    rawData.push(0); // filter byte
    for (let x = 0; x < width; x++) {
      const dx = x - cx, dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      // Rounded square background
      const margin = size * 0.08;
      const radius = size * 0.18;
      const inRoundedRect = (() => {
        const left = margin, right = width - margin, top = margin, bottom = height - margin;
        if (x >= left + radius && x <= right - radius && y >= top && y <= bottom) return true;
        if (x >= left && x <= right && y >= top + radius && y <= bottom - radius) return true;
        // Corners
        const corners = [
          [left + radius, top + radius],
          [right - radius, top + radius],
          [left + radius, bottom - radius],
          [right - radius, bottom - radius],
        ];
        for (const [crx, cry] of corners) {
          if (Math.sqrt((x - crx) ** 2 + (y - cry) ** 2) <= radius) return true;
        }
        return false;
      })();
      
      if (!inRoundedRect) {
        rawData.push(0, 0, 0, 0); // transparent
        continue;
      }
      
      // Background gradient
      const t = y / height;
      const bgR = Math.round(13 + t * 10);
      const bgG = Math.round(17 + t * 10);
      const bgB = Math.round(23 + t * 10);
      
      // Circle (scale face)
      if (dist < outerR && dist > innerR) {
        rawData.push(63, 185, 80, 255); // green ring
      } else if (dist <= innerR) {
        // Inner area - darker
        rawData.push(22, 27, 34, 255);
      } else {
        rawData.push(bgR, bgG, bgB, 255);
      }
    }
  }
  
  const raw = Buffer.from(rawData);
  
  // Compress
  const compressed = deflateSync(raw, { level: 9 });
  
  // Build PNG
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const typeAndData = Buffer.concat([Buffer.from(type), data]);
    const crc = crc32(typeAndData);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc >>> 0);
    return Buffer.concat([len, typeAndData, crcBuf]);
  }
  
  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  
  const png = Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  
  return png;
}

// CRC32
function crc32(buf) {
  let table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table.push(c);
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

writeFileSync('public/icon-192.png', createPNG(192, 63, 185, 80));
writeFileSync('public/icon-512.png', createPNG(512, 63, 185, 80));
console.log('✅ Icons generated: public/icon-192.png, public/icon-512.png');
