// Kam testy ukládají ukázkové výstupy (PNG, WAV). Do projektu nepatří:
// výchozí je systémová dočasná složka, jinou lze zadat přes PMD85_OUT.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';

export function outPath(name) {
  const dir = process.env.PMD85_OUT || join(tmpdir(), 'pmd85-test');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  console.log('výstup:', file);
  return file;
}
