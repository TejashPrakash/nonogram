// A nonogram solver: line solving by dynamic programming over block placements, propagation to a fixpoint,
// then depth-first search that branches on the line with the fewest candidate arrangements. The run is
// deterministic: every instance gets a fixed node budget by size, and nothing reads the clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Clue = number[];

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

interface Puzzle {
  width: number;
  height: number;
  rows: Clue[];
  cols: Clue[];
}

function parseClue(text: string): Clue {
  const trimmed = text.trim();
  if (trimmed.length === 0) return [];
  const parts = trimmed.split(/\s+/).map(Number);
  if (parts.length === 1 && parts[0] === 0) return [];
  return parts;
}

function parsePuzzle(text: string): Puzzle {
  const lines = text.split('\n');
  const header = lines[0].trim().split(/\s+/).map(Number);
  const width = header[0];
  const height = header[1];
  const rows: Clue[] = [];
  for (let r = 0; r < height; r += 1) rows.push(parseClue(lines[1 + r] ?? ''));
  const cols: Clue[] = [];
  for (let c = 0; c < width; c += 1) cols.push(parseClue(lines[1 + height + c] ?? ''));
  return { width, height, rows, cols };
}

interface LineContext {
  n: number;
  m: number;
  stride: number;
  /** can[k * stride + p]: blocks k..m-1 fit into cells p..n-1. */
  can: Uint8Array;
  cells: Int8Array;
}

function buildContext(clue: Clue, n: number, cells: Int8Array): LineContext {
  const m = clue.length;
  const stride = n + 2;
  const can = new Uint8Array((m + 1) * stride);
  const fillAt = new Int32Array(n + 1);
  const emptyAt = new Int32Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    fillAt[i + 1] = fillAt[i] + (cells[i] === FILLED ? 1 : 0);
    emptyAt[i + 1] = emptyAt[i] + (cells[i] === EMPTY ? 1 : 0);
  }
  const gapClear = (from: number, to: number): boolean => from >= to || fillAt[to] - fillAt[from] === 0;
  const blockClear = (from: number, to: number): boolean => from >= to || emptyAt[to] - emptyAt[from] === 0;

  for (let p = n; p >= 0; p -= 1) can[m * stride + p] = gapClear(p, n) ? 1 : 0;
  for (let k = m - 1; k >= 0; k -= 1) {
    const len = clue[k];
    for (let p = n; p >= 0; p -= 1) {
      const startHere =
        p + len <= n &&
        blockClear(p, p + len) &&
        !(p + len < n && cells[p + len] === FILLED) &&
        can[(k + 1) * stride + (p + len >= n ? n : p + len + 1)] === 1;
      const skipHere = p < n && cells[p] !== FILLED && can[k * stride + (p + 1)] === 1;
      can[k * stride + p] = startHere || skipHere ? 1 : 0;
    }
  }
  return { n, m, stride, can, cells };
}

function fitsStrongAt(ctx: LineContext, clue: Clue, k: number, s: number): boolean {
  const { n, cells, stride, can } = ctx;
  const len = clue[k];
  if (s + len > n) return false;
  for (let i = s; i < s + len; i += 1) if (cells[i] === EMPTY) return false;
  if (s + len < n && cells[s + len] === FILLED) return false;
  const next = s + len >= n ? n : s + len + 1;
  return can[(k + 1) * stride + next] === 1;
}

interface Forcing {
  valid: boolean;
  filled: Uint8Array;
  empty: Uint8Array;
  count: number;
}

/** Which cells every arrangement of the clue fills, and which none fills. */
function forceLine(clue: Clue, n: number, cells: Int8Array): Forcing {
  const filled = new Uint8Array(n);
  const empty = new Uint8Array(n);
  const ctx = buildContext(clue, n, cells);
  const { m, stride, can } = ctx;
  if (can[0] !== 1) return { valid: false, filled, empty, count: 0 };
  if (m === 0) {
    empty.fill(1, 0, n);
    return { valid: true, filled, empty, count: 1 };
  }

  // fwd[k][p]: the first k blocks can be placed so that the next free cell is p.
  const fwd = new Uint8Array((m + 1) * stride);
  for (let p = 0; p <= n; p += 1) {
    if (p > 0 && cells[p - 1] === FILLED) break;
    fwd[p] = 1;
  }
  for (let k = 0; k < m; k += 1) {
    const len = clue[k];
    for (let p = 0; p <= n; p += 1) {
      if (fwd[k * stride + p] !== 1) continue;
      for (let s = p; s + len <= n; s += 1) {
        if (s > p && cells[s - 1] === FILLED) break; // the gap before s must be emptiable
        if (!fitsStrongAt(ctx, clue, k, s)) continue;
        fwd[(k + 1) * stride + (s + len >= n ? n : s + len + 1)] = 1;
      }
    }
  }

  // Walk every (block, start) pair that lies on a complete arrangement and union what it forces.
  for (let k = 0; k < m; k += 1) {
    for (let p = 0; p <= n; p += 1) {
      if (fwd[k * stride + p] !== 1) continue;
      for (let s = p; s + clue[k] <= n; s += 1) {
        if (s > p && cells[s - 1] === FILLED) break;
        if (!fitsStrongAt(ctx, clue, k, s)) continue;
        for (let i = p; i < s; i += 1) empty[i] = 1;
        for (let i = s; i < s + clue[k]; i += 1) filled[i] = 1;
        const tailFrom = s + clue[k];
        if (k === m - 1) for (let i = tailFrom; i < n; i += 1) empty[i] = 1;
        else if (tailFrom < n) empty[tailFrom] = 1;
      }
    }
  }

  const forcedFilled = new Uint8Array(n);
  const forcedEmpty = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    if (empty[i] === 0) forcedFilled[i] = 1;
    else if (filled[i] === 0) forcedEmpty[i] = 1;
  }
  return { valid: true, filled: forcedFilled, empty: forcedEmpty, count: countArrangements(ctx, clue) };
}

/** Number of complete arrangements, capped at 3 so the search only asks "one, two, or more". */
function countArrangements(ctx: LineContext, clue: Clue): number {
  const { n, m, stride, can, cells } = ctx;
  const cap = 64;
  const count = new Uint8Array((m + 1) * stride);
  for (let p = 0; p <= n; p += 1) count[m * stride + p] = can[m * stride + p] === 1 ? 1 : 0;
  for (let k = m - 1; k >= 0; k -= 1) {
    const len = clue[k];
    for (let p = 0; p <= n; p += 1) {
      if (can[k * stride + p] !== 1) { count[k * stride + p] = 0; continue; }
      let total = 0;
      for (let s = p; s + len <= n; s += 1) {
        if (s > p && cells[s - 1] === FILLED) break;
        if (!fitsStrongAt(ctx, clue, k, s)) continue;
        const next = s + len >= n ? n : s + len + 1;
        total += count[(k + 1) * stride + next];
        if (total >= cap) { total = cap; break; }
      }
      count[k * stride + p] = total;
    }
  }
  return Math.max(1, count[0]);
}

/** Up to `limit` complete arrangements of the line, each as cells (1 filled, 0 empty). */
function enumerateLine(clue: Clue, n: number, cells: Int8Array, limit: number): Uint8Array[] {
  const ctx = buildContext(clue, n, cells);
  const { m } = ctx;
  const out: Uint8Array[] = [];
  const grid = new Uint8Array(n);
  const rec = (k: number, p: number): void => {
    if (out.length >= limit) return;
    if (k === m) {
      let ok = true;
      for (let i = p; i < n; i += 1) if (cells[i] === FILLED) { ok = false; break; }
      if (ok) out.push(Uint8Array.from(grid));
      return;
    }
    const len = clue[k];
    for (let s = p; s + len <= n; s += 1) {
      if (s > p && cells[s - 1] === FILLED) break;
      if (!fitsStrongAt(ctx, clue, k, s)) continue;
      for (let i = s; i < s + len; i += 1) grid[i] = 1;
      rec(k + 1, s + len >= n ? n : s + len + 1);
      for (let i = s; i < s + len; i += 1) grid[i] = 0;
      if (out.length >= limit) return;
    }
  };
  rec(0, 0);
  return out;
}

class Solver {
  puzzle: Puzzle;
  grid: Int8Array;
  nodes = 0;
  nodeCap: number;

  constructor(puzzle: Puzzle, nodeCap: number) {
    this.puzzle = puzzle;
    this.grid = new Int8Array(puzzle.width * puzzle.height);
    this.nodeCap = nodeCap;
  }

  rowCells(grid: Int8Array, r: number): Int8Array {
    const { width } = this.puzzle;
    const out = new Int8Array(width);
    for (let c = 0; c < width; c += 1) out[c] = grid[r * width + c];
    return out;
  }

  colCells(grid: Int8Array, c: number): Int8Array {
    const { width, height } = this.puzzle;
    const out = new Int8Array(height);
    for (let r = 0; r < height; r += 1) out[r] = grid[r * width + c];
    return out;
  }

  applyLine(grid: Int8Array, isRow: boolean, index: number): boolean {
    const cells = isRow ? this.rowCells(grid, index) : this.colCells(grid, index);
    const clue = isRow ? this.puzzle.rows[index] : this.puzzle.cols[index];
    const forcing = forceLine(clue, cells.length, cells);
    if (!forcing.valid) return false;
    for (let i = 0; i < cells.length; i += 1) {
      if (forcing.filled[i] === 1) {
        if (cells[i] === EMPTY) return false;
        if (isRow) grid[index * this.puzzle.width + i] = FILLED;
        else grid[i * this.puzzle.width + index] = FILLED;
      } else if (forcing.empty[i] === 1) {
        if (cells[i] === FILLED) return false;
        if (isRow) grid[index * this.puzzle.width + i] = EMPTY;
        else grid[i * this.puzzle.width + index] = EMPTY;
      }
    }
    return true;
  }

  /** Propagation that also reports whether a contradiction happened. */
  propagateChecked(grid: Int8Array): boolean {
    const { width, height } = this.puzzle;
    let changed = true;
    while (changed) {
      changed = false;
      for (let r = 0; r < height; r += 1) {
        const snapshot = Uint8Array.from(this.rowCells(grid, r));
        if (!this.applyLine(grid, true, r)) return false;
        const after = this.rowCells(grid, r);
        for (let i = 0; i < snapshot.length; i += 1) if (snapshot[i] !== after[i]) { changed = true; break; }
        if (changed) break;
      }
      if (changed) continue;
      for (let c = 0; c < width; c += 1) {
        const snapshot = Uint8Array.from(this.colCells(grid, c));
        if (!this.applyLine(grid, false, c)) return false;
        const after = this.colCells(grid, c);
        for (let i = 0; i < snapshot.length; i += 1) if (snapshot[i] !== after[i]) { changed = true; break; }
        if (changed) break;
      }
    }
    return true;
  }

  isComplete(grid: Int8Array): boolean {
    for (let i = 0; i < grid.length; i += 1) if (grid[i] === UNKNOWN) return false;
    return true;
  }

  chooseLine(grid: Int8Array): { isRow: boolean; index: number; arrangements: Uint8Array[] } | null {
    const { width, height, rows, cols } = this.puzzle;
    let bestCount = 65;
    let best: { isRow: boolean; index: number; arrangements: Uint8Array[] } | null = null;
    for (let r = 0; r < height; r += 1) {
      const cells = this.rowCells(grid, r);
      const n = countArrangementsFor(rows[r], width, cells);
      if (n === 0) return null;
      if (n > 1 && n < bestCount) {
        bestCount = n;
        best = { isRow: true, index: r, arrangements: enumerateLine(rows[r], width, cells, 64) };
        if (n <= 2) break;
      }
    }
    if (bestCount > 2) {
      for (let c = 0; c < width; c += 1) {
        const cells = this.colCells(grid, c);
        const n = countArrangementsFor(cols[c], height, cells);
        if (n === 0) return null;
        if (n > 1 && n < bestCount) {
          bestCount = n;
          best = { isRow: false, index: c, arrangements: enumerateLine(cols[c], height, cells, 64) };
          if (n <= 2) break;
        }
      }
    }
    return best;
  }

  search(grid: Int8Array): Int8Array | null {
    this.nodes += 1;
    if (this.nodes > this.nodeCap) return null;
    if (!this.propagateChecked(grid)) return null;
    if (this.isComplete(grid)) return this.verify(grid) ? grid : null;
    const choice = this.chooseLine(grid);
    if (choice === null || choice.arrangements.length === 0) return null;
    for (const arrangement of choice.arrangements) {
      const next = Int8Array.from(grid);
      if (choice.isRow) {
        for (let c = 0; c < this.puzzle.width; c += 1) next[choice.index * this.puzzle.width + c] = arrangement[c] === 1 ? FILLED : EMPTY;
      } else {
        for (let r = 0; r < this.puzzle.height; r += 1) next[r * this.puzzle.width + choice.index] = arrangement[r] === 1 ? FILLED : EMPTY;
      }
      const solved = this.search(next);
      if (solved !== null) return solved;
    }
    return null;
  }

  verify(grid: Int8Array): boolean {
    const { width, height, rows, cols } = this.puzzle;
    const runsOf = (values: boolean[]): string => {
      const runs: number[] = [];
      let run = 0;
      for (const v of values) {
        if (v) run += 1;
        else if (run > 0) { runs.push(run); run = 0; }
      }
      if (run > 0) runs.push(run);
      return runs.length === 0 ? '0' : runs.join(' ');
    };
    for (let r = 0; r < height; r += 1) {
      const values: boolean[] = [];
      for (let c = 0; c < width; c += 1) values.push(grid[r * width + c] === FILLED);
      const want = rows[r].length === 0 ? '0' : rows[r].join(' ');
      if (runsOf(values) !== want) return false;
    }
    for (let c = 0; c < width; c += 1) {
      const values: boolean[] = [];
      for (let r = 0; r < height; r += 1) values.push(grid[r * width + c] === FILLED);
      const want = cols[c].length === 0 ? '0' : cols[c].join(' ');
      if (runsOf(values) !== want) return false;
    }
    return true;
  }

  solve(): Int8Array | null {
    return this.search(this.grid);
  }
}

function countArrangementsFor(clue: Clue, n: number, cells: Int8Array): number {
  const ctx = buildContext(clue, n, cells);
  if (ctx.can[0] !== 1) return 0;
  return countArrangements(ctx, clue);
}

function nodeCap(width: number, height: number): number {
  const side = Math.max(width, height);
  if (side <= 25) return 200;
  if (side <= 32) return 400;
  if (side <= 52) return 800;
  return 1200;
}

function render(grid: Int8Array, width: number, height: number): string {
  const out: string[] = [];
  for (let r = 0; r < height; r += 1) {
    let line = '';
    for (let c = 0; c < width; c += 1) line += grid[r * width + c] === FILLED ? '#' : '.';
    out.push(line);
  }
  return out.join('\n') + '\n';
}

const ids = readdirSync(INPUT).filter((id) => /^i\d+$/.test(id)).sort();
for (const id of ids) {
  const puzzle = parsePuzzle(readFileSync(join(INPUT, id, 'puzzle.txt'), 'utf8'));
  const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
  const solved = solver.solve();
  const grid = solved ?? solver.grid;
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), render(grid, puzzle.width, puzzle.height));
}

export { forceLine, parsePuzzle, Solver };
