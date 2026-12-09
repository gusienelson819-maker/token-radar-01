// Token radar entrypoint.
//
// Reads the sealed DefiLlama snapshot, scores every pre-token protocol with
// the radar-2 model in lib/model.ts, and lays out /output for the grader:
// board.json (the ranked claim), data.js (the dashboard dataset), copies of
// dashboard/ and screenshots/, and dossier.json written last so the scorer
// can rebuild it byte for byte.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input snapshot.json

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

function flag(name: string, fallback: string): string {
  const argv = process.argv.slice(2);
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const at = argv.indexOf(`--${name}`);
  return at >= 0 && argv[at + 1] ? argv[at + 1]! : fallback;
}

const input = flag('input', '/input');
const snapshotPath = input.endsWith('.json') ? input : join(input, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  console.error(`no snapshot at ${snapshotPath}; pass --input <snapshot.json|dir>`);
  process.exit(2);
}

const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = buildRadar(snapshot);

const problem = boardIssue(board, snapshot);
if (problem) {
  console.error(`board refused by the gate: ${problem}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), JSON.stringify({ rows: board }) + '\n');
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

for (const dir of ['dashboard', 'screenshots']) {
  cpSync(new URL(dir, import.meta.url), join(outDir, dir), { recursive: true });
}

const shots = readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.'));
if (shots.length < 3) {
  console.error(`screenshots/ holds ${shots.length} images; the board, a detail view and a filtered view are required`);
  process.exit(1);
}

// Dossier last: it is a pure function of dashboard/ + screenshots/ in /output.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 65_536,
    screenshots: { max: 4, max_bytes: 524_288 },
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

console.log(
  `radar: ${board.length} rows ranked, watchlist ${snapshot.watchlist.length} covered, ` +
    `${radar.live_size} live-token protocols set aside, snapshot ${snapshot.as_of}`,
);
