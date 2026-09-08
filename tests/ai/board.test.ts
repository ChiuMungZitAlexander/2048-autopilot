import { describe, expect, test } from 'vitest';
import { emptyCells, fromGrid, maxTile, move, setCell, toGrid, type Dir } from '../../src/ai/board';

const EMPTY_ROW = [0, 0, 0, 0];

/** Put `row` in the top row of an otherwise empty grid. */
function rowGrid(row: number[]): number[][] {
  return [row, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW];
}

/** Put `col` (top to bottom) in the left column of an otherwise empty grid. */
function colGrid(col: number[]): number[][] {
  return col.map((v) => [v, 0, 0, 0]);
}

function slide(grid: number[][], dir: Dir) {
  const r = move(fromGrid(grid), dir);
  return { grid: toGrid(r.rows), gained: r.gained, moved: r.moved };
}

describe('fromGrid / toGrid', () => {
  test('round-trip keeps every tile in place', () => {
    const grid = [
      [2, 0, 0, 4],
      [0, 8, 0, 0],
      [0, 0, 16, 0],
      [32768, 0, 0, 2],
    ];
    expect(toGrid(fromGrid(grid))).toEqual(grid);
  });

  test('rejects 65536 and values that are not powers of two', () => {
    expect(() => fromGrid(rowGrid([65536, 0, 0, 0]))).toThrow(RangeError);
    expect(() => fromGrid(rowGrid([3, 0, 0, 0]))).toThrow(RangeError);
    expect(() => fromGrid(rowGrid([1, 0, 0, 0]))).toThrow(RangeError);
  });
});

describe('move', () => {
  const cases: Array<[number[], number[], number]> = [
    [[2, 2, 2, 2], [4, 4, 0, 0], 8],
    [[2, 2, 4, 0], [4, 4, 0, 0], 4],
    [[4, 0, 4, 8], [8, 8, 0, 0], 8],
    [[0, 0, 0, 2], [2, 0, 0, 0], 0],
    [[8, 8, 8, 0], [16, 8, 0, 0], 16],
  ];

  test.each(cases)('left: %j -> %j (gained %i)', (input, output, gained) => {
    expect(slide(rowGrid(input), 'left')).toEqual({ grid: rowGrid(output), gained, moved: true });
  });

  test.each(cases)('right mirrors left: %j', (input, output, gained) => {
    const rev = (a: number[]) => [...a].reverse();
    expect(slide(rowGrid(rev(input)), 'right')).toEqual({ grid: rowGrid(rev(output)), gained, moved: true });
  });

  test.each(cases)('up works on columns: %j', (input, output, gained) => {
    expect(slide(colGrid(input), 'up')).toEqual({ grid: colGrid(output), gained, moved: true });
  });

  test.each(cases)('down mirrors up: %j', (input, output, gained) => {
    const rev = (a: number[]) => [...a].reverse();
    expect(slide(colGrid(rev(input)), 'down')).toEqual({ grid: colGrid(rev(output)), gained, moved: true });
  });

  test('moved is false when nothing changes', () => {
    expect(slide(rowGrid([2, 4, 8, 16]), 'left')).toEqual({ grid: rowGrid([2, 4, 8, 16]), gained: 0, moved: false });
  });

  test('two 16384 tiles merge into 32768', () => {
    expect(slide(rowGrid([16384, 16384, 0, 0]), 'left').grid).toEqual(rowGrid([32768, 0, 0, 0]));
  });
});

describe('helpers', () => {
  test('emptyCells lists indices y*4+x of empty cells', () => {
    const grid = [
      [2, 2, 2, 2],
      [2, 0, 2, 2],
      [2, 2, 2, 2],
      [2, 2, 2, 0],
    ];
    expect(emptyCells(fromGrid(grid))).toEqual([5, 15]);
  });

  test('setCell writes an exponent at y*4+x', () => {
    expect(toGrid(setCell(fromGrid(rowGrid(EMPTY_ROW)), 6, 2))[1][2]).toBe(4);
  });

  test('maxTile returns the largest tile value', () => {
    expect(maxTile(fromGrid([[2, 0, 0, 0], [0, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 64]]))).toBe(1024);
  });
});
