// rommodule.js — zásuvný ROM modul PMD 85 + ROM MEGAmodul (fáze 06)
// Standardní modul má vlastní 8255 na portech F8-FB:
//   PA (F8) in  = datové okno — čtení vrátí pack[adresa]
//   PB (F9) out = spodní bajt adresy (a čte se zpět jako výstupní latch)
//   PC (FA) out = horní bajt adresy (dtto)
//   CWR (FB)    = řídicí slovo (init 0x90)
// Adresní okno je 15bitové → 32 kB na stránku (bit 15 = mimo pack → 0xFF).
//
// ROM MEGAmodul (Nostalcomp / RM-TEAM) přidává STRÁNKOVACÍ REGISTR: čtení je
// identické, navíc `OUT 6Fh, NN` vybere aktuální 32 kB stránku NN. 8bitový
// registr → až 256 × 32 kB = 8 MB. Stránku dekóduje šasi (machine.js) na portu
// 6Fh a volá setPage(); registr se NULUJE RESETem.
// Viz https://pmd85.borik.net/wiki/ROM_MEGAmodul a .../MRM_Booter

export const ROM_PAGE = 32 * 1024;        // 32 kB = jedna stránka MEGAmodulu
export const ROM_MAX_PAGES = 256;         // 8bitový registr stránky
export const ROM_PACK_SIZE = ROM_PAGE;    // výchozí velikost packu (přeroste dle obrazu)

export class RomModule {
  constructor() {
    this.pack = new Uint8Array(ROM_PAGE).fill(0xFF);
    this.portB = 0;   // adresa low (výstupní latch, čitelný)
    this.portC = 0;   // adresa high
    this.cwr = 0x90;  // řídicí slovo 8255
    this.page = 0;    // stránkovací registr MEGAmodulu (0 = jako standardní modul)
    this.inserted = false;
  }

  // Vloží obraz. Pack se zvětší tak, aby se celý vešel (zarovnáno na 32 kB
  // stránky), takže MRM přes 32 kB se uloží celý, ne jen prvních 32 kB.
  insert(bytes, addressKB = 0) {
    const off = addressKB * 1024;
    const need = off + bytes.length;
    const size = Math.max(ROM_PAGE, Math.ceil(need / ROM_PAGE) * ROM_PAGE);
    const pack = new Uint8Array(size).fill(0xFF);
    pack.set(bytes.subarray(0, size - off), off);
    this.pack = pack;
    this.page = 0;
    this.inserted = true;
  }

  removeAll() {
    this.pack = new Uint8Array(ROM_PAGE).fill(0xFF);
    this.page = 0;
    this.inserted = false;
  }

  // stránkovací registr (port 6Fh). Nulován RESETem.
  setPage(n) { this.page = n & 0xFF; }
  reset() { this.page = 0; }

  get pages() { return Math.floor(this.pack.length / ROM_PAGE); }

  // reg: 0=A 1=B 2=C 3=CWR
  write(reg, val) {
    val &= 0xFF;
    switch (reg & 3) {
      case 1: this.portB = val; break; // adresa low
      case 2: this.portC = val; break; // adresa high
      case 3: this.cwr = val; break;   // CWR (jen zapamatuj)
      // case 0 (PA) je na straně CPU vstup → zápis ignorujeme
    }
  }

  read(reg) {
    switch (reg & 3) {
      case 0: { // datové okno: 15bitová adresa v rámci vybrané 32 kB stránky
        const addr = this.portB | (this.portC << 8);
        if (addr & 0x8000) return 0xFF;                  // mimo okno stránky
        const phys = this.page * ROM_PAGE + addr;        // + offset stránky
        return phys < this.pack.length ? this.pack[phys] : 0xFF;
      }
      case 1: return this.portB; // výstupní latch (monitor si adresu čte zpět a inkrementuje)
      case 2: return this.portC;
      case 3: return this.cwr;
    }
    return 0xFF;
  }
}
