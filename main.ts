// Rubik's cube solver entry. Starts from make.fun's two-phase 1.0.0 baseline (cubejs 1.3.2 port, MIT, see NOTICE).
// Instead of one search it solves the same cube from several views (the cube, its inverse, whole-cube rotations of
// both; see views.mjs) with a node budget each, and writes the shortest solution found.
// Deterministic: budgets count search nodes, never the clock, so two executions write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { solveBest } from './views.mjs';

// Calibrate with bench2.mjs so the whole set stays well under the 60 s wall.
const VIEWS = 6;
const NODES_PER_VIEW = 4_000_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let moves = solveBest(cube, { views: VIEWS, nodes: NODES_PER_VIEW });
  // Safety net: an unanswered instance scores 0, so fall back to the baseline's first solution.
  if (moves === null) ({ moves } = solve(cube, { maxLength: 30, first: true }));
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
