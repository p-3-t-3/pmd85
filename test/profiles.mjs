import { readFileSync } from 'node:fs';
import { Pmd85Machine, CLOCK_HZ } from '../src/machine.js';
import { PROFILES } from '../src/profiles.js';
const parseTape = b => (b.length && b[0]===0xFF) ? b : b;   // stačí pro demo.pmd (surová)
const runS = (m,s)=>{let d=0,t=Math.floor(CLOCK_HZ*s);while(d<t)d+=m.cpu.step();};
let fail=0;
for (const id of Object.keys(PROFILES)) {
  const p = PROFILES[id];
  const m = new Pmd85Machine(p.id);
  try {
    m.loadRom(new Uint8Array(readFileSync(p.monitor)));                 // povinné
    if (p.module) m.loadModule(new Uint8Array(readFileSync(p.module)),0);
    if (p.tape)   m.insertTape(parseTape(new Uint8Array(readFileSync(p.tape))));
    m.reset();
    runS(m,1.2);
  } catch(e){ console.log(`✗ ${id}: ${e.message}`); fail++; continue; }
  // ink ve VideoRAM = něco se vykreslilo; shadow shozen = monitor běží
  let ink=0; for(let a=0xC000;a<=0xFFFF;a++){const v=m.memory.ram[a]; if(v&&v!==0xFF)ink++;}
  const ok = !m.memory.resetShadow && ink>0;
  console.log(`${ok?'✓':'✗'} ${id.padEnd(8)} ${p.monitor.padEnd(16)} shadow=${m.memory.resetShadow} ink=${ink}  [${p.verified}]`);
  if(!ok) fail++;
}
console.log(fail? `\n${fail} profil(ů) selhalo` : '\nvšechny profily naběhly');
process.exit(fail?1:0);
