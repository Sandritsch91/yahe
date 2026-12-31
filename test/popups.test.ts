import { Yahe, insertLink, normalizeUrl } from '../src/index';
import { beforeInput, button, caret, caretIn, key, make, menu, paste, select, tick, type } from './helpers';

const submit = (form: Element): void => {
  (form as HTMLFormElement).requestSubmit();
};

describe('links', () => {
  it('normalizes URLs', () => {
    const ed = make('');
    expect(normalizeUrl(ed, 'example.com')).toBe('https://example.com');
    expect(normalizeUrl(ed, 'www.example.com/x')).toBe('https://www.example.com/x');
    expect(normalizeUrl(ed, 'a@b.ch')).toBe('mailto:a@b.ch');
    expect(normalizeUrl(ed, '/local')).toBe('/local');
    expect(normalizeUrl(ed, '#anchor')).toBe('#anchor');
    expect(normalizeUrl(ed, 'http://x.org')).toBe('http://x.org');
    expect(normalizeUrl(ed, 'javascript:alert(1)')).toBeNull();
    expect(normalizeUrl(ed, '   ')).toBeNull();
    expect(normalizeUrl(make('', { linkAutoPrefix: 'http://' }), 'x.org')).toBe('http://x.org');
  });

  it('inserts a link around the selection from the popup', () => {
    const inserted = vi.fn();
    const ed = make('<p>go here now</p>', { events: { 'link.inserted': inserted } });
    select(ed, 'here');
    button(ed, 'insertLink').click();
    const form = menu(ed).querySelector('form')!;
    const [url, text] = Array.from(form.querySelectorAll<HTMLInputElement>('input[type=text]'));
    expect(text.value).toBe('here');
    url.value = 'example.com';
    form.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked = true;
    submit(form);
    expect(ed.html.get()).toBe(
      '<p>go <a href="https://example.com" target="_blank" rel="noopener noreferrer">here</a> now</p>',
    );
    expect(inserted).toHaveBeenCalledWith(ed.el.querySelector('a'));
  });

  it('inserts a new link with its text at the caret', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    insertLink(ed, { href: 'x.org', text: 'X' });
    expect(ed.html.get()).toBe('<p>a<a href="https://x.org">X</a>b</p>');
    caret(ed, 'b');
    insertLink(ed, { href: 'mail@x.org' });
    expect(ed.html.get()).toBe('<p>a<a href="https://x.org">X</a>b<a href="mailto:mail@x.org">mail@x.org</a></p>');
  });

  it('shows an error for an invalid URL', () => {
    const ed = make('<p>a</p>');
    select(ed, 'a');
    button(ed, 'insertLink').click();
    const form = menu(ed).querySelector('form')!;
    form.querySelector<HTMLInputElement>('input')!.value = 'javascript:alert(1)';
    submit(form);
    expect(form.querySelector<HTMLElement>('.yahe-error')!.hidden).toBe(false);
    expect(ed.html.get()).toBe('<p>a</p>');
  });

  it('edits and removes an existing link; link.beforeInsert can cancel', () => {
    const ed = make('<p><a href="https://old.org">old</a></p>', {
      linkStyles: { 'btn btn-primary': 'Primary', 'btn-x': 'X' },
      linkMultipleStyles: false,
    });
    caret(ed, 'old', 1);
    button(ed, 'insertLink').click();
    const form = menu(ed).querySelector('form')!;
    expect(form.querySelector<HTMLInputElement>('input')!.value).toBe('https://old.org');
    form.querySelector<HTMLInputElement>('input')!.value = 'https://new.org';
    form.querySelectorAll<HTMLInputElement>('input[type=text]')[1].value = 'new';
    const radio = form.querySelector<HTMLInputElement>('input[type=radio]')!;
    radio.click();
    expect(radio.checked).toBe(true);
    submit(form);
    expect(ed.html.get()).toBe('<p><a href="https://new.org" class="btn btn-primary">new</a></p>');

    ed.events.on('link.beforeInsert', () => false);
    caret(ed, 'new', 1);
    insertLink(ed, { href: 'https://blocked.org' });
    expect(ed.html.get()).toContain('https://new.org');

    caret(ed, 'new', 1);
    button(ed, 'insertLink').click();
    const remove = Array.from(menu(ed).querySelectorAll('button')).find((b) => b.textContent === 'Remove')!;
    remove.click();
    expect(ed.html.get()).toBe('<p>new</p>');
  });

  it('fills the form from the link list', () => {
    const ed = make('<p>a</p>', { linkList: [{ text: 'Home', href: 'https://home.org', target: '_blank' }] });
    caret(ed, 'a');
    button(ed, 'insertLink').click();
    const m = menu(ed);
    const select = m.querySelector('select')!;
    select.value = '0';
    select.dispatchEvent(new Event('change'));
    expect(m.querySelector<HTMLInputElement>('input')!.value).toBe('https://home.org');
    submit(m.querySelector('form')!);
    expect(ed.html.get()).toBe('<p>a<a href="https://home.org" target="_blank" rel="noopener noreferrer">Home</a></p>');
  });

  it('applies the link options', () => {
    const ed = make('<p>a</p>', { linkAlwaysBlank: true, linkNoReferrer: false, linkAlwaysNoFollow: true });
    select(ed, 'a');
    insertLink(ed, { href: 'https://x.org' });
    expect(ed.html.get()).toBe('<p><a href="https://x.org" target="_blank" rel="noopener nofollow">a</a></p>');
  });

  it('shows a bar for the link at the caret with open, edit, style and unlink', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const ed = make('<p>x <a href="https://x.org">link</a></p>', { linkStyles: { strong: 'Strong' } });
    caret(ed, 'link', 2);
    ed.updateUi();
    const bar = ed.box.querySelector('.yahe-popup--context')!;
    expect(bar.getAttribute('data-kind')).toBe('link');
    (bar.querySelector('[data-cmd="linkOpen"]') as HTMLElement).click();
    expect(open).toHaveBeenCalledWith('https://x.org', '_blank', 'noopener');
    (bar.querySelector('[data-cmd="linkStyle"]') as HTMLElement).click();
    (menu(ed).querySelector('[data-value="strong"]') as HTMLElement).click();
    expect(ed.el.querySelector('a')!.className).toBe('strong');
    (bar.querySelector('[data-cmd="linkStyle"]') as HTMLElement).click();
    (menu(ed).querySelector('[data-value="strong"]') as HTMLElement).click();
    expect(ed.el.querySelector('a')!.hasAttribute('class')).toBe(false);
    (bar.querySelector('[data-cmd="linkEdit"]') as HTMLElement).click();
    expect(menu(ed).querySelector('form')).not.toBeNull();
    (bar.querySelector('[data-cmd="linkRemove"]') as HTMLElement).click();
    expect(ed.html.get()).toBe('<p>x link</p>');
    ed.updateUi();
    expect(ed.box.querySelector('.yahe-popup--context')).toBeNull();
    open.mockRestore();
  });

  it('keeps the link bar closed after Escape until the caret leaves the link or it is clicked', () => {
    const ed = make('<p>x <a href="https://x.org">link</a> y</p>');
    const bar = (): Element | null => ed.box.querySelector('.yahe-popup--context');
    caret(ed, 'link', 2);
    ed.updateUi();
    expect(bar()).not.toBeNull();
    key(ed, 'Escape');
    expect(bar()).toBeNull();
    caret(ed, 'link', 3);
    ed.updateUi();
    expect(bar()).toBeNull();
    ed.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    ed.updateUi();
    expect(bar()).not.toBeNull();
    key(ed, 'Escape');
    caret(ed, ' y', 2);
    ed.updateUi();
    caret(ed, 'link', 1);
    ed.updateUi();
    expect(bar()).not.toBeNull();
  });

  it('starts a new line after the link, not inside it, with Shift+Enter at its end', () => {
    const ed = make('<p><a href="https://x.org">link</a></p>');
    caret(ed, 'link');
    key(ed, 'Enter', { shiftKey: true });
    type(ed, 'x');
    expect(ed.html.get()).toBe('<p><a href="https://x.org">link</a><br>x</p>');
    const br = make('<p>a <a href="https://x.org">link</a></p>', { enter: 'br' });
    caret(br, 'link', 0);
    key(br, 'Enter');
    expect(br.el.querySelector('a')!.innerHTML).toBe('link');
    caret(br, 'link', 2);
    key(br, 'Enter');
    expect(br.el.querySelector('a')!.innerHTML).toBe('li<br>nk');
  });

  it('does not follow links on click, opens them with Ctrl+click', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const ed = make('<p><a href="https://x.org">l</a></p>');
    const a = ed.el.querySelector('a')!;
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    a.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(open).not.toHaveBeenCalled();
    a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    expect(open).toHaveBeenCalled();
    open.mockRestore();
  });
});

describe('images', () => {
  it('inserts an image by URL with alt text', () => {
    const inserted = vi.fn();
    const ed = make('<p>ab</p>', { events: { 'image.inserted': inserted } });
    caret(ed, 'ab', 1);
    button(ed, 'insertImage').click();
    const m = menu(ed);
    expect(m.querySelectorAll('[role=tab]')).toHaveLength(2);
    m.querySelectorAll<HTMLElement>('[role=tab]')[1].click();
    const form = m.querySelector('form')!;
    const [url, alt] = Array.from(form.querySelectorAll<HTMLInputElement>('input'));
    url.value = 'javascript:x';
    submit(form);
    expect(form.querySelector<HTMLElement>('.yahe-error')!.hidden).toBe(false);
    url.value = 'https://x.org/a.png';
    alt.value = 'A';
    submit(form);
    expect(ed.html.get()).toBe('<p>a<img src="https://x.org/a.png" alt="A">b</p>');
    expect(inserted).toHaveBeenCalled();
  });

  it('only offers the URL form without uploads', () => {
    const ed = make('<p>a</p>', { imageUpload: false });
    caret(ed, 'a');
    button(ed, 'insertImage').click();
    expect(menu(ed).querySelector('[role=tablist]')).toBeNull();
    expect(menu(ed).querySelector('input[type=file]')).toBeNull();
  });

  it('selects an image on click and offers align, alt, size, replace and remove', () => {
    const removed = vi.fn();
    const ed = make('<p>a<img src="/x.png" alt="x">b</p>', { events: { 'image.removed': removed } });
    const img = ed.el.querySelector('img')!;
    img.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(ed.selectedImage).toBe(img);
    expect(img.classList.contains('yahe-img-selected')).toBe(true);
    expect(ed.html.get()).toBe('<p>a<img src="/x.png" alt="x">b</p>');
    const bar = ed.box.querySelector('.yahe-popup--context')!;
    expect(bar.getAttribute('data-kind')).toBe('image');

    (bar.querySelector('[data-cmd="imageAlign"]') as HTMLElement).click();
    (menu(ed).querySelector('[data-value="center"]') as HTMLElement).click();
    expect(img.getAttribute('style')).toBe('display: block; margin: 0px auto;');
    (bar.querySelector('[data-cmd="imageAlign"]') as HTMLElement).click();
    expect(menu(ed).querySelector('[aria-checked="true"]')!.getAttribute('data-value')).toBe('center');
    (menu(ed).querySelector('[data-value="right"]') as HTMLElement).click();
    expect(img.style.float).toBe('right');
    (bar.querySelector('[data-cmd="imageAlign"]') as HTMLElement).click();
    (menu(ed).querySelector('[data-value=""]') as HTMLElement).click();
    expect(img.hasAttribute('style')).toBe(false);

    (bar.querySelector('[data-cmd="imageAlt"]') as HTMLElement).click();
    menu(ed).querySelector<HTMLInputElement>('input')!.value = 'new alt';
    submit(menu(ed).querySelector('form')!);
    expect(img.alt).toBe('new alt');

    (bar.querySelector('[data-cmd="imageSize"]') as HTMLElement).click();
    menu(ed).querySelector<HTMLInputElement>('input')!.value = '120';
    submit(menu(ed).querySelector('form')!);
    expect(img.style.width).toBe('120px');
    (bar.querySelector('[data-cmd="imageSize"]') as HTMLElement).click();
    menu(ed).querySelector<HTMLInputElement>('input')!.value = 'bogus';
    submit(menu(ed).querySelector('form')!);
    expect(img.hasAttribute('style')).toBe(false);

    (bar.querySelector('[data-cmd="imageReplace"]') as HTMLElement).click();
    const tabs = menu(ed).querySelectorAll<HTMLElement>('[role=tab]');
    tabs[1].click();
    const form = menu(ed).querySelector('form')!;
    expect(form.querySelector('button')!.textContent).toBe('Replace');
    form.querySelector<HTMLInputElement>('input')!.value = '/y.png';
    submit(form);
    expect(img.getAttribute('src')).toBe('/y.png');

    img.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    key(ed, 'Delete');
    expect(ed.html.get()).toBe('<p>ab</p>');
    expect(removed).toHaveBeenCalled();
  });

  it('removes a selected image on a delete beforeinput (phone keyboards send no Backspace keydown)', () => {
    const ed = make('<p>a<img src="/x.png">b</p>');
    const img = ed.el.querySelector('img')!;
    img.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(beforeInput(ed, 'deleteByCut').defaultPrevented).toBe(false);
    expect(beforeInput(ed, 'deleteByDrag').defaultPrevented).toBe(false);
    expect(ed.el.querySelector('img')).not.toBeNull();
    expect(beforeInput(ed, 'deleteContentBackward').defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>ab</p>');
  });

  it('deselects the image when clicking elsewhere', () => {
    const ed = make('<p>a<img src="/x.png"></p>');
    const img = ed.el.querySelector('img')!;
    img.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    ed.el.querySelector('p')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(ed.selectedImage).toBeNull();
    expect(img.hasAttribute('class')).toBe(false);
  });

  it('resizes the selected image with the handle', () => {
    const ed = make('<p><img src="/x.png"></p>');
    const img = ed.el.querySelector('img')!;
    img.getBoundingClientRect = () => ({
      width: 100,
      height: 50,
      left: 0,
      top: 0,
      right: 100,
      bottom: 50,
      x: 0,
      y: 0,
      toJSON() {},
    });
    img.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const handle = ed.box.querySelector<HTMLElement>('.yahe-resize-handle')!;
    expect(handle.hidden).toBe(false);
    handle.dispatchEvent(new MouseEvent('pointerdown', { clientX: 100, bubbles: true }) as PointerEvent);
    handle.dispatchEvent(new MouseEvent('pointermove', { clientX: 150 }) as PointerEvent);
    expect(img.style.width).toBe('150px');
    handle.dispatchEvent(new MouseEvent('pointerup'));
    expect(ed.html.get()).toBe('<p><img src="/x.png" style="width: 150px;"></p>');
  });

  it('resizes an image when the browser refuses to capture the pointer', () => {
    const ed = make('<p><img src="/x.png" width="100"></p>');
    const img = ed.el.querySelector('img')!;
    img.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const handle = ed.box.querySelector<HTMLElement>('.yahe-resize-handle')!;
    // What browsers do for a pointer id that is not active (jsdom does too, for synthetic events).
    handle.setPointerCapture = () => {
      throw new DOMException('No active pointer with the given id is found.', 'NotFoundError');
    };
    handle.dispatchEvent(new MouseEvent('pointerdown', { clientX: 100, bubbles: true }) as PointerEvent);
    handle.dispatchEvent(new MouseEvent('pointermove', { clientX: 130 }) as PointerEvent);
    handle.dispatchEvent(new MouseEvent('pointerup'));
    expect(img.style.width).toBe('130px');
  });

  it('embeds uploaded files as data URLs without an upload URL', async () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'a.png', { type: 'image/png' });
    button(ed, 'insertImage').click();
    const input = menu(ed).querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(ed.el.querySelector('img')).not.toBeNull());
    expect(ed.el.querySelector('img')!.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
  });

  it('rejects files of the wrong type or size', () => {
    const errors: number[] = [];
    const ed = make('<p>a</p>', {
      imageMaxSize: 3,
      events: { 'image.error': (e: { code: number }) => errors.push(e.code) },
    });
    ed.uploadImages([
      new File(['x'], 'a.txt', { type: 'text/plain' }),
      new File(['xxxx'], 'a.png', { type: 'image/png' }),
    ]);
    expect(errors).toEqual([1, 2]);
  });

  it('uploads to imageUploadURL and inserts the returned link', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ link: '/uploads/a.png' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const uploaded = vi.fn();
    const ed = make('<p>a</p>', {
      imageUploadURL: '/upload',
      imageUploadParam: 'img',
      imageUploadParams: { _csrf: 't' },
      imageUploadHeaders: { 'X-Test': '1' },
      events: { 'image.uploaded': uploaded },
    });
    caret(ed, 'a');
    ed.uploadImages([new File(['x'], 'a.png', { type: 'image/png' })]);
    await vi.waitFor(() => expect(ed.html.get()).toBe('<p>a<img src="/uploads/a.png" alt=""></p>'));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/upload');
    expect((init.body as FormData).get('_csrf')).toBe('t');
    expect((init.body as FormData).get('img')).toBeInstanceOf(File);
    expect(uploaded).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('reports upload failures and bad responses', async () => {
    const errors: string[] = [];
    const responses = [
      new Response('nope', { status: 500 }),
      new Response('not json', { status: 200 }),
      new Response(JSON.stringify({ link: 'javascript:x' }), { status: 200 }),
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const r = responses.shift();
        if (!r) throw new Error('offline');
        return r;
      }),
    );
    const ed = make('<p>a</p>', {
      imageUploadURL: '/upload',
      events: { 'image.error': (e: { message: string }) => errors.push(e.message) },
    });
    for (let i = 0; i < 4; i++) {
      ed.uploadImages([new File(['x'], 'a.png', { type: 'image/png' })]);
      await tick();
      await tick();
    }
    await vi.waitFor(() => expect(errors).toHaveLength(4));
    expect(errors[0]).toBe('Upload failed. (HTTP 500)');
    expect(errors[1]).toMatch(/link/);
    expect(errors[3]).toBe('Upload failed.');
    expect(ed.el.querySelector('img')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('image.beforeUpload can cancel; pasted image files are uploaded', async () => {
    const ed = make('<p>a</p>', { events: { 'image.beforeUpload': () => false } });
    caret(ed, 'a');
    paste(ed, {}, [new File(['x'], 'a.png', { type: 'image/png' })]);
    await tick(20);
    expect(ed.el.querySelector('img')).toBeNull();
  });

  it('rejects unsafe image URLs', () => {
    const errors = vi.fn();
    const ed = make('<p>a</p>', { events: { 'image.error': errors } });
    expect(ed.insertImage('javascript:alert(1)')).toBeNull();
    expect(errors).toHaveBeenCalled();
  });
});

describe('tables', () => {
  it('inserts a table from the grid and fires table.inserted', () => {
    const inserted = vi.fn((table: HTMLTableElement) => table.classList.add('table'));
    const ed = make('<p>a</p>', { events: { 'table.inserted': inserted } });
    caret(ed, 'a');
    button(ed, 'insertTable').click();
    const cells = menu(ed).querySelectorAll<HTMLElement>('.yahe-grid-cell');
    expect(cells).toHaveLength(100);
    const cell = menu(ed).querySelector<HTMLElement>('[data-row="2"][data-col="3"]')!;
    cell.dispatchEvent(new MouseEvent('mouseenter'));
    expect(menu(ed).querySelector('.yahe-grid-label')!.textContent).toBe('3 × 2');
    expect(menu(ed).querySelectorAll('.yahe-grid-cell--on')).toHaveLength(6);
    cell.click();
    const table = ed.el.querySelector('table')!;
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0].cells).toHaveLength(3);
    expect(inserted).toHaveBeenCalledWith(table);
    expect(table.className).toBe('table');
    expect(table.previousElementSibling!.textContent).toBe('a');
    expect(table.nextElementSibling!.tagName).toBe('P');
  });

  it('replaces an empty paragraph with the table', () => {
    const ed = make('<p><br></p>', { tableDefaultWidth: '' });
    caretIn(ed.el.firstChild!);
    ed.el.focus();
    button(ed, 'insertTable').click();
    menu(ed).querySelector<HTMLElement>('.yahe-grid-cell')!.click();
    expect(ed.html.get()).toBe('<table><tbody><tr><td><br></td></tr></tbody></table><p><br></p>');
  });

  it('shows the table bar in a cell and runs its commands', () => {
    const ed = make('<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>', {
      tableStyles: { 'table-bordered': 'Bordered', 'table-striped': 'Striped' },
      tableMultipleStyles: false,
      tableCellStyles: { highlight: 'Highlight' },
    });
    caret(ed, 'a');
    ed.updateUi();
    expect(ed.box.querySelector('.yahe-popup--context')!.getAttribute('data-kind')).toBe('table');
    // Below the table, so it does not cover the next row.
    expect(ed.popups.anchor('context')).toBe(ed.el.querySelector('table'));
    const run = (cmd: string, value?: string): void => {
      ed.updateUi();
      const bar = ed.box.querySelector('.yahe-popup--context')!;
      (bar.querySelector(`[data-cmd="${cmd}"]`) as HTMLElement).click();
      if (value !== undefined) {
        (menu(ed).querySelector(`[data-value="${value}"]`) as HTMLElement).click();
      }
    };
    run('tableRows', 'below');
    run('tableColumns', 'after');
    const table = ed.el.querySelector('table')!;
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0].cells).toHaveLength(3);
    run('tableHeader');
    expect(table.tHead).not.toBeNull();
    expect(ed.commands.isActive('tableHeader')).toBe(true);
    run('tableStyle', 'table-bordered');
    run('tableStyle', 'table-striped');
    expect(table.className).toBe('table-striped');
    run('tableStyle', 'table-striped');
    expect(table.hasAttribute('class')).toBe(false);
    run('tableCellStyle', 'highlight');
    expect(ed.el.querySelector('td.highlight')!.textContent).toBe('a');
    run('tableCellVerticalAlign', 'top');
    expect(ed.el.querySelector<HTMLElement>('td.highlight')!.style.verticalAlign).toBe('top');
    run('tableCellHorizontalAlign', 'center');
    expect(ed.el.querySelector<HTMLElement>('td.highlight')!.style.textAlign).toBe('center');
    run('tableCells', 'mergeRight');
    expect(ed.el.querySelector<HTMLTableCellElement>('td.highlight')!.colSpan).toBe(2);
    run('tableCells', 'split');
    expect(ed.el.querySelector<HTMLTableCellElement>('td.highlight')!.colSpan).toBe(1);
    run('tableColumns', 'delete');
    run('tableRows', 'delete');
    expect(table.tBodies[0].rows).toHaveLength(1);
    run('tableRemove');
    expect(ed.el.querySelector('table')).toBeNull();
  });

  it('Tab moves between cells and adds a row at the end', () => {
    const ed = make('<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>');
    caret(ed, 'a');
    const cellAtCaret = (): string => {
      const node = getSelection()!.anchorNode!;
      const el = node.nodeType === 1 ? (node as Element) : node.parentElement!;
      return el.closest('td')!.textContent!;
    };
    key(ed, 'Tab');
    expect(cellAtCaret()).toBe('b');
    key(ed, 'Tab');
    expect(ed.el.querySelectorAll('tr')).toHaveLength(2);
    key(ed, 'Tab', { shiftKey: true });
    expect(cellAtCaret()).toBe('b');
  });

  it('table commands are disabled outside a table', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    expect(ed.commands.isEnabled('tableRows')).toBe(false);
  });
});

describe('special characters', () => {
  it('inserts a character and switches sets', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    button(ed, 'specialCharacters').click();
    const m = menu(ed);
    const select = m.querySelector('select')!;
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    expect(m.querySelector('.yahe-char')!.textContent).toBe('Α');
    Array.from(m.querySelectorAll<HTMLElement>('.yahe-char'))
      .find((c) => c.textContent === 'π')!
      .click();
    expect(ed.html.get()).toBe('<p>aπb</p>');
  });

  it('accepts custom sets', () => {
    const ed = make('<p>a</p>', { specialCharactersSets: [{ title: 'Mine', chars: ['✓'] }] });
    caret(ed, 'a');
    button(ed, 'specialCharacters').click();
    expect(menu(ed).querySelector('select')).toBeNull();
    menu(ed).querySelector<HTMLElement>('.yahe-char')!.click();
    expect(ed.html.get()).toBe('<p>a✓</p>');
  });
});

describe('popups', () => {
  it('arrow keys move through grids', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    button(ed, 'insertTable').click();
    const first = menu(ed).querySelector<HTMLElement>('.yahe-grid-cell')!;
    first.focus();
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect((document.activeElement as HTMLElement).dataset.row).toBe('2');
    (document.activeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect((document.activeElement as HTMLElement).dataset.col).toBe('2');
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(first);
  });

  it('the image tabs switch panels', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    button(ed, 'insertImage').click();
    const [upload, url] = Array.from(menu(ed).querySelectorAll<HTMLElement>('[role=tab]'));
    url.click();
    expect(url.getAttribute('aria-selected')).toBe('true');
    expect(menu(ed).querySelectorAll<HTMLElement>('[role=tabpanel]')[0].hidden).toBe(true);
    upload.click();
    expect(menu(ed).querySelectorAll<HTMLElement>('[role=tabpanel]')[0].hidden).toBe(false);
    const drop = menu(ed).querySelector<HTMLElement>('.yahe-drop')!;
    drop.dispatchEvent(new Event('dragover', { cancelable: true }));
    expect(drop.classList.contains('yahe-drop--over')).toBe(true);
    drop.dispatchEvent(new Event('dragleave'));
    expect(drop.classList.contains('yahe-drop--over')).toBe(false);
  });

  it('closes when the editor is destroyed', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    button(ed, 'insertTable').click();
    ed.destroy();
    expect(document.querySelector('.yahe-popup')).toBeNull();
  });
});

describe('Yahe statics', () => {
  it('exposes the ENTER constants and version', () => {
    expect([Yahe.ENTER_P, Yahe.ENTER_DIV, Yahe.ENTER_BR]).toEqual(['p', 'div', 'br']);
    expect(Yahe.version).toMatch(/^\d+\.\d+\.\d+/);
  });
});
