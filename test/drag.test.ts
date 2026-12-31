import { caretIn, make, tick } from './helpers';

// jsdom has no layout: element boxes are set by hand. The browser tests (e2e/table-resize, e2e/media-move) drag
// with a real mouse.
function place(el: Element, left: number, top: number, width: number, height: number): void {
  el.getBoundingClientRect = () =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;
}

function pointer(target: EventTarget, type: string, clientX: number, clientY = 10, init: PointerEventInit = {}): void {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX, clientY, ...init }));
}

describe('table column resizing', () => {
  const TABLE =
    '<table style="width: 300px"><tbody><tr><td>a</td><td>b</td><td>c</td></tr>' +
    '<tr><td colspan="2">ab</td><td>c2</td></tr></tbody></table>';

  function setupTable(options = {}) {
    const ed = make(TABLE, options);
    const table = ed.el.querySelector('table')!;
    place(ed.box, 0, 0, 400, 300);
    place(table, 0, 0, 300, 40);
    const cells = Array.from(ed.el.querySelectorAll('td'));
    cells.forEach((cell, i) => {
      if (i < 3) place(cell, i * 100, 0, 100, 20);
    });
    place(cells[3], 0, 20, 200, 20);
    place(cells[4], 200, 20, 100, 20);
    return { ed, cells, handle: () => ed.box.querySelector<HTMLElement>('.yahe-col-resize')! };
  }

  it('shows a handle near a column border and moves width from one column to the other', () => {
    const { ed, cells, handle } = setupTable();
    pointer(cells[0], 'pointermove', 50);
    expect(handle().hidden).toBe(true);
    pointer(cells[0], 'pointermove', 98);
    expect(handle().hidden).toBe(false);
    expect(handle().style.left).toBe('100px');
    expect(handle().style.height).toBe('40px');

    pointer(handle(), 'pointerdown', 100);
    pointer(handle(), 'pointermove', 160);
    pointer(handle(), 'pointerup', 160);
    // The table's width is in px, so the widths are too; the merged cell keeps its width.
    expect(cells[0].style.width).toBe('160px');
    expect(cells[1].style.width).toBe('40px');
    expect(cells[3].style.width).toBe('');
    ed.undo.run();
    expect(ed.html.get()).toBe(TABLE);
  });

  it('resizes a column when the browser refuses to capture the pointer', () => {
    const { cells, handle } = setupTable();
    pointer(cells[0], 'pointermove', 98);
    handle().setPointerCapture = () => {
      throw new DOMException('No active pointer with the given id is found.', 'NotFoundError');
    };
    pointer(handle(), 'pointerdown', 100);
    pointer(handle(), 'pointermove', 160);
    pointer(handle(), 'pointerup', 160);
    expect(cells[0].style.width).toBe('160px');
  });

  it('uses percentages for tables without a px width, and keeps a minimum width', () => {
    const { ed, cells, handle } = setupTable();
    ed.el.querySelector('table')!.style.width = '100%';
    // The border before the second column, found from its left edge.
    pointer(cells[1], 'pointermove', 102);
    pointer(handle(), 'pointerdown', 100);
    pointer(handle(), 'pointermove', 400);
    pointer(handle(), 'pointerup', 400);
    expect(cells[0].style.width).toBe('58.67%');
    expect(cells[1].style.width).toBe('8%');
  });

  it('offers no border at the table edge, in read-only mode, with the option off or over merged cells', () => {
    const { ed, cells, handle } = setupTable();
    pointer(cells[2], 'pointermove', 299);
    expect(handle().hidden).toBe(true);
    pointer(cells[0], 'pointermove', 1);
    expect(handle().hidden).toBe(true);
    pointer(cells[0], 'pointermove', 98);
    expect(handle().hidden).toBe(false);
    ed.box.dispatchEvent(new PointerEvent('pointerleave'));
    expect(handle().hidden).toBe(true);
    ed.edit.off();
    pointer(cells[0], 'pointermove', 98);
    expect(handle().hidden).toBe(true);
    expect(setupTable({ tableResize: false }).ed.box.querySelector('.yahe-col-resize')).toBeNull();
  });
});

describe('moving images and videos', () => {
  const doc = document as unknown as { caretPositionFromPoint?: unknown };
  let caretAt: { offsetNode: Node; offset: number } | null = null;

  beforeEach(() => {
    doc.caretPositionFromPoint = () => caretAt;
    Range.prototype.getClientRects = () => [{ left: 5, top: 5, height: 16 }] as unknown as DOMRectList;
  });
  afterEach(() => {
    delete doc.caretPositionFromPoint;
    delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
  });

  async function drag(ed: ReturnType<typeof make>, from: Element, x: number, y: number): Promise<void> {
    pointer(from, 'pointerdown', 1, 1, { button: 0 });
    pointer(document, 'pointermove', 2, 2); // below the threshold: not a drag yet
    expect(ed.box.classList.contains('yahe--moving')).toBe(false);
    pointer(document, 'pointermove', x, y);
    expect(ed.box.classList.contains('yahe--moving')).toBe(true);
    pointer(document, 'pointerup', x, y);
    await tick();
  }

  it('moves an image into text, removes the paragraph it left and keeps it selected', async () => {
    const moved = vi.fn();
    const ed = make('<p><img src="/x.png" alt=""></p><p>hello world</p>', { events: { 'image.moved': moved } });
    const img = ed.el.querySelector('img')!;
    caretAt = { offsetNode: ed.el.querySelectorAll('p')[1].firstChild!, offset: 5 };
    await drag(ed, img, 50, 50);
    expect(ed.html.get()).toBe('<p>hello<img src="/x.png" alt=""> world</p>');
    expect(ed.selectedImage).toBe(img);
    expect(moved).toHaveBeenCalledWith(img);
    ed.undo.run();
    expect(ed.html.get()).toBe('<p><img src="/x.png" alt=""></p><p>hello world</p>');
  });

  it('does not drop an image onto itself or outside the editor', async () => {
    const ed = make('<p>a<img src="/x.png" alt="">b</p>');
    const img = ed.el.querySelector('img')!;
    caretAt = { offsetNode: img, offset: 0 };
    await drag(ed, img, 50, 50);
    caretAt = { offsetNode: document.body, offset: 0 };
    await drag(ed, img, 50, 50);
    expect(ed.html.get()).toBe('<p>a<img src="/x.png" alt="">b</p>');
  });

  it('moves a captioned image with its figure between blocks', async () => {
    const ed = make('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p>one</p><p>two</p>');
    const [figure, one, two] = Array.from(ed.el.children);
    place(figure, 0, 0, 300, 100);
    place(one, 0, 100, 300, 20);
    place(two, 0, 120, 300, 20);
    await drag(ed, ed.el.querySelector('img')!, 10, 135);
    expect(ed.html.get()).toBe(
      '<p>one</p><p>two</p><figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>',
    );
    place(one, 0, 0, 300, 20);
    place(two, 0, 20, 300, 20);
    place(figure, 0, 40, 300, 100);
    await drag(ed, ed.el.querySelector('img')!, 10, 22);
    expect(ed.html.get()).toBe(
      '<p>one</p><figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p>two</p>',
    );
  });

  it('moves the selected video with its paragraph', async () => {
    const moved = vi.fn();
    const frame =
      '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" width="560" height="315" title="Video" ' +
      'frameborder="0" allow="clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen="" ' +
      'referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>';
    const ed = make(`<p>${frame}</p><p>one</p>`, { events: { 'video.moved': moved } });
    const iframe = ed.el.querySelector('iframe')!;
    const [video, one] = Array.from(ed.el.children);
    place(video, 0, 0, 560, 315);
    place(iframe, 0, 0, 560, 315);
    place(one, 0, 315, 300, 20);
    // Not selected yet: a press on the paragraph does not drag.
    pointer(video, 'pointerdown', 10, 10, { button: 0 });
    pointer(document, 'pointermove', 50, 330);
    expect(ed.box.classList.contains('yahe--moving')).toBe(false);
    pointer(document, 'pointerup', 50, 330);

    ed.el.focus();
    const r = document.createRange();
    r.selectNode(iframe);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
    pointer(video, 'pointerdown', 10, 10, { button: 0 });
    pointer(document, 'pointermove', 50, 330);
    pointer(document, 'pointerup', 50, 330);
    await tick();
    expect(ed.html.get()).toBe(`<p>one</p><p>${frame}</p>`);
    expect(moved).toHaveBeenCalledWith(iframe);
  });

  it('does nothing in read-only mode, for touch, or with both options off', async () => {
    const ed = make('<p><img src="/x.png" alt=""></p><p>x</p>');
    caretAt = { offsetNode: ed.el.querySelectorAll('p')[1].firstChild!, offset: 1 };
    pointer(ed.el.querySelector('img')!, 'pointerdown', 1, 1, { button: 0, pointerType: 'touch' });
    pointer(document, 'pointermove', 50, 50);
    expect(ed.box.classList.contains('yahe--moving')).toBe(false);
    pointer(document, 'pointerup', 50, 50);
    ed.edit.off();
    pointer(ed.el.querySelector('img')!, 'pointerdown', 1, 1, { button: 0 });
    pointer(document, 'pointermove', 50, 50);
    expect(ed.box.classList.contains('yahe--moving')).toBe(false);
    pointer(document, 'pointerup', 50, 50);
    expect(make('', { imageMove: false, videoMove: false }).box.querySelector('.yahe-drop-marker')).toBeNull();
    // The browser's own drag of an image is cancelled.
    const on = make('<p><img src="/x.png" alt=""></p>');
    const drag = new Event('dragstart', { bubbles: true, cancelable: true });
    on.el.querySelector('img')!.dispatchEvent(drag);
    expect(drag.defaultPrevented).toBe(true);
    caretIn(on.el.querySelector('p')!);
  });
});
