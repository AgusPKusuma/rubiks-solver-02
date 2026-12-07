// Multi-view search. The same physical cube is solved from several views, and the shortest solution found wins:
//   - the cube itself and its inverse (a solution of the inverse, reversed and inverted, solves the cube), and
//   - each of those seen after a whole-cube rotation (relabelled so the centres read U R F D L B again).
// Every view is a different instance for the two-phase search, so each reaches different solutions.
// Pure and deterministic: node budgets only, no clock. Each candidate is replayed on the real cube before it is used.
import { Cube } from './cube.mjs';
import { solve } from './twophase.mjs';

const FACES = 'URFDLB';
const NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

// Sticker 9 * face + n (n 0..8, row by row as the header's net shows it): its cell and outward normal.
function stickerPos(face, n) {
  const r = (n / 3) | 0;
  const c = n % 3;
  switch (face) {
    case 0: return [c - 1, 1, r - 1];
    case 1: return [1, 1 - r, 1 - c];
    case 2: return [c - 1, 1 - r, 1];
    case 3: return [c - 1, -1, 1 - r];
    case 4: return [-1, 1 - r, c - 1];
    default: return [1 - c, 1 - r, -1];
  }
}
const key = (p, q) => p.join(',') + '|' + q.join(',');
const STICKER_AT = new Map();
for (let face = 0; face < 6; face++) for (let n = 0; n < 9; n++) STICKER_AT.set(key(stickerPos(face, n), NORMAL[face]), 9 * face + n);

const mulVec = (M, v) => [0, 1, 2].map((i) => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
const mulMat = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
const matKey = (M) => M.flat().join(',');
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const MX = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
const MY = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];
const MZ = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];

// The 24 rotations: the identity, one turn about each other axis, the three turns about the vertical axis, the rest.
function allRotations() {
  const seen = new Map([[matKey(I3), I3]]);
  const queue = [I3];
  while (queue.length) {
    const M = queue.shift();
    for (const g of [MX, MY, MZ]) {
      const N = mulMat(g, M);
      if (!seen.has(matKey(N))) { seen.set(matKey(N), N); queue.push(N); }
    }
  }
  const all = [...seen.values()];
  const first = [I3, MX, MZ, MY, mulMat(MY, MY), mulMat(MY, mulMat(MY, MY))];
  const firstKeys = new Set(first.map(matKey));
  return [...first, ...all.filter((M) => !firstKeys.has(matKey(M)))];
}

function makeRotation(M) {
  const perm = new Int8Array(54);
  for (let face = 0; face < 6; face++) {
    for (let n = 0; n < 9; n++) {
      const j = STICKER_AT.get(key(mulVec(M, stickerPos(face, n)), mulVec(M, NORMAL[face])));
      perm[9 * face + n] = j;
    }
  }
  const faceMap = NORMAL.map((nv) => NORMAL.findIndex((w) => key([0, 0, 0], w) === key([0, 0, 0], mulVec(M, nv))));
  const back = new Array(6);
  for (let x = 0; x < 6; x++) back[faceMap[x]] = x;
  return { perm, faceMap, back };
}

const ROTATIONS = allRotations().map(makeRotation);
// Views in order: (rotation, inverse?) pairs, the three axes first.
export const VIEW_LIST = [];
for (const rot of ROTATIONS) for (const inv of [false, true]) VIEW_LIST.push({ rot, inv });

function rotateFacelets(s, rot) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[rot.perm[i]] = FACES[rot.faceMap[FACES.indexOf(s[i])]];
  return out.join('');
}

export function invertCube(c) {
  const r = new Cube();
  for (let i = 0; i < 8; i++) { const j = c.cp[i]; r.cp[j] = i; r.co[j] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const j = c.ep[i]; r.ep[j] = i; r.eo[j] = c.eo[i]; }
  return r;
}

const invertWord = (w) => w.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (2 - (m % 3)));
const mapBack = (w, rot) => w.map((m) => rot.back[(m / 3) | 0] * 3 + (m % 3));

export function viewCube(cube, view, strings) {
  return Cube.fromFacelets(rotateFacelets(view.inv ? strings.inv : strings.plain, view.rot));
}
export function viewToOriginal(word, view) {
  const w = mapBack(word, view.rot);
  return view.inv ? invertWord(w) : w;
}

/** The shortest solution (move numbers) found over the first `views` views, each searched for `nodes` nodes; or null. */
export function solveBest(cube, { views = 6, nodes = 4_000_000, maxLength = 22, solver = solve } = {}) {
  const strings = { plain: cube.toFacelets(), inv: invertCube(cube).toFacelets() };
  let best = null;
  const count = Math.min(views, VIEW_LIST.length);
  for (let v = 0; v < count; v++) {
    const limit = best === null ? maxLength : best.length - 1;
    if (limit < 0) break;
    const view = VIEW_LIST[v];
    const T = viewCube(cube, view, strings);
    if (T === null) continue;
    const r = solver(T, { maxLength: limit, nodes });
    if (r.moves === null || r.moves === undefined) continue;
    const cand = viewToOriginal(Array.from(r.moves), view);
    if (best !== null && cand.length >= best.length) continue;
    if (cube.clone().apply(cand).isSolved()) best = cand;
  }
  return best;
}
