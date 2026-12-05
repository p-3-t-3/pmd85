# PMD 85 — webový emulátor, fáze 05

Emulátor československého počítače **Tesla PMD 85-1** (procesor MHB8080A = klon
Intel 8080). Autorem počítače PMD 85 je **Roman Kišš**; emulátor vznikl s jeho
výslovným svolením. Čistý JavaScript, ES moduly, bez závislostí. Architektura navazuje
na emulátor SAPI-1: procesorové jádro zná pouze sběrnici, šasi (`Pmd85Machine`)
drátuje paměť, obvody, klávesnici, videořadič, zásuvný ROM modul a kazetu.

## Co umí

- **Fáze 01** — naběhne monitor z ROM, unikne resetovému zrcadlu, vypíše
  `** PMD-85 READY /1.0 **`.
- **Fáze 02** — plně funkční **klávesnice**; do monitoru lze psát, znaky se echují.
- **Fáze 03** — zásuvný **ROM modul** (EPROM „disk"). S vloženým `basic1.rmm`
  spustíš příkazem **`BASIC G`** + Enter interpret **BASIC-G /V1.0**.
- **Fáze 04** — **zvuk** (beeper). Dva tóny 1 a 4 kHz hradlované portem C;
  PMD pípne charakteristickou sekvenci hned při náběhu.
- **Fáze 05** — **kazeta** (magnetofon přes USART 8251). Nahraješ program z pásky
  `.pmd`/`.ptp` příkazem **`MGLD XX`** a spustíš **`JUMP ADDR`**. Přiložená démo
  páska: `MGLD 00` pak `JUMP 3000` nakreslí pruh.

Vše ověřeno headless během na skutečné `monit1.rom` a `basic1.rmm` (viz `test/`).

## Architektura

| Soubor | Role |
|---|---|
| `src/intel8080.js` | Jádro 8080 — HW-věrné příznaky (AC přes doplňkový součet, DAA, ANA quirk). |
| `src/memory.js` | Paměť 85.1 + dvoustavový dekodér (resetové zrcadlo ROM). |
| `src/systempio.js` | Systémový 8255-A (klávesnice). Každý zápis shodí zrcadlo. |
| `src/keyboard.js` | Maticová klávesnice — 15 scan-linek, sloupce + SHIFT/STOP. |
| `src/rommodule.js` | Zásuvný ROM modul — 8255 na F8-FB, 32 KB adresovatelný pack. |
| `src/screen.js` | Videořadič → RGBA 288×256. |
| `src/sound.js` | Beeper přes Web Audio — dva oscilátory 1/4 kHz hradlované portem C. |
| `src/tape.js` | Kazeta přes USART 8251 (porty 1E/1F) — bajtový stream pásky. |
| `src/machine.js` | Šasi: sběrnice, I/O dekodér, běh, překreslení. |
| `app.js`, `index.html` | Webové čelo — plátno, smyčka 50 Hz, reset, ROM, modul, kazeta, klávesnice. |

## ROM modul (EPROM „disk")

V počítači je systémová 8255-B na portech F8-FB, v modulu druhá 8255 — a povídají
si po sběrnici. Modul **není** namapovaný do adresního prostoru; je to adresovatelné
okno do pole EPROM:

- **F9** = spodní bajt adresy (CPU zapisuje, čte zpět jako výstupní latch),
- **FA** = horní bajt adresy,
- **F8** = datové okno — čtení vrátí `pack[adresa]` (nad `0x8000` → `0xFF`),
- **FB** = řídicí slovo (init `0x90`).

Monitor čte modul rutinou `8C00` (kopírování N bajtů z adresy modulu do RAM, inline
parametry za `CALL`, inkrementace adresy přes `IN F9 / INR A / OUT F9`). Příkaz
`BASIC G` (handler `8C60`) načte `basic1.rmm` do RAM od `0000` a `RST 0` ho spustí.

Pack má 32 KB. `basic1.rmm` (9 KB) se zasouvá od offsetu 0.

## Zvuk (beeper)

Spodní tři bity portu C (F6) řídí reproduktor:
`out = (C&4) || ((C&2) && sig4kHz) || ((C&1) && sig1kHz)` — bit 0 hradluje 1 kHz,
bit 1 hradluje 4 kHz, bit 2 je přímý výstup. Monitor pípá tak, že bity nastaví
(`8C36: OR`) a po chvíli zhasne (`8FE7: ANI FC`). Náběhová sekvence: 4 kHz (~120 ms),
1 kHz (~60 ms), 1+4 kHz (~30 ms).

Pozn.: na skutečném 8255 se při zápisu řídicího slova (mode-set) výstupní porty
nulují — bez toho by „direct" bit zůstal trčet a tón by se nikdy neozval.

Prohlížeč povolí zvuk až po první interakci (kliknutí/klávesa). Náběhové pípnutí
uslyšíš po stisku **RESET** (což je zároveň ta interakce).

## Kazeta (magnetofon)

Magnetofon visí na **USART 8251** (porty `1E` data / `1F` stav). Monitor čte pásku
čistě **bajtově**: `IN 1F / ANI 02` čeká na RxRDY (bit 1), pak `IN 1E` sebere bajt.
Signálovou rovinu proto neemulujeme — a s ní odpadá i rozdíl **polarity 85-1/85-2**
(ten se týká detekce hran audia; na úrovni hotových bajtů se neprojeví).

Formát `.pmd` = surový proud pásky: **leader 48 B** (16×`FF`, 16×`00`, 16×`55`) →
**hlavička 15 B** → **tělo**. Hlavička (`bNumber·cType·wStart·wLength·cName[8]·bCrc`)
nese adresu nahrání a délku; kontrolní součet je prostý součet bajtů. `.ptp` je
kontejner, kde každý blok předchází 2bajtová délka (LE) — čelo ji strippne.

Dvě fakta, co ověřil až běh monitoru:
- **`wLength = počet bajtů − 1`** — bloková čtečka čte `DE+1` bajtů (tělo na pásce
  má tedy `wLength+2` B).
- **`MGLD XX` páruje `cType = 0x3F`** (horní bajt žádaného čísla z proměnné `C136`),
  takže hlavička démo pásky má `cType = 0x3F`.

Přiložená `tapes/demo.pmd`: `MGLD 00` nahraje 15B prográmek na `0x3000`, `JUMP 3000`
ho spustí a vykreslí pruh přes řádek videoRAM.

## Klávesnice (host → PMD)

Port A vybírá 1 z 15 scan-linek, port B vrací bity 0-4 (sloupce), bit 5 = SHIFT,
bit 6 = STOP, aktivní v nule:
`portB = (~columns[PortA & 0x0F] & 0x1F) | (~shiftStop & 0x60)`.

K0–K11 = F1–F12 · STOP = Esc/Ctrl · RCL/CLR = PgUp/PgDn · EOL = Enter ·
Backspace = šipka vlevo · WRK = ` · Y/Z prohozené (QWERTZ).

## Klíčová fakta paměti/videa

`0000–7FFF` RAM · `8000–8FFF` ROM · `A000–AFFF` zrcadlo ROM · `C000–FFFF` VideoRAM.
Reset bootuje na `0000` (zrcadlo), `OUT F7` zrcadlo shodí. Video: 256 řádků, krok
64 B, 48 viditelných, bit 0 = pixel vlevo, `bajt = C000 + y*64 + x/6`. Text zdola nahoru.

## Zpomalení CPU videoprocesorem

Video a CPU sdílejí jednu dynamickou RAM. Videořadič si bere paměť ve střídajících
se taktech a CPU drží signálem READY, takže strojový cyklus CPU smí začít jen na
sudém taktu: tříkrokové čtení/zápis před dalším cyklem čeká 1 takt, instrukce
začínající na lichém taktu ještě 1 navíc. Platí pro **každý** přístup do paměti
a celý snímek, ne jen pro VRAM. Délky instrukcí v `CYC_PMD`
(`src/intel8080.js`) se počítají ze strojových cyklů 8080 stejným modelem jako
ve webulátoru Maťo (READY = VIDEO xor WO, vzorkováno v T2), pro sudý i lichý start; vypnout jde přes
`cpu.videoWait = false`. Smyčka monitoru běží o ~13 % pomaleji, T. Pecina naměřil
na BASIC demu ~15 %.

## Spuštění

Kvůli `fetch()` přes HTTP (ne `file://`):

1. `python3 -m http.server 8080`
2. Otevři `http://localhost:8080/` — `monit1.rom` i `basic1.rmm` se načtou samy.
3. Klikni do plátna (fokus), napiš `BASIC G`, potvrď **Enter** → naskočí BASIC-G.
4. Páska: `MGLD 00` pak `JUMP 3000` (démo). Vlastní `.pmd`/`.ptp` nahraj tlačítkem ⊟.
5. Bez serveru: `index.html` + ruční nahrání ROM (⭳), modulu (⬚) a pásky (⊟).

Nasazení na P3T3.org = zkopírovat adresář; žádný build.

## Test (headless, Node ≥ 18)

```
node test/integ.mjs    # prohlížečová smyčka: naběhnutí + hláška
node test/kbd.mjs       # klávesnice: port B + psaní znaků
node test/keymap_rom.mjs # mapa kláves proti tabulkám kláves v monitorech 1 a 2
node test/module.mjs    # zasune basic1.rmm, napíše BASIC G, spustí BASIC-G (PNG)
node test/wav.mjs       # syntéza náběhového pípnutí do WAV
node test/boot.mjs      # detailní boot + screen.png (do dočasné složky)
node test/tapeload2.mjs # MGLD 00: nahraje tělo na 0x3000, návrat do promptu
node test/makedemo.mjs  # vyrobí tapes/demo.pmd a ověří MGLD 00 + JUMP 3000
```

Ukázkové výstupy (PNG, WAV) ukládají testy mimo projekt do systémové dočasné
složky `pmd85-test`; cestu vypíšou. Jinou složku lze zadat proměnnou prostředí:

```
PMD85_OUT=~/Desktop/pmd node test/wav.mjs
```

## Dál (fáze 06+)

- varianta **85-2A** (64 KB RAM + režim AllRAM, jiné řízení paměti),
- barevné profily a blikání (atributové bity D6/D7),
- PWM zvuk přes bit 2 (hry) s jemnějším časováním,
- ukládání na pásku (`MGSV`) — zápisová cesta USART-u.

Pozn.: streamování `.pmd`/`.ptp` je formátově věrné; finální test reálných her
(MANIC MINER apod.) chce skutečný soubor — ten je nejlepší kontrola.

## Rozšíření PMD 85-2A / 85-3 (2026-10-24)

- Přepínač profilů nově nabízí 85-2A a 85-3.
- 85-2A: 64KB fyzické RAM, RAM na 9000-9FFF a B000-BFFF, PC4 přes 8255 řídí čtení ROM z 8000-8FFF (zrcadlo A000-AFFF). Zápisy pod ROM vždy do RAM. Použit existující monit2.rom / basic2.rmm.
- 85-3: 64KB RAM, 8KB ROM na E000-FFFF, PC5 aktivuje ROM mirror v 8KB blocích po resetu; PC4 přepíná překryv E000-FFFF. Zápisy pod ROM jsou do RAM (včetně VRAM).
- **Monitor PMD 85-3:** soubor `roms/monit3.rom` (8192 B) byl doplněn z poskytnutého archivu. Boot s reálnou ROM vyžaduje regresní ověření.
- Testy `node test/allram.mjs` a `node test/profiles.mjs` (z kořenového adresáře `pmd85`). Test 85-3 ověřuje hardwarovou mapu syntetickou ROM, nikoli start originálního monitoru.

## Struktura ROM a modulů

- `roms/` — monitorové ROM (`monit1.rom`, `monit2.rom`, `monit2A.rom`, `monit2B.rom`, `monit3.rom`, `monit3B.rom`).
- `modules/` — BASIC moduly (`basic1.rmm`, `basic2.rmm`, `basic2A.rmm`, `basic3.rmm`).
- `tapes/` — ukázkové kazetové soubory (`demo.pmd`).

Výchozí profily používají 85-1 → monit1/basic1, 85-2 → monit2/basic2,
85-2A → monit2A/basic2A a 85-3 → monit3/basic3. Varianty monitorů
`monit2B.rom` a `monit3B.rom` jsou přiloženy pro budoucí volbu revize.
Aplikaci spouštějte přes lokální HTTP server (nikoli `file://`).

## Licence

Kód emulátoru je pod licencí MIT, viz `LICENSE`. Obrazy monitorů a modulů BASIC jsou materiál
třetích stran a licence MIT se na ně nevztahuje, viz `THIRD_PARTY.md`.
