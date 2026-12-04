import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = 'C:/Make Fun/kit-nono/nonogram-solver-01-run-20261202-kit/practice/input';
const OUTPUT_DIR = 'out';

function readPuzzle(text) {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  return { width, height, rows: lines.slice(1, 1 + height).map(clue), cols: lines.slice(1 + height, 1 + height + width).map(clue) };
}

function clueOf(cells) {
  const out = [];
  let run = 0;
  for (const c of cells) {
    if (c) run++;
    else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out;
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

const ids = readdirSync(INPUT_DIR).sort();

for (const id of ids) {
  const puzzleText = readFileSync(join(INPUT_DIR, id, 'puzzle.txt'), 'utf8');
  const p = readPuzzle(puzzleText);

  let solutionText = '';
  try {
    solutionText = readFileSync(join(OUTPUT_DIR, id, 'solution.txt'), 'utf8');
  } catch {
    console.log(`${id} ${p.width}x${p.height} FAIL missing solution.txt`);
    continue;
  }

  const lines = solutionText.split('\n');
  if (lines.at(-1) === '') lines.pop();

  if (lines.length !== p.height) {
    console.log(`${id} ${p.width}x${p.height} FAIL solution.txt holds ${lines.length} rows, not ${p.height}`);
    continue;
  }

  const grid = [];
  let badFormat = false;
  for (let y = 0; y < p.height; y++) {
    if (!new RegExp(`^[#.]{${p.width}}$`).test(lines[y])) {
      console.log(`${id} ${p.width}x${p.height} FAIL solution.txt row ${y + 1} is not ${p.width} cells of '#' and '.'`);
      badFormat = true;
      break;
    }
    grid.push([...lines[y]].map((c) => c === '#'));
  }
  if (badFormat) continue;

  const badRows = p.rows.filter((c, y) => !same(clueOf(grid[y]), c)).length;
  const badCols = p.cols.filter((c, x) => !same(clueOf(grid.map((row) => row[x])), c)).length;

  if (badRows === 0 && badCols === 0) {
    console.log(`${id} ${p.width}x${p.height} ok`);
  } else {
    console.log(`${id} ${p.width}x${p.height} FAIL ${badRows} rows and ${badCols} columns break their clues`);
  }
}