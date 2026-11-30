// app.js — webové čelo emulátoru PMD 85 (fáze 06)
// Přepínatelný profil stroje (85-1 / 85-2): profil jen řekne, které obrazy
// nahrát. Hardwarový model je týž. Ruční sloty (ROM / MODUL / PÁSKA) profil
// kdykoli přebijí. Modul se zasune sám; BASIC spustíš příkazem, který pro daný
// stroj hlásí pruh stavu (na 85-1 je to BASIC G).
//
// Rozhraní: vlevo obrazovka, vpravo ovládací sloupec (stroj → média → tlačítka
// → barevný výstup), pod obrazovkou celá obrazovka + stav, dole oddělovač.

import { Pmd85Machine, CLOCK_HZ } from './src/machine.js';
import { SCREEN_W, SCREEN_H } from './src/screen.js';
import { PmdSound } from './src/sound.js';
import { PROFILES, DEFAULT_PROFILE, getProfile } from './src/profiles.js';

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
const image = ctx.createImageData(SCREEN_W, SCREEN_H);

const msg   = document.getElementById('msg');
const led   = document.getElementById('led');
const title = document.getElementById('title');

const machineBox = document.getElementById('machine');   // segmentový přepínač stroje
const romName    = document.getElementById('rom-name');
const modName    = document.getElementById('mod-name');
const tapeName   = document.getElementById('tape-name');
const modEject   = document.getElementById('mod-eject');
const tapeEject  = document.getElementById('tape-eject');
const romLoad    = document.getElementById('rom-load');
const modLoad    = document.getElementById('mod-load');
const tapeLoad   = document.getElementById('tape-load');
const tapePlay   = document.getElementById('tape-play');

const machine = new Pmd85Machine();
const sound = new PmdSound(CLOCK_HZ);
let running = false;
let romLoaded = false;
let currentProfile = getProfile(DEFAULT_PROFILE);

// zvuk povolit až po první interakci (politika prohlížečů)
function wakeAudio() { sound.ensureStarted(); }
window.addEventListener('pointerdown', wakeAudio);
window.addEventListener('keydown', wakeAudio);
// návrat do okna / na kartu: probudit zvuk, který prohlížeč mezitím uspal
window.addEventListener('focus', () => sound.wake());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sound.silence();   // smyčka stojí — nenechat viset tón
  sound.wake();
});

// Hláška přes obrazovku: stroj běží hned po načtení, ale zvuk se rozezní až
// po prvním kliknutí nebo klávese (politika prohlížečů; a ať neřve hned po
// startu). Nápovědu lidé nečtou, takže to musí být vidět přímo na obrazu.
const soundHint = document.getElementById('sound-hint');
function updateSoundHint() {
  if (!soundHint) return;
  const blocked = running && romLoaded && !document.hidden && sound.blocked;
  if (soundHint.hidden === blocked) soundHint.hidden = !blocked;
}
// Kliknutí samo probudí zvuk přes pointerdown; Enter na štítku také.
soundHint?.addEventListener('click', () => { wakeAudio(); soundHint.blur(); });

// popisek EPROM na slotu ROM podle verze (4 KB monitor = 2732, 8 KB = 2764)
function setEprom(type = '2732') {
  const lbl = document.getElementById('eprom-label');
  if (lbl) lbl.textContent = type;
  const slot = document.getElementById('rom-slot');
  if (slot) slot.title = `ROM monitoru (EPROM ${type})`;
}
function setStatus(text, on) { if (msg) msg.textContent = text; if (led) led.classList.toggle('on', !!on); }
const baseName = (p) => (p || '').split('/').pop();

// stav slotu média: jméno + popisek tlačítka Vložit/Vyměnit + zpřístupnění
// ovladačů. Tlačítka zůstávají v panelu vždy (jako na kazeťáku), jen se
// zašednou, když nedávají smysl (prázdno). REC je zatím disabled natvrdo.
const SLOT_EMPTY = { rom: '— vložit —', mod: '— prázdno —', tape: '— žádná —' };
const SLOT_EL = {
  rom:  { name: romName,  load: romLoad,  eject: null,      play: null },
  mod:  { name: modName,  load: modLoad,  eject: modEject,  play: null },
  tape: { name: tapeName, load: tapeLoad, eject: tapeEject, play: tapePlay },
};
function setSlot(kind, filename) {
  const s = SLOT_EL[kind]; if (!s) return;
  const filled = !!filename;
  if (s.name) { s.name.textContent = filled ? filename : SLOT_EMPTY[kind]; s.name.classList.toggle('set', filled); }
  if (s.load)  s.load.title = filled ? 'Vyměnit' : 'Vložit';
  if (s.eject) s.eject.disabled = !filled;   // vysunout jde jen když je co
  if (s.play)  s.play.disabled = !filled;    // přehrát jde jen s páskou
}

async function fetchBytes(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return new Uint8Array(await resp.arrayBuffer());
}

// --- profil stroje: nahraj monitor (+ volitelně modul a pásku), resetuj ---
async function applyProfile(id) {
  const p = getProfile(id);
  currentProfile = p;
  running = false; romLoaded = false;
  setStatus(`nahrávám ${p.name}…`, false);

  machine.setModel(p.id);
  // monitor je povinný
  const rom = await fetchBytes(p.monitor);
  machine.loadRom(rom);
  romLoaded = true;
  setSlot('rom', baseName(p.monitor));

  // modul a páska jsou volitelné — chybějící obraz stroj nezablokuje
  if (p.module) {
    try { machine.loadModule(await fetchBytes(p.module), 0); setSlot('mod', baseName(p.module)); }
    catch { setSlot('mod', null); }
  } else { setSlot('mod', null); }

  if (p.tape) {
    try { machine.insertTape(parseTape(await fetchBytes(p.tape))); setSlot('tape', baseName(p.tape)); }
    catch { setSlot('tape', null); }
  } else { setSlot('tape', null); }

  machine.reset();        // reset pásku jen převine, modul nechá zasunutý
  running = true;

  title.textContent = `Tesla ${p.name} · ${p.subtitle}`;
  setEprom(p.eprom);
  setStatus(`${p.name} · běží`, true);
  markMachine(id);
}

// naplň přepínač strojů z registru profilů (segmentová tlačítka)
function buildMachineSwitch() {
  if (!machineBox) return;
  machineBox.innerHTML = '';
  for (const id of Object.keys(PROFILES)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = id;
    b.textContent = PROFILES[id].name.replace(/^PMD /, '');
    b.addEventListener('click', () => {
      wakeAudio();
      applyProfile(id).catch(() =>
        setStatus(`profil ${id}: chybí obraz — nahraj ROM`, false));
    });
    machineBox.appendChild(b);
  }
  markMachine(DEFAULT_PROFILE);
}

function markMachine(id) {
  if (!machineBox) return;
  for (const b of machineBox.children) b.classList.toggle('on', b.dataset.id === id);
}

// --- sdílené nahrávání médií (používají sloty i přetažení na plochu) ---
function loadRomFile(file) {
  const r = new FileReader();
  r.onload = () => {
    machine.loadRom(new Uint8Array(r.result));
    romLoaded = true;
    machine.reset();
    running = true;
    setSlot('rom', file.name);
    setStatus(`ROM ${file.name} · běží`, true);
  };
  r.readAsArrayBuffer(file);
}

function loadModuleFile(file) {
  const r = new FileReader();
  r.onload = () => {
    machine.loadModule(new Uint8Array(r.result), 0);
    setSlot('mod', file.name);
    setStatus(`modul ${file.name} vložen`, true);
  };
  r.readAsArrayBuffer(file);
}

function loadTapeFile(file) {
  const r = new FileReader();
  r.onload = () => {
    machine.insertTape(parseTape(new Uint8Array(r.result)));
    setSlot('tape', file.name);
    setStatus(`páska ${file.name} vložena`, true);
  };
  r.readAsArrayBuffer(file);
}

// --- kazeta (.pmd / .ptp) ---
// .pmd = surový proud pásky (leader 0xFF...); .ptp = kontejner: [len:2 LE][blok] × N
function parseTape(bytes) {
  if (bytes.length >= 1 && bytes[0] === 0xFF) return bytes;        // surová .pmd
  const out = [];
  let i = 0;
  while (i + 2 <= bytes.length) {
    const len = bytes[i] | (bytes[i + 1] << 8);
    i += 2;
    if (len === 0 || i + len > bytes.length) break;
    for (let j = 0; j < len; j++) out.push(bytes[i + j]);
    i += len;
  }
  return out.length ? new Uint8Array(out) : bytes;                // fallback: ber jak je
}

// --- ovladače šachet: každé tlačítko = jedna akce (žádné klikání do plochy) ---
function wireLoad(loadId, inputId, onLoad) {
  const btn = document.getElementById(loadId);
  const input = document.getElementById(inputId);
  if (btn && input) btn.addEventListener('click', () => input.click());
  if (input) input.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) onLoad(f);
    e.target.value = '';                     // týž soubor půjde vložit znovu
  });
}
wireLoad('rom-load',  'romfile',  loadRomFile);
wireLoad('mod-load',  'modfile',  loadModuleFile);
wireLoad('tape-load', 'tapefile', loadTapeFile);

// PLAY: převinout na začátek a nazbrojit pásku (čtení pak spustí monitor MGLD)
if (tapePlay) tapePlay.addEventListener('click', () => {
  machine.playTape();
  setStatus('páska převinuta', true);
});

// EJECT: vysunout médium (tlačítko je aktivní jen když je co vyndat)
if (modEject) modEject.addEventListener('click', () => {
  machine.ejectModule();
  setSlot('mod', null);
  setStatus('modul vyjmut', romLoaded);
});
if (tapeEject) tapeEject.addEventListener('click', () => {
  machine.ejectTape();
  setSlot('tape', null);
  setStatus('páska vysunuta', romLoaded);
});

// --- ovládání ---
document.getElementById('reset').addEventListener('click', () => {
  if (!romLoaded) return;
  wakeAudio();
  machine.reset();
  setStatus('reset · běží', true);
  running = true;
});
const sndBtn = document.getElementById('sound');
if (sndBtn) sndBtn.addEventListener('click', () => {
  wakeAudio();
  const on = !(sound.enabled);
  sound.setEnabled(on);
  sndBtn.textContent = on ? '🔊 ZVUK' : '🔇 ZVUK';
});
document.getElementById('pause').addEventListener('click', () => {
  if (!romLoaded) return;
  running = !running;
  if (!running) sound.silence();
  setStatus(running ? 'běží' : 'pauza', running);
});

// --- celá obrazovka ---
const stage = document.getElementById('stage');
const fsBtn = document.getElementById('fullscreen');
function toggleFullscreen() {
  if (!document.fullscreenElement) stage.requestFullscreen?.();
  else document.exitFullscreen?.();
}
if (fsBtn) fsBtn.addEventListener('click', toggleFullscreen);
canvas.addEventListener('dblclick', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  if (fsBtn) fsBtn.textContent = document.fullscreenElement ? '⛶ Zpět z celé obrazovky' : '⛶ Celá obrazovka';
});

// --- přetažení souboru na obrazovku (auto-detekce podle přípony) ---
['dragenter', 'dragover'].forEach((ev) =>
  stage.addEventListener(ev, (e) => { e.preventDefault(); stage.classList.add('drag'); }));
['dragleave', 'drop'].forEach((ev) =>
  stage.addEventListener(ev, (e) => { e.preventDefault(); stage.classList.remove('drag'); }));
stage.addEventListener('drop', (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  wakeAudio();
  const ext = file.name.toLowerCase().split('.').pop();
  if (ext === 'rmm' || ext === 'mrm') loadModuleFile(file);
  else if (ext === 'pmd' || ext === 'ptp') loadTapeFile(file);
  else loadRomFile(file);   // .rom / .bin / ostatní → monitor
});

// --- klávesnice: host -> matice PMD ---
function onKey(e, down) {
  if (!romLoaded) return;
  if (machine.keyboard.handles(e.code)) {
    machine.keyboard.setKey(e.code, down);
    e.preventDefault(); // Tab/mezerník/šipky ať neovládají prohlížeč
  }
}
window.addEventListener('keydown', (e) => onKey(e, true));
window.addEventListener('keyup', (e) => onKey(e, false));
// při ztrátě fokusu pustit všechny klávesy (jinak by „uvízly")
window.addEventListener('blur', () => machine.keyboard.releaseAll());

// --- hlavní smyčka: takty podle SKUTEČNĚ uplynulého času (ne podle snímků) ---
// requestAnimationFrame tiká rychlostí monitoru (60/120/144 Hz), ne padesátkou.
// Kdybychom počítali pevný rozpočet „na snímek", běžela by emulace na 60Hz o
// 20 % a na 144Hz skoro 3× rychleji. Proto měříme reálné milisekundy a takty
// dávkujeme podle nich — výsledná rychlost je pak nezávislá na obnovovací frekvenci.
const MAX_CATCHUP = Math.round(CLOCK_HZ / 20); // strop ~50 ms práce na snímek (proti spirále smrti)
let cycleAcc = 0;                              // nakumulovaný takt. dluh k odběhnutí
let lastTs = 0;                                // časová značka minulého snímku (ms)

function frame(now) {
  updateSoundHint();
  if (running && romLoaded) {
    if (!lastTs) lastTs = now;
    let dt = (now - lastTs) / 1000;            // sekundy od minulého snímku
    lastTs = now;
    if (dt > 0.1) dt = 0.1;                    // po přepnutí tabu/uspání neskákej dopředu
    cycleAcc += dt * CLOCK_HZ;
    if (cycleAcc > MAX_CATCHUP) cycleAcc = MAX_CATCHUP;  // nesplatitelný dluh zahoď
    if (cycleAcc >= 1) {
      const cyclesBefore = machine.cpu.cycles;
      machine.run(cycleAcc);
      cycleAcc -= (machine.cpu.cycles - cyclesBefore);   // odečti, co reálně odběhlo
      if (cycleAcc < 0) cycleAcc = 0;
      sound.feed(machine.drainSound(), cyclesBefore);
    }
    machine.render();
    image.data.set(machine.screen.rgba);
    ctx.putImageData(image, 0, 0);
  } else {
    lastTs = 0;   // po pauze začni měřit čas znovu, ať se nenahromadí falešný dluh
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- barevný výstup — paletové dlaždice (barva / mono / 85-3) ---
function buildPalette() {
  const box = document.getElementById('display');
  if (!box) return;
  box.innerHTML = '';
  for (const m of machine.screen.modes) {
    const chip = document.createElement('div');
    chip.className = 'swatch';
    chip.dataset.id = m.id;

    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const c of (m.ink || [])) {
      const i = document.createElement('i'); i.style.background = c; chips.appendChild(i);
    }
    const lbl = document.createElement('span');
    lbl.className = 'lbl'; lbl.textContent = m.label;

    chip.append(chips, lbl);
    chip.addEventListener('click', () => {
      machine.screen.setMode(m.id);
      for (const s of box.children) s.classList.toggle('on', s.dataset.id === m.id);
    });
    box.appendChild(chip);
  }
  for (const s of box.children) s.classList.toggle('on', s.dataset.id === machine.screen.mode);
}

// --- start: postav ovládání a nahraj výchozí profil ---
buildPalette();
buildMachineSwitch();
applyProfile(DEFAULT_PROFILE)
  .catch(() => setStatus(`nahraj ROM slotem EPROM ${getProfile(DEFAULT_PROFILE).eprom}`, false));
