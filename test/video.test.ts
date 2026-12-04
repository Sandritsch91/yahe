import { sanitize, videoEmbedUrl } from '../src/index';
import { DEFAULTS } from '../src/options';
import { button, caret, key, make, menu, paste } from './helpers';

const P = ['youtube', 'vimeo'];
const opts = (videoProviders?: string[]) => ({
  allowedTags: DEFAULTS.htmlAllowedTags,
  allowedAttrs: DEFAULTS.htmlAllowedAttrs,
  allowedStyleProps: DEFAULTS.htmlAllowedStyleProps,
  removeTags: DEFAULTS.htmlRemoveTags,
  allowedSchemes: DEFAULTS.htmlAllowedSchemes,
  videoProviders,
});
const YT = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';
const FRAME = (src: string, w = '560', h = '315', extra = '') =>
  `<iframe src="${src}" width="${w}" height="${h}" title="Video" frameborder="0" allow="clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen="" referrerpolicy="strict-origin-when-cross-origin" loading="lazy"${extra}></iframe>`;

describe('videoEmbedUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', YT],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&list=x&t=1m30s', `${YT}?start=90`],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', YT],
    ['http://youtu.be/dQw4w9WgXcQ?t=42', `${YT}?start=42`],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', YT],
    ['https://www.youtube.com/live/dQw4w9WgXcQ', YT],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ?si=abc&start=5', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=5'],
    ['//www.youtube.com/embed/dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
    [`  ${YT}  `, YT],
    ['https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
    ['https://vimeo.com/76979871/abc123def0', 'https://player.vimeo.com/video/76979871?h=abc123def0'],
    ['https://vimeo.com/channels/staffpicks/76979871', 'https://player.vimeo.com/video/76979871'],
    ['https://vimeo.com/groups/x/videos/76979871', 'https://player.vimeo.com/video/76979871'],
    [
      'https://player.vimeo.com/video/76979871?h=abc123def0&badge=0',
      'https://player.vimeo.com/video/76979871?h=abc123def0',
    ],
  ])('%s', (input, out) => {
    expect(videoEmbedUrl(input, P)).toBe(out);
  });

  it.each([
    'https://youtube.com.evil.com/embed/dQw4w9WgXcQ',
    'https://evil.com/?youtube.com/embed/dQw4w9WgXcQ',
    'https://evil.com/youtube.com/embed/dQw4w9WgXcQ',
    'https://youtube.com@evil.com/embed/dQw4w9WgXcQ',
    'https://user:pw@www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube.com:8443/embed/dQw4w9WgXcQ',
    'javascript:alert(1)//www.youtube.com/embed/dQw4w9WgXcQ',
    'data:text/html,<script>alert(1)</script>',
    'ftp://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.you\ttube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube.com/embed\n/dQw4w9WgXcQ',
    'https://www.youtube.com/redirect?q=https://evil.com',
    'https://www.youtube.com/embed/dQw4w9WgXcQ/../../evil',
    'https://www.youtube.com/embed/dQw4w9WgXcQ"onload="alert(1)',
    'https://www.youtube.com/embed/dQw4w9WgXcQ/extra',
    'https://www.youtube.com/embed/short',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ"x',
    'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/evil/76979871',
    'https://vimeo.com/76979871/abc/extra',
    'https://player.vimeo.com/video/76979871abc',
    'https://player.vimeo.com/video/../76979871',
    'https://www.youtube.com/embed/videoseries?list=PL1234567890',
    'https://www.youtube.com/embed/live_stream?channel=UC123',
    'not a url',
    '',
  ])('rejects %j', (input) => {
    expect(videoEmbedUrl(input, P)).toBeNull();
  });

  it('only knows the allowed providers', () => {
    expect(videoEmbedUrl('https://youtu.be/dQw4w9WgXcQ', ['vimeo'])).toBeNull();
    expect(videoEmbedUrl('https://vimeo.com/76979871', ['youtube'])).toBeNull();
    expect(videoEmbedUrl('https://youtu.be/dQw4w9WgXcQ', [])).toBeNull();
  });

  it('drops a Vimeo hash that is not hex', () => {
    expect(videoEmbedUrl('https://player.vimeo.com/video/1?h=<script>', P)).toBe('https://player.vimeo.com/video/1');
  });
});

describe('sanitizing iframes', () => {
  it('removes all iframes by default, content included', () => {
    expect(sanitize(`<p>a</p><iframe src="${YT}">text <b>x</b></iframe>`, opts())).toBe('<p>a</p>');
    expect(sanitize(`<iframe src="${YT}"></iframe>`, opts([]))).toBe('');
  });

  it('rebuilds embeds of allowed providers with a fixed set of attributes', () => {
    const html = `<iframe src="https://www.youtube.com/watch?v=dQw4w9WgXcQ" width="640" height="360" onload="alert(1)" srcdoc="<script>alert(1)</script>" name="x" sandbox="" class="c" allow="camera; microphone" style="float: left; background: url(x)">fallback</iframe>`;
    expect(sanitize(html, opts(P))).toBe(FRAME(YT, '640', '360', ' style="float: left"'));
  });

  it('removes other iframes, never unwrapping them', () => {
    for (const src of [
      'https://evil.com/embed/dQw4w9WgXcQ',
      'javascript:alert(1)',
      '',
      'https://youtube.com.evil.com/embed/dQw4w9WgXcQ',
    ]) {
      expect(sanitize(`<p>a<iframe src="${src}"><img src=x onerror=alert(1)></iframe></p>`, opts(P))).toBe('<p>a</p>');
    }
    expect(sanitize('<iframe srcdoc="<script>alert(1)</script>"></iframe>', opts(P))).toBe('');
  });

  it('clamps sizes and keeps a short title', () => {
    expect(sanitize(`<iframe src="${YT}" width="100%" height="99999" title="  My clip  "></iframe>`, opts(P))).toBe(
      FRAME(YT, '100%', '315').replace('title="Video"', 'title="My clip"'),
    );
    expect(sanitize(`<iframe src="${YT}" width="0" height="-1"></iframe>`, opts(P))).toBe(FRAME(YT));
  });
});

describe('video plugin', () => {
  const VIDEO = `<p>${FRAME(YT)}</p>`;
  const submit = (form: Element): void => {
    (form as HTMLFormElement).requestSubmit();
  };
  const click = (el: Element): void => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  };

  it('keeps videos in the content, and removes them when the plugin is disabled', () => {
    expect(make(`<p>a</p><iframe src="https://youtu.be/dQw4w9WgXcQ"></iframe>`).html.get()).toBe(`<p>a</p>${VIDEO}`);
    expect(make(`<p>a</p>${VIDEO}`, { pluginsDisabled: ['video'] }).html.get()).not.toContain('iframe');
    expect(make(`<p>a</p>${VIDEO}`, { videoAllowedProviders: ['vimeo'] }).html.get()).not.toContain('iframe');
    expect(() => button(make('', { pluginsDisabled: ['video'] }), 'insertVideo')).toThrow();
  });

  it('inserts a video from a link, or from embed code with its size', () => {
    const inserted = vi.fn();
    const ed = make('<p>ab</p>', { events: { 'video.inserted': inserted } });
    caret(ed, 'a');
    button(ed, 'insertVideo').click();
    const input = menu(ed).querySelector<HTMLInputElement>('input')!;
    input.value = 'https://evil.com/watch?v=dQw4w9WgXcQ';
    submit(menu(ed).querySelector('form')!);
    expect(menu(ed).querySelector('.yahe-error')!.textContent).toBe('This video link is not supported.');
    input.value = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    submit(menu(ed).querySelector('form')!);
    expect(ed.html.get()).toContain(FRAME(YT));
    expect(inserted).toHaveBeenCalledWith(ed.el.querySelector('iframe'));
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>ab</p>');

    const ed2 = make('<p>x</p>');
    caret(ed2, 'x');
    button(ed2, 'insertVideo').click();
    menu(ed2).querySelector<HTMLInputElement>('input')!.value =
      '<iframe src="https://player.vimeo.com/video/76979871" width="640" height="360" onload="alert(1)"></iframe>';
    submit(menu(ed2).querySelector('form')!);
    expect(ed2.html.get()).toContain(FRAME('https://player.vimeo.com/video/76979871', '640', '360'));
  });

  it('selects a clicked video and shows the video bar: align and remove', () => {
    const removed = vi.fn();
    const ed = make(`<p>a</p>${VIDEO}`, { events: { 'video.removed': removed } });
    const frame = ed.el.querySelector('iframe')!;
    ed.el.focus();
    click(frame);
    const bar = ed.box.querySelector('.yahe-popup--context')!;
    expect(bar.getAttribute('data-kind')).toBe('video');
    expect(frame.classList.contains('yahe-video-selected')).toBe(true);
    expect(ed.html.get()).toBe(`<p>a</p>${VIDEO}`);

    click(bar.querySelector('[data-cmd="videoAlign"]')!);
    click(menu(ed).querySelector('[data-value="center"]')!);
    expect(frame.style.display).toBe('block');
    click(bar.querySelector('[data-cmd="videoAlign"]')!);
    expect(menu(ed).querySelector('[aria-checked="true"]')!.getAttribute('data-value')).toBe('center');
    click(menu(ed).querySelector('[data-value=""]')!);
    expect(frame.hasAttribute('style')).toBe(false);

    ed.el.focus();
    click(frame);
    key(ed, 'Backspace');
    expect(ed.html.get()).toBe('<p>a</p><p><br></p>');
    expect(removed).toHaveBeenCalledWith(frame);
    ed.undo.run();
    expect(ed.html.get()).toBe(`<p>a</p>${VIDEO}`);
  });

  it('resizes the selected video with the handle, keeping its aspect ratio in the attributes', () => {
    const ed = make(`<p>a</p><p>${FRAME(YT, '560', '315', ' style="width: 600px"')}</p>`, {
      htmlAllowedStyleProps: [...DEFAULTS.htmlAllowedStyleProps, 'width'],
    });
    const frame = ed.el.querySelector('iframe')!;
    ed.el.focus();
    click(frame);
    const handle = ed.box.querySelector<HTMLElement>('.yahe-resize-handle')!;
    expect(handle.hidden).toBe(false);
    // jsdom has no layout: the size comes from the attributes.
    handle.dispatchEvent(new MouseEvent('pointerdown', { clientX: 560, bubbles: true }) as PointerEvent);
    handle.dispatchEvent(new MouseEvent('pointermove', { clientX: 400 }) as PointerEvent);
    handle.dispatchEvent(new MouseEvent('pointerup'));
    const resized = `<p>a</p><p>${FRAME(YT, '400', '225')}</p>`;
    expect(ed.html.get()).toBe(resized);
    ed.undo.run();
    expect(ed.html.get()).toBe(`<p>a</p><p>${FRAME(YT, '560', '315', ' style="width: 600px"')}</p>`);
    // The new size survives the sanitizer.
    ed.html.set(resized);
    expect(ed.html.get()).toBe(resized);
  });

  it('shows no handle for videos with videoResize off or when the editor is read-only', () => {
    const ed = make(`<p>a</p>${VIDEO}`, { videoResize: false });
    ed.el.focus();
    click(ed.el.querySelector('iframe')!);
    expect(ed.box.querySelector<HTMLElement>('.yahe-resize-handle')?.hidden ?? true).toBe(true);
    const ro = make(`<p>a</p>${VIDEO}`);
    ro.el.focus();
    click(ro.el.querySelector('iframe')!);
    ro.edit.off();
    expect(ro.box.querySelector<HTMLElement>('.yahe-resize-handle')!.hidden).toBe(true);
  });

  it('survives the code view and keeps the source textarea in sync', () => {
    const ed = make(`<p>a</p>${VIDEO}`);
    ed.codeView.toggle();
    ed.codeView.toggle();
    expect(ed.html.get()).toBe(`<p>a</p>${VIDEO}`);
    expect((ed.source as HTMLTextAreaElement).value).toBe(`<p>a</p>${VIDEO}`);
  });

  it('follows explicit tag and attribute rules', () => {
    const tags = DEFAULTS.htmlAllowedTags.filter((t) => t !== 'iframe');
    expect(make(VIDEO, { htmlAllowedTags: tags }).html.get()).not.toContain('iframe');
    expect(button(make('', { htmlAllowedTags: tags }), 'insertVideo').disabled).toBe(true);
    expect(button(make('', { videoAllowedProviders: [] }), 'insertVideo').disabled).toBe(true);
    expect(button(make(''), 'insertVideo').disabled).toBe(false);

    const styled = `<p><iframe src="${YT}" style="float: left"></iframe></p>`;
    expect(make(styled).el.querySelector('iframe')!.getAttribute('style')).toBe('float: left');
    const attrs = DEFAULTS.htmlAllowedAttrs.filter((a) => a !== 'style');
    expect(make(styled, { htmlAllowedAttrs: attrs }).el.querySelector('iframe')!.hasAttribute('style')).toBe(false);

    const ed = make('<p>x</p>', { pasteDeniedTags: ['iframe'] });
    caret(ed, 'x');
    paste(ed, { 'text/html': `<iframe src="${YT}"></iframe>` });
    expect(ed.el.querySelector('iframe')).toBeNull();
  });

  it.each([
    [{ enter: 'div' as const }, '<p>ab</p>', 'a', /<div><iframe [^>]+><\/iframe><\/div>/],
    [{ enter: 'br' as const }, 'ab', 'a', /^a<iframe [^>]+><\/iframe>b$/],
    [{}, '<ul><li>ab</li></ul>', 'a', /^<ul><li>a<iframe [^>]+><\/iframe>b<\/li><\/ul>$/],
  ])('inserts in the enter mode, and inline in list items (%j)', (options, content, at, expected) => {
    const ed = make(content, options);
    caret(ed, at);
    button(ed, 'insertVideo').click();
    menu(ed).querySelector<HTMLInputElement>('input')!.value = 'https://youtu.be/dQw4w9WgXcQ';
    submit(menu(ed).querySelector('form')!);
    expect(ed.html.get()).toMatch(expected);
  });

  it('keeps pasted embeds of allowed providers only', () => {
    const ed = make('<p>x</p>');
    caret(ed, 'x');
    paste(ed, {
      'text/html': `<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" class="c"></iframe><iframe src="https://evil.com/"></iframe>`,
    });
    expect(ed.el.querySelectorAll('iframe')).toHaveLength(1);
    expect(ed.el.querySelector('iframe')!.getAttribute('src')).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ');
  });
});
