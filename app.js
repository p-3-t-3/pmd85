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
const tapeStop   = document.getElementById('tape-stop');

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
// Krátká hláška přes obraz (ROM, modul, páska, chyby): po 8 s zmizí, kliknutím hned.
let msgTimer = null;
function setStatus(text) {
  if (!msg) return;
  clearTimeout(msgTimer);
  msg.textContent = text; msg.hidden = !text;
  if (text) msgTimer = setTimeout(() => { msg.hidden = true; }, 8000);
}
msg?.addEventListener('click', () => { clearTimeout(msgTimer); msg.hidden = true; });
const baseName = (p) => (p || '').split('/').pop();

// stav slotu média: jméno + popisek tlačítka Vložit/Vyměnit + zpřístupnění
// ovladačů. Tlačítka zůstávají v panelu vždy (jako na kazeťáku), jen se
// zašednou, když nedávají smysl (prázdno). REC je zatím disabled natvrdo.
const SLOT_EMPTY = { rom: '— vložit —', mod: '— prázdno —', tape: '— žádná —' };
const SLOT_EL = {
  rom:  { name: romName,  load: romLoad,  eject: null,      play: null },
  mod:  { name: modName,  load: modLoad,  eject: modEject,  play: null },
  tape: { name: tapeName, load: tapeLoad, eject: tapeEject, play: tapePlay, stop: tapeStop },
};
function setSlot(kind, filename) {
  const s = SLOT_EL[kind]; if (!s) return;
  const filled = !!filename;
  if (s.name) { s.name.textContent = filled ? filename : SLOT_EMPTY[kind]; s.name.classList.toggle('set', filled); }
  if (s.load)  s.load.title = filled ? 'Vyměnit' : 'Vložit';
  if (s.eject) s.eject.disabled = !filled;   // vysunout jde jen když je co
  if (s.play)  s.play.disabled = !filled;    // přehrát jde jen s páskou
  if (s.stop)  s.stop.disabled = !filled;    // zastavit taky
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
  setStatus(`nahrávám ${p.name}…`);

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

  machine.reset(); releaseOnscreenKeys();        // reset pásku jen převine, modul nechá zasunutý
  running = true; showPause();

  title.textContent = `Tesla ${p.name} · ${p.subtitle}`;
  setEprom(p.eprom);
  setStatus('');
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
        setStatus(`profil ${id}: chybí obraz — nahraj ROM`));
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
    machine.reset(); releaseOnscreenKeys();
    running = true; showPause();
    setSlot('rom', file.name);
    setStatus(`ROM ${file.name} nahrána`);
  };
  r.readAsArrayBuffer(file);
}

function loadModuleFile(file) {
  const r = new FileReader();
  r.onload = () => {
    machine.loadModule(new Uint8Array(r.result), 0);
    setSlot('mod', file.name);
    setStatus(`modul ${file.name} vložen`);
  };
  r.readAsArrayBuffer(file);
}

function loadTapeFile(file) {
  const r = new FileReader();
  r.onload = () => {
    machine.insertTape(parseTape(new Uint8Array(r.result)));
    setSlot('tape', file.name);
    setStatus(`páska ${file.name} vložena`);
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
  setStatus('páska převinuta');
});
// STOP: zastavit pásku na místě (PLAY ji pak převine a pustí od začátku)
if (tapeStop) tapeStop.addEventListener('click', () => {
  machine.stopTape();
  setStatus('páska zastavena');
});

// EJECT: vysunout médium (tlačítko je aktivní jen když je co vyndat)
if (modEject) modEject.addEventListener('click', () => {
  machine.ejectModule();
  setSlot('mod', null);
  setStatus('modul vyjmut');
});
if (tapeEject) tapeEject.addEventListener('click', () => {
  machine.ejectTape();
  setSlot('tape', null);
  setStatus('páska vysunuta');
});

// --- ovládání ---
document.getElementById('reset').addEventListener('click', () => {
  if (!romLoaded) return;
  wakeAudio();
  machine.reset(); releaseOnscreenKeys();
  running = true; showPause();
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
  showPause();
});
// Stav pauzy ukazuje samo tlačítko (stavový řádek už není).
function showPause() {
  document.getElementById('pause').textContent = running ? '⏸ PAUZA' : '▶ BĚH';
  updatePowerLed();
}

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
window.addEventListener('blur', () => { machine.keyboard.releaseAll(); releaseOnscreenKeys(); });

// --- dotyková klávesnice (telefon na výšku) ---
// Každý prst drží svou klávesu (pointerId), SHIFT se ťukem zamkne a dalším
// pustí. Klávesa „K0…“ přepne horní dvě řady na K0–K11 a pravý blok.
// var: releaseOnscreenKeys() volá i reset, který může proběhnout při startu
// dřív, než se tento blok vykoná.
var osk = document.getElementById('onscreen-keyboard');
var oskPointers = new Map();     // pointerId -> tlačítko
var oskHeld = new Map();         // code -> počet zdrojů (prsty, zámek)
function oskSet(code, down) {
  const n = (oskHeld.get(code) || 0) + (down ? 1 : -1);
  if (n > 0) oskHeld.set(code, n); else oskHeld.delete(code);
  if (romLoaded) machine.keyboard.setKey(code, n > 0);
}
function releaseOnscreenKeys() {
  if (!osk) return;
  for (const code of oskHeld.keys()) if (romLoaded) machine.keyboard.setKey(code, false);
  oskHeld.clear(); oskPointers.clear();
  osk.querySelectorAll('.osk-key.pressed, .osk-key.latched[data-code]').forEach((b) => {
    b.classList.remove('pressed', 'latched'); b.setAttribute('aria-pressed', 'false');
  });
}
osk.addEventListener('contextmenu', (e) => e.preventDefault());
osk.querySelectorAll('.osk-key[data-code]').forEach((button) => {
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const code = button.dataset.code;
    if (button.dataset.modifier === 'true') {
      const latched = !button.classList.contains('latched');
      button.classList.toggle('latched', latched);
      button.setAttribute('aria-pressed', String(latched));
      oskSet(code, latched);
      return;
    }
    oskPointers.set(e.pointerId, button);
    button.classList.add('pressed');
    button.setPointerCapture?.(e.pointerId);
    oskSet(code, true);
  });
});
const oskRelease = (e) => {
  const button = oskPointers.get(e.pointerId);
  if (!button) return;
  oskPointers.delete(e.pointerId);
  oskSet(button.dataset.code, false);
  if (![...oskPointers.values()].includes(button)) button.classList.remove('pressed');
};
window.addEventListener('pointerup', oskRelease);
window.addEventListener('pointercancel', oskRelease);
const oskPage = document.getElementById('osk-page');
oskPage.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const fn = osk.classList.toggle('fn');
  oskPage.classList.toggle('latched', fn);
  oskPage.setAttribute('aria-pressed', String(fn));
});

// --- hlavní smyčka: takty podle SKUTEČNĚ uplynulého času (ne podle snímků) ---
// requestAnimationFrame tiká rychlostí monitoru (60/120/144 Hz), ne padesátkou.
// Kdybychom počítali pevný rozpočet „na snímek", běžela by emulace na 60Hz o
// 20 % a na 144Hz skoro 3× rychleji. Proto měříme reálné milisekundy a takty
// dávkujeme podle nich — výsledná rychlost je pak nezávislá na obnovovací frekvenci.
const MAX_CATCHUP = Math.round(CLOCK_HZ / 20); // strop ~50 ms práce na snímek (proti spirále smrti)
let cycleAcc = 0;                              // nakumulovaný takt. dluh k odběhnutí
let lastTs = 0;                                // časová značka minulého snímku (ms)

// Kontrolka běhu na skříni monitoru: svítí, když emulátor opravdu běží.
const powerLed = document.getElementById('power-led');
let ledOn = null;
function updatePowerLed() {
  const on = running && romLoaded;
  if (on === ledOn || !powerLed) return;
  ledOn = on;
  powerLed.classList.toggle('on', on);
  const text = on ? 'Emulátor běží' : 'Emulátor stojí';
  powerLed.title = text; powerLed.setAttribute('aria-label', text);
}

function frame(now) {
  updateSoundHint();
  updatePowerLed();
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

// --- obraz: barevný výstup (rozbalovací seznam) + scanlines; volby se pamatují ---
const loadPref = k => { try { return localStorage.getItem(k); } catch { return null; } };
const savePref = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const colorSelect = document.getElementById('display-color');
const colorChip = document.getElementById('display-chip');
// čip = svislé pruhy barev atributů daného režimu
const chipBg = ink => `linear-gradient(90deg, ${ink.map((c, i) =>
  `${c} ${i * 100 / ink.length}% ${(i + 1) * 100 / ink.length}%`).join(', ')})`;
function applyDisplayMode(id) {
  const m = machine.screen.modes.find(x => x.id === id);
  if (!m) return;
  machine.screen.setMode(id);
  colorSelect.value = id;
  colorChip.style.background = chipBg(m.ink || []);
}
function buildPalette() {
  for (const m of machine.screen.modes) colorSelect.add(new Option(m.label, m.id));
  colorSelect.addEventListener('change', () => {
    applyDisplayMode(colorSelect.value); savePref('pmd85.color', colorSelect.value); canvas.focus?.({ preventScroll: true });
  });
  const saved = loadPref('pmd85.color');
  applyDisplayMode(machine.screen.modes.some(m => m.id === saved) ? saved : machine.screen.mode);
}
const crt = document.getElementById('crt');
const scanBtn = document.getElementById('btn-scanlines');
function setScanlines(on) {
  crt.classList.toggle('no-scanlines', !on);
  scanBtn.setAttribute('aria-pressed', String(on));
}
scanBtn.addEventListener('click', () => {
  const on = crt.classList.contains('no-scanlines');
  setScanlines(on); savePref('pmd85.scanlines', on ? '1' : '0');
});
setScanlines(loadPref('pmd85.scanlines') !== '0');

// --- start: postav ovládání a nahraj výchozí profil ---
buildPalette();
buildMachineSwitch();
applyProfile(DEFAULT_PROFILE)
  .catch(() => setStatus(`nahraj ROM slotem EPROM ${getProfile(DEFAULT_PROFILE).eprom}`));
