// keyboard.js — maticová klávesnice PMD 85
//
// Port A vybírá jednu z 15 scan-linek (0–14), port B vrací bity 0–4 (sloupce),
// bit 5 = SHIFT, bit 6 = STOP, vše aktivní v nule:
//   (~columns[PortA & 0x0F] & 0x1F) | (~shiftStop & 0x60)
//
// Rozložení je odvozené z obsluhy klávesnice v monitoru. Monitor 1 (rutina
// 84A1, tabulka 8400) projde scan-linky, přečte port B a hledá jeho hodnotu
// (& 3Fh) v tabulce bloků po 16 bajtech: [vzor portu B, kód pro linku 0..14].
// Vzor s jediným nulovým bitem 0–4 je jedna fyzická řada kláves, linka je
// pozice v řadě; bit 5 rozlišuje SHIFT. Monitor 2 a 3 (tabulka 82D0) mají
// stejnou matici, jen s kódy ASCII. Bity 0–4 = řady kláves:
//   bit 0: K0–K11 (D0h–DBh), linky 12–14 WRK, C-D, RCL
//   bit 1: 1 2 3 4 5 6 7 8 9 0 _ (11: jen monitor 2/3), linky 12–14 INS, DEL, CLR
//   bit 2: Q W E R T Z U I O P @ \,                  linky 12–14 ←, ↖ (home), →
//   bit 3: A S D F G H J K L ; : [,                  linky 12–14 ⇤, ↘, ⇥
//          (monitor 1: posun okna řádku o znak vpravo/vlevo, kódy 86h/88h)
//   bit 4: mezera, Y X C V B N M , . /,              linky 13–14 EOL (dvojitá klávesa)
//
// PC klávesy se přiřazují podle fyzické polohy v řadě (KeyboardEvent.code),
// kurzorový blok podle funkce kláves PMD.

const COLS = { K: 1, NUM: 2, TOP: 4, MID: 8, LOW: 16 };

// fyzické řady PC: index v poli = scan-linka
const ROWS = [
  [COLS.K,   ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']],
  [COLS.NUM, ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8',
              'Digit9', 'Digit0', 'Minus', 'Equal']],
  [COLS.TOP, ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP',
              'BracketLeft', 'BracketRight']],
  [COLS.MID, ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL',
              'Semicolon', 'Quote', 'Backslash']],
  [COLS.LOW, ['Space', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma',
              'Period', 'Slash', 'IntlBackslash']],
];

// pravý blok PMD (linky 12–14) a další klávesy podle funkce
const BLOCK = {
  Backquote: [12, COLS.K],   Tab: [13, COLS.K],         PageUp: [14, COLS.K],      // WRK C-D RCL
  Insert: [12, COLS.NUM],    Delete: [13, COLS.NUM],    PageDown: [14, COLS.NUM],  // INS DEL CLR
  ArrowLeft: [12, COLS.TOP], Home: [13, COLS.TOP],      ArrowRight: [14, COLS.TOP],// ← ↖ →
  ArrowUp: [12, COLS.MID],   End: [13, COLS.MID],       ArrowDown: [14, COLS.MID], // ⇤ ↘ ⇥
  NumpadEnter: [13, COLS.LOW], Enter: [14, COLS.LOW],                              // EOL
  Backspace: [12, COLS.TOP],                                                       // jako ←
};

// code -> [scan-linka 0..14, maska sloupce]
export const KEYMAP = { ...BLOCK };
for (const [mask, codes] of ROWS) codes.forEach((code, line) => { KEYMAP[code] = [line, mask]; });

// speciální klávesy do registru shiftStop (bit 5 = SHIFT, bit 6 = STOP)
const SHIFT_CODES = new Set(['ShiftLeft', 'ShiftRight']);
const STOP_CODES = new Set(['Escape', 'ControlLeft', 'ControlRight']);

export class Keyboard {
  constructor() {
    this.columns = new Uint8Array(16); // aktivní v jedničce (bit = stisknuto)
    this.shiftStop = 0;                // bit5 SHIFT, bit6 STOP
  }

  reset() { this.columns.fill(0); this.shiftStop = 0; }

  // vrací hodnotu portu B pro vybraný řádek (aktivní v nule)
  readB(portA) {
    return ((~this.columns[portA & 0x0F]) & 0x1F) | ((~this.shiftStop) & 0x60);
  }

  // je code vůbec klávesa, kterou obsluhujeme?
  handles(code) { return code in KEYMAP || SHIFT_CODES.has(code) || STOP_CODES.has(code); }

  setKey(code, down) {
    if (SHIFT_CODES.has(code)) { if (down) this.shiftStop |= 0x20; else this.shiftStop &= ~0x20; return; }
    if (STOP_CODES.has(code))  { if (down) this.shiftStop |= 0x40; else this.shiftStop &= ~0x40; return; }
    const m = KEYMAP[code];
    if (!m) return;
    const [line, mask] = m;
    if (down) this.columns[line] |= mask; else this.columns[line] &= ~mask;
  }

  releaseAll() { this.reset(); }
}
