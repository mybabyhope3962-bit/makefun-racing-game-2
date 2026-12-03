// Dustline Circuit, as handed in. The playable game is the static site
// under game/ — open game/index.html in a desktop browser and drive. This
// little program is only the courier: it carries game/ and screenshots/
// into the directory the grader points at, then asks the vendored make.fun
// helper to write dossier.json there, the same bytes the grading gate
// re-derives and checks for itself.
//
// Run it from the repository root, the way the grader runs it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Away from the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import {
  cpSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs';
import { join as joinPath } from 'node:path';
import { fileURLToPath as urlToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
} from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = urlToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The sealed gate scores the dossier against these ceilings. Step outside
// them and buildDossier refuses, leaving no dossier.json behind at all.
function dossierCaps(): DossierCaps {
  return { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, game_max_files: 993, game_max_bytes: 50331648, game_path_max_bytes: 1000 };
}

function copyTree(fromDir: string, toDir: string): void {
  mkdirSync(toDir, { recursive: true });
  cpSync(fromDir, toDir, { recursive: true });
}

function handIn(): void {
  copyTree(joinPath(repoRoot, 'game'), joinPath(destination, 'game'));
  mkdirSync(joinPath(destination, 'screenshots'), { recursive: true });
  if (existsSync(joinPath(repoRoot, 'screenshots'))) {
    cpSync(joinPath(repoRoot, 'screenshots'), joinPath(destination, 'screenshots'), { recursive: true });
  }
  const dossier = buildDossier(destination, dossierCaps());
  writeFileSync(joinPath(destination, 'dossier.json'), dossier);
}

mkdirSync(destination, { recursive: true });

try {
  handIn();
  console.log(`main.ts: game/ and screenshots/ handed in, dossier.json written in ${destination}`);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: dossier.json not written: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
