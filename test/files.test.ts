import type { Yahe } from '../src/index';
import { button, caret, make, menu, paste, tick } from './helpers';

const TOOLBAR = { toolbarButtons: ['insertFile'] };

function respond(...bodies: (object | Response)[]): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    const body = bodies.shift();
    if (!body) throw new Error('offline');
    return body instanceof Response ? body : new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function drop(ed: Yahe, files: File[]): Event {
  const e = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'dataTransfer', { value: { getData: () => '', files } });
  ed.el.dispatchEvent(e);
  return e;
}

const pdf = (name = 'report.pdf', size = 3): File => new File(['x'.repeat(size)], name, { type: 'application/pdf' });

describe('file attachments', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is disabled without fileUploadURL and in captions', () => {
    expect(button(make('<p>a</p>', TOOLBAR), 'insertFile').disabled).toBe(true);
    const ed = make('<figure><img src="/x.png"><figcaption>cap</figcaption></figure><p>text</p>', {
      ...TOOLBAR,
      fileUploadURL: '/upload',
    });
    caret(ed, 'text');
    ed.updateUi();
    expect(button(ed, 'insertFile').disabled).toBe(false);
    caret(ed, 'cap');
    ed.updateUi();
    expect(button(ed, 'insertFile').disabled).toBe(true);
  });

  it('uploads picked files and inserts links named after them, one after the other', async () => {
    const fetchMock = respond({ link: '/files/report.pdf' }, { link: '/files/notes.txt' });
    const uploaded = vi.fn();
    const inserted = vi.fn();
    const ed = make('<p>a</p>', {
      ...TOOLBAR,
      fileUploadURL: '/upload',
      fileUploadParam: 'attachment',
      fileUploadParams: { _csrf: 't' },
      fileUploadHeaders: { 'X-Test': '1' },
      fileAllowedTypes: ['pdf', 'text/*'],
      events: { 'file.uploaded': uploaded, 'file.inserted': inserted },
    });
    caret(ed, 'a');
    ed.updateUi();
    button(ed, 'insertFile').click();
    const input = menu(ed).querySelector<HTMLInputElement>('input[type=file]')!;
    expect(input.accept).toBe('.pdf,text/*');
    expect(input.multiple).toBe(true);
    Object.defineProperty(input, 'files', {
      value: [pdf(), new File(['n'], 'notes.txt', { type: 'text/plain' })],
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(inserted).toHaveBeenCalledTimes(2));
    expect(ed.html.get()).toBe(
      '<p>a<a href="/files/report.pdf">report.pdf</a> <a href="/files/notes.txt">notes.txt</a></p>',
    );
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/upload');
    expect(init.headers).toEqual({ 'X-Test': '1' });
    expect((init.body as FormData).get('_csrf')).toBe('t');
    expect((init.body as FormData).get('attachment')).toBeInstanceOf(File);
    expect(uploaded).toHaveBeenCalledTimes(2);
    expect(inserted.mock.calls[0][1].name).toBe('report.pdf');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>a<a href="/files/report.pdf">report.pdf</a></p>');
  });

  it('accepts any file by default and checks type and size', async () => {
    const errors: number[] = [];
    const ed = make('<p>a</p>', {
      fileUploadURL: '/upload',
      fileMaxSize: 5,
      fileAllowedTypes: ['application/pdf'],
      events: { 'file.error': (e: { code: number }) => errors.push(e.code) },
    });
    respond();
    caret(ed, 'a');
    drop(ed, [new File(['x'], 'a.zip', { type: 'application/zip' }), pdf('big.pdf', 10)]);
    expect(errors).toEqual([1, 2]);

    const any = make('<p>a</p>', { ...TOOLBAR, fileUploadURL: '/upload' });
    any.updateUi();
    button(any, 'insertFile').click();
    expect(menu(any).querySelector('input[type=file]')!.hasAttribute('accept')).toBe(false);
  });

  it('reports upload failures and bad responses; file.beforeUpload and file.uploaded can cancel', async () => {
    const errors: string[] = [];
    respond(new Response('nope', { status: 500 }), new Response('not json', { status: 200 }), {
      link: 'javascript:x',
    });
    const ed = make('<p>a</p>', {
      fileUploadURL: '/upload',
      events: { 'file.error': (e: { message: string }) => errors.push(e.message) },
    });
    caret(ed, 'a');
    for (let i = 0; i < 4; i++) {
      drop(ed, [pdf()]);
      await tick();
      await tick();
    }
    await vi.waitFor(() => expect(errors).toHaveLength(4));
    expect(errors[0]).toBe('Upload failed. (HTTP 500)');
    expect(errors[1]).toMatch(/link/);
    expect(errors[3]).toBe('Upload failed.');
    expect(ed.el.querySelector('a')).toBeNull();

    const fetchMock = respond({ link: '/f.pdf' });
    const cancelled = make('<p>a</p>', { fileUploadURL: '/upload', events: { 'file.beforeUpload': () => false } });
    drop(cancelled, [pdf()]);
    expect(fetchMock).not.toHaveBeenCalled();
    const refused = make('<p>a</p>', { fileUploadURL: '/upload', events: { 'file.uploaded': () => false } });
    drop(refused, [pdf()]);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await tick(10);
    expect(refused.el.querySelector('a')).toBeNull();
  });

  it('uploads pasted and dropped files; images still go to the image upload', async () => {
    respond({ link: '/f.pdf' }, { link: '/g.pdf' });
    const ed = make('<p>a</p>', { fileUploadURL: '/upload', imageUploadURL: null });
    caret(ed, 'a');
    paste(ed, {}, [pdf('f.pdf')]);
    await vi.waitFor(() => expect(ed.el.querySelectorAll('a')).toHaveLength(1));
    const e = drop(ed, [pdf('g.pdf'), new File([new Uint8Array([137, 80, 78, 71])], 'i.png', { type: 'image/png' })]);
    expect(e.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(ed.el.querySelectorAll('a')).toHaveLength(2));
    await vi.waitFor(() => expect(ed.el.querySelector('img')).not.toBeNull());

    // Without fileUploadURL, or with the plugin off, other files are left alone.
    for (const off of [make('<p>a</p>'), make('<p>a</p>', { fileUploadURL: '/upload', pluginsDisabled: ['file'] })]) {
      expect(drop(off, [pdf()]).defaultPrevented).toBe(false);
      await tick();
    }
  });
});

describe('file attachments next to links and images', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('puts the link after a link the caret is in, instead of changing it', async () => {
    respond({ link: '/f.pdf' });
    const ed = make('<p><a href="/x">old</a></p>', { fileUploadURL: '/upload' });
    caret(ed, 'ol');
    drop(ed, [pdf('f.pdf')]);
    await vi.waitFor(() => expect(ed.el.querySelectorAll('a')).toHaveLength(2));
    expect(ed.html.get()).toBe('<p><a href="/x">old</a><a href="/f.pdf">f.pdf</a></p>');
  });

  it('attaches images as files when the image upload is off, and keeps uploading until the last one ends', async () => {
    let finish: (() => void)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) =>
            finish.push(() => resolve(new Response(JSON.stringify({ link: '/i.png' }), { status: 200 }))),
          ),
      ),
    );
    const ed = make('<p>a</p>', { fileUploadURL: '/upload', imageUpload: false });
    caret(ed, 'a');
    drop(ed, [new File(['x'], 'i.png', { type: 'image/png' }), pdf()]);
    await vi.waitFor(() => expect(finish).toHaveLength(2));
    expect(ed.box.classList.contains('yahe--uploading')).toBe(true);
    finish[0]();
    await tick(10);
    expect(ed.box.classList.contains('yahe--uploading')).toBe(true);
    finish[1]();
    await vi.waitFor(() => expect(ed.box.classList.contains('yahe--uploading')).toBe(false));
    await vi.waitFor(() => expect(ed.el.querySelectorAll('a')).toHaveLength(2));
    expect(ed.el.querySelector('img')).toBeNull();
    finish = [];
  });
});
