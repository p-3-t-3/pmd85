// keyboard.js — maticová klávesnice PMD 85 (fáze 02)
// Přesná matice převzatá z Bórikova SystemPIO (KeyMap). Port A vybírá jednu
// z 15 scan-linek, port B vrací bity 0-4 (sloupce), bit 5 = SHIFT, bit 6 = STOP,
// vše aktivní v nule. Klíč mapy = prohlížečový KeyboardEvent.code.
//
// Port B (čtený monitorem):
//   (~columns[PortA & 0x0F] & 0x1F) | (~shiftStop & 0x60)

// code -> [řádek 0..14, maska bitu 1|2|4|8|16]
const KEYMAP = {
  Tab: [13, 1], NumpadEnter: [13, 16], Enter: [14, 16], Space: [0, 16],
  PageUp: [14, 1], PageDown: [14, 2], End: [13, 8], Home: [13, 4],
  ArrowLeft: [12, 4], ArrowUp: [12, 8], ArrowRight: [14, 4], ArrowDown: [14, 8],
  Insert: [12, 2], Delete: [13, 2],

  Digit0: [9, 2], Digit1: [0, 2], Digit2: [1, 2], Digit3: [2, 2], Digit4: [3, 2],
  Digit5: [4, 2], Digit6: [5, 2], Digit7: [6, 2], Digit8: [7, 2], Digit9: [8, 2],

  KeyA: [0, 8], KeyB: [5, 16], KeyC: [3, 16], KeyD: [2, 8], KeyE: [2, 4],
  KeyF: [3, 8], KeyG: [4, 8], KeyH: [5, 8], KeyI: [7, 4], KeyJ: [6, 8],
  KeyK: [7, 8], KeyL: [8, 8], KeyM: [7, 16], KeyN: [6, 16], KeyO: [8, 4],
  KeyP: [9, 4], KeyQ: [0, 4], KeyR: [3, 4], KeyS: [1, 8], KeyT: [4, 4],
  KeyU: [6, 4], KeyV: [4, 16], KeyW: [1, 4], KeyX: [2, 16], KeyY: [5, 4], KeyZ: [1, 16],

  F1: [0, 1], F2: [1, 1], F3: [2, 1], F4: [3, 1], F5: [4, 1], F6: [5, 1],
  F7: [6, 1], F8: [7, 1], F9: [8, 1], F10: [9, 1], F11: [10, 1], F12: [11, 1],

  Semicolon: [9, 8], Equal: [11, 8], Comma: [8, 16], Minus: [10, 2],
  Period: [9, 16], Slash: [10, 16], Backquote: [12, 1], BracketLeft: [10, 4],
  Backslash: [11, 2], BracketRight: [11, 4], Quote: [10, 8],

  // Backspace se chová jako šipka vlevo (řádek 12, maska 4)
  Backspace: [12, 4],
};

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
