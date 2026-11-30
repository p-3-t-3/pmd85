// Simulace časování smyčky: fake stroj, jehož cpu.cycles poskočí o ceil(rozpočet).
// Porovná STAROU metodu (pevně 40960 taktů/snímek) s NOVOU (podle reálného času).
const CLOCK = 2048000;
const SECONDS = 3;

function simulate(hz, method) {
  const frameMs = 1000 / hz;
  let cycles = 0, cycleAcc = 0, lastTs = 0;
  const CYCLES_PER_FRAME = Math.round(CLOCK / 50);
  const MAX_CATCHUP = Math.round(CLOCK / 20);
  const frames = Math.round(hz * SECONDS);
  for (let f = 0; f < frames; f++) {
    const now = f * frameMs;
    if (method === 'old') {
      cycles += CYCLES_PER_FRAME;                 // slepě 40960/snímek
    } else {
      if (!lastTs) lastTs = now;
      let dt = (now - lastTs) / 1000; lastTs = now;
      if (dt > 0.1) dt = 0.1;
      cycleAcc += dt * CLOCK;
      if (cycleAcc > MAX_CATCHUP) cycleAcc = MAX_CATCHUP;
      if (cycleAcc >= 1) { const ran = Math.ceil(cycleAcc); cycles += ran; cycleAcc -= ran; if (cycleAcc < 0) cycleAcc = 0; }
    }
  }
  return cycles / SECONDS; // efektivní Hz
}

const rates = [50, 60, 75, 120, 144, 165];
console.log('displej |   STARÁ metoda        |   NOVÁ metoda');
console.log('--------|-----------------------|----------------------');
for (const hz of rates) {
  const o = simulate(hz, 'old'), n = simulate(hz, 'new');
  const op = (o/CLOCK*100).toFixed(0), np = (n/CLOCK*100).toFixed(1);
  console.log(`${String(hz).padStart(4)} Hz | ${(o/1e6).toFixed(3)} MHz (${op.padStart(3)} %) | ${(n/1e6).toFixed(3)} MHz (${np} %)`);
}
console.log('\ncíl = 2.048 MHz (100 %)');
