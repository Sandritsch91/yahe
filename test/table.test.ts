import {
  cellHorizontalAlign,
  cellPosition,
  cellVerticalAlign,
  createTable,
  deleteColumn,
  deleteRow,
  insertColumn,
  insertRow,
  mergeCells,
  splitCell,
  tableGrid,
  toggleHeader,
} from '../src/table';

/** Builds a table from rows of cell specs: 'a' or 'a:2x1' (colspan x rowspan). */
function build(rows: string[][]): HTMLTableElement {
  const table = document.createElement('table');
  const tbody = table.createTBody();
  for (const row of rows) {
    const tr = tbody.insertRow();
    for (const spec of row) {
      const [text, span] = spec.split(':');
      const td = tr.insertCell();
      td.textContent = text;
      if (span) {
        const [cs, rs] = span.split('x').map(Number);
        td.colSpan = cs;
        td.rowSpan = rs;
      }
    }
  }
  document.body.appendChild(table);
  return table;
}

/** The table as text: one string per row, cells joined by |, spanned slots shown as the cell's text. */
function shape(table: HTMLTableElement): string[] {
  return tableGrid(table).map((row) => row.map((c) => c.textContent || '_').join('|'));
}

const cell = (table: HTMLTableElement, text: string): HTMLTableCellElement =>
  Array.from(table.querySelectorAll('td,th')).find((c) => c.textContent === text) as HTMLTableCellElement;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('table grid', () => {
  it('resolves colspan and rowspan', () => {
    const t = build([
      ['a:2x1', 'b'],
      ['c:1x2', 'd', 'e'],
      ['f', 'g'],
    ]);
    expect(shape(t)).toEqual(['a|a|b', 'c|d|e', 'c|f|g']);
    const grid = tableGrid(t);
    expect(cellPosition(grid, cell(t, 'f'))).toEqual({ row: 2, col: 1 });
    expect(cellPosition(grid, document.createElement('td'))).toEqual({ row: -1, col: -1 });
  });

  it('creates tables with equal column widths', () => {
    const t = createTable(document, 2, 4, '100%');
    expect(t.rows).toHaveLength(2);
    expect(t.rows[0].cells[0].style.width).toBe('25%');
    expect(createTable(document, 1, 3, '').rows[0].cells[0].hasAttribute('style')).toBe(false);
  });
});

describe('rows', () => {
  it('inserts rows above and below', () => {
    const t = build([['a', 'b']]);
    insertRow(t, cell(t, 'a'), true);
    insertRow(t, cell(t, 'a'), false);
    expect(shape(t)).toEqual(['_|_', 'a|b', '_|_']);
  });

  it('extends a rowspan crossing the new row', () => {
    const t = build([['a:1x2', 'b'], ['c']]);
    insertRow(t, cell(t, 'b'), true);
    expect(cell(t, 'a').rowSpan).toBe(3);
    expect(shape(t)).toEqual(['a|b', 'a|_', 'a|c']);
  });

  it('adds one cell for a colspan cell', () => {
    const t = build([['a:2x1'], ['b', 'c']]);
    insertRow(t, cell(t, 'a'), true);
    expect(shape(t)).toEqual(['a|a', '_|_', 'b|c']);
  });

  it('keeps the head section type', () => {
    const t = build([['a']]);
    toggleHeader(t);
    insertRow(t, t.tHead!.rows[0].cells[0], true);
    expect(t.tHead!.rows).toHaveLength(2);
    expect(t.tHead!.rows[1].cells[0].tagName).toBe('TH');
  });

  it('deletes rows, shrinking or moving merged cells', () => {
    const t = build([['a:1x2', 'b'], ['c'], ['d', 'e']]);
    deleteRow(t, cell(t, 'c'));
    expect(cell(t, 'a').rowSpan).toBe(1);
    expect(shape(t)).toEqual(['a|b', 'd|e']);
    const t2 = build([['a:1x2', 'b'], ['c'], ['d', 'e']]);
    deleteRow(t2, cell(t2, 'b'));
    expect(shape(t2)).toEqual(['a|c', 'd|e']);
  });

  it('removes the table with its last row', () => {
    const t = build([['a']]);
    deleteRow(t, cell(t, 'a'));
    expect(t.isConnected).toBe(false);
  });
});

describe('columns', () => {
  it('inserts columns left and right', () => {
    const t = build([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    insertColumn(t, cell(t, 'a'), true);
    insertColumn(t, cell(t, 'a'), false);
    expect(shape(t)).toEqual(['_|a|_|b', '_|c|_|d']);
  });

  it('extends a colspan crossing the new column and copies rowspans', () => {
    const t = build([['a:2x1'], ['b', 'c']]);
    insertColumn(t, cell(t, 'b'), true);
    expect(cell(t, 'a').colSpan).toBe(3);
    const t2 = build([['a:1x2', 'b'], ['c']]);
    insertColumn(t2, cell(t2, 'a'), true);
    expect(shape(t2)).toEqual(['a|_|b', 'a|_|c']);
  });

  it('deletes columns, shrinking colspans; removes an empty table', () => {
    const t = build([['a:2x1'], ['b', 'c']]);
    deleteColumn(t, cell(t, 'c'));
    expect(cell(t, 'a').colSpan).toBe(1);
    expect(shape(t)).toEqual(['a', 'b']);
    deleteColumn(t, cell(t, 'a'));
    expect(t.isConnected).toBe(false);
  });

  it('recomputes percentage widths', () => {
    const t = createTable(document, 1, 2, '100%');
    document.body.appendChild(t);
    insertColumn(t, t.rows[0].cells[0], true);
    expect(t.rows[0].cells[0].style.width).toBe('33.3333%');
    deleteColumn(t, t.rows[0].cells[0]);
    expect(t.rows[0].cells[0].style.width).toBe('50%');
  });
});

describe('cells', () => {
  it('merges right and down, keeping both contents', () => {
    const t = build([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(mergeCells(t, cell(t, 'a'), 'right')).toBe(true);
    expect(t.rows[0].cells[0].innerHTML).toBe('a<br>b');
    expect(t.rows[0].cells[0].colSpan).toBe(2);
    const t2 = build([
      ['a', ''],
      ['c', 'd'],
    ]);
    mergeCells(t2, cell(t2, 'a'), 'right');
    expect(t2.rows[0].cells[0].innerHTML).toBe('a');
    const t3 = build([
      ['', 'b'],
      ['c', 'd'],
    ]);
    mergeCells(t3, t3.rows[0].cells[0], 'down');
    expect(t3.rows[0].cells[0].textContent).toBe('c');
    expect(t3.rows[0].cells[0].rowSpan).toBe(2);
  });

  it('refuses merges that would break the grid', () => {
    const t = build([['a', 'b:1x2'], ['c']]);
    expect(mergeCells(t, cell(t, 'a'), 'right')).toBe(false);
    expect(mergeCells(t, cell(t, 'b'), 'right')).toBe(false);
    const t2 = build([['a:2x1'], ['b', 'c']]);
    expect(mergeCells(t2, cell(t2, 'a'), 'down')).toBe(false);
  });

  it('splits merged cells', () => {
    const t = build([['a:2x2', 'b'], ['c'], ['d', 'e', 'f']]);
    expect(splitCell(t, cell(t, 'a'))).toBe(true);
    expect(shape(t)).toEqual(['a|_|b', '_|_|c', 'd|e|f']);
    expect(splitCell(t, cell(t, 'b'))).toBe(false);
  });

  it('aligns cells', () => {
    const t = build([['a']]);
    const td = cell(t, 'a');
    cellVerticalAlign(td, 'bottom');
    cellHorizontalAlign(td, 'right');
    expect(td.getAttribute('style')).toBe('vertical-align: bottom; text-align: right;');
    cellVerticalAlign(td, 'middle');
    cellHorizontalAlign(td, 'left');
    expect(td.hasAttribute('style')).toBe(false);
  });

  it('toggles the header row', () => {
    const t = build([['a', 'b']]);
    toggleHeader(t);
    expect(t.tHead!.rows[0].cells).toHaveLength(2);
    toggleHeader(t);
    expect(t.tHead).toBeNull();
  });
});
