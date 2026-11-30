// profiles.js — registr profilů strojů PMD 85 (fáze 06)
// Jeden kód, přepínatelné stroje: profil je jen sada dat (které obrazy nahrát
// a jak se u nich chová start BASICu). Modely 85-2A a 85-3 navíc
// mají samostatné mapování paměti / AllRAM v memory.js.
//
// Rozdíl 85-1 vs 85-2 ve startu BASICu (ověřeno headless během):
//   • monitor 1.0 (85-1) po resetu čeká v monitoru; modulový BASIC se spustí
//     ručně příkazem `BASIC G`.
//   • monitor 2.0 (85-2) si patici osahá sám: najde-li v modulu spustitelný
//     obraz (BASIC ap.), nasaje ho do RAM a rovnou spustí → naskočí `OK` prompt.
//     Žádný příkaz se nepíše; stačí mít správný modul zasunutý při resetu.
//
// Pole:
//   name       — jak se stroj jmenuje v přepínači
//   subtitle   — text pod nadpisem (revize monitoru + rok)
//   monitor    — obraz 4 KB, pro 85-3 8 KB monitoru (povinné)
//   module     — obraz ROM modulu (EPROM „disk"), nebo null
//   tape       — přednahraná páska, nebo null
//   autoboot   — spustí monitor modul sám po resetu? (2.0 = ano, 1.0 = ne)
//   basicCmd   — příkaz pro ruční start modulu z monitoru (u autoboot null)
//   eprom      — typ EPROM s monitorem (4 KB = 2732, 8 KB = 2764)
//   verified   — co je headless během opravdu potvrzeno

export const PROFILES = {
  'pmd85-1': {
    id: 'pmd85-1',
    name: 'PMD 85-1',
    subtitle: 'monitor R1 · 1985',
    monitor: 'roms/monit1.rom',
    eprom:   '2732',
    module:  'modules/basic1.rmm',
    tape:    'tapes/demo.pmd',
    autoboot: false,
    basicCmd: 'BASIC G',
    verified: 'boot ✓ · klávesnice ✓ · BASIC-G (BASIC G) ✓ · páska ✓',
  },

  'pmd85-2': {
    id: 'pmd85-2',
    name: 'PMD 85-2',
    subtitle: 'monitor R2 · 1986',
    monitor: 'roms/monit2.rom',
    eprom:   '2732',
    module:  'modules/basic2.rmm',
    tape:    'tapes/demo.pmd',
    autoboot: true,
    basicCmd: null,                      // netřeba — modul se natáhne sám
    verified: 'boot → auto-BASIC-G ✓ · klávesnice ✓',
  },
  'pmd85-2a': {
    id: 'pmd85-2a', name: 'PMD 85-2A', subtitle: 'monitor R2 · 1987 · AllRAM',
    monitor: 'roms/monit2A.rom', eprom: '2732', module: 'modules/basic2A.rmm', tape: 'tapes/demo.pmd',
    autoboot: true, basicCmd: null,
    verified: 'paměť a AllRAM testovány; boot nutno regresně ověřit',
  },
  'pmd85-3': {
    id: 'pmd85-3', name: 'PMD 85-3', subtitle: 'monitor R3 · 1988 · 8 KB ROM',
    monitor: 'roms/monit3.rom', eprom: '2764', module: 'modules/basic3.rmm', tape: 'tapes/demo.pmd',
    autoboot: false, basicCmd: null,
    verified: 'paměť a AllRAM testovány; boot s dodaným monitorem nutno ověřit',
  },

};

export const DEFAULT_PROFILE = 'pmd85-1';

export function getProfile(id) {
  return PROFILES[id] || PROFILES[DEFAULT_PROFILE];
}
