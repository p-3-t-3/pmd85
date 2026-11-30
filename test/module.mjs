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
const mod=new Uint8Array(readFileSync('./modules/basic1.rmm'));
const m=new Pmd85Machine(); m.loadRom(rom); m.loadModule(mod,0); m.reset();
const kb=m.keyboard;
const runS=s=>{let d=0,t=Math.floor(CLOCK_HZ*s);while(d<t)d+=m.cpu.step();};
const type=code=>{ kb.setKey(code,true); runS(0.08); kb.setKey(code,false); runS(0.12); };
const vis=()=>{let n=0;for(let y=0;y<256;y++)for(let i=0;i<48;i++)if(m.memory.ram[0xC000+y*64+i])n++;return n;};

runS(1.2);
console.log('boot: PC=',m.cpu.pc.toString(16));
for(const c of ['KeyB','KeyA','KeyS','KeyI','KeyC','Space','KeyG']) type(c);
console.log('po "BASIC G": PC=',m.cpu.pc.toString(16),' vis=',vis());
type('Enter');
runS(1.5);   // zpomalené CPU (čekání na video) nahrává BASIC déle
const pc=m.cpu.pc; const region=pc<0x8000?'RAM (MODUL BĚŽÍ!)':(pc<0xC000?'ROM':'VRAM');
console.log('po EOL: PC=',pc.toString(16),`(${region})`,' vis=',vis());

m.render();
writeFileSync(outPath('pmd85_phase03_basicg.png'), png(m.screen.rgba,SCREEN_W,SCREEN_H));
const rgba=m.screen.rgba; const on=(x,y)=>rgba[(y*SCREEN_W+x)*4]>0x40;
console.log('\n--- obrazovka (2x) ---');
for(let y=0;y<SCREEN_H;y+=2){ let s=''; for(let x=0;x<SCREEN_W;x+=2) s+=(on(x,y)||on(x+1,y)||on(x,y+1)||on(x+1,y+1))?'#':' '; if(s.trim()) console.log(String(y).padStart(3),'|'+s.replace(/\s+$/,'')); }
