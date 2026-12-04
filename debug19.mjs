import { parsePuzzle, forceLine, Solver, enumerateLine, countArrangementsFor, nodeCap } from './solver.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = "C:/Make Fun/kit-nono/nonogram-solver-01-run-20261202-kit/practice/input";

async function debug() {
  const text = readFileSync(join(INPUT_DIR, 'i005', 'puzzle.txt'), 'utf8');
  const puzzle = parsePuzzle(text);
  const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
  
  solver.propagateChecked(solver.grid);
  
  // Get first row 0 arrangement
  const row0 = solver.rowCells(solver.grid, 0);
  const arrangements = enumerateLine(puzzle.rows[0], puzzle.width, row0, 1);
  const arr = arrangements[0];
  
  console.log(`Row 0 arrangement: [${Array.from(arr).join('')}]`);
  
  const next = Int8Array.from(solver.grid);
  for (let c = 0; c < puzzle.width; c++) next[c] = arr[c] === 1 ? 1 : 2;
  
  const solver2 = new Solver(puzzle, 1000);
  solver2.grid.set(next);
  
  // Run propagation step by step with detailed logging
  let changed = true;
  let iter = 0;
  while (changed) {
    iter++;
    changed = false;
    console.log(`\n=== Iteration ${iter} ===`);
    
    // Rows
    for (let r = 0; r < puzzle.height; r++) {
      const snapshot = Uint8Array.from(solver2.rowCells(next, r));
      if (!solver2.applyLine(next, true, r)) {
        console.log(`Row ${r} applyLine returned FALSE!`);
        const cells = solver2.rowCells(next, r);
        const clue = puzzle.rows[r];
        const f = forceLine(clue, cells.length, cells);
        console.log(`  Clue: [${clue.join(',')}]`);
        console.log(`  Cells: [${Array.from(cells).map(v => v===0?'?':v===1?'#':'.').join('')}]`);
        console.log(`  Forcing valid: ${f.valid}`);
        return;
      }
      const after = solver2.rowCells(next, r);
      for (let i = 0; i < snapshot.length; i++) if (snapshot[i] !== after[i]) { changed = true; break; }
      if (changed) {
        console.log(`Row ${r} changed`);
        break;
      }
    }
    if (changed) continue;
    
    // Columns
    for (let c = 0; c < puzzle.width; c++) {
      const snapshot = Uint8Array.from(solver2.colCells(next, c));
      if (!solver2.applyLine(next, false, c)) {
        console.log(`Col ${c} applyLine returned FALSE!`);
        const cells = solver2.colCells(next, c);
        const clue = puzzle.cols[c];
        const f = forceLine(clue, cells.length, cells);
        console.log(`  Clue: [${clue.join(',')}]`);
        console.log(`  Cells: [${Array.from(cells).map(v => v===0?'?':v===1?'#':'.').join('')}]`);
        console.log(`  Forcing valid: ${f.valid}`);
        return;
      }
      const after = solver2.colCells(next, c);
      for (let i = 0; i < snapshot.length; i++) if (snapshot[i] !== after[i]) { changed = true; break; }
      if (changed) {
        console.log(`Col ${c} changed`);
        // Print column 3 state
        if (c === 3) {
          console.log(`  Col 3: [${Array.from(after).map(v => v===0?'?':v===1?'#':'.').join('')}]`);
        }
        break;
      }
    }
  }
  
  console.log(`\nCompleted ${iter} iterations successfully!`);
}

debug().catch(console.error);