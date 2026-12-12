// Entry point: stage the static game and its screenshots into the output
// directory, then write the dossier the scorer recomputes from those files.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
for (const part of ['game', 'screenshots']) {
  rmSync(join(outDir, part), { recursive: true, force: true });
  cpSync(join(here, part), join(outDir, part), { recursive: true });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Star Dune Observatory staged in ${outDir} (dossier ${dossier.length} bytes)`);
