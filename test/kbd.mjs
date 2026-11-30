import { readFileSync, writeFileSync } from 'node:fs';
import { outPath } from './out.mjs';
import { deflateSync } from 'node:zlib';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
import { SCREEN_W, SCREEN_H } from '../src/screen.js';
const CRCT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0;}return t;})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRCT[(c^b[i])&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0;};
const chunk=(ty,d)=>{const t=Buffer.from(ty);const l=Buffer.alloc(4);l.writeUInt32BE(d.length,0);const cr=Buffer.alloc(4);cr.writeUInt32BE(crc32(Buffer.concat([t,d]))>>>0,0);return Buffer.concat([l,t,d,cr]);};
const png=(rgba,w,h)=>{const s=Buffer.from([137,80,78,71,13,10,26,10]);const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;const raw=Buffer.alloc(h*(w*4+1));for(let y=0;y<h;y++){raw[y*(w*4+1)]=0;Buffer.from(rgba.buffer,y*w*4,w*4).copy(raw,y*(w*4+1)+1);}return Buffer.concat([s,chunk('IHDR',ih),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);};

const rom=new Uint8Array(readFileSync('./roms/monit1.rom'));
const m=new Pmd85Machine(); m.loadRom(rom); m.reset();
const kb=m.keyboard;
const vis=()=>{let n=0;for(let y=0;y<256;y++)for(let i=0;i<48;i++)if(m.memory.ram[0xC000+y*64+i])n++;return n;};
const runS=s=>{let d=0,t=Math.floor(CLOCK_HZ*s);while(d<t)d+=m.cpu.step();};

// 1) jednotkový test portu B: stisknu 'A' (řádek0, maska8) -> readB(0) má mít bit3 v nule
kb.setKey('KeyA', true);
const b0 = kb.readB(0);
console.log(`readB(0) se stisknutým 'A' = 0x${b0.toString(16)}  (čekám 0x77)`, b0===0x77?'OK':'CHYBA');
kb.setKey('KeyA', false);
console.log(`readB(0) uvolněno = 0x${kb.readB(0).toString(16)} (čekám 0x7f)`);

// 2) naběhni do ustáleného stavu
runS(1.2);
const before = vis();
console.log('před psaním, visibleNonZero =', before, ' PC=', m.cpu.pc.toString(16));

// 3) napiš sekvenci znaků: každý = stisk ~0.12s, uvolnění ~0.10s
function type(code){ kb.setKey(code,true); runS(0.12); kb.setKey(code,false); runS(0.12); }
for(const c of ['KeyP','KeyM','KeyD','Space','Digit8','Digit5']) type(c);
runS(0.2);

const after = vis();
console.log('po psaní, visibleNonZero =', after, ' PC=', m.cpu.pc.toString(16));
console.log('změna obsahu:', after!==before ? 'ANO (monitor reaguje na klávesy)' : 'ŽÁDNÁ');

m.render();
writeFileSync(outPath('pmd85_phase02_typed.png'), png(m.screen.rgba,SCREEN_W,SCREEN_H));

// ASCII náhled spodní části
const rgba=m.screen.rgba; const on=(x,y)=>rgba[(y*SCREEN_W+x)*4]>0x40;
console.log('\n--- spodní část obrazovky ---');
for(let y=224;y<256;y+=2){ let s=''; for(let x=0;x<SCREEN_W;x+=2) s+=(on(x,y)||on(x+1,y)||on(x,y+1)||on(x+1,y+1))?'#':' '; if(s.trim()) console.log(String(y).padStart(3),'|'+s.replace(/\s+$/,'')); }
