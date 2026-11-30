import { ScreenPMD85, SCREEN_W } from '../src/screen.js';
const s = new ScreenPMD85();
const ram = new Uint8Array(0x10000);
// řádek 0: 4 bajty, každý všech 6 pixelů ON, atributy 0..3
ram[0xC000] = 0x3F;  // attr0
ram[0xC001] = 0x7F;  // attr1 (D6)
ram[0xC002] = 0xBF;  // attr2 (D7)
ram[0xC003] = 0xFF;  // attr3 (D6+D7)
const px = (x) => { const o=(0*SCREEN_W+x)*4; return [s.rgba[o],s.rgba[o+1],s.rgba[o+2]]; };
const hex = c => c.map(v=>v.toString(16).padStart(2,'0')).join('');
let ok = true;
const chk=(l,got,exp)=>{const g=got.join()===exp.join();console.log(`${g?'✓':'✗'} ${l.padEnd(24)} #${hex(got)}  exp #${hex(exp)}`);ok=ok&&g;};

s.setMode('color'); s.fillBuffer(ram);
console.log('== color (RGB 85-1/2): zelená/žlutá/tyrkys/bílá ==');
chk('attr0 zelená  (x=2)',  px(2),  [0x28,0xE4,0x28]);
chk('attr1 žlutá   (x=8)',  px(8),  [0xE8,0xE0,0x28]);
chk('attr2 tyrkys  (x=14)', px(14), [0x28,0xE0,0xE0]);
chk('attr3 bílá    (x=20)', px(20), [0xDC,0xF0,0xDC]);
chk('zhaslý bod = černá (x=5→bit5? ne, vezmi mimo)', px(300<SCREEN_W?300:0), [0,0,0]); // řádek 1+ je černý

console.log('\n== mono (TV): blikání atributu 2 (D7) ==');
s.setMode('mono');
for(let i=0;i<1;i++) s.fillBuffer(ram);   // N=1 → svítí
chk('blink fáze zap (N=1) svítí', px(14).map(v=>v>0?1:0), [1,1,1]);
for(let i=1;i<30;i++) s.fillBuffer(ram);   // N=30 → zhasnuto
chk('blink fáze vyp (N=30) černá', px(14), [0,0,0]);
console.log(`  blinkOn=${s.blinkOn}`);

console.log(ok?'\nBARVY OK':'\nBARVY SELHALY');
process.exit(ok?0:1);
