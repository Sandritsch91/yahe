/**
 * Resizing table columns (plugin `tableResize`): near the border between two columns a handle appears; dragging
 * it moves width from one column to the other, so the table keeps its width. The widths go into the `width` of
 * the cells that span only one of the two columns, in % of the table (or in px when the table's width is in px).
 */
import { h } from '../dom';
import { tableGrid } from '../table';
import { Yahe } from '../yahe';

type Cell = HTMLTableCellElement;

/** How close (px) the pointer has to be to a border. */
const GRIP = 5;
/** The narrowest a column can be dragged to (px). */
const MIN = 24;

/** The cells that make up a column on their own (merged cells are left alone). */
function columnCells(grid: Cell[][], col: number): Cell[] {
  const cells = new Set<Cell>();
  for (const row of grid) {
    const cell = row[col];
    if (cell && cell.colSpan <= 1) cells.add(cell);
  }
  return [...cells];
}

/** A border between two columns: `before` and `after` in source order. */
interface Border {
  table: HTMLTableElement;
  before: Cell[];
  after: Cell[];
}

/** The column border under the pointer, or null. */
function borderAt(editor: Yahe, e: PointerEvent): Border | null {
  const cell = (e.target as Element).closest?.('td, th') as Cell | null;
  const table = cell?.closest('table');
  if (!cell || !table || !editor.el.contains(table)) return null;
  const grid = tableGrid(table);
  const width = Math.max(...grid.map((row) => row.length));
  let start = -1;
  for (const row of grid) {
    start = row.indexOf(cell);
    if (start >= 0) break;
  }
  if (start < 0) return null;
  const end = start + Math.max(1, cell.colSpan) - 1;
  const r = cell.getBoundingClientRect();
  const rtl = getComputedStyle(table).direction === 'rtl';
  const nearLeft = Math.abs(e.clientX - r.left) <= GRIP;
  const nearRight = Math.abs(e.clientX - r.right) <= GRIP;
  // The border after the cell (right in LTR, left in RTL), else the one before it.
  let col = -1;
  if ((rtl ? nearLeft : nearRight) && end + 1 < width) col = end;
  else if ((rtl ? nearRight : nearLeft) && start > 0) col = start - 1;
  if (col < 0) return null;
  const before = columnCells(grid, col);
  const after = columnCells(grid, col + 1);
  return before.length && after.length ? { table, before, after } : null;
}

Yahe.registerPlugin(
  'tableResize',
  (editor) => {
    if (!editor.opts.tableResize || !editor.pluginEnabled('table')) {
      return;
    }
    const handle = h('div', { class: 'yahe-col-resize', 'aria-hidden': 'true', hidden: true });
    editor.box.appendChild(handle);
    let border: Border | null = null;
    let dragging = false;

    /** Puts the handle on the border after `border.before`. */
    const place = (): void => {
      if (!border?.table.isConnected) {
        handle.hidden = true;
        return;
      }
      const box = editor.box.getBoundingClientRect();
      const cell = border.before[0].getBoundingClientRect();
      const table = border.table.getBoundingClientRect();
      const rtl = getComputedStyle(border.table).direction === 'rtl';
      handle.hidden = false;
      handle.style.left = `${(rtl ? cell.left : cell.right) - box.left}px`;
      handle.style.top = `${table.top - box.top}px`;
      handle.style.height = `${table.height}px`;
    };

    editor.box.addEventListener('pointermove', (e) => {
      if (dragging || e.target === handle) return;
      border =
        editor.edit.isDisabled() || editor.codeView.isActive() || e.pointerType === 'touch'
          ? null
          : borderAt(editor, e);
      place();
    });
    editor.box.addEventListener('pointerleave', () => {
      if (dragging) return;
      border = null;
      place();
    });

    handle.addEventListener('pointerdown', (e) => {
      const current = border;
      if (!current) return;
      e.preventDefault();
      try {
        handle.setPointerCapture?.(e.pointerId);
      } catch {
        // No such active pointer (a synthetic event, or the pointer is already up): drag without capture.
      }
      dragging = true;
      const startX = e.clientX;
      const a = current.before[0].getBoundingClientRect().width;
      const b = current.after[0].getBoundingClientRect().width;
      const tableWidth = current.table.getBoundingClientRect().width || 1;
      const px = current.table.style.width.trim().endsWith('px');
      const dir = getComputedStyle(current.table).direction === 'rtl' ? -1 : 1;
      const size = (w: number): string =>
        px ? `${Math.round(w)}px` : `${((w / tableWidth) * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
      editor.undo.saveStep();
      const move = (ev: PointerEvent): void => {
        const wa = Math.max(MIN, Math.min(a + b - MIN, a + (ev.clientX - startX) * dir));
        for (const cell of current.before) cell.style.width = size(wa);
        for (const cell of current.after) cell.style.width = size(a + b - wa);
        place();
      };
      const up = (): void => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        dragging = false;
        editor.contentChanged();
        place();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    });
    return {
      destroy() {
        handle.remove();
      },
    };
  },
  true,
);
