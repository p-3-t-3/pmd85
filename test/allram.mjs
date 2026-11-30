import assert from 'node:assert/strict';
import { Pmd85Machine } from '../src/machine.js';
for (const model of ['pmd85-2a','pmd85-3']) {
  const m=new Pmd85Machine(model);
  const mem=m.memory;
  const base=model==='pmd85-3'?0xE000:0x8000;
  const pattern=new Uint8Array(model==='pmd85-3'?8192:4096).fill(0xA7);
  m.loadRom(pattern); m.reset();
  assert.equal(mem.memRead(0),0xA7,'reset ROM mirror');
  mem.memWrite(base,0x39);
  assert.equal(mem.memRead(base),0xA7,'ROM on reads');
  m.ioWrite(0xF7,0x82); // PCH output, latches cleared
  assert.equal(mem.memRead(base),0x39,'all RAM enabled');
  m.ioWrite(0xF7,0x09); // set PC4
  assert.equal(mem.memRead(base),0xA7,'ROM read re-enabled');
  m.ioWrite(0xF7,0x08); // clear PC4
  assert.equal(mem.memRead(base),0x39,'RAM restored');
  m.ioWrite(0xF7,0x8A); // PCH input, pullup
  assert.equal(mem.memRead(base),0xA7,'pullup enables ROM');
  if(model==='pmd85-3') {
    mem.ram[0x2000]=0x21;
    assert.equal(mem.memRead(0x2000),0xA7,'PC5 reset-style ROM mirror');
    m.ioWrite(0xF7,0x82); m.ioWrite(0xF7,0x09);
    assert.equal(mem.memRead(0x2000),0x21,'PC5 low disables mirror');
  } else {
    mem.memWrite(0x9000,0x55); mem.memWrite(0xB000,0x66);
    assert.equal(mem.memRead(0x9000),0x55);
    assert.equal(mem.memRead(0xB000),0x66);
  }
  console.log('PASS',model,'ROM/RAM switching');
}
