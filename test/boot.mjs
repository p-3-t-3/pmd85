// boot.mjs — headless ověření: naběhne monitor PMD 85.1 a vykreslí obraz?
import { outPath } from './out.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
import { SCREEN_W, SCREEN_H } from '../src/screen.js';

const CRCT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRCT[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

const romPath = process.argv[2] || './roms/monit1.rom';
const rom = new Uint8Array(readFileSync(romPath));
console.log(`ROM: ${romPath} (${rom.length} B)`);

const m = new Pmd85Machine();
m.loadRom(rom);
m.reset();

// --- instrumentace prvních instrukcí ---
let firstIoWrite = null;
const origWrite = m.systemPIO.write.bind(m.systemPIO);
m.systemPIO.write = (reg, val) => {
  if (firstIoWrite === null) firstIoWrite = { pc: m.cpu.pc, reg, val, shadowBefore: m.memory.resetShadow };
  return origWrite(reg, val);
};

// běh ~0.5 s virtuálního času
const cyclesToRun = Math.floor(CLOCK_HZ * 0.5);
let done = 0, guard = 0;
while (done < cyclesToRun) {
  done += m.cpu.step();
  if (++guard > 60_000_000) { console.log('!! guard stop'); break; }
}

console.log(`Odběhnuto taktů: ${done}`);
console.log(`První zápis na 8255: ${firstIoWrite ? `PC=${hex(firstIoWrite.pc,4)} reg=${firstIoWrite.reg} val=${hex(firstIoWrite.val,2)} shadowBefore=${firstIoWrite.shadowBefore}` : 'ŽÁDNÝ'}`);
console.log(`resetShadow nyní: ${m.memory.resetShadow}`);
console.log(`SP=${hex(m.cpu.sp,4)}  PC=${hex(m.cpu.pc,4)}  A=${hex(m.cpu.a,2)}`);

// obsah VideoRAM?
let nz = 0, firstNZ = -1;
for (let a = 0xC000; a <= 0xFFFF; a++) {
  const v = m.memory.ram[a];
  if (v !== 0 && v !== 0xFF) { nz++; if (firstNZ < 0) firstNZ = a; }
}
console.log(`VideoRAM nenulových bajtů: ${nz}  (první na ${firstNZ >= 0 ? hex(firstNZ,4) : '-'})`);

// vykresli
m.render();

// PNG
writeFileSync(outPath('screen.png'), encodePNG(m.screen.rgba, SCREEN_W, SCREEN_H));

// ASCII náhled horních 64 řádků, 2x zmenšení
console.log('\n--- náhled (horních 64 řádků, 2x zmenšeno) ---');
asciiPreview(m.screen.rgba, SCREEN_W, 0, 64);

function asciiPreview(rgba, w, y0, rows) {
  for (let y = y0; y < y0 + rows; y += 2) {
    let line = '';
    for (let x = 0; x < w; x += 2) {
      const on = px(rgba, w, x, y) || px(rgba, w, x + 1, y) || px(rgba, w, x, y + 1) || px(rgba, w, x + 1, y + 1);
      line += on ? '#' : ' ';
    }
    if (line.trim().length) console.log(line.replace(/\s+$/, ''));
  }
}
function px(rgba, w, x, y) { const i = (y * w + x) * 4; return rgba[i] > 0x40; }
function hex(v, n) { return v.toString(16).toUpperCase().padStart(n, '0'); }

// --- minimální PNG enkodér (RGBA, filtr 0) ---
function encodePNG(rgba, w, h) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const idat = deflateSync(raw);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])) >>> 0, 0);
  return Buffer.concat([len, t, data, crc]);
}
