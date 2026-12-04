import { caret, key, make, menu, select } from './helpers';

const shown = (ed: ReturnType<typeof make>): boolean => ed.toolbarEl.classList.contains('yahe-toolbar--shown');

describe('inline toolbar', () => {
  it('is off by default', () => {
    const ed = make('<p>hello</p>');
    expect(ed.box.classList.contains('yahe--inline')).toBe(false);
  });

  it('shows over a selection and hides for a caret', () => {
    const ed = make('<p>hello world</p>', { toolbarInline: true });
    expect(ed.box.classList.contains('yahe--inline')).toBe(true);
    expect(shown(ed)).toBe(false);
    ed.el.focus();
    select(ed, 'world');
    ed.updateUi();
    expect(shown(ed)).toBe(true);
    caret(ed, 'hello');
    ed.updateUi();
    expect(shown(ed)).toBe(false);
  });

  it('shows at the caret with toolbarVisibleWithoutSelection', () => {
    const ed = make('<p>hello</p>', { toolbarInline: true, toolbarVisibleWithoutSelection: true });
    ed.el.focus();
    caret(ed, 'he');
    ed.updateUi();
    expect(shown(ed)).toBe(true);
  });

  it('runs commands on the selection and stays while its menu is open', () => {
    const ed = make('<p>hello world</p>', { toolbarInline: true });
    ed.el.focus();
    select(ed, 'world');
    ed.updateUi();
    ed.toolbarEl.querySelector<HTMLElement>('[data-cmd="bold"]')!.click();
    expect(ed.html.get()).toBe('<p>hello <strong>world</strong></p>');
    ed.toolbarEl.querySelector<HTMLElement>('[data-cmd="paragraphFormat"]')!.click();
    expect(menu(ed)).toBeTruthy();
    ed.updateUi();
    expect(shown(ed)).toBe(true);
  });

  it('hides on Escape until the selection changes, and comes back with Alt+F10', () => {
    const ed = make('<p>hello world</p>', { toolbarInline: true });
    ed.el.focus();
    select(ed, 'world');
    ed.updateUi();
    key(ed, 'Escape');
    expect(shown(ed)).toBe(false);
    ed.updateUi();
    expect(shown(ed)).toBe(false);
    key(ed, 'F10', { altKey: true });
    expect(shown(ed)).toBe(true);
    expect(ed.toolbarEl.contains(document.activeElement)).toBe(true);
    ed.el.focus();
    select(ed, 'hello');
    ed.updateUi();
    expect(shown(ed)).toBe(true);
  });

  it('hides when the focus leaves the editor, and sits at the top in the code view', async () => {
    const ed = make('<p>hello world</p>', { toolbarInline: true });
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    ed.el.focus();
    select(ed, 'world');
    ed.updateUi();
    outside.focus();
    ed.box.dispatchEvent(new FocusEvent('focusout'));
    await new Promise((r) => setTimeout(r, 0));
    expect(shown(ed)).toBe(false);

    ed.codeView.toggle();
    expect(shown(ed)).toBe(true);
    expect(ed.toolbarEl.style.top).toBe('');
  });

  it('does not show for a selected image', () => {
    const ed = make('<p>a<img src="/x.png" alt="">b</p>', { toolbarInline: true });
    ed.el.focus();
    ed.selectImage(ed.el.querySelector('img')!);
    ed.updateUi();
    expect(shown(ed)).toBe(false);
  });
});
