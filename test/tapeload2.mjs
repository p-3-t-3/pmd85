import { readFileSync } from 'node:fs';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
const rom=new Uint8Array(readFileSync('./roms/monit1.rom'));
const m=new Pmd85Machine(); m.loadRom(rom); m.reset();
const runS=s=>{let d=0,t=Math.floor(CLOCK_HZ*s);while(d<t)d+=m.cpu.step();};
const kb=m.keyboard; const type=code=>{ kb.setKey(code,true); runS(0.07); kb.setKey(code,false); runS(0.11); };

// wLength = počet bajtů - 1  (bloková čtečka čte DE+1 bajtů)
const leader=[...Array(16).fill(0xFF),...Array(16).fill(0x00),...Array(16).fill(0x55)];
const wStart=0x3000, N=8, wLength=N-1, cType=0x3F;
const hdr=[0x00,cType, wStart&0xFF,(wStart>>8)&0xFF, wLength&0xFF,(wLength>>8)&0xFF, ...[...'TEST    '].map(c=>c.charCodeAt(0))];
let hcrc=0; for(const b of hdr) hcrc=(hcrc+b)&0xFF;
const dataB=[0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88];
let bcrc=0; for(const b of dataB) bcrc=(bcrc+b)&0xFF;
const tape=new Uint8Array([...leader,...hdr,hcrc,...dataB,bcrc]);
m.insertTape(tape);
console.log('páska:',tape.length,'B (leader48+hdr15+body',dataB.length+1,')  wLength=',wLength);

runS(1.2);
for(const c of ['KeyM','KeyG','KeyL','KeyD','Space','Digit0','Digit0']) type(c);
kb.setKey('Enter',true); runS(0.06); kb.setKey('Enter',false);
runS(1.2);
const pc=m.cpu.pc, region=pc<0x8000?'RAM':(pc<0xC000?'ROM(prompt/scan)':'VRAM');
console.log('po EOL: PC=',pc.toString(16),`(${region})`,' tape.pos=',m.tape.pos,'/',tape.length);
console.log('RAM 3000..3007:', [...Array(8)].map((_,i)=>m.memory.ram[0x3000+i].toString(16).padStart(2,'0')).join(' '));
console.log('očekávám:      11 22 33 44 55 66 77 88');
// je monitor zpět v klávesnicovém scanu (84xx) = load dokončen a vrácen do promptu?
let inScan=false; for(let i=0;i<500000;i++){ m.cpu.step(); if(m.cpu.pc>=0x84A0&&m.cpu.pc<=0x84E0){inScan=true;break;} }
console.log('monitor zpět v promptu (scan 84xx)?', inScan?'ANO ✓':'NE (stále čeká)');
