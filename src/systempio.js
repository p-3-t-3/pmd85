// systempio.js — systémový obvod 8255-A (porty F4-F7)
//   PA (F4) out  = výběr řádku klávesnice
//   PB (F5) in   = čtení sloupců (aktivní v nule)
//   PC (F6)      = spodní bity zvuk/LED (zatím ignorováno),
//                  horní bity stav / stránkování (2A/3 — zatím ne)
//   CWR (F7)     = řídicí slovo
//
// KLÍČOVÉ: jakýkoli ZÁPIS na tento obvod shodí resetové zrcadlo ROM
// (memory.resetOff()). Monitor to dělá hned první instrukcí po skoku do ROM
// (8005: OUT F7), takže zrcadlo platí jen do nastavení obvodu.

export class SystemPIO {
  constructor(memory, keyboard) {
    this.mem = memory;
    this.kbd = keyboard;
    this.portA = 0xFF;
    this.portB = 0xFF;
    this.portC = 0xFF;
    this.cwr = 0x9B; // po resetu 8255: všechny brány vstup
  }

  reset() { this.portA = 0xFF; this.portB = 0xFF; this.portC = 0xFF; this.cwr = 0x9B; this.syncPaging(); }

  syncPaging() {
    // Port C high configured as INPUT -> pull-ups on PC4 and PC5.
    const highInput = !!(this.cwr & 0x08);
    this.mem.setPaging(highInput || !!(this.portC & 0x10),
                       highInput || !!(this.portC & 0x20));
  }

  // port: 0=A 1=B 2=C 3=CWR
  write(reg, val) {
    // odpojení zrcadla — na jakýkoli zápis systémového PIO
    this.mem.resetOff();

    val &= 0xFF;
    switch (reg & 3) {
      case 0: this.portA = val; break;            // výběr řádku klávesnice
      case 1: this.portB = val; break;
      case 2: this.portC = val; break;            // zvuk/LED/stránkování (zatím ne)
      case 3: // CWR
        if (val & 0x80) {          // mode-set: 8255 nuluje výstupní porty
          this.cwr = val;
          this.portA = 0; this.portB = 0; this.portC = 0;
        } else {                   // bit set/reset na port C
          const bit = (val >> 1) & 7;
          if (val & 1) this.portC |= (1 << bit); else this.portC &= ~(1 << bit);
        }
        break;
    }
    this.syncPaging();
  }

  read(reg) {
    switch (reg & 3) {
      case 0: return this.portA;
      case 1: return this.kbd.readB(this.portA & 0x0F); // sloupce + SHIFT/STOP vybraného řádku
      case 2: return this.portC;                 // horní bity: stav (idle), spodní zvuk/LED
      case 3: return this.cwr;
    }
    return 0xFF;
  }
}
