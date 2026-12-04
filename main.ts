// A nonogram solver: file I/O and the main loop. The solver itself lives in solver.ts.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePuzzle, Solver, nodeCap, render } from './solver.ts';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const ids = readdirSync(INPUT).filter((id) => /^i\d+$/.test(id)).sort();
for (const id of ids) {
  const puzzle = parsePuzzle(readFileSync(join(INPUT, id, 'puzzle.txt'), 'utf8'));
  const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
  const solved = solver.solve();
  const grid = solved ?? solver.grid;
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), render(grid, puzzle.width, puzzle.height));
}
