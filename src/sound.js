// sound.js — beeper PMD 85 přes Web Audio (fáze 04)
// Dva čtvercové oscilátory (1 kHz a 4 kHz) hradlované bity 0/1 portu C, jak je
// zapojený reproduktor PMD 85. Bit 2 (direct) sepnutý natrvalo = DC = ticho,
// takže ho ignorujeme (PWM přes bit 2 je věc pozdější fáze).
//
// Prohlížeč povolí zvuk až po interakci uživatele — proto ensureStarted()
// voláme z kliknutí/klávesy.

export class PmdSound {
  constructor(clockHz) {
    this.clockHz = clockHz;
    this.ctx = null;
    this.enabled = true;
    this._lastBits = 0;
  }

  ensureStarted() {
    if (this.ctx) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    // Prohlížeč může kontext na pozadí uspat nebo přerušit (Safari při
    // přepnutí aplikace, stav 'interrupted') — po návratu ho hned probudit.
    ctx.onstatechange = () => this.wake();

    this.master = ctx.createGain();
    this.master.gain.value = 0.12;              // beeper je hlasitý, držíme krotce
    this.master.connect(ctx.destination);

    this.g1 = ctx.createGain(); this.g1.gain.value = 0; this.g1.connect(this.master);
    this.g4 = ctx.createGain(); this.g4.gain.value = 0; this.g4.connect(this.master);

    this.o1 = ctx.createOscillator(); this.o1.type = 'square'; this.o1.frequency.value = 1000; this.o1.connect(this.g1); this.o1.start();
    this.o4 = ctx.createOscillator(); this.o4.type = 'square'; this.o4.frequency.value = 4000; this.o4.connect(this.g4); this.o4.start();
  }

  // Probudí už vytvořený kontext z jakéhokoli neběžícího stavu. Nový nezakládá,
  // takže je bezpečné volat i mimo gesto (návrat do okna, změna stavu).
  wake() {
    const ctx = this.ctx;
    if (!ctx || document.hidden || ctx.state === 'running' || ctx.state === 'closed') return;
    ctx.resume().catch(() => { /* Zkusí se znovu při dalším gestu. */ });
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) this.silence();
  }

  // Okamžité ticho: zahodí naplánované změny a zavře oba oscilátory. Volat při
  // pauze a skrytí karty — jinak by poslední tón zůstal znít, dokud stroj stojí.
  silence() {
    if (!this.ctx) return;
    this.g1.gain.cancelScheduledValues(0); this.g4.gain.cancelScheduledValues(0);
    this.g1.gain.value = 0; this.g4.gain.value = 0;
  }

  // Zvuk je zapnutý, ale nehraje: před prvním gestem kontext vůbec nevznikl,
  // nebo ho prohlížeč uspal (Safari po přepnutí aplikace).
  get blocked() {
    if (!this.enabled) return false;
    return !this.ctx || (this.ctx.state !== 'running' && this.ctx.state !== 'closed');
  }

  // zpracuje záznam změn zvuku za právě odběhnutý snímek
  // cyclesBefore = hodnota cpu.cycles na začátku snímku (pro časování v rámci snímku)
  feed(log, cyclesBefore) {
    if (log.length) this._lastBits = log[log.length - 1].bits;
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const tc = 0.0008; // ~0.8ms vyhlazení, ať to necvaká
    for (const e of log) {
      const t = now + Math.max(0, (e.cycle - cyclesBefore)) / this.clockHz;
      this.g1.gain.setTargetAtTime((e.bits & 1) ? 1 : 0, t, tc);
      this.g4.gain.setTargetAtTime((e.bits & 2) ? 1 : 0, t, tc);
    }
  }
}
