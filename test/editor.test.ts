import { Yahe } from '../src/index';
import { de } from '../src/i18n/de';
import { button, caret, key, make, paste, select, tick, type } from './helpers';

describe('creating an editor', () => {
  it('replaces a textarea and keeps its value in sync', () => {
    const ed = make('<p>hi</p>');
    const ta = ed.source as HTMLTextAreaElement;
    expect(ta.style.display).toBe('none');
    expect(ta.nextElementSibling).toBe(ed.box);
    expect(ed.el.getAttribute('contenteditable')).toBe('true');
    const inputs: string[] = [];
    ta.addEventListener('input', () => inputs.push(ta.value));
    caret(ed, 'hi');
    type(ed, '!');
    expect(ta.value).toBe('<p>hi!</p>');
    expect(inputs).toEqual(['<p>hi!</p>']);
  });

  it('fires change on the textarea when the editor loses focus after a change', () => {
    const ed = make('<p>a</p>');
    const changes = vi.fn();
    ed.source.addEventListener('change', changes);
    caret(ed, 'a');
    type(ed, 'b');
    ed.el.dispatchEvent(new FocusEvent('blur'));
    ed.el.dispatchEvent(new FocusEvent('blur'));
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('turns a div into an editor and restores it on destroy', () => {
    const ed = make('<p>x</p>', {}, 'div');
    expect(ed.source.firstElementChild).toBe(ed.box);
    caret(ed, 'x');
    type(ed, 'y');
    ed.destroy();
    expect(ed.source.innerHTML).toBe('<p>xy</p>');
    expect(Yahe.getInstance(ed.source)).toBeUndefined();
    expect(ed.isDestroyed).toBe(true);
    ed.destroy();
  });

  it('restores the textarea on destroy', () => {
    const ed = make('<p>x</p>');
    const ta = ed.source as HTMLTextAreaElement;
    ed.html.set('<p>new</p>');
    ed.destroy();
    expect(ta.style.display).toBe('');
    expect(ta.value).toBe('<p>new</p>');
    expect(document.querySelector('.yahe')).toBeNull();
  });

  it('accepts a selector, finds instances and replaces an existing editor', () => {
    document.body.innerHTML =
      '<textarea id="a"></textarea><textarea class="many"></textarea><textarea class="many"></textarea>';
    const a = new Yahe('#a');
    expect(Yahe.getInstance('#a')).toBe(a);
    const b = new Yahe('#a');
    expect(a.isDestroyed).toBe(true);
    expect(document.querySelectorAll('.yahe')).toHaveLength(1);
    const many = Yahe.attach('.many');
    expect(many).toHaveLength(2);
    for (const e of [b, ...many]) {
      e.destroy();
    }
    expect(() => new Yahe('#missing')).toThrow(/no element/);
  });

  it('sanitizes the initial content', () => {
    const ed = make('<p onclick="x()">a<script>alert(1)</script></p>');
    expect(ed.html.get()).toBe('<p>a</p>');
  });

  it('wraps loose text in paragraphs, but not in br mode', () => {
    expect(make('text <b>bold</b>').html.get()).toBe('<p>text <b>bold</b></p>');
    expect(make('text<br>more', { enter: 'br' }).html.get()).toBe('text<br>more');
    expect(make('x', { enter: 2 as never }).opts.enter).toBe('br');
    expect(make('x', { enter: 1 as never }).opts.enter).toBe('div');
  });

  it('drops whitespace between blocks of formatted HTML', () => {
    const ed = make('<ul>\n  <li>a</li>\n</ul>\n<p>b</p>\n');
    expect(ed.html.get()).toBe('<ul><li>a</li></ul><p>b</p>');
  });

  it('uses a label as accessible name and applies size options', () => {
    document.body.innerHTML = '<label for="t">Body text</label><textarea id="t"></textarea>';
    const ed = new Yahe('#t', {
      height: 300,
      heightMin: 100,
      heightMax: 500,
      width: '50%',
      editorClass: 'mine',
      spellcheck: false,
      tabIndex: 3,
    });
    expect(ed.el.getAttribute('aria-label')).toBe('Body text');
    expect(ed.wrapper.style.height).toBe('300px');
    expect(ed.wrapper.style.minHeight).toBe('100px');
    expect(ed.wrapper.style.maxHeight).toBe('500px');
    expect(ed.box.style.width).toBe('50%');
    expect(ed.box.classList.contains('mine')).toBe(true);
    expect(ed.el.getAttribute('spellcheck')).toBe('false');
    expect(ed.el.getAttribute('tabindex')).toBe('3');
    ed.destroy();
  });

  it('starts read-only for a disabled textarea', () => {
    const el = document.createElement('textarea');
    el.disabled = true;
    document.body.appendChild(el);
    const ed = new Yahe(el);
    expect(ed.edit.isDisabled()).toBe(true);
    ed.destroy();
  });

  it('autofocuses', () => {
    const ed = make('<p>a</p>', { autofocus: true });
    expect(document.activeElement).toBe(ed.el);
  });
});

describe('html', () => {
  it('get returns an empty string for an empty editor', () => {
    const ed = make('<p><br></p>');
    expect(ed.html.get()).toBe('');
    expect(ed.box.classList.contains('yahe--empty')).toBe(true);
  });

  it('get drops trailing placeholder <br>s and editor markers', () => {
    const ed = make('');
    ed.el.innerHTML = '<p>a<br></p><p>b<br><br></p><p><img src="/x.png" class="yahe-img-selected"></p>';
    expect(ed.html.get()).toBe('<p>a</p><p>b<br><br></p><p><img src="/x.png"></p>');
  });

  it('set replaces the content, fires html.set and can be undone', () => {
    const ed = make('<p>a</p>');
    const fired = vi.fn();
    ed.events.on('html.set', fired);
    ed.html.set('<p>b</p>');
    expect(ed.html.get()).toBe('<p>b</p>');
    expect(fired).toHaveBeenCalled();
    ed.commands.undo();
    expect(ed.html.get()).toBe('<p>a</p>');
  });

  it('insert puts sanitized HTML at the caret', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    ed.html.insert('<em onclick="x">X</em>');
    expect(ed.html.get()).toBe('<p>a<em>X</em>b</p>');
  });

  it('insert splits the paragraph around inserted blocks', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    ed.html.insert('<h2>T</h2><p>U</p>');
    expect(ed.html.get()).toBe('<p>a</p><h2>T</h2><p>U</p><p>b</p>');
  });

  it('getSelected returns the selected HTML', () => {
    const ed = make('<p>a<strong>bc</strong></p>');
    select(ed, 'b');
    expect(ed.html.getSelected()).toBe('b');
    expect(ed.selection.text()).toBe('b');
    expect(ed.selection.isCollapsed()).toBe(false);
  });

  it('insertText makes paragraphs from blank lines', () => {
    const ed = make('<p><br></p>');
    ed.el.focus();
    const r = document.createRange();
    r.setStart(ed.el.firstChild!, 0);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
    ed.insertText('one\ntwo\n\nthree <x>');
    expect(ed.html.get()).toBe('<p>one<br>two</p><p>three &lt;x&gt;</p>');
  });
});

describe('events', () => {
  it('calls handlers from options and on(), with the editor as this', () => {
    let self: unknown;
    const changed = vi.fn(function (this: Yahe) {
      self = this;
    });
    const ed = make('<p>a</p>', { events: { contentChanged: changed } });
    const other = vi.fn();
    ed.events.on('contentChanged', other);
    select(ed, 'a');
    ed.commands.bold();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(self).toBe(ed);
    ed.events.off('contentChanged', other);
    ed.commands.bold();
    expect(other).toHaveBeenCalledTimes(1);
    ed.events.off('contentChanged');
    ed.commands.bold();
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('commands.before can cancel a command', () => {
    const ed = make('<p>a</p>', { events: { 'commands.before': (cmd: string) => cmd !== 'bold' } });
    const after = vi.fn();
    ed.events.on('commands.after', after);
    select(ed, 'a');
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p>a</p>');
    ed.commands.italic();
    expect(after).toHaveBeenCalledWith('italic', undefined);
  });

  it('fires initialized, focus, blur, keydown, keyup, click and destroy', () => {
    const log: string[] = [];
    const events = Object.fromEntries(
      ['initialized', 'focus', 'blur', 'keydown', 'keyup', 'click', 'destroy'].map((n) => [
        n,
        () => {
          log.push(n);
        },
      ]),
    );
    const ed = make('<p>a</p>', { events });
    ed.el.dispatchEvent(new FocusEvent('focus'));
    key(ed, 'x');
    ed.el.dispatchEvent(new KeyboardEvent('keyup', { key: 'x' }));
    ed.el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    ed.el.dispatchEvent(new FocusEvent('blur'));
    ed.destroy();
    expect(log).toEqual(['initialized', 'focus', 'keydown', 'keyup', 'click', 'blur', 'destroy']);
  });

  it('keydown handlers can stop the editor from handling a key', () => {
    const ed = make('<p>ab</p>', { events: { keydown: (e: KeyboardEvent) => e.key !== 'Enter' } });
    caret(ed, 'ab', 1);
    key(ed, 'Enter');
    expect(ed.html.get()).toBe('<p>ab</p>');
  });
});

describe('undo and redo', () => {
  it('undoes and redoes commands and typing', async () => {
    const ed = make('<p>a</p>');
    expect(ed.undo.canDo()).toBe(false);
    select(ed, 'a');
    ed.commands.bold();
    caret(ed, 'a');
    type(ed, 'b');
    await tick(600);
    expect(ed.html.get()).toBe('<p><strong>ab</strong></p>');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p><strong>a</strong></p>');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>a</p>');
    expect(ed.undo.canDo()).toBe(false);
    ed.undo.redo();
    ed.undo.redo();
    expect(ed.html.get()).toBe('<p><strong>ab</strong></p>');
    expect(ed.undo.canRedo()).toBe(false);
  });

  it('groups typing into one step and flushes it before undo', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    type(ed, 'b');
    type(ed, 'c');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>a</p>');
  });

  it('handles Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z and the beforeinput history events', () => {
    const ed = make('<p>a</p>');
    select(ed, 'a');
    ed.commands.italic();
    key(ed, 'z', { ctrlKey: true });
    expect(ed.html.get()).toBe('<p>a</p>');
    key(ed, 'y', { ctrlKey: true });
    expect(ed.html.get()).toBe('<p><em>a</em></p>');
    key(ed, 'z', { metaKey: true });
    key(ed, 'z', { ctrlKey: true, shiftKey: true });
    expect(ed.html.get()).toBe('<p><em>a</em></p>');
    ed.el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'historyUndo', cancelable: true }));
    expect(ed.html.get()).toBe('<p>a</p>');
    ed.el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'historyRedo', cancelable: true }));
    expect(ed.html.get()).toBe('<p><em>a</em></p>');
  });

  it('limits the number of steps and can be reset', () => {
    const ed = make('<p>a</p>', { undoLimit: 2 });
    for (let i = 0; i < 4; i++) {
      ed.html.set(`<p>${i}</p>`);
    }
    ed.undo.run();
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>2</p>');
    ed.undo.reset();
    expect(ed.undo.canDo()).toBe(false);
  });

  it('disables the undo/redo buttons when there is nothing to do', () => {
    const ed = make('<p>a</p>');
    expect(button(ed, 'undo').disabled).toBe(true);
    select(ed, 'a');
    ed.commands.bold();
    expect(button(ed, 'undo').disabled).toBe(false);
    expect(button(ed, 'redo').disabled).toBe(true);
  });

  it('saveStep records the current state', () => {
    const ed = make('<p>a</p>');
    ed.el.innerHTML = '<p>changed</p>';
    ed.undo.saveStep();
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>a</p>');
  });
});

describe('keyboard shortcuts', () => {
  it.each([
    ['b', {}, '<p><strong>a</strong></p>'],
    ['i', {}, '<p><em>a</em></p>'],
    ['u', {}, '<p><u>a</u></p>'],
    ['s', { shiftKey: true }, '<p><s>a</s></p>'],
    [',', {}, '<p><sub>a</sub></p>'],
    ['.', {}, '<p><sup>a</sup></p>'],
    ['7', { shiftKey: true }, '<ol><li>a</li></ol>'],
    ['8', { shiftKey: true }, '<ul><li>a</li></ul>'],
  ])('Ctrl+%s', (k, mods, html) => {
    const ed = make('<p>a</p>');
    select(ed, 'a');
    expect(key(ed, k, { ctrlKey: true, ...mods }).defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe(html);
  });

  it('can be turned off', () => {
    const ed = make('<p>a</p>', { shortcutsEnabled: false });
    select(ed, 'a');
    key(ed, 'b', { ctrlKey: true });
    expect(ed.html.get()).toBe('<p>a</p>');
  });

  it('can be limited to a list of commands, like Froala', () => {
    const ed = make('<p>a</p>', { shortcutsEnabled: ['italic'] });
    select(ed, 'a');
    expect(key(ed, 'b', { ctrlKey: true }).defaultPrevented).toBe(false);
    key(ed, 'i', { ctrlKey: true });
    expect(ed.html.get()).toBe('<p><em>a</em></p>');
  });

  it('accepts a numeric imageDefaultWidth as px', () => {
    const ed = make('<p>a</p>', { imageDefaultWidth: 300 });
    expect(ed.insertImage('https://example.com/a.png')!.style.width).toBe('300px');
  });

  it('maps the browser formatting input events to commands', () => {
    const ed = make('<p>a</p>');
    select(ed, 'a');
    ed.el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'formatBold', cancelable: true }));
    expect(ed.html.get()).toBe('<p><strong>a</strong></p>');
  });

  it('Ctrl+K opens the link popup, Alt+F10 focuses the toolbar, Escape closes popups', () => {
    const ed = make('<p>a</p>');
    select(ed, 'a');
    key(ed, 'k', { ctrlKey: true });
    expect(ed.box.querySelector('.yahe-link-form')).not.toBeNull();
    key(ed, 'Escape');
    expect(ed.box.querySelector('.yahe-popup')).toBeNull();
    key(ed, 'F10', { altKey: true });
    // Undo is disabled (nothing to undo), so the first usable button gets the focus.
    expect(document.activeElement).toBe(button(ed, 'paragraphFormat'));
    expect(button(ed, 'paragraphFormat').tabIndex).toBe(0);
  });
});

describe('read-only, code view, fullscreen', () => {
  it('edit.off makes the content read-only and disables the toolbar', () => {
    const ed = make('<p>a</p>', { toolbarButtons: ['bold', 'fullscreen'] });
    const off = vi.fn();
    ed.events.on('edit.off', off);
    ed.edit.off();
    expect(off).toHaveBeenCalled();
    expect(ed.el.getAttribute('contenteditable')).toBe('false');
    expect(button(ed, 'bold').disabled).toBe(true);
    expect(button(ed, 'fullscreen').disabled).toBe(false);
    select(ed, 'a');
    ed.commands.bold();
    expect(ed.html.get()).toBe('<p>a</p>');
    key(ed, 'Enter');
    expect(ed.html.get()).toBe('<p>a</p>');
    const before = new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true });
    ed.el.dispatchEvent(before);
    expect(before.defaultPrevented).toBe(true);
    ed.edit.on();
    expect(ed.el.getAttribute('contenteditable')).toBe('true');
    expect(button(ed, 'bold').disabled).toBe(false);
  });

  it('readOnly option and option() switch modes', () => {
    const ed = make('<p>a</p>', { readOnly: true });
    expect(ed.edit.isDisabled()).toBe(true);
    ed.option('readOnly', false);
    expect(ed.edit.isDisabled()).toBe(false);
    ed.option('readOnly', true);
    expect(ed.edit.isDisabled()).toBe(true);
  });

  it('code view shows the HTML, sanitizes edits and disables other buttons', () => {
    const ed = make('<h1>a</h1><ul><li>b</li></ul><pre>x\n  y</pre>');
    button(ed, 'html').click();
    expect(ed.codeView.isActive()).toBe(true);
    expect(ed.codeView.get()).toBe('<h1>a</h1>\n<ul>\n  <li>b</li>\n</ul>\n<pre>x\n  y</pre>');
    expect(button(ed, 'bold').disabled).toBe(true);
    expect(button(ed, 'html').disabled).toBe(false);
    const area = ed.box.querySelector<HTMLTextAreaElement>('.yahe-code')!;
    area.value = '<p>new<script>x()</script></p>';
    area.dispatchEvent(new Event('change'));
    expect((ed.source as HTMLTextAreaElement).value).toBe('<p>new</p>');
    ed.codeView.toggle();
    expect(ed.html.get()).toBe('<p>new</p>');
    expect(button(ed, 'bold').disabled).toBe(false);
  });

  it('syncs code view edits to the textarea after a pause, not on every keystroke', () => {
    vi.useFakeTimers();
    try {
      const ed = make('<p>a</p>', { codeBeautifier: false });
      ed.codeView.toggle();
      const area = ed.box.querySelector<HTMLTextAreaElement>('.yahe-code')!;
      const source = ed.source as HTMLTextAreaElement;
      area.value = '<p>b</p>';
      area.dispatchEvent(new Event('input'));
      area.value = '<p>bc</p>';
      area.dispatchEvent(new Event('input'));
      expect(source.value).toBe('<p>a</p>');
      vi.advanceTimersByTime(300);
      expect(source.value).toBe('<p>bc</p>');
      // A pending sync is dropped when the code view closes: the content takes over.
      area.value = '<p>d</p>';
      area.dispatchEvent(new Event('input'));
      ed.codeView.toggle();
      vi.advanceTimersByTime(300);
      expect(source.value).toBe('<p>d</p>');
      ed.html.set('<p>e</p>');
      vi.advanceTimersByTime(300);
      expect(source.value).toBe('<p>e</p>');
    } finally {
      vi.useRealTimers();
    }
  });

  it('codeView.update can change the HTML coming back', () => {
    const ed = make('<p>a</p>', {
      codeBeautifier: false,
      events: { 'codeView.update': (html: string) => html.replace('a', 'b') },
    });
    ed.codeView.toggle();
    expect(ed.codeView.get()).toBe('<p>a</p>');
    ed.codeView.toggle();
    expect(ed.html.get()).toBe('<p>b</p>');
  });

  it('switches back from code view before a form submits', () => {
    document.body.innerHTML = '<form><textarea name="t"></textarea></form>';
    const ed = new Yahe('textarea');
    ed.codeView.toggle();
    ed.box.querySelector<HTMLTextAreaElement>('.yahe-code')!.value = '<p>sent</p>';
    ed.source.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(ed.codeView.isActive()).toBe(false);
    expect((ed.source as HTMLTextAreaElement).value).toBe('<p>sent</p>');
    ed.destroy();
  });

  it('fullscreen toggles a class and locks page scrolling; Escape leaves', () => {
    const ed = make('<p>a</p>');
    button(ed, 'fullscreen').click();
    expect(ed.fullscreen.isActive()).toBe(true);
    expect(ed.box.classList.contains('yahe--fullscreen')).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');
    expect(button(ed, 'fullscreen').getAttribute('aria-pressed')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(ed.fullscreen.isActive()).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });
});

describe('toolbar', () => {
  it('builds groups with separators from | and nested arrays', () => {
    const ed = make('', { toolbarButtons: ['bold', 'italic', '|', 'undo', ['redo', 'unknownCommand']] });
    const groups = ed.toolbarEl.querySelectorAll('.yahe-group');
    expect(groups).toHaveLength(3);
    expect(ed.toolbarEl.querySelectorAll('.yahe-separator')).toHaveLength(2);
    expect(ed.toolbarEl.querySelector('[data-cmd="unknownCommand"]')).toBeNull();
  });

  it('accepts Froala toolbar objects', () => {
    const ed = make('', {
      toolbarButtons: { moreText: { buttons: ['bold', 'italic'] }, moreRich: { buttons: ['insertLink'] } } as never,
    });
    expect(Array.from(ed.toolbarEl.querySelectorAll('.yahe-btn')).map((b) => (b as HTMLElement).dataset.cmd)).toEqual([
      'bold',
      'italic',
      'insertLink',
    ]);
  });

  it('leaves out buttons of disabled plugins', () => {
    const ed = make('', {
      pluginsEnabled: ['lists'],
      toolbarButtons: ['bold', 'formatUL', 'insertTable', 'insertLink'],
    });
    expect(Array.from(ed.toolbarEl.querySelectorAll('.yahe-btn')).map((b) => (b as HTMLElement).dataset.cmd)).toEqual([
      'bold',
      'formatUL',
    ]);
    const ed2 = make('', { pluginsDisabled: ['lists'], toolbarButtons: ['formatUL', 'insertTable'] });
    expect(ed2.toolbarEl.querySelectorAll('.yahe-btn')).toHaveLength(1);
    expect(ed2.commands.isEnabled('formatUL')).toBe(false);
  });

  it('hides an empty toolbar and can be shown, hidden, enabled and disabled', () => {
    const ed = make('', { toolbarButtons: [] });
    expect(ed.toolbarEl.hidden).toBe(true);
    ed.option('toolbarButtons', ['bold']);
    expect(ed.toolbarEl.hidden).toBe(false);
    ed.toolbar.hide();
    expect(ed.toolbarEl.hidden).toBe(true);
    ed.toolbar.show();
    ed.toolbar.disable();
    expect(button(ed, 'bold').disabled).toBe(true);
    ed.toolbar.enable();
    expect(button(ed, 'bold').disabled).toBe(false);
  });

  it('moves focus with arrow keys and keeps one tab stop', () => {
    const ed = make('', { toolbarButtons: ['bold', 'italic', 'underline'] });
    const [b, i, u] = Array.from(ed.toolbarEl.querySelectorAll<HTMLElement>('.yahe-btn'));
    expect([b.tabIndex, i.tabIndex, u.tabIndex]).toEqual([0, -1, -1]);
    b.focus();
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(i);
    expect([b.tabIndex, i.tabIndex]).toEqual([-1, 0]);
    i.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(u);
    u.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(b);
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.activeElement).toBe(ed.el);
  });

  it('puts the toolbar at the bottom or makes it sticky', () => {
    expect(make('', { toolbarBottom: true }).box.classList.contains('yahe--toolbar-bottom')).toBe(true);
    const sticky = make('', { toolbarSticky: true, toolbarStickyOffset: 56 });
    expect(sticky.box.classList.contains('yahe--sticky')).toBe(true);
    expect(sticky.box.style.getPropertyValue('--yahe-sticky-top')).toBe('56px');
  });

  it('shows shortcuts in tooltips', () => {
    const ed = make('');
    expect(button(ed, 'bold').title).toBe('Bold (Ctrl+B)');
  });
});

describe('options', () => {
  it('option() reads and changes options', () => {
    const ed = make('<p><br></p>');
    expect(ed.option('enter')).toBe('p');
    ed.option('placeholderText', 'Write!');
    expect(ed.box.querySelector('.yahe-placeholder')!.textContent).toBe('Write!');
    expect(ed.el.getAttribute('aria-placeholder')).toBe('Write!');
    ed.option('theme', 'dark');
    expect(ed.box.dataset.theme).toBe('dark');
    ed.option('heightMax', 250);
    expect(ed.wrapper.style.maxHeight).toBe('250px');
    ed.option('height', null);
    expect(ed.wrapper.style.height).toBe('');
    ed.option('enter', 'BR' as never);
    expect(ed.opts.enter).toBe('br');
    ed.option('spellcheck', false);
    expect(ed.el.getAttribute('spellcheck')).toBe('false');
    ed.option('charCounterCount', false);
    expect(ed.box.querySelector<HTMLElement>('.yahe-statusbar')!.hidden).toBe(true);
    ed.option('pluginsDisabled', ['fullscreen']);
    expect(ed.toolbarEl.querySelector('[data-cmd="fullscreen"]')).toBeNull();
  });

  it('setDefaults changes later editors', () => {
    const saved = { ...Yahe.DEFAULTS };
    Yahe.setDefaults({ placeholderText: 'Default text' });
    expect(make('').box.querySelector('.yahe-placeholder')!.textContent).toBe('Default text');
    Yahe.DEFAULTS = saved;
  });

  it('applies theme and direction', () => {
    expect(make('', { theme: 'auto' }).box.dataset.theme).toBe('auto');
    const rtl = make('', { direction: 'rtl' });
    expect(rtl.box.getAttribute('dir')).toBe('rtl');
    expect(rtl.el.getAttribute('dir')).toBe('rtl');
  });
});

describe('languages', () => {
  it('translates the UI with a registered language', () => {
    Yahe.registerLanguage(de);
    const ed = make('', { language: 'de' });
    expect(button(ed, 'bold').getAttribute('aria-label')).toBe('Fett');
    expect(ed.box.querySelector('.yahe-placeholder')!.textContent).toBe('Text eingeben');
    expect(ed.t('Something new')).toBe('Something new');
  });

  it('falls back from de-CH to de and accepts language objects', () => {
    Yahe.registerLanguage(de);
    expect(make('', { language: 'de-CH' }).t('Bold')).toBe('Fett');
    expect(make('', { language: { code: 'xx', direction: 'rtl', translation: { Bold: 'B!' } } }).t('Bold')).toBe('B!');
    expect(make('', { language: { code: 'xx', direction: 'rtl', translation: {} } }).box.getAttribute('dir')).toBe(
      'rtl',
    );
  });

  it('warns about unknown languages', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(make('', { language: 'tlh' }).t('Bold')).toBe('Bold');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('extending', () => {
  it('registers commands, icons and plugins', () => {
    Yahe.defineIcon('star', '<path d="M12 2l3 7h7l-6 4 2 7-6-4-6 4 2-7-6-4h7z"/>');
    const exec = vi.fn(function (this: Yahe) {
      this.html.insert('★');
    });
    Yahe.registerCommand('insertStar', { title: 'Star', icon: 'star', exec, plugin: 'stars' });
    Yahe.registerCommand('textOnly', { title: 'Text', label: 'Label', exec() {} });
    const init = vi.fn();
    const destroy = vi.fn();
    Yahe.registerPlugin('stars', () => ({ init, destroy }));
    const ed = make('<p>a</p>', { toolbarButtons: ['insertStar', 'textOnly'] });
    expect(init).toHaveBeenCalled();
    expect(button(ed, 'insertStar').innerHTML).toContain('M12 2l3 7');
    expect(button(ed, 'textOnly').textContent).toBe('Label');
    caret(ed, 'a');
    button(ed, 'insertStar').click();
    expect(ed.html.get()).toBe('<p>a★</p>');
    ed.destroy();
    expect(destroy).toHaveBeenCalled();
    const off = make('<p>a</p>', { pluginsEnabled: [], toolbarButtons: ['insertStar'] });
    expect(off.toolbarEl.querySelector('[data-cmd="insertStar"]')).toBeNull();
    delete Yahe.PLUGINS.stars;
  });

  it('dropdown commands with options build a menu', () => {
    const exec = vi.fn();
    Yahe.registerCommand('pick', {
      title: 'Pick',
      type: 'dropdown',
      options: { a: 'Apple', b: 'Banana' },
      value: () => 'b',
      exec,
    });
    const ed = make('<p>x</p>', { toolbarButtons: ['pick'] });
    caret(ed, 'x');
    const btn = button(ed, 'pick');
    btn.click();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const items = ed.box.querySelectorAll<HTMLElement>('.yahe-menu-item');
    expect(items[1].getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(items[1]);
    items[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(items[0]);
    items[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(ed.box.querySelector('.yahe-menu')).toBeNull();
    expect(document.activeElement).toBe(btn);
    btn.click();
    btn.click();
    expect(ed.box.querySelector('.yahe-menu')).toBeNull();
    btn.click();
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(ed.box.querySelector('.yahe-menu')).toBeNull();
    btn.click();
    ed.box.querySelector<HTMLElement>('.yahe-menu-item')!.click();
    expect(exec).toHaveBeenCalledWith('a');
  });
});

describe('character counter', () => {
  it('counts characters and shows the limit', () => {
    const ed = make('<p>hello</p>', { charCounterMax: 10 });
    expect(ed.charCounter.count()).toBe(5);
    expect(ed.box.querySelector('.yahe-counter')!.textContent).toBe('5 / 10');
  });

  it('blocks typing and pasting beyond the limit', () => {
    const exceeded = vi.fn();
    const ed = make('<p>12345</p>', { charCounterMax: 6, events: { 'charCounter.exceeded': exceeded } });
    caret(ed, '12345');
    const ok = new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true });
    ed.el.dispatchEvent(ok);
    expect(ok.defaultPrevented).toBe(false);
    const tooMuch = new InputEvent('beforeinput', { inputType: 'insertText', data: 'xy', cancelable: true });
    ed.el.dispatchEvent(tooMuch);
    expect(tooMuch.defaultPrevented).toBe(true);
    paste(ed, { 'text/plain': 'abc' });
    expect(ed.html.get()).toBe('<p>12345</p>');
    paste(ed, { 'text/html': '<b>abc</b>' });
    expect(ed.html.get()).toBe('<p>12345</p>');
    expect(exceeded).toHaveBeenCalledTimes(3);
  });

  it('can be hidden', () => {
    const ed = make('', { charCounterCount: false });
    expect(ed.box.querySelector<HTMLElement>('.yahe-statusbar')!.hidden).toBe(true);
  });
});

describe('word counter', () => {
  const words = (ed: ReturnType<typeof make>): HTMLElement => ed.box.querySelector<HTMLElement>('.yahe-word-counter')!;

  it('counts words across blocks, line breaks and inline markup', () => {
    const ed = make('<p>one two</p><p>three<br>four <strong>fi</strong>ve</p><ul><li>six</li></ul>');
    expect(ed.wordCounter.count()).toBe(6);
    expect(ed.wordCounter.wordCount()).toBe(6);
    expect(make('').wordCounter.count()).toBe(0);
    expect(make("<p>it's a well-known e-mail, 3.5 times!</p>").wordCounter.count()).toBe(6);
  });

  it('counts words in scripts written without spaces', () => {
    // Intl.Segmenter splits Japanese into words; without it the run counts as one.
    const n = make('<p>私は学生です</p>').wordCounter.count();
    expect(n).toBeGreaterThanOrEqual(1);
    if ('Segmenter' in Intl) {
      expect(n).toBeGreaterThan(1);
    }
  });

  it('is hidden by default and shown with wordCounterCount, also live', () => {
    const ed = make('<p>a b</p>', { charCounterCount: false });
    const bar = ed.box.querySelector<HTMLElement>('.yahe-statusbar')!;
    expect(bar.hidden).toBe(true);
    ed.option('wordCounterCount', true);
    expect(bar.hidden).toBe(false);
    expect(words(ed).hidden).toBe(false);
    expect(ed.box.querySelector<HTMLElement>('.yahe-counter')!.hidden).toBe(true);
    expect(words(ed).textContent).toBe('Words: 2');
    ed.option('pluginsDisabled', ['wordCounter']);
    expect(bar.hidden).toBe(true);
  });

  it('updates while typing and is translated', () => {
    Yahe.registerLanguage(de);
    const ed = make('<p>a</p>', { wordCounterCount: true, language: 'de' });
    caret(ed, 'a');
    type(ed, ' b');
    ed.updateUi();
    expect(words(ed).textContent).toBe('Wörter: 2');
    expect(ed.box.querySelector('.yahe-counter')!.textContent).toBe('3');
  });
});

describe('paste', () => {
  it('cleans pasted HTML', () => {
    const ed = make('<p>ab</p>');
    caret(ed, 'ab', 1);
    const e = paste(ed, {
      'text/html': '<p class="MsoNormal" id="x" style="mso-x: 1; color: red">W<o:p></o:p></p><script>bad()</script>',
      'text/plain': 'W',
    });
    expect(e.defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>a</p><p style="color: red">W</p><p>b</p>');
  });

  it('applies the paste filters', () => {
    const ed = make('<p>a</p>', {
      pasteDeniedTags: ['img'],
      pasteDeniedAttrs: ['style'],
      pasteAllowedStyleProps: ['font-weight'],
    });
    caret(ed, 'a');
    paste(ed, { 'text/html': '<span style="color: red">x</span><img src="/a.png"><em class="c">y</em>' });
    expect(ed.html.get()).toBe('<p>ax<em class="c">y</em></p>');
  });

  it('pastes plain text when asked or when there is no HTML', () => {
    const ed = make('<p>a</p>', { pastePlain: true });
    caret(ed, 'a');
    paste(ed, { 'text/html': '<b>bold</b>', 'text/plain': 'bold' });
    expect(ed.html.get()).toBe('<p>abold</p>');
  });

  it('drops images from pasted HTML when imagePaste is off', () => {
    const ed = make('<p>a</p>', { imagePaste: false });
    caret(ed, 'a');
    paste(ed, { 'text/html': 'x<img src="/a.png">' });
    expect(ed.html.get()).toBe('<p>ax</p>');
  });

  it('paste events can cancel and change the content', () => {
    const ed = make('<p>a</p>', { events: { 'paste.afterCleanup': (html: string) => html.toUpperCase() } });
    caret(ed, 'a');
    const after = vi.fn();
    ed.events.on('paste.after', after);
    paste(ed, { 'text/html': '<em>x</em>' });
    expect(ed.html.get()).toBe('<p>a<EM>X</EM></p>'.replace('<EM>X</EM>', '<em>X</em>'));
    expect(after).toHaveBeenCalled();
    ed.events.on('paste.before', () => false);
    paste(ed, { 'text/html': 'y' });
    expect(ed.html.get()).toBe('<p>a<em>X</em></p>');
  });

  it('does nothing in read-only mode', () => {
    const ed = make('<p>a</p>', { readOnly: true });
    const e = paste(ed, { 'text/plain': 'x' });
    expect(e.defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>a</p>');
  });
});

describe('drop', () => {
  const drop = (ed: Yahe, data: Record<string, string>, files: File[] = []): Event => {
    const e = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'dataTransfer', { value: { getData: (t: string) => data[t] ?? '', files } });
    ed.el.dispatchEvent(e);
    return e;
  };

  it('inserts sanitized HTML dropped from outside', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    const e = drop(ed, { 'text/html': '<b onclick="x">d</b>' });
    expect(e.defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<p>a<b>d</b></p>');
  });

  it('lets the browser move content inside the editor', async () => {
    const ed = make('<p>a</p>');
    ed.el.dispatchEvent(new Event('dragstart'));
    const e = drop(ed, { 'text/html': '<b>d</b>' });
    expect(e.defaultPrevented).toBe(false);
    ed.el.dispatchEvent(new Event('dragend'));
    await tick();
  });
});

describe('undo and the selected image', () => {
  it('selecting an image adds no undo step, and undo brings back no selection class', () => {
    const ed = make('<p>a<img src="/x.png"></p><p>b</p>');
    const img = (): HTMLImageElement => ed.el.querySelector('img')!;
    const steps = ed.historyStack.size;
    img().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    ed.undo.saveStep();
    expect(ed.historyStack.size).toBe(steps);
    ed.commands.exec('imageAlign', 'center');
    ed.undo.run();
    expect(ed.el.innerHTML).toBe('<p>a<img src="/x.png"></p><p>b</p>');
    expect(ed.undo.canDo()).toBe(false);
    ed.undo.redo();
    expect(img().classList.contains('yahe-img-selected')).toBe(false);
    expect(img().style.display).toBe('block');
  });
});
