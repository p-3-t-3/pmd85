// PMD 85 memory decoder: 85-1/2, 85-2A and 85-3.
export const VRAM_BASE = 0xC000;
export const VRAM_END = 0xFFFF;
export class Pmd85Memory {
  constructor(model = 'pmd85-1') {
    this.ram = new Uint8Array(0x10000);
    this.model = model;
    this.rom = new Uint8Array(model === 'pmd85-3' ? 0x2000 : 0x1000);
    this.resetShadow = true;
    this.pc4 = true; // PCH inputs: pull-ups
    this.pc5 = true;
  }
  setModel(model) {
    this.model = model;
    this.rom = new Uint8Array(model === 'pmd85-3' ? 0x2000 : 0x1000);
    this.resetOn();
  }
  loadRom(bytes) {
    if (bytes.length !== this.rom.length)
      throw new Error(`Monitor ${this.model}: expected ${this.rom.length} bytes, got ${bytes.length}`);
    this.rom.set(bytes);
  }
  resetOn() { this.resetShadow = true; this.pc4 = true; this.pc5 = true; }
  resetOff() { this.resetShadow = false; }
  isInReset() { return this.resetShadow; }
  isVideo(addr) { return addr >= VRAM_BASE && addr <= VRAM_END; }
  setPaging(pc4, pc5) { this.pc4 = !!pc4; this.pc5 = !!pc5; }
  memRead(addr) {
    addr &= 0xFFFF;
    if (this.model === 'pmd85-3') {
      // PC5=H: 8 KB monitor mirrored in each 8 KB block (reset boot).
      if (this.pc5) return this.rom[addr & 0x1FFF];
      if (this.pc4 && addr >= 0xE000) return this.rom[addr - 0xE000];
      return this.ram[addr];
    }
    if (this.resetShadow && addr < 0x4000) {
      const blk = (addr >> 12) & 0xF;
      return (blk === 0 || blk === 2) ? this.rom[addr & 0xFFF] : 0xFF;
    }
    if (addr < 0x8000 || addr >= 0xC000) return this.ram[addr];
    if (this.model === 'pmd85-2a' && !this.pc4) return this.ram[addr];
    if ((addr >= 0x8000 && addr < 0x9000) || (addr >= 0xA000 && addr < 0xB000))
      return this.rom[addr & 0x0FFF];
    return this.model === 'pmd85-2a' ? this.ram[addr] : 0xFF;
  }
  memWrite(addr, val) {
    addr &= 0xFFFF; val &= 0xFF;
    // 2A/3: write-through behind ROM, including video RAM on model 3.
    if (this.model === 'pmd85-2a' || this.model === 'pmd85-3' || addr < 0x8000 || addr >= 0xC000)
      this.ram[addr] = val;
  }
}
