import { beforeInput, button, caret, caretIn, key, make, menu, select, selectBetween, type } from './helpers';

describe('paragraph format', () => {
  it('turns a paragraph into a heading and back', () => {
    const ed = make('<p>title</p><p>text</p>');
    caret(ed, 'title');
    ed.commands.exec('paragraphFormat', 'H2');
    expect(ed.html.get()).toBe('<h2>title</h2><p>text</p>');
    ed.commands.exec('paragraphFormat', 'N');
    expect(ed.html.get()).toBe('<p>title</p><p>text</p>');
  });

  it('formats every selected block and keeps attributes', () => {
    const ed = make('<p style="text-align: center">a</p><p>b</p>');
    selectBetween(ed, 'a', 'b');
    ed.commands.exec('paragraphFormat', 'H3');
    expect(ed.html.get()).toBe('<h3 style="text-align: center">a</h3><h3>b</h3>');
  });

  it('converts line breaks when switching to and from code', () => {
    const ed = make('<p>a<br>b</p>');
    caret(ed, 'a');
    ed.commands.exec('paragraphFormat', 'PRE');
    expect(ed.html.get()).toBe('<pre>a\nb</pre>');
    caret(ed, 'a');
    ed.commands.exec('paragraphFormat', 'N');
    expect(ed.html.get()).toBe('<p>a<br>b</p>');
  });

  it('shows the current format in the dropdown and applies a picked one', () => {
    const ed = make('<h1>x</h1>');
    caret(ed, 'x');
    button(ed, 'paragraphFormat').click();
    const m = menu(ed);
    expect(m.querySelector('[aria-checked="true"]')?.textContent).toBe('Heading 1');
    (m.querySelector('[data-value="H4"]') as HTMLElement).click();
    expect(ed.html.get()).toBe('<h4>x</h4>');
    expect(ed.box.querySelector('.yahe-popup--menu')).toBeNull();
  });

  it('wraps inline content of a list item', () => {
    const ed = make('<ul><li>x</li></ul>');
    caret(ed, 'x');
    ed.commands.exec('paragraphFormat', 'H2');
    expect(ed.html.get()).toBe('<ul><li><h2>x</h2></li></ul>');
    caret(ed, 'x');
    ed.commands.exec('paragraphFormat', 'N');
    expect(ed.html.get()).toBe('<ul><li>x</li></ul>');
  });

  it('uses <div> as normal block in div mode', () => {
    const ed = make('<h1>x</h1>', { enter: 'div' });
    caret(ed, 'x');
    ed.commands.exec('paragraphFormat', 'N');
    expect(ed.html.get()).toBe('<div>x</div>');
  });
});

describe('lists', () => {
  it('creates, switches and removes a list', () => {
    const ed = make('<p>a</p><p>b</p><p>c</p>');
    selectBetween(ed, 'a', 'b');
    ed.commands.exec('formatUL');
    expect(ed.html.get()).toBe('<ul><li>a</li><li>b</li></ul><p>c</p>');
    expect(ed.commands.isActive('formatUL')).toBe(true);
    ed.commands.exec('formatOL');
    expect(ed.html.get()).toBe('<ol><li>a</li><li>b</li></ol><p>c</p>');
    ed.commands.exec('formatOL');
    expect(ed.html.get()).toBe('<p>a</p><p>b</p><p>c</p>');
  });

  it('removes one item from the middle, splitting the list', () => {
    const ed = make('<ul><li>a</li><li>b</li><li>c</li></ul>');
    caret(ed, 'b');
    ed.commands.exec('formatUL');
    expect(ed.html.get()).toBe('<ul><li>a</li></ul><p>b</p><ul><li>c</li></ul>');
  });

  it('joins a new item with an adjacent list', () => {
    const ed = make('<ul><li>a</li></ul><p>b</p><ul><li>c</li></ul>');
    caret(ed, 'b');
    ed.commands.exec('formatUL');
    expect(ed.html.get()).toBe('<ul><li>a</li><li>b</li><li>c</li></ul>');
  });

  it('indents and outdents items', () => {
    const ed = make('<ul><li>a</li><li>b</li><li>c</li></ul>');
    caret(ed, 'b');
    ed.commands.indent();
    expect(ed.html.get()).toBe('<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>');
    caret(ed, 'c');
    ed.commands.indent();
    expect(ed.html.get()).toBe('<ul><li>a<ul><li>b</li><li>c</li></ul></li></ul>');
    caret(ed, 'b');
    ed.commands.outdent();
    expect(ed.html.get()).toBe('<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>');
    caret(ed, 'a');
    ed.commands.outdent();
    expect(ed.html.get()).toBe('<p>a</p><ul><li>b<ul><li>c</li></ul></li></ul>');
  });

  it('does not indent the first item', () => {
    const ed = make('<ul><li>a</li></ul>');
    caret(ed, 'a');
    ed.commands.indent();
    expect(ed.html.get()).toBe('<ul><li>a</li></ul>');
  });

  it('Tab and Shift+Tab indent list items', () => {
    const ed = make('<ol><li>a</li><li>b</li></ol>');
    caret(ed, 'b');
    expect(key(ed, 'Tab').defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<ol><li>a<ol><li>b</li></ol></li></ol>');
    key(ed, 'Tab', { shiftKey: true });
    expect(ed.html.get()).toBe('<ol><li>a</li><li>b</li></ol>');
  });

  it('removing a nested item moves it up a level', () => {
    const ed = make('<ul><li>a<ul><li>b</li><li>c</li></ul></li></ul>');
    caret(ed, 'b');
    ed.commands.exec('formatUL');
    expect(ed.html.get()).toBe('<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>');
  });

  it('creates a list inside a table cell', () => {
    const ed = make('<table><tbody><tr><td>x</td></tr></tbody></table>');
    caret(ed, 'x');
    ed.commands.exec('formatOL');
    expect(ed.html.get()).toBe('<table><tbody><tr><td><ol><li>x</li></ol></td></tr></tbody></table>');
  });

  it('removes a list into text with <br> in br mode', () => {
    const ed = make('<ul><li>a</li></ul>', { enter: 'br' });
    caret(ed, 'a');
    ed.commands.exec('formatUL');
    expect(ed.html.get()).toBe('a<br>');
  });
});

describe('indent, align, quote', () => {
  it('indents paragraphs with a margin', () => {
    const ed = make('<p>a</p>', { indentStep: 30 });
    caret(ed, 'a');
    ed.commands.indent();
    ed.commands.indent();
    expect(ed.html.get()).toBe('<p style="margin-left: 60px;">a</p>');
    ed.commands.outdent();
    ed.commands.outdent();
    ed.commands.outdent();
    expect(ed.html.get()).toBe('<p>a</p>');
  });

  it('aligns blocks', () => {
    const ed = make('<p>a</p><p>b</p>');
    selectBetween(ed, 'a', 'b');
    ed.commands.exec('align', 'center');
    expect(ed.html.get()).toBe('<p style="text-align: center;">a</p><p style="text-align: center;">b</p>');
    ed.commands.exec('alignLeft');
    expect(ed.html.get()).toBe('<p>a</p><p>b</p>');
    ed.commands.exec('alignJustify');
    expect(ed.commands.isActive('alignJustify')).toBe(true);
  });

  it('quotes and unquotes blocks', () => {
    const ed = make('<p>a</p><p>b</p>');
    selectBetween(ed, 'a', 'b');
    ed.commands.exec('quote');
    expect(ed.html.get()).toBe('<blockquote><p>a</p><p>b</p></blockquote>');
    expect(ed.commands.isActive('quote')).toBe(true);
    selectBetween(ed, 'a', 'b');
    ed.commands.exec('quote');
    expect(ed.html.get()).toBe('<p>a</p><p>b</p>');
  });

  it('quotes a whole list', () => {
    const ed = make('<ul><li>a</li><li>b</li></ul>');
    caret(ed, 'a');
    ed.commands.exec('quote');
    expect(ed.html.get()).toBe('<blockquote><ul><li>a</li><li>b</li></ul></blockquote>');
  });

  it('inserts a horizontal line after the block', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    ed.commands.insertHR();
    expect(ed.html.get()).toBe('<p>a</p><hr><p><br></p>');
  });
});

describe('Enter', () => {
  it('splits a paragraph', () => {
    const ed = make('<p>abcd</p>');
    caret(ed, 'abcd', 2);
    expect(key(ed, 'Enter').defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>ab</p><p>cd</p>');
    type(ed, 'X');
    expect(ed.html.get()).toBe('<p>ab</p><p>Xcd</p>');
  });

  it('continues a heading with a paragraph at its end', () => {
    const ed = make('<h1>title</h1>');
    caret(ed, 'title');
    key(ed, 'Enter');
    type(ed, 'x');
    expect(ed.html.get()).toBe('<h1>title</h1><p>x</p>');
  });

  it('continues a list and leaves it on an empty item', () => {
    const ed = make('<ul><li>a</li></ul>');
    caret(ed, 'a');
    key(ed, 'Enter');
    type(ed, 'b');
    expect(ed.html.get()).toBe('<ul><li>a</li><li>b</li></ul>');
    key(ed, 'Enter');
    key(ed, 'Enter');
    type(ed, 'c');
    expect(ed.html.get()).toBe('<ul><li>a</li><li>b</li></ul><p>c</p>');
  });

  it('keeps bold on the new line', () => {
    const ed = make('<p><strong>ab</strong></p>');
    caret(ed, 'ab');
    key(ed, 'Enter');
    type(ed, 'c');
    expect(ed.html.get()).toBe('<p><strong>ab</strong></p><p><strong>c</strong></p>');
  });

  it('Shift+Enter inserts a line break', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    key(ed, 'Enter', { shiftKey: true });
    expect(ed.html.get()).toBe('<p>a<br>b</p>');
  });

  it('inserts <br> in br mode, with a placeholder at the end', () => {
    const ed = make('ab', { enter: 'br' });
    caret(ed, 'ab');
    key(ed, 'Enter');
    expect(ed.el.innerHTML).toBe('ab<br><br>');
    type(ed, 'c');
    expect(ed.html.get()).toContain('ab<br>c');
  });

  it('inserts a newline in code blocks and a <br> in table cells', () => {
    const ed = make('<pre>ab</pre><table><tbody><tr><td>xy</td></tr></tbody></table>');
    caret(ed, 'ab', 1);
    key(ed, 'Enter');
    expect(ed.html.get()).toContain('<pre>a\nb</pre>');
    caret(ed, 'xy', 1);
    key(ed, 'Enter');
    expect(ed.html.get()).toContain('<td>x<br>y</td>');
  });

  it('uses div blocks in div mode', () => {
    const ed = make('<div>ab</div>', { enter: 'div' });
    caret(ed, 'ab', 1);
    key(ed, 'Enter');
    expect(ed.html.get()).toBe('<div>a</div><div>b</div>');
  });

  it('handles Enter that only arrives as beforeinput (phone keyboards, IMEs)', () => {
    const ed = make('<p>abcd</p>');
    caret(ed, 'abcd', 2);
    expect(beforeInput(ed, 'insertParagraph').defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>ab</p><p>cd</p>');
    caret(ed, 'cd', 1);
    expect(beforeInput(ed, 'insertLineBreak').defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>ab</p><p>c<br>d</p>');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>ab</p><p>cd</p>');
  });

  it('follows the enter mode for beforeinput Enter', () => {
    const ed = make('<div>ab</div>', { enter: 'div' });
    caret(ed, 'ab', 1);
    beforeInput(ed, 'insertParagraph');
    expect(ed.html.get()).toBe('<div>a</div><div>b</div>');
  });

  it('ignores the Enter keydown that commits a composition (Safari: keyCode 229 after compositionend)', () => {
    const ed = make('<p>abcd</p>');
    caret(ed, 'abcd', 2);
    expect(key(ed, 'Enter', { keyCode: 229 }).defaultPrevented).toBe(false);
    expect(ed.html.get()).toBe('<p>abcd</p>');
  });

  it('a handled Enter keydown is not handled again by beforeinput', () => {
    const ed = make('<p>abcd</p>');
    caret(ed, 'abcd', 2);
    // Browsers skip beforeinput after a cancelled keydown; the keydown alone must split once.
    key(ed, 'Enter');
    expect(ed.html.get()).toBe('<p>ab</p><p>cd</p>');
  });

  it('does not change the DOM while an IME composition is in progress', () => {
    const ed = make('');
    ed.el.innerHTML = '';
    caretIn(ed.el);
    ed.el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    ed.el.appendChild(document.createTextNode('にほ'));
    ed.el.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', isComposing: true }),
    );
    expect(ed.el.innerHTML).toBe('にほ');
    const before = beforeInput(ed, 'insertCompositionText', { isComposing: true });
    expect(before.defaultPrevented).toBe(false);
    ed.el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'にほ' }));
    expect(ed.el.innerHTML).toBe('<p>にほ</p>');
    expect(ed.html.get()).toBe('<p>にほ</p>');
  });

  it('removes the editor styles WebKit copies onto joined text', () => {
    const ed = make('<p>ab</p>');
    ed.el.firstElementChild!.insertAdjacentHTML(
      'beforeend',
      '<span style="font-family: var(--yahe-content-font); font-size: var(--yahe-font-size);">cd</span><span style="color: red; font-size: var(--yahe-font-size)">e</span>',
    );
    caret(ed, 'cd', 1);
    type(ed, 'X');
    expect(ed.html.get()).toBe('<p>abcXd<span style="color: red">e</span></p>');
  });

  it('moves a caret left on the root into the paragraph', () => {
    const ed = make('');
    caretIn(ed.el);
    expect(getSelection()!.getRangeAt(0).startContainer).toBe(ed.el);
    ed.el.dispatchEvent(new Event('input', { bubbles: true }));
    expect(getSelection()!.getRangeAt(0).startContainer).toBe(ed.el.firstChild);
    type(ed, 'b');
    expect(ed.html.get()).toBe('<p>b</p>');
  });

  it('wraps text typed directly into the empty editor in a paragraph', () => {
    const ed = make('');
    expect(ed.el.innerHTML).toBe('<p><br></p>');
    ed.el.innerHTML = '';
    caretIn(ed.el);
    type(ed, 'hi');
    expect(ed.el.innerHTML).toBe('<p>hi</p>');
  });

  it('wraps a loose selection before formatting', () => {
    const ed = make('<p>x</p>');
    ed.el.insertAdjacentHTML('beforeend', 'loose');
    select(ed, 'loose');
    ed.commands.exec('paragraphFormat', 'H1');
    expect(ed.html.get()).toBe('<p>x</p><h1>loose</h1>');
  });
});
