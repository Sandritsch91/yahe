import { button, caret, make, select, selectBetween, type } from './helpers';

describe('inline formats', () => {
  it('bolds a selection and removes it again', () => {
    const ed = make('<p>hello world</p>');
    select(ed, 'world');
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p>hello <strong>world</strong></p>');
    expect(ed.commands.isActive('bold')).toBe(true);
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p>hello world</p>');
  });

  it.each([
    ['italic', 'em'],
    ['underline', 'u'],
    ['strikeThrough', 's'],
    ['subscript', 'sub'],
    ['superscript', 'sup'],
  ])('%s wraps in <%s>', (cmd, tag) => {
    const ed = make('<p>abc</p>');
    select(ed, 'b');
    ed.commands.exec(cmd);
    expect(ed.html.get()).toBe(`<p>a<${tag}>b</${tag}>c</p>`);
  });

  it('recognises <b> and <i> as bold and italic', () => {
    const ed = make('<p><b>x</b><i>y</i></p>');
    select(ed, 'x');
    expect(ed.commands.isActive('bold')).toBe(true);
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p>x<i>y</i></p>');
  });

  it('removes bold from part of a bold run, splitting it', () => {
    const ed = make('<p><strong>abcde</strong></p>');
    select(ed, 'bcd');
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p><strong>a</strong>bcd<strong>e</strong></p>');
  });

  it('bolds a selection that is only partly bold', () => {
    const ed = make('<p>ab<strong>cd</strong>ef</p>');
    selectBetween(ed, 'b', 'e');
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p>a<strong>bcde</strong>f</p>');
  });

  it('formats across blocks', () => {
    const ed = make('<p>one</p><p>two</p>');
    selectBetween(ed, 'ne', 'tw');
    ed.commands.italic();
    expect(ed.html.get()).toBe('<p>o<em>ne</em></p><p><em>tw</em>o</p>');
  });

  it('wraps whole formatted elements instead of each text node', () => {
    const ed = make('<p><em>a</em><u>b</u></p>');
    selectBetween(ed, 'a', 'b');
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p><strong><em>a</em><u>b</u></strong></p>');
  });

  it('subscript replaces superscript', () => {
    const ed = make('<p>x<sup>2</sup></p>');
    select(ed, '2');
    ed.commands.subscript();
    expect(ed.html.get()).toBe('<p>x<sub>2</sub></p>');
  });

  it('with a caret, formats what is typed next', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    ed.commands.bold();
    type(ed, 'X');
    expect(ed.html.get()).toBe('<p>a<strong>X</strong>b</p>');
  });

  it('with a caret inside bold, typing continues without bold', () => {
    const ed = make('<p><strong>ab</strong></p>');
    caret(ed, 'ab', 1);
    ed.commands.bold();
    type(ed, 'X');
    expect(ed.html.get()).toBe('<p><strong>a</strong>X<strong>b</strong></p>');
  });

  it('marks the button pressed', () => {
    const ed = make('<p><strong>a</strong>b</p>');
    select(ed, 'a');
    ed.updateUi();
    expect(button(ed, 'bold').getAttribute('aria-pressed')).toBe('true');
    select(ed, 'b');
    ed.updateUi();
    expect(button(ed, 'bold').getAttribute('aria-pressed')).toBe('false');
  });

  it('clears formatting but keeps links', () => {
    const ed = make(
      '<p><strong><em>a</em></strong><span style="color: red">b</span><a href="/x" style="color: red">c</a></p>',
    );
    selectBetween(ed, 'a', 'c');
    ed.commands.clearFormatting();
    expect(ed.html.get()).toBe('<p>ab<a href="/x">c</a></p>');
  });

  it('clearFormatting with a caret leaves the formatting', () => {
    const ed = make('<p><strong>ab</strong></p>');
    caret(ed, 'ab', 1);
    ed.commands.clearFormatting();
    type(ed, 'X');
    expect(ed.html.get()).toBe('<p><strong>a</strong>X<strong>b</strong></p>');
  });
});

describe('colours and fonts', () => {
  it('sets and replaces a text colour', () => {
    const ed = make('<p>abc</p>', { toolbarButtons: ['textColor', 'fontSize', 'fontFamily'] });
    select(ed, 'b');
    button(ed, 'textColor').click();
    (ed.box.querySelector('.yahe-swatch[title="#e03131"]') as HTMLElement).click();
    expect(ed.html.get()).toBe('<p>a<span style="color: rgb(224, 49, 49);">b</span>c</p>');
    select(ed, 'b');
    button(ed, 'textColor').click();
    expect(ed.box.querySelector('.yahe-swatch[aria-selected="true"]')?.getAttribute('title')).toBe('#e03131');
    (ed.box.querySelector('.yahe-swatch--remove') as HTMLElement).click();
    expect(ed.html.get()).toBe('<p>abc</p>');
  });

  it('accepts a hex colour', () => {
    const ed = make('<p>abc</p>', { toolbarButtons: ['backgroundColor'] });
    select(ed, 'abc');
    button(ed, 'backgroundColor').click();
    const input = ed.box.querySelector<HTMLInputElement>('.yahe-color-popup input')!;
    input.value = 'zz';
    input.form!.requestSubmit();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    input.value = '0f0';
    input.form!.requestSubmit();
    expect(ed.html.get()).toBe('<p><span style="background-color: rgb(0, 255, 0);">abc</span></p>');
  });

  it('nested colours do not pile up', () => {
    const ed = make('<p><span style="color: red">abc</span></p>');
    select(ed, 'b');
    ed.commands.exec('fontSize', '24px');
    selectBetween(ed, 'a', 'c');
    ed.commands.exec('fontSize', '');
    expect(ed.html.get()).toBe('<p><span style="color: red">abc</span></p>');
  });

  it('sets a font family from the dropdown', () => {
    const ed = make('<p>abc</p>', { toolbarButtons: ['fontFamily'] });
    select(ed, 'abc');
    button(ed, 'fontFamily').click();
    (ed.box.querySelector('.yahe-menu-item[data-value^="Georgia"]') as HTMLElement).click();
    expect(ed.html.get()).toContain('font-family: Georgia, serif');
    select(ed, 'abc');
    button(ed, 'fontFamily').click();
    expect(ed.box.querySelector('.yahe-menu-item[aria-checked="true"]')?.textContent).toBe('Georgia');
  });

  it('applies a style with a caret for the next typed text', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    ed.commands.exec('fontSize', '30px');
    type(ed, 'X');
    expect(ed.html.get()).toBe('<p>a<span style="font-size: 30px;">X</span>b</p>');
  });
});
