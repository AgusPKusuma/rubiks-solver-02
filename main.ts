// Rubik's cube solver entry. Starts from make.fun's two-phase 1.0.0 baseline (cubejs 1.3.2 port, MIT, see NOTICE),
// but does not stop at the first solution: it keeps searching for shorter ones until a node budget is spent.
// Deterministic: the budget counts search nodes, never the clock, so two executions write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

// Search nodes per instance. Calibrate with bench.mjs so the whole set stays well under the 60 s wall.
const NODES_PER_INSTANCE = 20_000_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let { moves } = solve(cube, { maxLength: 22, nodes: NODES_PER_INSTANCE });
  // Safety net: an unanswered instance scores 0, so fall back to the baseline's first solution.
  if (moves === null || moves === undefined) ({ moves } = solve(cube, { maxLength: 30, first: true }));
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
