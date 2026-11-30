import { readFileSync, writeFileSync } from 'node:fs';
import { outPath } from './out.mjs';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
const rom=new Uint8Array(readFileSync('./roms/monit1.rom'));
const mod=new Uint8Array(readFileSync('./modules/basic1.rmm'));
const m=new Pmd85Machine(); m.loadRom(rom); m.loadModule(mod,0); m.reset();

// naber celý zvukový log za ~1.1 s bootu (bez vyprazdňování)
let d=0,t=Math.floor(CLOCK_HZ*1.1); while(d<t)d+=m.cpu.step();
const log=m.soundLog.slice(); // [{cycle,bits}]
console.log('zvukových událostí:', log.length);
for(const e of log) console.log(`  t=${(e.cycle/CLOCK_HZ*1000).toFixed(1)}ms bity=${e.bits.toString(2).padStart(3,'0')}`);

// syntéza WAV 44100 Hz mono 16-bit: out = (b&4)||(b&2&&sq4k)||(b&1&&sq1k)
const SR=44100, DUR=1.1, N=Math.floor(SR*DUR), A=9000;
const bitsAt=tSec=>{ let b=0; const cyc=tSec*CLOCK_HZ; for(const e of log){ if(e.cycle<=cyc) b=e.bits; else break; } return b; };
const pcm=Buffer.alloc(N*2);
for(let i=0;i<N;i++){
  const tt=i/SR;
  const b=bitsAt(tt);
  let s=0;
  if(b){
    const sq1=Math.sin(2*Math.PI*1000*tt)>=0?1:0;
    const sq4=Math.sin(2*Math.PI*4000*tt)>=0?1:0;
    const on=((b&4)!==0)||((b&2)&&sq4)||((b&1)&&sq1);
    s=on?A:-A;
  }
  pcm.writeInt16LE(s|0, i*2);
}
// WAV hlavička
const hdr=Buffer.alloc(44);
hdr.write('RIFF',0); hdr.writeUInt32LE(36+pcm.length,4); hdr.write('WAVE',8);
hdr.write('fmt ',12); hdr.writeUInt32LE(16,16); hdr.writeUInt16LE(1,20); hdr.writeUInt16LE(1,22);
hdr.writeUInt32LE(SR,24); hdr.writeUInt32LE(SR*2,28); hdr.writeUInt16LE(2,32); hdr.writeUInt16LE(16,34);
hdr.write('data',36); hdr.writeUInt32LE(pcm.length,40);
writeFileSync(outPath('pmd85_boot_beep.wav'), Buffer.concat([hdr,pcm]));
console.log('WAV uložen:', (44+pcm.length), 'B');
