/**
 * Table operations. Tables are handled through a grid model that resolves colspan/rowspan, so inserting
 * and deleting rows and columns keeps merged cells intact.
 */
import { closest, fillEmpty } from './dom';
import { caretInto } from './selection';
import type { Yahe } from './yahe';

type Cell = HTMLTableCellElement;

/** The table cell at the caret, or null. */
export function currentCell(editor: Yahe): HTMLTableCellElement | null {
  return closest(
    editor.range().startContainer,
    editor.el,
    (el) => el.tagName === 'TD' || el.tagName === 'TH',
  ) as HTMLTableCellElement | null;
}

/** Grid model: grid[row][col] is the cell covering that slot (merged cells appear in several slots). */
export function tableGrid(table: HTMLTableElement): Cell[][] {
  const grid: Cell[][] = [];
  const rows = Array.from(table.rows);
  rows.forEach((row, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of Array.from(row.cells)) {
      while (grid[r][c]) {
        c++;
      }
      const rs = Math.max(1, cell.rowSpan || 1);
      const cs = Math.max(1, cell.colSpan || 1);
      for (let i = 0; i < rs && r + i < rows.length; i++) {
        grid[r + i] ??= [];
        for (let j = 0; j < cs; j++) {
          grid[r + i][c + j] = cell;
        }
      }
      c += cs;
    }
  });
  return grid;
}

/** Row and column of the top-left slot of `cell`. */
export function cellPosition(grid: Cell[][], cell: Cell): { row: number; col: number } {
  for (let r = 0; r < grid.length; r++) {
    const c = grid[r].indexOf(cell);
    if (c >= 0) {
      return { row: r, col: c };
    }
  }
  return { row: -1, col: -1 };
}

function newCell(doc: Document, tag = 'td'): Cell {
  const cell = doc.createElement(tag) as Cell;
  cell.appendChild(doc.createElement('br'));
  return cell;
}

/** Creates a table with `rows` × `cols` empty cells. */
export function createTable(doc: Document, rows: number, cols: number, width: string): HTMLTableElement {
  const table = doc.createElement('table');
  if (width) {
    table.style.width = width;
  }
  const tbody = doc.createElement('tbody');
  for (let r = 0; r < rows; r++) {
    const tr = doc.createElement('tr');
    for (let c = 0; c < cols; c++) {
      const td = newCell(doc);
      if (width === '100%') {
        td.style.width = `${(100 / cols).toFixed(4).replace(/\.?0+$/, '')}%`;
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  return table;
}

function width(grid: Cell[][]): number {
  return Math.max(0, ...grid.map((r) => r.length));
}

/** Inserts a row above or below the row of `cell`. Returns the first cell of the new row. */
export function insertRow(table: HTMLTableElement, cell: Cell, below: boolean): Cell | null {
  const grid = tableGrid(table);
  const { row } = cellPosition(grid, cell);
  const doc = table.ownerDocument;
  const rows = Array.from(table.rows);
  const target = below ? row + (cell.rowSpan || 1) - 1 : row;
  const refRow = rows[target];
  const tr = doc.createElement('tr');
  const isHeadRow = refRow.parentElement?.tagName === 'THEAD';
  const cols = width(grid);
  const seen = new Set<Cell>();
  for (let c = 0; c < cols; c++) {
    const slot = grid[target][c];
    if (!slot) {
      tr.appendChild(newCell(doc));
      continue;
    }
    const pos = cellPosition(grid, slot);
    const spansAcross = below ? pos.row + (slot.rowSpan || 1) - 1 > target : pos.row < target;
    if (spansAcross) {
      if (!seen.has(slot)) {
        slot.rowSpan = (slot.rowSpan || 1) + 1;
        seen.add(slot);
      }
      // Skip the other columns this cell covers.
      c = pos.col + (slot.colSpan || 1) - 1;
    } else {
      tr.appendChild(newCell(doc, isHeadRow ? 'th' : 'td'));
    }
  }
  if (below) {
    refRow.after(tr);
  } else {
    refRow.before(tr);
  }
  return tr.cells[0] ?? null;
}

/** Deletes the row(s) of `cell`. Removes the table if no row is left. */
export function deleteRow(table: HTMLTableElement, cell: Cell): void {
  const grid = tableGrid(table);
  const { row } = cellPosition(grid, cell);
  const rows = Array.from(table.rows);
  const tr = rows[row];
  const cols = width(grid);
  for (let c = 0; c < cols; c++) {
    const slot = grid[row][c];
    if (!slot) {
      continue;
    }
    const pos = cellPosition(grid, slot);
    const span = slot.rowSpan || 1;
    if (span > 1 && pos.col === c) {
      if (pos.row < row) {
        slot.rowSpan = span - 1;
      } else {
        // The cell starts in this row and continues below: move it down one row.
        const nextRow = rows[row + 1];
        slot.rowSpan = span - 1;
        const nextGrid = grid[row + 1];
        let before: Cell | null = null;
        for (let k = c + 1; k < nextGrid.length; k++) {
          const s = nextGrid[k];
          if (s && s.parentElement === nextRow && s !== slot) {
            before = s;
            break;
          }
        }
        nextRow.insertBefore(slot, before);
      }
    }
  }
  const section = tr.parentElement!;
  tr.remove();
  if (!section.children.length) {
    section.remove();
  }
  if (!table.rows.length) {
    table.remove();
  }
}

/** Inserts a column left or right of the column of `cell`. */
export function insertColumn(table: HTMLTableElement, cell: Cell, right: boolean): void {
  const grid = tableGrid(table);
  const { col } = cellPosition(grid, cell);
  const target = right ? col + (cell.colSpan || 1) - 1 : col;
  const doc = table.ownerDocument;
  const rows = Array.from(table.rows);
  const seen = new Set<Cell>();
  grid.forEach((slots, r) => {
    const slot = slots[target];
    if (!slot) {
      rows[r].appendChild(newCell(doc));
      return;
    }
    const pos = cellPosition(grid, slot);
    const spansAcross = right ? pos.col + (slot.colSpan || 1) - 1 > target : pos.col < target;
    if (spansAcross) {
      if (!seen.has(slot)) {
        slot.colSpan = (slot.colSpan || 1) + 1;
        seen.add(slot);
      }
      return;
    }
    if (pos.row !== r) {
      return; // covered by a rowspan from above; that cell got/gets its own new neighbour
    }
    const td = newCell(doc, slot.tagName.toLowerCase());
    const span = slot.rowSpan || 1;
    if (span > 1) {
      td.rowSpan = span;
    }
    if (right) {
      slot.after(td);
    } else {
      slot.before(td);
    }
  });
  fixWidths(table);
}

/** Deletes the column of `cell`. Removes the table if no column is left. */
export function deleteColumn(table: HTMLTableElement, cell: Cell): void {
  const grid = tableGrid(table);
  const { col } = cellPosition(grid, cell);
  const seen = new Set<Cell>();
  for (const slots of grid) {
    const slot = slots[col];
    if (!slot || seen.has(slot)) {
      continue;
    }
    seen.add(slot);
    if ((slot.colSpan || 1) > 1) {
      slot.colSpan = slot.colSpan - 1;
    } else {
      slot.remove();
    }
  }
  for (const tr of Array.from(table.rows)) {
    if (!tr.cells.length) {
      tr.remove();
    }
  }
  if (!table.rows.length) {
    table.remove();
  } else {
    fixWidths(table);
  }
}

/** Percentage widths set at creation are recomputed after adding or removing columns. */
function fixWidths(table: HTMLTableElement): void {
  const cells = Array.from(table.querySelectorAll('td,th')) as Cell[];
  if (!cells.some((c) => /%$/.test(c.style.width))) {
    return;
  }
  const cols = width(tableGrid(table));
  for (const c of cells) {
    c.style.width = `${((100 / cols) * (c.colSpan || 1)).toFixed(4).replace(/\.?0+$/, '')}%`;
  }
}

/** Toggles a header row (<thead> with <th> cells). */
export function toggleHeader(table: HTMLTableElement): void {
  const doc = table.ownerDocument;
  if (table.tHead) {
    table.tHead.remove();
    return;
  }
  const cols = width(tableGrid(table));
  const thead = doc.createElement('thead');
  const tr = doc.createElement('tr');
  for (let c = 0; c < cols; c++) {
    tr.appendChild(newCell(doc, 'th'));
  }
  thead.appendChild(tr);
  table.insertBefore(thead, table.firstChild);
  fixWidths(table);
}

/** Merges `cell` with the cell to its right (direction `right`) or below it (`down`). */
export function mergeCells(table: HTMLTableElement, cell: Cell, direction: 'right' | 'down'): boolean {
  const grid = tableGrid(table);
  const { row, col } = cellPosition(grid, cell);
  const rs = cell.rowSpan || 1;
  const cs = cell.colSpan || 1;
  const other = direction === 'right' ? grid[row]?.[col + cs] : grid[row + rs]?.[col];
  if (!other) {
    return false;
  }
  const pos = cellPosition(grid, other);
  if (direction === 'right' && (pos.row !== row || (other.rowSpan || 1) !== rs)) {
    return false;
  }
  if (direction === 'down' && (pos.col !== col || (other.colSpan || 1) !== cs)) {
    return false;
  }
  appendContent(cell, other);
  if (direction === 'right') {
    cell.colSpan = cs + (other.colSpan || 1);
  } else {
    cell.rowSpan = rs + (other.rowSpan || 1);
  }
  other.remove();
  fixWidths(table);
  return true;
}

function appendContent(target: Cell, source: Cell): void {
  const hasText = (c: Cell): boolean => !!c.textContent?.trim() || !!c.querySelector('img,table,hr');
  if (!hasText(source)) {
    return;
  }
  if (!hasText(target)) {
    target.replaceChildren();
  } else {
    target.appendChild(target.ownerDocument.createElement('br'));
  }
  while (source.firstChild) {
    target.appendChild(source.firstChild);
  }
}

/** Splits a merged cell back into single cells. */
export function splitCell(table: HTMLTableElement, cell: Cell): boolean {
  const rs = cell.rowSpan || 1;
  const cs = cell.colSpan || 1;
  if (rs === 1 && cs === 1) {
    return false;
  }
  const grid = tableGrid(table);
  const { row, col } = cellPosition(grid, cell);
  const rows = Array.from(table.rows);
  const doc = table.ownerDocument;
  cell.rowSpan = 1;
  cell.colSpan = 1;
  for (let r = row; r < row + rs; r++) {
    for (let c = col; c < col + cs; c++) {
      if (r === row && c === col) {
        continue;
      }
      const td = newCell(doc, cell.tagName.toLowerCase());
      // Insert before the first cell of the row that starts right of c.
      let before: Cell | null = null;
      for (let k = c + 1; k < grid[r].length; k++) {
        const s = grid[r][k];
        if (s && s !== cell && s.parentElement === rows[r] && cellPosition(grid, s).col === k) {
          before = s;
          break;
        }
      }
      if (r === row) {
        // same row: directly after the previous slot
        let prev: Element = cell;
        for (let k = col + 1; k < c; k++) {
          prev = prev.nextElementSibling ?? prev;
        }
        prev.after(td);
      } else {
        rows[r].insertBefore(td, before);
      }
    }
  }
  fixWidths(table);
  return true;
}

/** Sets vertical-align on a cell. */
export function cellVerticalAlign(cell: Cell, value: string): void {
  cell.style.verticalAlign = value === 'middle' ? '' : value;
  if (!cell.getAttribute('style')) {
    cell.removeAttribute('style');
  }
}

/** Sets text-align on a cell. */
export function cellHorizontalAlign(cell: Cell, value: string): void {
  cell.style.textAlign = value === 'left' ? '' : value;
  if (!cell.getAttribute('style')) {
    cell.removeAttribute('style');
  }
}

/** Moves the caret to the next (or previous) cell; adds a row at the end of the table. */
export function moveToCell(table: HTMLTableElement, cell: Cell, back: boolean): void {
  const cells = Array.from(table.querySelectorAll('td,th')).filter((c) => c.closest('table') === table) as Cell[];
  const i = cells.indexOf(cell);
  let target = cells[back ? i - 1 : i + 1];
  if (!target && !back) {
    target = insertRow(table, cell, true)!;
  }
  if (target) {
    fillEmpty(target);
    caretInto(target, false);
    const sel = table.ownerDocument.getSelection();
    if (sel && target.textContent) {
      const r = table.ownerDocument.createRange();
      r.selectNodeContents(target);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }
}
