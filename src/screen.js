// screen.js — videořadič PMD 85 (fáze 06: barevné atributy)
// Organizace: 256 mikrořádků, krok 64 B, 48 viditelných bajtů/řádek.
// Bajt: bity 0..5 = 6 pixelů (BIT 0 = VLEVO!), bity 6-7 = barevný atribut té
// šestice. Zhasnutý bod = černé pozadí; svítící bod = barva atributu (1 ze 4).
//
// Atribut = (bajt & 0xC0) >> 6  →  D7*2 + D6:
//   0 (00)  1 (01=D6)  2 (10=D7)  3 (11)
// Zdroj modelu: https://pmd85.borik.net/wiki/VideoRAM
//   • RGB 85-1/2/2A: zelená / žlutá / tyrkysová / bílá  (zelená je nosný jas,
//     D6 přimíchá červenou → žlutá, D7 modrou → tyrkysová, obojí → bílá)
//   • TV/CV 85-1/2/2A: monofosfor — plný/snížený jas (D6) + blikání (D7)
//   • RGB 85-3: zelená / červená / modrá / fialová

export const SCREEN_W = 288;
export const SCREEN_H = 256;

const BLACK = [0x00, 0x00, 0x00];

// Každý režim: ink[4] barvy atributů + blink[4] které atributy blikají.
const MODES = {
  mono: {    // autentický TV/CV 85-1/2/2A — monofosfor, 2 jasy + blikání
    label: 'Mono (TV 85-1/2)',
    ink: [[0xC8, 0xE0, 0xC8], [0x74, 0x8C, 0x74], [0xC8, 0xE0, 0xC8], [0x74, 0x8C, 0x74]],
    blink: [false, false, true, true],
  },
  color: {   // RGB barva 85-1/2/2A — výchozí „zapnuté barvy"
    label: 'Barva (RGB 85-1/2)',
    ink: [[0x28, 0xE4, 0x28], [0xE8, 0xE0, 0x28], [0x28, 0xE0, 0xE0], [0xDC, 0xF0, 0xDC]],
    blink: [false, false, false, false],
  },
  color3: {  // RGB barva 85-3 — zelená / červená / modrá / fialová
    label: 'Barva (RGB 85-3)',
    ink: [[0x28, 0xE4, 0x28], [0xE8, 0x38, 0x28], [0x40, 0x54, 0xF0], [0xC8, 0x44, 0xE8]],
    blink: [false, false, false, false],
  },
};

const BLINK_FRAMES = 25; // ~0,5 s při 50 sn/s → blikání ~1 Hz

// pomocník: [r,g,b] → "rgb(r,g,b)" pro paletové dlaždice v UI
const toRgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

export class ScreenPMD85 {
  constructor() {
    this.rgba = new Uint8Array(SCREEN_W * SCREEN_H * 4);
    this.mode = 'color';      // default: barvy zapnuté
    this._tick = 0;
    this.blinkOn = true;
  }

  setMode(name) { if (MODES[name]) this.mode = name; }

  // id + label + ink (hex pro UI): jeden zdroj pravdy pro paletu ovládání
  get modes() {
    return Object.keys(MODES).map((k) => ({
      id: k,
      label: MODES[k].label,
      ink: MODES[k].ink.map(toRgb),
    }));
  }

  // zpětná kompatibilita se staršími voláními
  setMonochrome() { this.mode = 'mono'; }
  setStandardGrey() { this.mode = 'mono'; }

  // ram: Uint8Array celé paměti; vram začíná na 0xC000
  fillBuffer(ram, vramBase = 0xC000) {
    const m = MODES[this.mode] || MODES.color;
    const ink = m.ink, blink = m.blink;

    // fáze blikání (posune se každý snímek)
    this._tick = (this._tick + 1) % (2 * BLINK_FRAMES);
    this.blinkOn = this._tick < BLINK_FRAMES;

    const out = this.rgba;
    let o = 0;
    for (let y = 0; y < SCREEN_H; y++) {
      let src = vramBase + y * 64;
      for (let i = 0; i < 48; i++) {
        const b = ram[src + i];
        const attr = (b & 0xC0) >> 6;                 // bity 6-7 = atribut
        const dark = blink[attr] && !this.blinkOn;    // blikající atribut v zhaslé fázi
        const col = dark ? BLACK : ink[attr];
        for (let bit = 0x01; bit < 0x40; bit <<= 1) { // bity 0-5, bit 0 = vlevo
          const c = (b & bit) ? col : BLACK;
          out[o++] = c[0]; out[o++] = c[1]; out[o++] = c[2]; out[o++] = 0xFF;
        }
      }
    }
  }
}
