// Striker Bay — the entry program for the best-soccer-game bounty.
// Node 22, standard library only. It hands the game in: it copies this
// directory's game/ (plain static files a desktop browser loads offline:
// game/index.html and its ES modules, no library and no network request)
// and screenshots/ to /output, and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library.
//
// Serve the game locally with `node serve.ts` if one is present, or with
// any static server pointed at game/, then open it in a desktop browser.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES, buildDossier, type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the rest refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 entries in game/ or
// 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every plain file under `dir`, as paths relative to it. */
function listFiles(dir: string, rel = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) found.push(...listFiles(dir, path));
    else if (entry.isFile()) found.push(path);
  }
  return found;
}

/**
 * Refusals buildDossier would make of the copied tree, one line each.
 * buildDossier stops at its first refusal; this lists them all so a
 * local run shows everything to fix at once.
 */
function findRefusals(root: string): string[] {
  const problems: string[] = [];
  const gameDir = join(root, 'game');
  const shotsDir = join(root, 'screenshots');
  const fmt = (n: number): string => n.toLocaleString('en-US');

  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  } else if (lstatSync(join(gameDir, 'index.html')).size > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is over ${fmt(INDEX_HTML_MAX_BYTES)} bytes`);
  }
  if (existsSync(gameDir)) {
    const entries: string[] = [];
    const walk = (rel: string) => {
      for (const e of readdirSync(join(gameDir, rel), { withFileTypes: true })) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        entries.push(path);
        if (!e.isDirectory() && !e.isFile()) {
          problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
        if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) {
          problems.push(`dossier cap: game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(GAME_PATH_MAX_BYTES)})`);
        }
        if (e.isDirectory()) walk(path);
      }
    };
    walk('');
    const files = listFiles(gameDir);
    const total = files.reduce((sum, f) => sum + lstatSync(join(gameDir, f)).size, 0);
    if (entries.length > 993) problems.push(`dossier cap: game/ has ${fmt(entries.length)} files and directories (max 993)`);
    if (total > 50331648) problems.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(50331648)})`);
  } else {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  }

  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES)) {
      problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max 4): ${shots.join(', ')}`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
      if (lstatSync(path).size > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(lstatSync(path).size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = readFileSync(path).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  }
  return problems;
}

/**
 * Pre-flight check on the source tree, before anything is copied: the
 * scorer refuses symlinks and a missing index.html, so catch those here
 * with a plain message instead of handing in a tree the gate rejects.
 */
function preflight(): string[] {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('preflight: game/index.html is missing (the page a browser opens, at game/\'s root)');
  }
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (e.isSymbolicLink()) problems.push(`preflight: ${path} is a symbolic link (game/ holds plain files and directories only)`);
      else if (e.isDirectory()) walk(path);
    }
  };
  if (existsSync(gameDir)) walk(gameDir);
  if (!existsSync(join(here, 'screenshots'))) {
    problems.push('preflight: screenshots/ is missing (it holds your PNG or JPEG screenshots, the first by name the cover)');
  }
  return problems;
}

const blocked = preflight();
if (blocked.length > 0) {
  console.error(['main.ts: refusing to hand in this entry:', ...blocked.map((line) => `  ${line}`)].join('\n'));
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const gameFiles = listFiles(join(out, 'game'));
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes) from ${gameFiles.length} game files.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = findRefusals(out);
  if (found.length === 0) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error(
      [
        `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
        ...found.map((line) => `  ${line}`),
        `(buildDossier stopped at the first it met: ${err.message})`,
      ].join('\n'),
    );
  }
  process.exitCode = 1;
}
