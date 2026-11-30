// PMD 85 cassette / 8251: 85-1 byte USART; 85-2/2A/3 cycle-timed DSR.
const CPU_HZ = 2048000;
const HALF_HZ = 2400;
const TX_IDLE = 0x05; // TxRDY | TxEMPTY

export class Tape {
  constructor() {
    this.data = new Uint8Array(0);
    this.playing = false;
    this.signalMode = false;
    this.reset();
  }
  setModel(model) { this.signalMode = model !== 'pmd85-1'; this.reset(); }
  insert(bytes) { this.data = new Uint8Array(bytes); this.playing = true; this.rewind(); }
  eject() { this.data = new Uint8Array(0); this.playing = false; this.rewind(); }
  rewind() {
    this.pos = 0;
    this.armed = false;
    this.statusSeen = false;
    this.statusGap = 65535;
    this.halfClock = 0;
    this.pilotLeft = 0;
    this.pauseLeft = 0;
    this.level = 0;
    this.frameHalf = 0;
    this.frameActive = false;
    this.frameByte = 0;
    this.leaderPhase = 0;
    this.leaderCount = 0;
  }
  get remaining() { return Math.max(0, this.data.length - this.pos); }
  reset() {
    this.expectMode = true;
    this.mode = 0;
    this.cmd = 0;
    this.receiverEnabled = false;
    this.rewind();
  }
  nextByte() { return this.pos < this.data.length ? this.data[this.pos++] : null; }
  headerByte(value) {
    if (this.leaderPhase === 3) {
      if (--this.leaderCount === 0) { this.pauseLeft = 1200; this.leaderPhase = 0; }
    } else if (this.leaderPhase === 2) {
      if (value === 0x55) {
        if (++this.leaderCount === 16) { this.leaderPhase = 3; this.leaderCount = 15; }
      } else { this.leaderPhase = 0; this.leaderCount = 0; }
    } else if (this.leaderPhase === 1) {
      if (value === 0 && this.leaderCount < 16) this.leaderCount++;
      else if (value === 0x55 && this.leaderCount === 16) { this.leaderPhase = 2; this.leaderCount = 1; }
      else { this.leaderPhase = 0; this.leaderCount = value === 0xFF ? 1 : 0; }
    } else if (value === 0xFF) {
      if (this.leaderCount < 16) this.leaderCount++;
    } else if (value === 0 && this.leaderCount === 16) {
      this.leaderPhase = 1; this.leaderCount = 1;
    } else this.leaderCount = 0;
  }
  nextHalf() {
    if (this.pilotLeft) { this.level = this.pilotLeft & 1; this.pilotLeft--; return; }
    if (this.pauseLeft) { this.level = this.pauseLeft & 1; this.pauseLeft--; return; }
    if (!this.frameActive) {
      const b = this.nextByte();
      if (b === null) { this.level = 0; return; }
      this.frameByte = b;
      this.frameHalf = 0;
      this.frameActive = true;
    }
    const index = this.frameHalf >> 1;
    const bit = index === 0 ? 0 : index <= 8 ? (this.frameByte >> (index - 1)) & 1 : 1;
    this.level = (this.frameHalf & 1) ? bit : (bit ^ 1);
    if (++this.frameHalf === 22) {
      this.frameActive = false;
      this.headerByte(this.frameByte);
    }
  }
  advance(tstates) {
    if (!this.signalMode || !this.playing) return;
    this.statusGap = Math.min(65535, this.statusGap + tstates);
    if (!this.armed) return;
    this.halfClock += tstates * HALF_HZ;
    while (this.halfClock >= CPU_HZ) {
      this.halfClock -= CPU_HZ;
      this.nextHalf();
    }
  }
  read(port) {
    if ((port & 1) === 0) {
      if (this.receiverEnabled && this.playing) {
        const b = this.nextByte();
        if (b !== null) return b;
      }
      return 0xFF;
    }
    if (this.signalMode && this.playing && !this.receiverEnabled) {
      // Emulator auto-play heuristic, not an 8251 hardware rule.
      if (!this.armed && this.statusSeen && this.statusGap < 64) {
        this.armed = true;
        this.pilotLeft = 7200;
        this.halfClock = 0;
      }
      this.statusSeen = true;
      this.statusGap = 0;
      return TX_IDLE | (this.level ? 0x80 : 0);
    }
    return TX_IDLE | (this.receiverEnabled && this.playing && this.remaining ? 0x02 : 0);
  }
  write(port, val) {
    if (!(port & 1)) return; // MGSV not implemented
    val &= 0xFF;
    if (this.expectMode) {
      this.mode = val;
      this.expectMode = false;
    } else if (val & 0x40) {
      this.expectMode = true;
      this.receiverEnabled = false;
    } else {
      this.cmd = val;
      this.receiverEnabled = (val & 0x04) !== 0;
    }
  }
}
