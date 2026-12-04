import { parsePuzzle, forceLine, Solver, enumerateLine, countArrangementsFor, nodeCap } from './solver.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = "C:/Make Fun/kit-nono/nonogram-solver-01-run-20261202-kit/practice/input";

async function debug() {
  const text = readFileSync(join(INPUT_DIR, 'i005', 'puzzle.txt'), 'utf8');
  const puzzle = parsePuzzle(text);
  const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
  
  solver.propagateChecked(solver.grid);
  
  console.log("Rows (actual enumeration up to 64):");
  for (let r = 0; r < puzzle.height; r++) {
    const cells = solver.rowCells(solver.grid, r);
    const arrangements = enumerateLine(puzzle.rows[r], puzzle.width, cells, 64);
    const count = arrangements.length;
    if (count > 1 && count < 64) {
      console.log(`  Row ${r}: count=${count}, clue=[${puzzle.rows[r].join(',')}]`);
    } else if (count >= 64) {
      console.log(`  Row ${r}: count>=64 (capped), clue=[${puzzle.rows[r].join(',')}]`);
    }
  }
  
  console.log("\nColumns (actual enumeration up to 64):");
  for (let c = 0; c < puzzle.width; c++) {
    const cells = solver.colCells(solver.grid, c);
    const arrangements = enumerateLine(puzzle.cols[c], puzzle.height, cells, 64);
    const count = arrangements.length;
    if (count > 1 && count < 64) {
      console.log(`  Col ${c}: count=${count}, clue=[${puzzle.cols[c].join(',')}]`);
    } else if (count >= 64) {
      console.log(`  Col ${c}: count>=64 (capped), clue=[${puzzle.cols[c].join(',')}]`);
    }
  }
}

debug().catch(console.error);