import { make } from './helpers';

/** jsdom has no layout: lay the toolbar's groups out in lines of `width` px, 30 px per button. */
function fakeLayout(width: number): () => void {
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop')!;
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get(this: HTMLElement) {
      const toolbar = this.parentElement;
      if (!toolbar?.classList.contains('yahe-toolbar')) return 0;
      let x = 0;
      let line = 0;
      for (const item of Array.from(toolbar.children) as HTMLElement[]) {
        if (item.hidden || item.classList.contains('yahe-toolbar-more')) continue;
        const w = item.classList.contains('yahe-group') ? item.children.length * 30 : 9;
        if (x + w > width && x > 0) {
          line++;
          x = 0;
        }
        if (item === this) return line * 30;
        x += w;
      }
      return 0;
    },
  });
  return () => Object.defineProperty(HTMLElement.prototype, 'offsetTop', original);
}

const BUTTONS = [
  ['bold', 'italic', 'underline'],
  ['formatUL', 'formatOL'],
  ['quote', 'insertHR'],
  ['undo', 'redo'],
];
const mainCmds = (ed: ReturnType<typeof make>): string[] =>
  Array.from(ed.toolbarEl.querySelectorAll<HTMLElement>(':scope > .yahe-group [data-cmd]')).map((b) => b.dataset.cmd!);
const moreCmds = (ed: ReturnType<typeof make>): string[] =>
  Array.from(ed.toolbarEl.querySelectorAll<HTMLElement>('.yahe-toolbar-more [data-cmd]')).map((b) => b.dataset.cmd!);

describe('toolbarMore', () => {
  let restore: () => void = () => undefined;
  afterEach(() => restore());

  it('is off by default: the toolbar wraps', () => {
    restore = fakeLayout(200);
    const ed = make('', { toolbarButtons: BUTTONS });
    expect(ed.toolbarEl.querySelector('.yahe-btn--more')).toBeNull();
    expect(mainCmds(ed)).toHaveLength(9);
  });

  it('shows no More button when everything fits', () => {
    restore = fakeLayout(1000);
    const ed = make('', { toolbarButtons: BUTTONS, toolbarMore: true });
    expect(ed.toolbarEl.querySelector<HTMLElement>('.yahe-group--more')!.hidden).toBe(true);
    expect(moreCmds(ed)).toEqual([]);
  });

  it('moves the groups that do not fit into the More row, which the button opens', () => {
    restore = fakeLayout(200);
    const ed = make('', { toolbarButtons: BUTTONS, toolbarMore: true });
    // 3 + 2 buttons and a separator fit next to the More button; the rest moves.
    expect(mainCmds(ed)).toEqual(['bold', 'italic', 'underline', 'formatUL', 'formatOL']);
    expect(moreCmds(ed)).toEqual(['quote', 'insertHR', 'undo', 'redo']);
    const more = ed.toolbarEl.querySelector<HTMLButtonElement>('.yahe-btn--more')!;
    const row = ed.toolbarEl.querySelector<HTMLElement>('.yahe-toolbar-more')!;
    expect(row.hidden).toBe(true);
    expect(more.getAttribute('aria-controls')).toBe(row.id);
    more.click();
    expect(row.hidden).toBe(false);
    expect(more.getAttribute('aria-expanded')).toBe('true');

    // The buttons in the row work like the others.
    ed.el.focus();
    row.querySelector<HTMLElement>('[data-cmd="insertHR"]')!.click();
    expect(ed.html.get()).toContain('<hr>');
    more.click();
    expect(row.hidden).toBe(true);
  });

  it('keeps the tab stop on a visible button and skips hidden ones with the arrow keys', () => {
    restore = fakeLayout(200);
    const ed = make('<p>a</p>', {
      toolbarButtons: [
        ['quote', 'insertHR'],
        ['bold', 'italic', 'underline'],
        ['formatUL', 'formatOL'],
      ],
      toolbarMore: true,
    });
    const stop = ed.toolbarEl.querySelector<HTMLElement>('.yahe-btn[tabindex="0"]')!;
    expect(stop.closest('[hidden]')).toBeNull();
    const visible = Array.from(ed.toolbarEl.querySelectorAll<HTMLElement>('.yahe-btn')).filter(
      (b) => !b.closest('[hidden]'),
    );
    visible[visible.length - 2].focus();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(ed.toolbarEl.querySelector('.yahe-btn--more'));
  });

  it('is rebuilt with option(), and the More button follows toolbar.disable()', () => {
    restore = fakeLayout(200);
    const ed = make('', { toolbarButtons: BUTTONS });
    ed.option('toolbarMore', true);
    expect(moreCmds(ed).length).toBeGreaterThan(0);
    ed.toolbar.disable();
    ed.toolbar.enable();
    expect(ed.toolbarEl.querySelector<HTMLButtonElement>('.yahe-btn--more')!.disabled).toBe(false);
  });
});
