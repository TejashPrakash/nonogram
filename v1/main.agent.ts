import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

type Clue = number[];

interface Puzzle {
  width: number;
  height: number;
  rows: Clue[];
  cols: Clue[];
}

interface LineState {
  filled: bigint;
  empty: bigint;
}

function readPuzzle(text: string): Puzzle {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0]!.split(' ').map(Number);
  const parseClue = (l: string): number[] => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  return {
    width,
    height,
    rows: lines.slice(1, 1 + height).map(parseClue),
    cols: lines.slice(1 + height, 1 + height + width).map(parseClue),
  };
}

function clueKey(clue: Clue): string {
  return clue.join(',');
}

class LineSolver {
  private cache = new Map<string, { forcedFilled: bigint; forcedEmpty: bigint }>();

  solve(clue: Clue, len: number, state: LineState): { forcedFilled: bigint; forcedEmpty: bigint } {
    const key = `${clueKey(clue)}|${state.filled.toString(16)}|${state.empty.toString(16)}|${len}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const n = clue.length;
    if (n === 0) {
      const forcedEmpty = ~state.filled & ((1n << BigInt(len)) - 1n);
      const result = { forcedFilled: 0n, forcedEmpty };
      this.cache.set(key, result);
      return result;
    }

    // can[i][j] = can we place first j blocks in first i cells
    // i is position after last cell, ranges 0..len+1 (for gap after last block)
    const can = new Array(len + 2).fill(null).map(() => new Array(n + 1).fill(false));
    can[0][0] = true;

    for (let i = 0; i <= len; i++) {
      for (let j = 0; j <= n; j++) {
        if (!can[i][j]) continue;
        if (j === n) {
          // No more blocks, rest must be empty
          if (i < len && !this.isForcedFilled(state, i)) {
            can[i + 1][j] = true;
          }
        } else if (i < len) {
          // Option 1: leave cell i empty
          if (!this.isForcedFilled(state, i)) {
            can[i + 1][j] = true;
          }
          // Option 2: place block j starting at i
          const blockLen = clue[j]!;
          if (i + blockLen <= len) {
            let fits = true;
            for (let k = 0; k < blockLen; k++) {
              if (this.isForcedEmpty(state, i + k)) {
                fits = false;
                break;
              }
            }
            if (fits) {
              const afterBlock = i + blockLen;
              const nextEmpty = afterBlock === len || !this.isForcedFilled(state, afterBlock);
              if (nextEmpty) {
                const nextIdx = afterBlock + (j === n - 1 ? 0 : 1);
                if (nextIdx <= len + 1) can[nextIdx][j + 1] = true;
              }
            }
          }
        }
      }
    }

    // Check if any solution exists
    let hasSolution = false;
    for (let i = 0; i <= len + 1; i++) {
      if (can[i][n]) { hasSolution = true; break; }
    }
    if (!hasSolution) {
      const result = { forcedFilled: 0n, forcedEmpty: 0n };
      this.cache.set(key, result);
      return result;
    }

    // Backward DP: can_rev[i][j] = can we place blocks j..n-1 starting at or after position i
    const canRev = new Array(len + 2).fill(null).map(() => new Array(n + 1).fill(false));
    canRev[len][n] = true;

    for (let i = len; i >= 0; i--) {
      for (let j = n; j >= 0; j--) {
        if (j === n) {
          canRev[i][j] = (i === len) || (i < len && !this.isForcedFilled(state, i) && canRev[i + 1][j]);
        } else if (i >= len) {
          canRev[i][j] = false;
        } else {
          const skip = !this.isForcedFilled(state, i) && canRev[i + 1][j];
          
          const blockLen = clue[j]!;
          let place = false;
          if (i + blockLen <= len) {
            let fits = true;
            for (let k = 0; k < blockLen; k++) {
              if (this.isForcedEmpty(state, i + k)) { fits = false; break; }
            }
            if (fits) {
              const afterBlock = i + blockLen;
              const nextEmpty = afterBlock === len || !this.isForcedFilled(state, afterBlock);
              if (nextEmpty) {
                const nextIdx = afterBlock + (j === n - 1 ? 0 : 1);
                if (nextIdx <= len + 1) place = canRev[nextIdx][j + 1];
              }
            }
          }
          canRev[i][j] = skip || place;
        }
      }
    }

    let forcedFilled = 0n;
    let forcedEmpty = 0n;

    for (let pos = 0; pos < len; pos++) {
      // Can be empty?
      let canBeEmpty = false;
      for (let j = 0; j <= n; j++) {
        if (can[pos][j] && canRev[pos + 1][j] && !this.isForcedFilled(state, pos)) {
          canBeEmpty = true; break;
        }
      }
      if (!canBeEmpty) {
        for (let j = 1; j <= n; j++) {
          const blockLen = clue[j - 1]!;
          const start = pos - blockLen;
          if (start < 0) continue;
          if (!can[start][j - 1]) continue;
          let fits = true;
          for (let k = 0; k < blockLen; k++) {
            if (this.isForcedEmpty(state, start + k)) { fits = false; break; }
          }
          if (!fits) continue;
          const afterBlock = start + blockLen;
          if (afterBlock === pos) {
            const nextIdx = afterBlock + (j === n ? 0 : 1);
            if (canRev[nextIdx][j]) { canBeEmpty = true; break; }
          }
        }
      }

      // Can be filled?
      let canBeFilled = false;
      for (let j = 0; j < n; j++) {
        const blockLen = clue[j]!;
        const startMin = Math.max(0, pos - blockLen + 1);
        const startMax = Math.min(pos, len - blockLen);
        for (let start = startMin; start <= startMax; start++) {
          if (!can[start][j]) continue;
          let fits = true;
          for (let k = 0; k < blockLen; k++) {
            if (this.isForcedEmpty(state, start + k)) { fits = false; break; }
          }
          if (!fits) continue;
          const afterBlock = start + blockLen;
          const nextEmpty = afterBlock === len || !this.isForcedFilled(state, afterBlock);
          if (!nextEmpty) continue;
          const nextIdx = afterBlock + (j === n - 1 ? 0 : 1);
          if (canRev[nextIdx][j + 1]) { canBeFilled = true; break; }
        }
        if (canBeFilled) break;
      }

      const bit = 1n << BigInt(pos);
      if (canBeFilled && !canBeEmpty) forcedFilled |= bit;
      else if (!canBeFilled && canBeEmpty) forcedEmpty |= bit;
    }

    forcedFilled &= ~state.filled;
    forcedEmpty &= ~state.empty;

    const result = { forcedFilled, forcedEmpty };
    this.cache.set(key, result);
    return result;
  }

  private isForcedFilled(state: LineState, pos: number): boolean {
    return (state.filled & (1n << BigInt(pos))) !== 0n;
  }
  private isForcedEmpty(state: LineState, pos: number): boolean {
    return (state.empty & (1n << BigInt(pos))) !== 0n;
  }
}

function getNodeCap(width: number, height: number): number {
  const maxDim = Math.max(width, height);
  if (maxDim <= 25) return 200;
  if (maxDim <= 30) return 400;
  if (maxDim <= 50) return 800;
  return 1500;
}

function solvePuzzle(puzzle: Puzzle): LineState[] {
  const { width, height, rows, cols } = puzzle;
  const lineSolver = new LineSolver();

  const rowStates: LineState[] = Array.from({ length: height }, () => ({ filled: 0n, empty: 0n }));
  const colStates: LineState[] = Array.from({ length: width }, () => ({ filled: 0n, empty: 0n }));

  let nodesUsed = 0;
  const nodeCap = getNodeCap(width, height);

  function propagate(): boolean {
    let changed = false;

    for (let y = 0; y < height; y++) {
      const result = lineSolver.solve(rows[y]!, width, rowStates[y]!);
      if ((result.forcedFilled & rowStates[y]!.empty) !== 0n) return false;
      if ((result.forcedEmpty & rowStates[y]!.filled) !== 0n) return false;
      if (result.forcedFilled !== 0n || result.forcedEmpty !== 0n) {
        rowStates[y]!.filled |= result.forcedFilled;
        rowStates[y]!.empty |= result.forcedEmpty;
        for (let x = 0; x < width; x++) {
          const bit = 1n << BigInt(x);
          if ((result.forcedFilled & bit) !== 0n) {
            if ((colStates[x]!.empty & (1n << BigInt(y))) !== 0n) return false;
            if ((colStates[x]!.filled & (1n << BigInt(y))) === 0n) {
              colStates[x]!.filled |= 1n << BigInt(y); changed = true;
            }
          }
          if ((result.forcedEmpty & bit) !== 0n) {
            if ((colStates[x]!.filled & (1n << BigInt(y))) !== 0n) return false;
            if ((colStates[x]!.empty & (1n << BigInt(y))) === 0n) {
              colStates[x]!.empty |= 1n << BigInt(y); changed = true;
            }
          }
        }
      }
    }

    for (let x = 0; x < width; x++) {
      const result = lineSolver.solve(cols[x]!, height, colStates[x]!);
      if ((result.forcedFilled & colStates[x]!.empty) !== 0n) return false;
      if ((result.forcedEmpty & colStates[x]!.filled) !== 0n) return false;
      if (result.forcedFilled !== 0n || result.forcedEmpty !== 0n) {
        colStates[x]!.filled |= result.forcedFilled;
        colStates[x]!.empty |= result.forcedEmpty;
        for (let y = 0; y < height; y++) {
          const bit = 1n << BigInt(y);
          if ((result.forcedFilled & bit) !== 0n) {
            if ((rowStates[y]!.empty & (1n << BigInt(x))) !== 0n) return false;
            if ((rowStates[y]!.filled & (1n << BigInt(x))) === 0n) {
              rowStates[y]!.filled |= 1n << BigInt(x); changed = true;
            }
          }
          if ((result.forcedEmpty & bit) !== 0n) {
            if ((rowStates[y]!.filled & (1n << BigInt(x))) !== 0n) return false;
            if ((rowStates[y]!.empty & (1n << BigInt(x))) === 0n) {
              rowStates[y]!.empty |= 1n << BigInt(x); changed = true;
            }
          }
        }
      }
    }

    return changed;
  }

  while (propagate()) {}

  function isSolved(): boolean {
    for (let y = 0; y < height; y++) {
      if ((rowStates[y]!.filled | rowStates[y]!.empty) !== (1n << BigInt(width)) - 1n) return false;
    }
    return true;
  }

  if (isSolved()) return rowStates;

  function getArrangements(clue: Clue, len: number, state: LineState): bigint[] {
    const arrangements: bigint[] = [];
    const n = clue.length;

    function dfs(blockIdx: number, pos: number, current: bigint): void {
      if (blockIdx === n) {
        if ((current & state.filled) === state.filled && (current & state.empty) === 0n) {
          arrangements.push(current);
        }
        return;
      }
      const blockLen = clue[blockIdx]!;
      const remBlocks = n - blockIdx - 1;
      const minRem = clue.slice(blockIdx + 1).reduce((a, b) => a + b, 0) + remBlocks;
      const maxStart = len - blockLen - minRem;
      for (let start = pos; start <= maxStart; start++) {
        let conflict = false;
        for (let i = 0; i < blockLen; i++) {
          if ((state.empty & (1n << BigInt(start + i))) !== 0n) { conflict = true; break; }
        }
        if (conflict) continue;
        let skipConflict = false;
        for (let i = pos; i < start; i++) {
          if ((state.filled & (1n << BigInt(i))) !== 0n) { skipConflict = true; break; }
        }
        if (skipConflict) continue;
        let newCurrent = current;
        for (let i = 0; i < blockLen; i++) newCurrent |= 1n << BigInt(start + i);
        const nextPos = start + blockLen + (blockIdx === n - 1 ? 0 : 1);
        dfs(blockIdx + 1, nextPos, newCurrent);
        if (arrangements.length > 50) return; // Limit arrangements
      }
    }

    dfs(0, 0, 0n);
    return arrangements;
  }

  function search(): LineState[] | null {
    if (nodesUsed >= nodeCap) return null;

    let bestLine: { isRow: boolean; index: number; unknown: number; arrangements: bigint[] } | null = null;

    for (let y = 0; y < height; y++) {
      const known = rowStates[y]!.filled | rowStates[y]!.empty;
      if (known === (1n << BigInt(width)) - 1n) continue;
      const arrangements = getArrangements(rows[y]!, width, rowStates[y]!);
      if (arrangements.length === 0) return null;
      const unknown = width - countBits(known, width);
      if (!bestLine || arrangements.length < bestLine.arrangements.length) {
        bestLine = { isRow: true, index: y, unknown, arrangements };
      }
    }

    for (let x = 0; x < width; x++) {
      const known = colStates[x]!.filled | colStates[x]!.empty;
      if (known === (1n << BigInt(height)) - 1n) continue;
      const arrangements = getArrangements(cols[x]!, height, colStates[x]!);
      if (arrangements.length === 0) return null;
      const unknown = height - countBits(known, height);
      if (!bestLine || arrangements.length < bestLine.arrangements.length) {
        bestLine = { isRow: false, index: x, unknown, arrangements };
      }
    }

    if (!bestLine) return rowStates;

    for (const arrangement of bestLine.arrangements) {
      nodesUsed++;
      if (nodesUsed > nodeCap) return null;

      const savedRowStates = rowStates.map(s => ({ filled: s.filled, empty: s.empty }));
      const savedColStates = colStates.map(s => ({ filled: s.filled, empty: s.empty }));

      if (bestLine.isRow) {
        const y = bestLine.index;
        rowStates[y]!.filled = arrangement;
        rowStates[y]!.empty = ~arrangement & ((1n << BigInt(width)) - 1n);
        for (let x = 0; x < width; x++) {
          const bit = 1n << BigInt(x);
          if ((arrangement & bit) !== 0n) colStates[x]!.filled |= 1n << BigInt(y);
          else colStates[x]!.empty |= 1n << BigInt(y);
        }
      } else {
        const x = bestLine.index;
        colStates[x]!.filled = arrangement;
        colStates[x]!.empty = ~arrangement & ((1n << BigInt(height)) - 1n);
        for (let y = 0; y < height; y++) {
          const bit = 1n << BigInt(y);
          if ((arrangement & bit) !== 0n) rowStates[y]!.filled |= 1n << BigInt(x);
          else rowStates[y]!.empty |= 1n << BigInt(x);
        }
      }

      let ok = true;
      while (ok && propagate()) {}

      if (ok) {
        const result = search();
        if (result) return result;
      }

      for (let y = 0; y < height; y++) {
        rowStates[y]!.filled = savedRowStates[y]!.filled;
        rowStates[y]!.empty = savedRowStates[y]!.empty;
      }
      for (let x = 0; x < width; x++) {
        colStates[x]!.filled = savedColStates[x]!.filled;
        colStates[x]!.empty = savedColStates[x]!.empty;
      }
    }

    return null;
  }

  const result = search();
  return result ?? rowStates;
}

function countBits(mask: bigint, len: number): number {
  let count = 0;
  for (let i = 0; i < len; i++) if ((mask >> BigInt(i)) & 1n) count++;
  return count;
}

function writeSolution(rowStates: LineState[], width: number, height: number, outputPath: string): void {
  const lines: string[] = [];
  for (let y = 0; y < height; y++) {
    let line = '';
    const filled = rowStates[y]!.filled;
    for (let x = 0; x < width; x++) line += ((filled >> BigInt(x)) & 1n) ? '#' : '.';
    lines.push(line);
  }
  writeFileSync(outputPath, lines.join('\n') + '\n');
}

for (const id of readdirSync(I).sort()) {
  const text = readFileSync(join(I, id, 'puzzle.txt'), 'utf8');
  const puzzle = readPuzzle(text);
  const rowStates = solvePuzzle(puzzle);
  mkdirSync(join(O, id), { recursive: true });
  writeSolution(rowStates, puzzle.width, puzzle.height, join(O, id, 'solution.txt'));
}