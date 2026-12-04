/**
 * Tables: insert grid and table bar commands.
 */
import { lineOf } from '../blocks';
import { closest, h, hasContent, isElement } from '../dom';
import { arrowNavigation } from '../popup';
import { caretInto } from '../selection';
import {
  cellHorizontalAlign,
  cellVerticalAlign,
  createTable,
  deleteColumn,
  deleteRow,
  insertColumn,
  insertRow,
  mergeCells,
  splitCell,
  toggleHeader,
} from '../table';
import { Yahe } from '../yahe';
import { ALIGNMENTS } from './basic';
import { act, type Def } from './shared';

// ------------------------------------------------------------------ tables

export function currentCell(editor: Yahe): HTMLTableCellElement | null {
  return closest(
    editor.range().startContainer,
    editor.el,
    (el) => el.tagName === 'TD' || el.tagName === 'TH',
  ) as HTMLTableCellElement | null;
}

function currentTable(editor: Yahe): HTMLTableElement | null {
  return currentCell(editor)?.closest('table') ?? null;
}

/** Inserts a rows × cols table after the current block. */
export function insertTable(
  editor: Yahe,
  rows: number,
  cols: number,
  range: Range = editor.range(true),
): HTMLTableElement {
  const doc = editor.el.ownerDocument;
  const table = createTable(doc, rows, cols, editor.opts.tableDefaultWidth);
  let top: Node | null =
    lineOf(range.startContainer, editor.el) ?? (range.startContainer === editor.el ? null : range.startContainer);
  while (top && top.parentNode !== editor.el) {
    top = top.parentNode;
  }
  if (top && isElement(top) && !hasContent(top) && !top.querySelector('img,hr,table')) {
    top.replaceWith(table);
  } else if (top) {
    top.parentNode!.insertBefore(table, top.nextSibling);
  } else {
    range.insertNode(table);
  }
  if (!table.nextElementSibling && editor.opts.enter !== 'br') {
    const p = doc.createElement(editor.opts.enter);
    p.appendChild(doc.createElement('br'));
    table.after(p);
  }
  caretInto(table.rows[0].cells[0]);
  editor.events.trigger('table.inserted', table);
  return table;
}

function tableGridPopup(editor: Yahe, close: () => void): HTMLElement {
  const max = Math.max(1, editor.opts.tableInsertMaxSize);
  const range = editor.range().cloneRange();
  const label = h('div', { class: 'yahe-grid-label', 'aria-live': 'polite' }, '1 × 1');
  const grid = h('div', { class: 'yahe-grid', role: 'grid', 'aria-label': editor.t('Insert Table') });
  grid.style.setProperty('--yahe-grid-cols', String(max));
  const highlight = (r: number, c: number): void => {
    for (const cell of Array.from(grid.children) as HTMLElement[]) {
      const on = Number(cell.dataset.row) <= r && Number(cell.dataset.col) <= c;
      cell.classList.toggle('yahe-grid-cell--on', on);
    }
    label.textContent = `${c} × ${r}`;
  };
  for (let r = 1; r <= max; r++) {
    for (let c = 1; c <= max; c++) {
      const cell = h('button', {
        type: 'button',
        class: 'yahe-grid-cell',
        'data-row': r,
        'data-col': c,
        'aria-label': `${c} × ${r}`,
        tabindex: r === 1 && c === 1 ? '0' : '-1',
      });
      cell.addEventListener('mouseenter', () => highlight(r, c));
      cell.addEventListener('focus', () => highlight(r, c));
      cell.addEventListener('mousedown', (e) => e.preventDefault());
      cell.addEventListener('click', () => {
        close();
        act(editor, () => insertTable(editor, r, c, range.startContainer.isConnected ? range : editor.range(true)));
      });
      grid.appendChild(cell);
    }
  }
  arrowNavigation(grid, '.yahe-grid-cell', true, max);
  highlight(1, 1);
  return h('div', { class: 'yahe-table-popup' }, grid, label);
}

Yahe.registerCommand('insertTable', {
  title: 'Insert Table',
  type: 'dropdown',
  plugin: 'table',
  popup(close) {
    return tableGridPopup(this, close);
  },
});

/** A table command acting on the cell at the caret. */
function tableCommand(
  name: string,
  def: Omit<Def, 'plugin'> & { run?: (cell: HTMLTableCellElement, table: HTMLTableElement, value?: string) => void },
): void {
  const { run, ...rest } = def;
  Yahe.registerCommand(name, {
    plugin: 'table',
    disabled() {
      return !currentCell(this);
    },
    exec: run
      ? function (this: Yahe, value?: string) {
          const cell = currentCell(this);
          if (cell) {
            const table = cell.closest('table')!;
            const rowIndex = (cell.parentElement as HTMLTableRowElement).rowIndex;
            const cellIndex = cell.cellIndex;
            run(cell, table, value);
            if (cell.isConnected) {
              caretInto(cell);
            } else if (table.isConnected && table.rows.length) {
              // The cell was deleted: continue in the nearest remaining one.
              const row = table.rows[Math.min(rowIndex, table.rows.length - 1)];
              const next = row.cells[Math.min(cellIndex, row.cells.length - 1)];
              if (next) {
                caretInto(next);
              }
            }
          }
        }
      : undefined,
    ...rest,
  });
}

tableCommand('tableHeader', {
  title: 'Table Header',
  run: (_cell, table) => toggleHeader(table),
  active() {
    return !!currentTable(this)?.tHead;
  },
});

tableCommand('tableRemove', {
  title: 'Remove Table',
  run: (_cell, table) => {
    const next = table.nextElementSibling ?? table.previousElementSibling;
    table.remove();
    if (next) {
      caretInto(next);
    }
  },
});

tableCommand('tableRows', {
  title: 'Row',
  type: 'dropdown',
  options: { above: 'Insert row above', below: 'Insert row below', delete: 'Delete row' },
  run: (cell, table, value) => {
    if (value === 'delete') {
      deleteRow(table, cell);
    } else {
      insertRow(table, cell, value === 'below');
    }
  },
});

tableCommand('tableColumns', {
  title: 'Column',
  type: 'dropdown',
  options: { before: 'Insert column before', after: 'Insert column after', delete: 'Delete column' },
  run: (cell, table, value) => {
    if (value === 'delete') {
      deleteColumn(table, cell);
    } else {
      insertColumn(table, cell, value === 'after');
    }
  },
});

tableCommand('tableCells', {
  title: 'Cell',
  type: 'dropdown',
  options: { mergeRight: 'Merge right', mergeDown: 'Merge down', split: 'Split cell' },
  run: (cell, table, value) => {
    if (value === 'split') {
      splitCell(table, cell);
    } else {
      mergeCells(table, cell, value === 'mergeDown' ? 'down' : 'right');
    }
  },
});

tableCommand('tableCellVerticalAlign', {
  title: 'Vertical Align',
  type: 'dropdown',
  options: { top: 'Align Top', middle: 'Align Middle', bottom: 'Align Bottom' },
  value() {
    return currentCell(this)?.style.verticalAlign || 'middle';
  },
  run: (cell, _table, value) => cellVerticalAlign(cell, value ?? 'middle'),
});

tableCommand('tableCellHorizontalAlign', {
  title: 'Horizontal Align',
  type: 'dropdown',
  options: ALIGNMENTS,
  value() {
    return currentCell(this)?.style.textAlign || 'left';
  },
  run: (cell, _table, value) => cellHorizontalAlign(cell, value ?? 'left'),
});

function classDropdown(
  name: string,
  title: string,
  key: 'tableStyles' | 'tableCellStyles',
  multipleKey: 'tableMultipleStyles' | null,
  target: (editor: Yahe) => HTMLElement | null,
): void {
  tableCommand(name, {
    title,
    type: 'dropdown',
    options() {
      return this.opts[key];
    },
    disabled() {
      return !currentCell(this) || !Object.keys(this.opts[key]).length;
    },
    value() {
      const el = target(this);
      return Object.keys(this.opts[key]).find((cls) => cls.split(/\s+/).every((c) => el?.classList.contains(c))) ?? '';
    },
    exec(value) {
      const el = target(this);
      if (!el || !value) return;
      const classes = value.split(/\s+/);
      const on = classes.every((c) => el.classList.contains(c));
      if (on) {
        el.classList.remove(...classes);
      } else {
        if (multipleKey && !this.opts[multipleKey]) {
          for (const other of Object.keys(this.opts[key])) {
            el.classList.remove(...other.split(/\s+/));
          }
        }
        el.classList.add(...classes);
      }
      if (!el.getAttribute('class')) el.removeAttribute('class');
    },
  });
}

classDropdown('tableStyle', 'Table Style', 'tableStyles', 'tableMultipleStyles', (editor) => currentTable(editor));
classDropdown('tableCellStyle', 'Cell Style', 'tableCellStyles', null, (editor) => currentCell(editor));
