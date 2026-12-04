import { parsePuzzle, forceLine, Solver, enumerateLine, countArrangementsFor, nodeCap } from './solver.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = "C:/Make Fun/kit-nono/nonogram-solver-01-run-20261202-kit/practice/input";

async function debug() {
  const text = readFileSync(join(INPUT_DIR, 'i005', 'puzzle.txt'), 'utf8');
  const puzzle = parsePuzzle(text);
  const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
  
  solver.propagateChecked(solver.grid);
  
  // Check row 0 - how many arrangements survive probing now?
  const row0 = solver.rowCells(solver.grid, 0);
  const arrangements = enumerateLine(puzzle.rows[0], puzzle.width, row0, 200);
  
  console.log(`Row 0: ${arrangements.length} arrangements enumerated`);
  
  let survivors = 0;
  for (const arr of arrangements) {
    const next = Int8Array.from(solver.grid);
    for (let c = 0; c < puzzle.width; c++) next[c] = arr[c] === 1 ? 1 : 2;
    
    const solver2 = new Solver(puzzle, 1000);
    solver2.grid.set(next);
    if (solver2.propagateChecked(next)) {
      survivors++;
      if (survivors <= 5) console.log(`  Survivor ${survivors}: [${Array.from(arr).join('')}]`);
    }
  }
  console.log(`Total survivors: ${survivors}`);
  
  // Also check the best line chosen
  const choice = solver.chooseLine(solver.grid);
  if (choice) {
    console.log(`\nBest line: ${choice.isRow ? 'row' : 'col'} ${choice.index}`);
    console.log(`  Count: ${choice.arrangements.length}`);
    
    // Test probing on the chosen line
    const cells = choice.isRow ? solver.rowCells(solver.grid, choice.index) : solver.colCells(solver.grid, choice.index);
    const clue = choice.isRow ? puzzle.rows[choice.index] : puzzle.cols[choice.index];
    
    let probSurvivors = 0;
    for (const arr of choice.arrangements) {
      const next = Int8Array.from(solver.grid);
      if (choice.isRow) {
        for (let c = 0; c < puzzle.width; c++) next[choice.index * puzzle.width + c] = arr[c] === 1 ? 1 : 2;
      } else {
        for (let r = 0; r < puzzle.height; r++) next[r * puzzle.width + choice.index] = arr[r] === 1 ? 1 : 2;
      }
      
      const solver2 = new Solver(puzzle, 1000);
      solver2.grid.set(next);
      if (solver2.propagateChecked(next)) {
        probSurvivors++;
      }
    }
    console.log(`  Probing survivors: ${probSurvivors}/${choice.arrangements.length}`);
  }
}

debug().catch(console.error);