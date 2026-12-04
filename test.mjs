import { parsePuzzle, forceLine, Solver, enumerateLine, countArrangementsFor, nodeCap, selfTest } from './solver.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = "C:/Make Fun/kit-nono/nonogram-solver-01-run-20261202-kit/practice/input";

async function test() {
  // Run self-test first
  selfTest();
  
  const ids = readdirSync(INPUT_DIR).filter(id => /^i\d+$/.test(id)).sort();
  for (const id of ids) {
    const text = readFileSync(join(INPUT_DIR, id, 'puzzle.txt'), 'utf8');
    const puzzle = parsePuzzle(text);
    const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
    const solved = solver.solve();
    const grid = solved ?? solver.grid;
    const unknowns = grid.filter(c => c === 0).length;
    console.log(`${id} ${puzzle.width}x${puzzle.height} ${solved ? 'SOLVED' : 'UNSOLVED'} unknowns=${unknowns} nodes=${solver.nodes}`);
  }
}

test().catch(console.error);