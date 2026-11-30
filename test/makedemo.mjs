import { writeFileSync, readFileSync } from 'node:fs';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
// démo prográmek na 0x3000: vyplní řádek VideoRAM pruhem a nechá ho svítit
// 3000: 21 00 C8   LXI H,C800     ; řádek 32 videoRAM
// 3003: 06 30      MVI B,30       ; 48 bajtů
// 3005: 36 3F      MVI M,3F        ; 6 pixelů rozsvícených
// 3007: 23         INX H
// 3008: 05         DCR B
// 3009: C2 05 30   JNZ 3005
// 300C: C3 0C 30   JMP 300C       ; drž obraz (nekonečná smyčka)
const prog=[0x21,0x00,0xC8, 0x06,0x30, 0x36,0x3F, 0x23, 0x05, 0xC2,0x05,0x30, 0xC3,0x0C,0x30];
const wStart=0x3000, N=prog.length, wLength=N-1, cType=0x3F;
const leader=[...Array(16).fill(0xFF),...Array(16).fill(0x00),...Array(16).fill(0x55)];
const hdr=[0x00,cType, wStart&0xFF,(wStart>>8)&0xFF, wLength&0xFF,(wLength>>8)&0xFF, ...[...'DEMO    '].map(c=>c.charCodeAt(0))];
let hcrc=0; for(const b of hdr) hcrc=(hcrc+b)&0xFF;
let bcrc=0; for(const b of prog) bcrc=(bcrc+b)&0xFF;
const tape=new Uint8Array([...leader,...hdr,hcrc,...prog,bcrc]);
writeFileSync('./tapes/demo.pmd', Buffer.from(tape));
console.log('demo.pmd zapsán:',tape.length,'B  (prog',N,'B na',wStart.toString(16),')');

// ověř: MGLD 00, pak JUMP 3000 → pruh ve videoRAM
const rom=new Uint8Array(readFileSync('./roms/monit1.rom'));
const m=new Pmd85Machine(); m.loadRom(rom); m.reset(); m.insertTape(tape);
const runS=s=>{let d=0,t=Math.floor(CLOCK_HZ*s);while(d<t)d+=m.cpu.step();};
const kb=m.keyboard; const type=code=>{ kb.setKey(code,true); runS(0.07); kb.setKey(code,false); runS(0.11); };
runS(1.2);
for(const c of ['KeyM','KeyG','KeyL','KeyD','Space','Digit0','Digit0']) type(c);
kb.setKey('Enter',true); runS(0.06); kb.setKey('Enter',false); runS(0.8);
console.log('po MGLD 00: RAM 3000=',m.memory.ram[0x3000].toString(16),'(čekám 21)  PC=',m.cpu.pc.toString(16));
// JUMP 3000
for(const c of ['KeyJ','KeyU','KeyM','KeyP','Space','Digit3','Digit0','Digit0','Digit0']) type(c);
kb.setKey('Enter',true); runS(0.06); kb.setKey('Enter',false); runS(0.3);
// zkontroluj pruh na řádku 32 (C800)
let lit=0; for(let i=0;i<48;i++) if(m.memory.ram[0xC800+i]===0x3F) lit++;
console.log('po JUMP 3000: PC=',m.cpu.pc.toString(16),'(0x300C=smyčka?)  rozsvícených bajtů na řádku 32:',lit,'/48', lit===48?'✓ PRUH SVÍTÍ':'');
