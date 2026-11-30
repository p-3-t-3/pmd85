// demoshot.mjs — nahraje démo pásku (MGLD 00 + JUMP 3000) a uloží PNG s pruhem
import { outPath } from './out.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
import { SCREEN_W, SCREEN_H } from '../src/screen.js';
const CRCT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0;}return t;})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRCT[(c^b[i])&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0;}
function chunk(type,data){const t=Buffer.from(type,'ascii');const len=Buffer.alloc(4);len.writeUInt32BE(data.length,0);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(Buffer.concat([t,data]))>>>0,0);return Buffer.concat([len,t,data,crc]);}
function encodePNG(rgba,w,h){const sig=Buffer.from([137,80,78,71,13,10,26,10]);const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6;const raw=Buffer.alloc(h*(w*4+1));for(let y=0;y<h;y++){raw[y*(w*4+1)]=0;Buffer.from(rgba.buffer,y*w*4,w*4).copy(raw,y*(w*4+1)+1);}return Buffer.concat([sig,chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}

const rom=new Uint8Array(readFileSync('./roms/monit1.rom'));
const tape=new Uint8Array(readFileSync('./tapes/demo.pmd'));
const m=new Pmd85Machine(); m.loadRom(rom); m.reset(); m.insertTape(tape);
const runS=s=>{let d=0,t=Math.floor(CLOCK_HZ*s);while(d<t)d+=m.cpu.step();};
const kb=m.keyboard; const type=code=>{ kb.setKey(code,true); runS(0.07); kb.setKey(code,false); runS(0.11); };
runS(1.2);
for(const c of ['KeyM','KeyG','KeyL','KeyD','Space','Digit0','Digit0']) type(c);
kb.setKey('Enter',true); runS(0.06); kb.setKey('Enter',false); runS(0.6);
for(const c of ['KeyJ','KeyU','KeyM','KeyP','Space','Digit3','Digit0','Digit0','Digit0']) type(c);
kb.setKey('Enter',true); runS(0.06); kb.setKey('Enter',false); runS(0.3);
m.render();
writeFileSync(outPath('pmd85_phase05_tape.png'), encodePNG(m.screen.rgba, SCREEN_W, SCREEN_H));
let lit=0; for(let i=0;i<48;i++) if(m.memory.ram[0xC800+i]===0x3F) lit++;
console.log('PNG uložen · pruh na řádku 32:', lit+'/48', lit===48?'✓':'');
