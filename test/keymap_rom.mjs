// Mapa kláves proti tabulkám v monitorech: každá PC klávesa musí dát v monitoru
// očekávaný znak. Monitor 1: tabulka 8400 (bloky [vzor portu B, 15 kódů]),
// monitor 2/3: tabulka 82D0 ve stejném formátu, kódy ASCII.
import { readFileSync } from 'node:fs';
import { Keyboard, KEYMAP } from '../src/keyboard.js';

function lookup(rom, off, code, shift) {
  const kb = new Keyboard();
  kb.setKey(code, true);
  if (shift) kb.setKey('ShiftLeft', true);
  const [line] = KEYMAP[code];
  const pat = kb.readB(line) & 0x3F;
  for (let a = off; rom[a]; a += 16) if (rom[a] === pat) return rom[a + 1 + line];
  return undefined;
}

let fail = 0;
const expect = (name, got, want) => {
  if (got !== want) { fail++; console.log(`✗ ${name}: ${got?.toString(16)} != ${want.toString(16)}`); }
};

const m1 = readFileSync('roms/monit1.rom'), m2 = readFileSync('roms/monit2.rom');
const ch = s => s.charCodeAt(0);

// písmena: monitor dává velká písmena bez SHIFTu; PMD je QWERTZ, takže
// fyzická klávesa KeyY (česká Z) dává Z a KeyZ (česká Y) dává Y
const QWERTZ = { Y: 'Z', Z: 'Y' };
for (const k of 'QWERTYUIOPASDFGHJKLZXCVBNM') {
  const c = QWERTZ[k] || k;
  expect('m1 Key' + k, lookup(m1, 0x400, 'Key' + k), ch(c));
  expect('m2 Key' + k, lookup(m2, 0x2D0, 'Key' + k), ch(c));
  expect('m2 Shift+Key' + k, lookup(m2, 0x2D0, 'Key' + k, true), ch(c.toLowerCase()));
}
for (let d = 0; d <= 9; d++) expect('m1 Digit' + d, lookup(m1, 0x400, 'Digit' + d), ch(String(d)));
expect('Space', lookup(m1, 0x400, 'Space'), 0x20);
for (let k = 0; k < 12; k++) expect('F' + (k + 1), lookup(m1, 0x400, 'F' + (k + 1)), 0xD0 + k);
// interpunkce podle polohy
for (const [code, c] of [['Minus', '_'], ['BracketLeft', '@'], ['BracketRight', '\\'], ['Semicolon', ';'],
                         ['Quote', ':'], ['Backslash', '['], ['Comma', ','], ['Period', '.'], ['Slash', '/']])
  expect(code, lookup(m1, 0x400, code), ch(c));
// kurzorový blok (monitor 2: ASCII řídicí kódy, monitor 1: vlastní kódy 8xh)
for (const [code, k1, k2] of [['ArrowLeft', 0x83, 0x08], ['Home', 0x84, 0x0C], ['ArrowRight', 0x85, 0x18],
                              ['Insert', 0x80, 0x1C], ['Delete', 0x81, 0x1D], ['Enter', 0x89, 0x0D],
                              ['NumpadEnter', 0x89, 0x0D], ['Backspace', 0x83, 0x08]]) {
  expect('m1 ' + code, lookup(m1, 0x400, code), k1);
  expect('m2 ' + code, lookup(m2, 0x2D0, code), k2);
}
// žádná klávesa nesmí padnout mimo matici
for (const code of Object.keys(KEYMAP)) if (lookup(m2, 0x2D0, code) === undefined) { fail++; console.log('✗ mimo matici', code); }

console.log(fail ? `${fail} chyb` : 'keymap_rom: vše OK');
process.exit(fail ? 1 : 0);
