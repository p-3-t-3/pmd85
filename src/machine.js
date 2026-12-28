// machine.js — šasi PMD 85. Jádro + dvoustavový dekodér + systémový 8255
// (klávesnice) + videořadič + zásuvný ROM modul (F8-FB). Kazeta (8251) je
// zatím záslepka.
//
// Varianty (.2/.2A/.3) později přibydou jako datové delty téhle konfigurace.

import { Intel8080 } from './intel8080.js';
import { Pmd85Memory } from './memory.js';
import { SystemPIO } from './systempio.js';
import { Keyboard } from './keyboard.js';
import { ScreenPMD85 } from './screen.js';
import { RomModule } from './rommodule.js';
import { Tape } from './tape.js';

export const CLOCK_HZ = 2048000; // 2.048 MHz

export class Pmd85Machine {
  constructor(model = 'pmd85-1') {
    this.memory = new Pmd85Memory(model);
    this.keyboard = new Keyboard();
    this.systemPIO = new SystemPIO(this.memory, this.keyboard);
    this.screen = new ScreenPMD85();
    this.romModule = new RomModule();
    this.tape = new Tape();
    this.tape.setModel(model);

    // sběrnice pro CPU
    const self = this;
    this.bus = {
      memRead: (a) => self.memory.memRead(a),
      memWrite: (a, v) => self.memory.memWrite(a, v),
      ioRead: (p) => self.ioRead(p),
      ioWrite: (p, v) => self.ioWrite(p, v),
    };
    this.cpu = new Intel8080(this.bus);
    // Advance cassette timing on *every* emulated instruction, also when
    // callers step the CPU directly (tests, single-step debugger).
    const cpuStep = this.cpu.step.bind(this.cpu);
    this.cpu.step = () => {
      const elapsed = cpuStep();
      this.tape.advance(elapsed);
      return elapsed;
    };

    // zvuk: záznam změn bitů portu C (0-2) s časovou značkou v taktech
    this.soundLog = [];
    this._lastSound = 0;
  }

  setModel(id) { this.memory.setModel(id); this.systemPIO.reset(); this.tape.setModel(id); }
  loadRom(bytes) { this.memory.loadRom(bytes); }
  loadModule(bytes, addressKB = 0) { this.romModule.insert(bytes, addressKB); }
  insertTape(bytes) { this.tape.insert(bytes); }
  ejectTape() { this.tape.eject(); }
  playTape() { this.tape.rewind(); this.tape.playing = true; }   // převinout na začátek a nazbrojit
  stopTape() { this.tape.playing = false; }                         // zastavit na místě
  ejectModule() { this.romModule.removeAll(); }

  reset() {
    this.memory.resetOn();
    this.systemPIO.reset();
    this.keyboard.reset();
    this.cpu.reset();      // PC=0000 → boot ze zrcadla ROM
    this.tape.setModel(this.memory.model);
    this.romModule.reset();  // vynuluj stránkovací registr MEGAmodulu (HW: RESET)
    this.soundLog = [];
    this._lastSound = this.systemPIO.portC & 0x07;
  }

  // --- I/O dekodér ---
  ioRead(port) {
    port &= 0xFF;
    if ((port & 0xFC) === 0xF4) return this.systemPIO.read(port & 3);     // 8255-A
    if ((port & 0xFC) === 0xF8) return this.romModule.read(port & 3);     // ROM modul
    if ((port & 0xFE) === 0x1E) return this.tape.read(port);              // 8251 kazeta (data/stav)
    return 0xFF;
  }

  ioWrite(port, val) {
    port &= 0xFF;
    if ((port & 0xFC) === 0xF4) {
      this.systemPIO.write(port & 3, val);            // 8255-A (+ resetOff)
      const sb = this.systemPIO.portC & 0x07;         // zvukové bity
      if (sb !== this._lastSound) {
        this._lastSound = sb;
        this.soundLog.push({ cycle: this.cpu.cycles, bits: sb });
        if (this.soundLog.length > 8192) this.soundLog.shift();
      }
      return;
    }
    if ((port & 0xFC) === 0xF8) { this.romModule.write(port & 3, val); return; } // ROM modul
    if (port === 0x6F) { this.romModule.setPage(val); return; }           // MEGAmodul: výběr 32 kB stránky
    if ((port & 0xFE) === 0x1E) { this.tape.write(port, val); return; }   // 8251 kazeta
    // ostatní porty ignoruji
  }

  // odběh daného počtu taktů
  run(cycles) {
    let done = 0;
    while (done < cycles) done += this.cpu.step();
    return done;
  }

  // vyzvedne a vyprázdní log změn zvuku (pro audio vrstvu)
  drainSound() { const l = this.soundLog; this.soundLog = []; return l; }

  // aktuální zvukové bity (0-2 portu C)
  soundBits() { return this.systemPIO.portC & 0x07; }

  // překreslení framebufferu z VideoRAM
  render() { this.screen.fillBuffer(this.memory.ram, 0xC000); }
}
