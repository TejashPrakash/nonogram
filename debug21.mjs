import { parsePuzzle, forceLine, Solver, enumerateLine, countArrangementsFor, nodeCap } from './solver.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = "C:/Make Fun/kit-nono/nonogram-solver-01-run-20261202-kit/practice/input";

async function debug() {
  const text = readFileSync(join(INPUT_DIR, 'i005', 'puzzle.txt'), 'utf8');
  const puzzle = parsePuzzle(text);
  const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
  
  solver.propagateChecked(solver.grid);
  
  // Check countArrangementsFor for some lines
  const row0 = solver.rowCells(solver.grid, 0);
  console.log(`Row 0 countArrangementsFor: ${countArrangementsFor(puzzle.rows[0], puzzle.width, row0)}`);
  
  const row29 = solver.rowCells(solver.grid, 29);
  console.log(`Row 29 countArrangementsFor: ${countArrangementsFor(puzzle.rows[29], puzzle.width, row29)}`);
  
  const row2 = solver.rowCells(solver.grid, 2);
  console.log(`Row 2 countArrangementsFor: ${countArrangementsFor(puzzle.rows[2], puzzle.width, row2)}`);
  
  const col10 = solver.colCells(solver.grid, 10);
  console.log(`Col 10 countArrangementsFor: ${countArrangementsFor(puzzle.cols[10], puzzle.height, col10)}`);
  
  // Also check the chooseLine logic
  console.log("\nRunning chooseLine...");
  const choice = solver.chooseLine(solver.grid);
  if (choice) {
    console.log(`Chosen: ${choice.isRow ? 'row' : 'col'} ${choice.index}`);
    console.log(`Count from countArrangementsFor: ${choice.isRow ? countArrangementsFor(puzzle.rows[choice.index], puzzle.width, solver.rowCells(solver.grid, choice.index)) : countArrangementsFor(puzzle.cols[choice.index], puzzle.height, solver.colCells(solver.grid, choice.index))}`);
    console.log(`Actual arrangements enumerated: ${choice.arrangements.length}`);
  }
}

debug().catch(console.error);