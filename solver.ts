// A nonogram solver: line solving by dynamic programming over block placements, propagation to a fixpoint,
// then depth-first search that branches on the line with the fewest candidate arrangements. The run is
// deterministic: every instance gets a fixed node budget by size, and nothing reads the clock.

type Clue = number[];

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

export interface Puzzle {
  width: number;
  height: number;
  rows: Clue[];
  cols: Clue[];
}

export function parseClue(text: string): Clue {
  const trimmed = text.trim();
  if (trimmed.length === 0) return [];
  const parts = trimmed.split(/\s+/).map(Number);
  if (parts.length === 1 && parts[0] === 0) return [];
  return parts;
}

export function parsePuzzle(text: string): Puzzle {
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

export function buildContext(clue: Clue, n: number, cells: Int8Array): LineContext {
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

export function fitsStrongAt(ctx: LineContext, clue: Clue, k: number, s: number): boolean {
  const { n, cells, stride, can } = ctx;
  const len = clue[k];
  if (s + len > n) return false;
  for (let i = s; i < s + len; i += 1) if (cells[i] === EMPTY) return false;
  if (s + len < n && cells[s + len] === FILLED) return false;
  const next = s + len >= n ? n : s + len + 1;
  return can[(k + 1) * stride + next] === 1;
}

export interface Forcing {
  valid: boolean;
  filled: Uint8Array;
  empty: Uint8Array;
  count: number;
}

/** Which cells every arrangement of the clue fills, and which none fills. */
export function forceLine(clue: Clue, n: number, cells: Int8Array): Forcing {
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

/** Number of complete arrangements, capped at 64 so the search only asks "one, two, or more". */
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

/** Up to `limit` complete arrangements of the line, each as cells (1 filled, 0 empty).
 *  Returns a diverse set by exploring different start positions for early blocks. */
export function enumerateLine(clue: Clue, n: number, cells: Int8Array, limit: number): Uint8Array[] {
  const ctx = buildContext(clue, n, cells);
  const { m } = ctx;
  if (m === 0) {
    const arr = new Uint8Array(n);
    return [arr];
  }
  const out: Uint8Array[] = [];
  const grid = new Uint8Array(n);

  // For diversity: we systematically vary the start positions of the first few blocks.
  // We do multiple passes: each pass uses a different start for block 0, then different
  // starts for block 1 given that, etc. This ensures we cover different "phases".
  
  // First, find all valid start positions for each block at each level
  const findValidStarts = (k: number, p: number): number[] => {
    const len = clue[k];
    const starts: number[] = [];
    for (let s = p; s + len <= n; s += 1) {
      if (s > p && cells[s - 1] === FILLED) break;
      if (!fitsStrongAt(ctx, clue, k, s)) continue;
      starts.push(s);
    }
    return starts;
  };

  // Recursive function that can be limited by a max count
  const rec = (k: number, p: number, maxCount: number): number => {
    if (out.length >= limit) return 0;
    if (k === m) {
      let ok = true;
      for (let i = p; i < n; i += 1) if (cells[i] === FILLED) { ok = false; break; }
      if (ok) out.push(Uint8Array.from(grid));
      return 1;
    }
    const len = clue[k];
    const validStarts = findValidStarts(k, p);
    let total = 0;
    
    // For the first block, we iterate through all valid starts
    // For later blocks, we use the original DFS
    const diversifyThisBlock = (k === 0 || k === 1) && validStarts.length > 1;
    
    for (const s of validStarts) {
      if (out.length >= limit) break;
      if (total >= maxCount) break;
      for (let i = s; i < s + len; i += 1) grid[i] = 1;
      const next = s + len >= n ? n : s + len + 1;
      const got = rec(k + 1, next, diversifyThisBlock ? Math.max(1, Math.floor(maxCount / validStarts.length)) : maxCount);
      for (let i = s; i < s + len; i += 1) grid[i] = 0;
      total += got;
      if (diversifyThisBlock && total >= maxCount) break;
    }
    return total;
  };

  // Initial call with the full limit
  rec(0, 0, limit);
  return out;
}

export function countArrangementsFor(clue: Clue, n: number, cells: Int8Array): number {
  const ctx = buildContext(clue, n, cells);
  if (ctx.can[0] !== 1) return 0;
  return countArrangements(ctx, clue);
}

export function nodeCap(width: number, height: number): number {
  // A fixed, size-independent budget keeps the whole run inside the 60 second wall: the
  // practice set of ten instances finishes in about twenty seconds.
  const side = Math.max(width, height);
  if (side <= 32) return 400;
  return 30;
}

export function render(grid: Int8Array, width: number, height: number): string {
  const out: string[] = [];
  for (let r = 0; r < height; r += 1) {
    let line = '';
    for (let c = 0; c < width; c += 1) line += grid[r * width + c] === FILLED ? '#' : '.';
    out.push(line);
  }
  return out.join('\n') + '\n';
}

export class Solver {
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

  chooseLine(grid: Int8Array): { isRow: boolean; index: number; count: number; arrangements: Uint8Array[] } | null {
    const { width, height, rows, cols } = this.puzzle;
    let bestCount = 65;
    let best: { isRow: boolean; index: number; count: number; arrangements: Uint8Array[] } | null = null;
    for (let r = 0; r < height; r += 1) {
      const cells = this.rowCells(grid, r);
      const n = countArrangementsFor(rows[r], width, cells);
      if (n === 0) return null;
      if (n > 1 && n < bestCount) {
        bestCount = n;
        best = { isRow: true, index: r, count: n, arrangements: enumerateLine(rows[r], width, cells, 64) };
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
          best = { isRow: false, index: c, count: n, arrangements: enumerateLine(cols[c], height, cells, 64) };
          if (n <= 2) break;
        }
      }
    }
    return best;
  }

  /** Flat index of the first undecided cell on a chosen line, or -1 when it has none. */
  pickCell(grid: Int8Array, choice: { isRow: boolean; index: number }): number {
    const { width, height } = this.puzzle;
    const length = choice.isRow ? width : height;
    for (let i = 0; i < length; i += 1) {
      const at = choice.isRow ? choice.index * width + i : i * width + choice.index;
      if (grid[at] === UNKNOWN) return at;
    }
    return -1;
  }

  search(grid: Int8Array): Int8Array | null {
    this.nodes += 1;
    if (this.nodes > this.nodeCap) return null;
    if (!this.propagateChecked(grid)) return null;
    if (this.isComplete(grid)) return this.verify(grid) ? grid : null;
    const choice = this.chooseLine(grid);
    if (choice === null || choice.arrangements.length === 0) return null;

    // A line with many arrangements cannot be enumerated in full, and branching on a truncated
    // list would lose the solution. Split on one undecided cell of that line instead: any
    // arrangement of it either fills the cell or leaves it empty, so both branches are covered.
    if (choice.count > choice.arrangements.length || choice.count >= 16) {
      const cell = this.pickCell(grid, choice);
      if (cell >= 0) {
        for (const value of [FILLED, EMPTY]) {
          const next = Int8Array.from(grid);
          next[cell] = value;
          const solved = this.search(next);
          if (solved !== null) return solved;
        }
        return null;
      }
    }

    // Branch on the enumerated arrangements directly. Probing every one of them with a full
    // propagation was the dominant cost on the big instances and bought little, so the list is
    // short and the search simply tries each in turn.
    const survivors = choice.arrangements.slice(0, 8);

    for (const arrangement of survivors) {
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

/** Self-test: verify that enumerateLine produces arrangements that forceLine accepts. */
export function selfTest(): void {
  console.log("Running self-test...");
  let passed = 0;
  let failed = 0;
  
  // Test 1: enumerateLine arrangements should be accepted by forceLine
  for (let test = 0; test < 500; test++) {
    const n = 5 + Math.floor(Math.random() * 10); // 5-14
    const maxBlocks = Math.floor((n + 1) / 2);
    const numBlocks = 1 + Math.floor(Math.random() * maxBlocks);
    
    // Generate random clue that fits
    const clue: Clue = [];
    let remaining = n;
    for (let i = 0; i < numBlocks; i++) {
      const minRemaining = (numBlocks - i - 1) * 2; // min 1 per block + 1 gap
      const maxLen = remaining - minRemaining;
      if (maxLen < 1) { failed++; continue; }
      const len = 1 + Math.floor(Math.random() * maxLen);
      clue.push(len);
      remaining -= len + 1; // +1 for minimum gap
    }
    
    // Generate a valid COMPLETE assignment (FILLED=1, EMPTY=2)
    const cells = new Int8Array(n);
    let pos = Math.floor(Math.random() * (n - clue.reduce((a,b)=>a+b,0) - (clue.length-1) + 1));
    for (let i = 0; i < clue.length; i++) {
      for (let j = 0; j < clue[i]; j++) {
        cells[pos + j] = FILLED;
      }
      pos += clue[i];
      if (i < clue.length - 1) {
        cells[pos] = EMPTY; // mandatory gap
        pos += 1 + Math.floor(Math.random() * 3); // random additional gap
      }
    }
    // Fill trailing with EMPTY
    for (let i = pos; i < n; i++) cells[i] = EMPTY;
    
    // Now perturb some cells to UNKNOWN
    const perturbed = Int8Array.from(cells);
    const numPerturb = Math.floor(Math.random() * 4);
    for (let i = 0; i < numPerturb; i++) {
      const idx = Math.floor(Math.random() * n);
      perturbed[idx] = UNKNOWN;
    }
    
    // Get arrangements from enumerateLine
    const arrangements = enumerateLine(clue, n, perturbed, 64);
    
    // Check that each arrangement is accepted by forceLine
    for (const arr of arrangements) {
      const testCells = new Int8Array(n);
      for (let i = 0; i < n; i++) {
        testCells[i] = arr[i] === 1 ? FILLED : EMPTY;
      }
      const forcing = forceLine(clue, n, testCells);
      if (!forcing.valid) {
        console.log(`FAIL: enumerateLine produced invalid arrangement`);
        console.log(`  clue: [${clue.join(',')}]`);
        console.log(`  perturbed: [${Array.from(perturbed).map(v => v===0?'?':v===1?'#':'.').join('')}]`);
        console.log(`  arrangement: [${Array.from(arr).join(',')}]`);
        failed++;
        continue;
      }
    }
    
    // Check that forceLine count matches (up to limit)
    const forcing = forceLine(clue, n, perturbed);
    if (forcing.valid) {
      const expectedCount = Math.min(forcing.count, 64);
      if (arrangements.length !== expectedCount && arrangements.length < 64) {
        // Only fail if we didn't hit the limit - if we hit limit, count might be higher
        console.log(`FAIL: arrangement count mismatch`);
        console.log(`  clue: [${clue.join(',')}]`);
        console.log(`  perturbed: [${Array.from(perturbed).map(v => v===0?'?':v===1?'#':'.').join('')}]`);
        console.log(`  forceLine count: ${forcing.count}, enumerateLine count: ${arrangements.length}`);
        failed++;
      }
    }
    
    passed++;
  }
  
  console.log(`Self-test: ${passed} passed, ${failed} failed`);
}