/**
 * `toolbarMore`: a "More" button at the end of the toolbar's first line. The groups that do not fit on that line
 * move into a row below it, which the button shows and hides.
 */
import { h } from './dom';
import { iconSvg } from './icons';
import { trustedHtml } from './trusted';

export class ToolbarMore {
  /** The "More" button. */
  readonly button: HTMLButtonElement;
  private readonly toolbar: HTMLElement;
  private readonly group: HTMLElement;
  private readonly row: HTMLElement;
  private readonly observer: ResizeObserver | null = null;
  private width = -1;
  private destroyed = false;

  /** Adds the button and the row to the end of a built toolbar and fits it. */
  constructor(toolbar: HTMLElement, label: string, icon: string) {
    this.toolbar = toolbar;
    const id = `yahe-more-${Math.random().toString(36).slice(2, 8)}`;
    this.button = h('button', {
      type: 'button',
      class: 'yahe-btn yahe-btn--more',
      title: label,
      'aria-label': label,
      'aria-expanded': 'false',
      'aria-controls': id,
      tabindex: '-1',
    });
    this.button.innerHTML = trustedHtml(iconSvg(icon));
    this.button.addEventListener('click', () => this.toggle());
    this.group = h('div', { class: 'yahe-group yahe-group--more', hidden: true }, this.button);
    this.row = h('div', {
      class: 'yahe-toolbar-more',
      id,
      role: 'group',
      'aria-label': label,
      hidden: true,
    });
    toolbar.append(this.group, this.row);
    if (typeof ResizeObserver === 'function') {
      // Refit when the width changes (window resize, fullscreen, a layout change around the editor).
      // Refitting changes the toolbar's height: do it in the next frame, not inside the observer's callback
      // (which would make the browser report a "ResizeObserver loop" error).
      this.observer = new ResizeObserver(() => {
        requestAnimationFrame(() => {
          if (!this.destroyed && toolbar.clientWidth !== this.width) this.fit();
        });
      });
      this.observer.observe(toolbar);
    }
    this.fit();
  }

  /**
   * Moves the groups that do not fit on the first line into the "More" row, from the end, and shows the "More"
   * button while there are any.
   */
  fit(): void {
    const { toolbar, row, group: moreGroup } = this;
    this.width = toolbar.clientWidth;
    for (const node of Array.from(row.childNodes)) {
      toolbar.insertBefore(node, moreGroup);
    }
    moreGroup.hidden = true;
    const main = Array.from(toolbar.children).filter(
      (c) => c.classList.contains('yahe-group') && c !== moreGroup,
    ) as HTMLElement[];
    const wraps = (els: HTMLElement[]): boolean => els.some((el) => el.offsetTop > els[0].offsetTop);
    if (main.length < 2 || !wraps(main)) {
      this.toggle(false);
      return;
    }
    moreGroup.hidden = false;
    while (main.length > 1 && wraps([...main, moreGroup])) {
      const last = main.pop()!;
      const separator = last.previousElementSibling;
      row.prepend(last);
      if (separator?.classList.contains('yahe-separator')) {
        row.prepend(separator);
      }
    }
    this.toggle(!row.hidden);
  }

  /** Opens or closes the "More" row. */
  toggle(open = !!this.row.hidden): void {
    this.row.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
    this.button.classList.toggle('yahe-btn--active', open);
    // The toolbar's tab stop must not be left on a button that is now hidden.
    const buttons = Array.from(this.toolbar.querySelectorAll<HTMLButtonElement>('.yahe-btn'));
    const stop = buttons.find((b) => b.tabIndex === 0);
    if (stop?.closest('[hidden]')) {
      stop.tabIndex = -1;
      (buttons.find((b) => !b.disabled && !b.closest('[hidden]')) ?? this.button).tabIndex = 0;
    }
  }

  /** Stops watching the toolbar's width. */
  destroy(): void {
    this.destroyed = true;
    this.observer?.disconnect();
  }
}
