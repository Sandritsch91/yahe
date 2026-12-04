import { beforeInput, caret, key, make, type } from './helpers';

// The browser inserts typed text itself; these tests dispatch the beforeinput of the key that triggers a
// shortcut (space, closing marker, Enter) and use type() for ordinary text.

describe('markdown block shortcuts', () => {
  const cases: Array<[string, string]> = [
    ['#', '<h1>T</h1>'],
    ['###', '<h3>T</h3>'],
    ['-', '<ul><li>T</li></ul>'],
    ['+', '<ul><li>T</li></ul>'],
    ['1.', '<ol><li>T</li></ol>'],
    ['1)', '<ol><li>T</li></ol>'],
    ['>', '<blockquote><p>T</p></blockquote>'],
  ];
  it.each(cases)('"%s" + space', (typed, expected) => {
    const ed = make(`<p>${typed}</p>`);
    caret(ed, typed);
    expect(beforeInput(ed, 'insertText', { data: ' ' }).defaultPrevented).toBe(true);
    type(ed, 'T');
    expect(ed.html.get()).toBe(expected);
  });

  it('is undone back to the typed characters', () => {
    const ed = make('<p>##</p>');
    caret(ed, '##');
    beforeInput(ed, 'insertText', { data: ' ' });
    expect(ed.el.innerHTML).toBe('<h2><br></h2>');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>##</p>');
  });

  it('needs the marker to be all of the text before the caret', () => {
    const ed = make('<p>a#</p><ul><li>-</li></ul>');
    caret(ed, 'a#');
    expect(beforeInput(ed, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);
    caret(ed, '-');
    expect(beforeInput(ed, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);
    expect(ed.html.get()).toBe('<p>a#</p><ul><li>-</li></ul>');
  });

  it('respects paragraphFormat, disabled plugins, the option and br mode', () => {
    const h3 = make('<p>###</p>', { paragraphFormat: { N: 'Normal', H1: 'Heading 1' } });
    caret(h3, '###');
    expect(beforeInput(h3, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);
    expect(h3.html.get()).toBe('<p>###</p>');

    const noLists = make('<p>-</p>', { pluginsDisabled: ['lists'] });
    caret(noLists, '-');
    expect(beforeInput(noLists, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);

    const off = make('<p>#</p>', { markdownShortcuts: false });
    caret(off, '#');
    expect(beforeInput(off, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);

    const br = make('#', { enter: 'br' });
    caret(br, '#');
    expect(beforeInput(br, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);

    const disabled = make('<p>autoformat off</p>', { pluginsDisabled: ['autoformat'] });
    caret(disabled, 'autoformat off');
    expect(beforeInput(disabled, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);
  });

  it('does nothing while composing or read-only', () => {
    const ed = make('<p>#</p>');
    caret(ed, '#');
    ed.el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    expect(beforeInput(ed, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);
    ed.el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    ed.edit.off();
    caret(ed, '#');
    beforeInput(ed, 'insertText', { data: ' ' });
    expect(ed.html.get()).toBe('<p>#</p>');
  });

  it('--- and Enter inserts a horizontal line (keydown and beforeinput)', () => {
    const ed = make('<p>---</p>');
    caret(ed, '---');
    expect(key(ed, 'Enter').defaultPrevented).toBe(true);
    expect(ed.el.innerHTML).toBe('<hr><p><br></p>');

    const mobile = make('<p>a</p><p>***</p>');
    caret(mobile, '***');
    expect(beforeInput(mobile, 'insertParagraph').defaultPrevented).toBe(true);
    expect(mobile.el.innerHTML).toBe('<p>a</p><hr><p><br></p>');
    mobile.undo.run();
    expect(mobile.html.get()).toBe('<p>a</p><p>***</p>');
  });

  it('--- with Shift+Enter or inside text is left alone', () => {
    const ed = make('<p>---</p><p>a---</p>');
    caret(ed, '---');
    key(ed, 'Enter', { shiftKey: true });
    caret(ed, 'a---');
    key(ed, 'Enter');
    expect(ed.html.get()).not.toContain('<hr>');
  });
});

describe('markdown inline shortcuts', () => {
  const cases: Array<[string, string, string]> = [
    ['a **b*', '*', '<p>a <strong>b</strong></p>'],
    ['a *b c', '*', '<p>a <em>b c</em></p>'],
    ['a _b', '_', '<p>a <em>b</em></p>'],
    ['a __b_', '_', '<p>a <strong>b</strong></p>'],
    ['a ~~b~', '~', '<p>a <s>b</s></p>'],
    ['a `b c', '`', '<p>a <code>b c</code></p>'],
    ['(*b', '*', '<p>(<em>b</em></p>'],
  ];
  it.each(cases)('"%s" + "%s"', (text, typed, expected) => {
    const ed = make(`<p>${text}</p>`);
    caret(ed, text);
    expect(beforeInput(ed, 'insertText', { data: typed }).defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe(expected);
  });

  it('continues typing outside the new element, keeping the text after the caret', () => {
    const ed = make('<p>a **b* z</p>');
    caret(ed, 'a **b*');
    beforeInput(ed, 'insertText', { data: '*' });
    type(ed, 'c');
    expect(ed.html.get()).toBe('<p>a <strong>b</strong>c z</p>');
    ed.undo.run(); // the typed "c"
    ed.undo.run(); // the shortcut
    expect(ed.html.get()).toBe('<p>a **b* z</p>');
  });

  it('leaves markers inside words, around spaces, in code and in links alone', () => {
    const cases = [
      '<p>2*3</p>',
      '<p>a * b</p>',
      '<p>a *b </p>',
      '<p><code>*b</code></p>',
      '<p><a href="/x">*b</a></p>',
    ];
    for (const html of cases) {
      const ed = make(html);
      const text = ed.el.textContent!;
      caret(ed, text);
      expect(beforeInput(ed, 'insertText', { data: '*' }).defaultPrevented).toBe(false);
      expect(ed.html.get()).toBe(html);
    }
    const ed = make('<p>x *b</p>');
    caret(ed, 'x *b');
    expect(beforeInput(ed, 'insertText', { data: 'q' }).defaultPrevented).toBe(false);
  });
});

describe('link detection', () => {
  it('links a URL before a typed space and puts the space after the link', () => {
    const ed = make('<p>see https://x.org/a</p>');
    caret(ed, 'see https://x.org/a');
    expect(beforeInput(ed, 'insertText', { data: ' ' }).defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>see <a href="https://x.org/a">https://x.org/a</a>&nbsp;</p>');
    // Typing on turns the no-break space into a normal one.
    type(ed, 'n');
    expect(ed.html.get()).toBe('<p>see <a href="https://x.org/a">https://x.org/a</a> n</p>');
    ed.undo.run();
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>see https://x.org/a</p>');
  });

  it('keeps trailing punctuation out of the link and the space in the text', () => {
    const ed = make('<p>(www.x.org), more</p>');
    caret(ed, '(www.x.org),');
    beforeInput(ed, 'insertText', { data: ' ' });
    expect(ed.html.get()).toBe('<p>(<a href="https://www.x.org">www.x.org</a>),  more</p>');
  });

  it('links e-mail addresses with mailto:', () => {
    const ed = make('<p>me@x.org</p>');
    caret(ed, 'me@x.org');
    beforeInput(ed, 'insertText', { data: ' ' });
    expect(ed.html.get()).toContain('<a href="mailto:me@x.org">me@x.org</a>');
  });

  it('links before Enter, from a keyboard or a phone keyboard', () => {
    const ed = make('<p>https://x.org</p>');
    caret(ed, 'https://x.org');
    key(ed, 'Enter');
    expect(ed.el.innerHTML).toBe('<p><a href="https://x.org">https://x.org</a></p><p><br></p>');
    const mobile = make('<p>https://y.org</p>');
    caret(mobile, 'https://y.org');
    expect(beforeInput(mobile, 'insertParagraph').defaultPrevented).toBe(true);
    expect(mobile.el.innerHTML).toBe('<p><a href="https://y.org">https://y.org</a></p><p><br></p>');
  });

  it('follows the link options', () => {
    const ed = make('<p>https://x.org</p>', { linkAlwaysBlank: true });
    caret(ed, 'https://x.org');
    beforeInput(ed, 'insertText', { data: ' ' });
    expect(ed.html.get()).toContain('<a href="https://x.org" target="_blank" rel="noopener noreferrer">');
  });

  it('skips links, code, unsafe schemes, the option and a link.beforeInsert veto', () => {
    const cases: Array<[string, Partial<import('../src/options').YaheOptions>]> = [
      ['<p><a href="/a">https://x.org</a></p>', {}],
      ['<p><code>https://x.org</code></p>', {}],
      ['<p>javascript:alert(1)</p>', {}],
      ['<p>hello</p>', {}],
      ['<p>https://x.org</p>', { linkAutoDetect: false }],
      ['<p>https://x.org</p>', { pluginsDisabled: ['link'] }],
      ['<p>https://x.org</p>', { events: { 'link.beforeInsert': () => false } }],
    ];
    for (const [html, options] of cases) {
      const ed = make(html, options);
      caret(ed, ed.el.textContent!);
      expect(beforeInput(ed, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);
      expect(ed.html.get()).toBe(html);
    }
  });

  it("leaves the editor's own Enter handling in place for non-link text", () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    key(ed, 'Enter');
    expect(ed.html.get()).toBe('<p>a</p><p>b</p>');
  });

  it('is removed with the editor', () => {
    const ed = make('<p>https://x.org</p>');
    const el = ed.el;
    ed.destroy();
    document.body.appendChild(el);
    el.setAttribute('contenteditable', 'true');
    caret({ el } as never, 'https://x.org');
    expect(beforeInput({ el } as never, 'insertText', { data: ' ' }).defaultPrevented).toBe(false);
    el.remove();
  });
});
