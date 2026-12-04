import { parsePuzzle, forceLine, Solver, enumerateLine, countArrangementsFor, nodeCap } from './solver.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = "C:/Make Fun/kit-nono/nonogram-solver-01-run-20261202-kit/practice/input";

async function debug() {
  const text = readFileSync(join(INPUT_DIR, 'i005', 'puzzle.txt'), 'utf8');
  const puzzle = parsePuzzle(text);
  const solver = new Solver(puzzle, nodeCap(puzzle.width, puzzle.height));
  
  solver.propagateChecked(solver.grid);
  
  // Check column 3 state after initial propagation
  const col3 = solver.colCells(solver.grid, 3);
  console.log(`Column 3 after init prop: [${Array.from(col3).map(v => v===0?'?':v===1?'#':'.').join('')}]`);
  console.log(`Column 3 clue: [${puzzle.cols[3].join(',')}]`);
  
  const forcing = forceLine(puzzle.cols[3], col3.length, col3);
  console.log(`ForceLine on col 3: valid=${forcing.valid}, count=${forcing.count}`);
  
  // Now check row 0 state after initial propagation
  const row0 = solver.rowCells(solver.grid, 0);
  console.log(`\nRow 0 after init prop: [${Array.from(row0).map(v => v===0?'?':v===1?'#':'.').join('')}]`);
  console.log(`Row 0 clue: [${puzzle.rows[0].join(',')}]`);
  
  const forcing2 = forceLine(puzzle.rows[0], row0.length, row0);
  console.log(`ForceLine on row 0: valid=${forcing2.valid}, count=${forcing2.count}`);
  console.log(`  forced filled: [${Array.from(forcing2.filled).join('')}]`);
  console.log(`  forced empty: [${Array.from(forcing2.empty).join('')}]`);
  
  // Let's check: are there ANY arrangements for row 0 that are consistent with col 3?
  const row0Arrangements = enumerateLine(puzzle.rows[0], puzzle.width, row0, 200);
  console.log(`\nRow 0 arrangements: ${row0Arrangements.length}`);
  
  for (const arr of row0Arrangements) {
    // Check what col 3 would look like
    const col3Cell = arr[3]; // row 0, col 3
    console.log(`  Arrangement has col3=${col3Cell}`);
    if (col3Cell === 0) {
      // Check if col 3 with row 0 = empty is valid
      const testCol3 = Int8Array.from(col3);
      testCol3[0] = 2; // EMPTY
      const f = forceLine(puzzle.cols[3], testCol3.length, testCol3);
      console.log(`    col 3 with row0=EMPTY: valid=${f.valid}`);
    } else {
      const testCol3 = Int8Array.from(col3);
      testCol3[0] = 1; // FILLED
      const f = forceLine(puzzle.cols[3], testCol3.length, testCol3);
      console.log(`    col 3 with row0=FILLED: valid=${f.valid}`);
    }
    break; // just first
  }
  
  // Let's check the full row 0 state - maybe forceLine forces col 3 to be filled?
  console.log(`\nRow 0 forceLine says col 3 forced filled: ${forcing2.filled[3]}, forced empty: ${forcing2.empty[3]}`);
}

debug().catch(console.error);