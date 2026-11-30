// simulace přesně toho, co dělá app.js: 50 snímků/s, takty po snímcích
import { readFileSync } from 'node:fs';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
const rom=new Uint8Array(readFileSync('./roms/monit1.rom'));
const m=new Pmd85Machine(); m.loadRom(rom); m.reset();
const CPF=Math.round(CLOCK_HZ/50);
// odsimuluj 90 snímků (~1.8 s)
let unknown=new Set();
for(let f=0; f<90; f++){ m.run(CPF); }
m.render();
// přečti hlášku ze spodního pruhu: zkontroluj, že tam je stabilní obsah
let band=0; for(let y=240;y<256;y++)for(let i=0;i<48;i++) if(m.memory.ram[0xC000+y*64+i]) band++;
// zkontroluj rozměr framebufferu
const px=m.screen.rgba.length;
console.log('snímků odběhnuto: 90 (~1.8 s)');
console.log('framebuffer bajtů:', px, '(čekám', 288*256*4, ')', px===288*256*4?'OK':'CHYBA');
console.log('spodní pruh nenulových bajtů:', band, band>80?'OK (hláška svítí)':'PODEZŘELE');
console.log('PC=',m.cpu.pc.toString(16),' SP=',m.cpu.sp.toString(16),' shadow=',m.memory.resetShadow);
// křížová kontrola: hláška čitelná? spočítej "rozsvícené" pixely v pruhu 240-256
let lit=0; for(let y=240;y<256;y++)for(let x=0;x<288;x++) if(m.screen.rgba[(y*288+x)*4]>0x40) lit++;
console.log('rozsvícených pixelů ve spodním pruhu:', lit);
