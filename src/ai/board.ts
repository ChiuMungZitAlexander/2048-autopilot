/**
 * Board representation for the AI.
 *
 * A board is four 16-bit rows. Row `y` holds four 4-bit cells; the cell in
 * column `x` sits at bits `4*x`. Each cell stores an exponent: 0 is empty,
 * 1 is a 2 tile, 2 is a 4 tile, ... 15 is a 32768 tile.
 */
export type Rows = [number, number, number, number];

export const DIRS = ['up', 'right', 'down', 'left'] as const;
export type Dir = (typeof DIRS)[number];

const ROW_COUNT = 1 << 16;
const MAX_EXP = 15;

/** Row after sliding left, indexed by the row before. */
export const ROW_LEFT = new Uint16Array(ROW_COUNT);
/** Row after sliding right, indexed by the row before. */
export const ROW_RIGHT = new Uint16Array(ROW_COUNT);
/** Score gained by sliding a row left / right. */
export const ROW_GAIN_LEFT = new Uint32Array(ROW_COUNT);
export const ROW_GAIN_RIGHT = new Uint32Array(ROW_COUNT);

export function reverseRow(row: number): number {
  return ((row >> 12) & 0xf) | ((row >> 4) & 0xf0) | ((row << 4) & 0xf00) | ((row << 12) & 0xf000);
}

function buildTables(): void {
  const cells = [0, 0, 0, 0];
  for (let row = 0; row < ROW_COUNT; row++) {
    for (let x = 0; x < 4; x++) cells[x] = (row >> (4 * x)) & 0xf;

    // Compact non-empty cells to the left, merging equal neighbours once.
    const out: number[] = [];
    let gained = 0;
    let i = 0;
    const tiles = cells.filter((c) => c !== 0);
    while (i < tiles.length) {
      const a = tiles[i];
      if (i + 1 < tiles.length && tiles[i + 1] === a && a < MAX_EXP) {
        out.push(a + 1);
        gained += 1 << (a + 1);
        i += 2;
      } else {
        out.push(a);
        i += 1;
      }
    }
    let result = 0;
    for (let x = 0; x < out.length; x++) result |= out[x] << (4 * x);

    ROW_LEFT[row] = result;
    ROW_GAIN_LEFT[row] = gained;
  }
  for (let row = 0; row < ROW_COUNT; row++) {
    const rev = reverseRow(row);
    ROW_RIGHT[row] = reverseRow(ROW_LEFT[rev]);
    ROW_GAIN_RIGHT[row] = ROW_GAIN_LEFT[rev];
  }
}
buildTables();

/** Swap rows and columns: cell (x, y) becomes cell (y, x). */
export function transpose(rows: Rows): Rows {
  const out: Rows = [0, 0, 0, 0];
  for (let y = 0; y < 4; y++) {
    const row = rows[y];
    for (let x = 0; x < 4; x++) out[x] |= ((row >> (4 * x)) & 0xf) << (4 * y);
  }
  return out;
}

function exponentOf(value: number): number {
  if (value === 0) return 0;
  const exp = Math.log2(value);
  if (!Number.isInteger(exp) || exp < 1 || exp > MAX_EXP) {
    throw new RangeError(`Unsupported tile value: ${value}`);
  }
  return exp;
}

/** Build a board from `grid[y][x]` tile values (0 = empty). */
export function fromGrid(grid: number[][]): Rows {
  const rows: Rows = [0, 0, 0, 0];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) rows[y] |= exponentOf(grid[y][x]) << (4 * x);
  }
  return rows;
}

/** Inverse of `fromGrid`. */
export function toGrid(rows: Rows): number[][] {
  return rows.map((row) => {
    const line: number[] = [];
    for (let x = 0; x < 4; x++) {
      const exp = (row >> (4 * x)) & 0xf;
      line.push(exp === 0 ? 0 : 1 << exp);
    }
    return line;
  });
}

function slideRows(rows: Rows, table: Uint16Array, gains: Uint32Array): { rows: Rows; gained: number } {
  return {
    rows: [table[rows[0]], table[rows[1]], table[rows[2]], table[rows[3]]],
    gained: gains[rows[0]] + gains[rows[1]] + gains[rows[2]] + gains[rows[3]],
  };
}

export function move(rows: Rows, dir: Dir): { rows: Rows; gained: number; moved: boolean } {
  let result: { rows: Rows; gained: number };
  switch (dir) {
    case 'left':
      result = slideRows(rows, ROW_LEFT, ROW_GAIN_LEFT);
      break;
    case 'right':
      result = slideRows(rows, ROW_RIGHT, ROW_GAIN_RIGHT);
      break;
    case 'up': {
      const r = slideRows(transpose(rows), ROW_LEFT, ROW_GAIN_LEFT);
      result = { rows: transpose(r.rows), gained: r.gained };
      break;
    }
    case 'down': {
      const r = slideRows(transpose(rows), ROW_RIGHT, ROW_GAIN_RIGHT);
      result = { rows: transpose(r.rows), gained: r.gained };
      break;
    }
  }
  const moved =
    result.rows[0] !== rows[0] || result.rows[1] !== rows[1] || result.rows[2] !== rows[2] || result.rows[3] !== rows[3];
  return { rows: result.rows, gained: result.gained, moved };
}

/** Indices (`y*4+x`) of empty cells. */
export function emptyCells(rows: Rows): number[] {
  const out: number[] = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) if (((rows[y] >> (4 * x)) & 0xf) === 0) out.push(y * 4 + x);
  }
  return out;
}

/** Return a copy of `rows` with the cell at `index` (`y*4+x`) set to `exp`. */
export function setCell(rows: Rows, index: number, exp: number): Rows {
  const out: Rows = [rows[0], rows[1], rows[2], rows[3]];
  const y = index >> 2;
  const shift = 4 * (index & 3);
  out[y] = (out[y] & ~(0xf << shift)) | (exp << shift);
  return out;
}

/** Largest tile value on the board (0 for an empty board). */
export function maxTile(rows: Rows): number {
  let best = 0;
  for (const row of rows) {
    for (let x = 0; x < 4; x++) best = Math.max(best, (row >> (4 * x)) & 0xf);
  }
  return best === 0 ? 0 : 1 << best;
}
