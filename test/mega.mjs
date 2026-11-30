import { Pmd85Machine } from '../src/machine.js';
import { ROM_PAGE } from '../src/rommodule.js';

const PAGES = 4;
const img = new Uint8Array(PAGES * ROM_PAGE).fill(0xFF);
for (let p = 0; p < PAGES; p++) {
  img[p * ROM_PAGE + 0x0000] = 0xA0 | p;      // podpis stránky na offsetu 0
  img[p * ROM_PAGE + 0x1234] = 0x50 | p;      // a na náhodném offsetu
}
const m = new Pmd85Machine();
m.loadModule(img, 0);

// čtení přes I/O: nastav adresu (F9/FA), přečti datové okno (F8)
const setAddr = a => { m.ioWrite(0xF9, a & 0xFF); m.ioWrite(0xFA, (a >> 8) & 0xFF); };
const rd = a => { setAddr(a); return m.ioRead(0xF8); };
const setPage = p => m.ioWrite(0x6F, p);        // OUT 6Fh, p

let ok = true;
const chk = (label, got, exp) => { const good = got === exp;
  console.log(`${good?'✓':'✗'} ${label.padEnd(34)} got=${got.toString(16).padStart(2,'0')} exp=${exp.toString(16).padStart(2,'0')}`);
  ok = ok && good; };

console.log(`pack = ${m.romModule.pages} stránek po 32 kB`);
chk('stránka 0, offset 0',       rd(0x0000), 0xA0);
chk('stránka 0, offset 1234',    rd(0x1234), 0x50);
setPage(1); chk('OUT 6F,1 → stránka 1, ofs 0',  rd(0x0000), 0xA1);
setPage(3); chk('OUT 6F,3 → stránka 3, ofs 0',  rd(0x0000), 0xA3);
chk('stránka 3, offset 1234',    rd(0x1234), 0x53);
chk('bit 15 (mimo okno) → FF',   rd(0x8000), 0xFF);
setPage(9); chk('stránka 9 (mimo pack) → FF',   rd(0x0000), 0xFF);
setPage(2); m.reset(); chk('RESET vynuluje stránku → 0', rd(0x0000), 0xA0);

console.log(ok ? '\nMEGAmodul stránkování OK' : '\nSTRÁNKOVÁNÍ SELHALO');
process.exit(ok?0:1);
