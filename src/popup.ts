/**
 * Popups of the editor: dropdown menus and forms opened from toolbar buttons (`menu`), and the contextual
 * bars shown for a link, an image or a table under the caret (`context`). Both are positioned inside the
 * editor container, below their anchor.
 */
import { h } from './dom';
import { trustedHtml } from './trusted';

export type PopupSlot = 'menu' | 'context';

interface OpenPopup {
  el: HTMLElement;
  anchor: Element;
  onClose?: () => void;
  kind: string;
}

export class PopupManager {
  private open: Partial<Record<PopupSlot, OpenPopup>> = {};
  private readonly onDocMouseDown = (e: MouseEvent): void => {
    const menu = this.open.menu;
    if (menu && !menu.el.contains(e.target as Node) && !menu.anchor.contains(e.target as Node)) {
      this.close('menu');
    }
  };

  /**
   * @param container element the popups are placed in (positioned)
   * @param viewport scrolling element whose visible area a context bar must stay inside
   */
  constructor(
    private readonly container: HTMLElement,
    private readonly viewport?: HTMLElement,
  ) {
    container.ownerDocument.addEventListener('mousedown', this.onDocMouseDown, true);
  }

  /** Shows `el` in a slot, below `anchor`. Replaces whatever was open in that slot. */
  show(slot: PopupSlot, el: HTMLElement, anchor: Element, kind: string, onClose?: () => void): HTMLElement {
    this.close(slot);
    el.classList.add('yahe-popup', `yahe-popup--${slot}`);
    el.dataset.kind = kind;
    this.container.appendChild(el);
    this.open[slot] = { el, anchor, onClose, kind };
    this.position(slot);
    if (slot === 'menu') {
      anchor.setAttribute('aria-expanded', 'true');
    }
    return el;
  }

  /** Re-positions a popup (after the content scrolled or changed). */
  position(slot: PopupSlot): void {
    const p = this.open[slot];
    if (!p) {
      return;
    }
    const box = this.container.getBoundingClientRect();
    const rect = p.anchor.getBoundingClientRect();
    const el = p.el;
    let top = rect.bottom - box.top + 4;
    if (slot === 'context' && this.viewport) {
      // A tall anchor (a long table) must not push its bar out of the visible area.
      const visibleBottom = this.viewport.getBoundingClientRect().bottom - box.top - el.offsetHeight - 4;
      top = Math.min(top, Math.max(visibleBottom, rect.top - box.top));
    }
    el.style.top = `${top}px`;
    const width = el.offsetWidth;
    let left = rect.left - box.left;
    if (slot === 'context') {
      left = rect.left - box.left + rect.width / 2 - width / 2;
    }
    const max = Math.max(0, box.width - width - 4);
    el.style.left = `${Math.max(4, Math.min(left, max))}px`;
  }

  close(slot: PopupSlot): void {
    const p = this.open[slot];
    if (!p) {
      return;
    }
    delete this.open[slot];
    p.el.remove();
    if (slot === 'menu') {
      p.anchor.setAttribute('aria-expanded', 'false');
    }
    p.onClose?.();
  }

  closeAll(): void {
    this.close('menu');
    this.close('context');
  }

  isOpen(slot: PopupSlot, kind?: string): boolean {
    const p = this.open[slot];
    return !!p && (kind === undefined || p.kind === kind);
  }

  element(slot: PopupSlot): HTMLElement | null {
    return this.open[slot]?.el ?? null;
  }

  anchor(slot: PopupSlot): Element | null {
    return this.open[slot]?.anchor ?? null;
  }

  destroy(): void {
    this.closeAll();
    this.container.ownerDocument.removeEventListener('mousedown', this.onDocMouseDown, true);
  }
}

/**
 * Arrow-key navigation between the focusable items of a container (a menu, a toolbar, a grid):
 * moves focus with ArrowUp/Down (or Left/Right if `horizontal`), Home and End.
 */
export function arrowNavigation(container: HTMLElement, selector: string, horizontal = false, columns = 0): void {
  container.addEventListener('keydown', (e) => {
    const items = Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => !el.hasAttribute('disabled') && !el.closest('[hidden]'),
    );
    const i = items.indexOf(e.target as HTMLElement);
    if (i < 0) {
      return;
    }
    let next = -1;
    const prevKey = horizontal ? 'ArrowLeft' : 'ArrowUp';
    const nextKey = horizontal ? 'ArrowRight' : 'ArrowDown';
    if (columns > 0) {
      if (e.key === 'ArrowLeft') next = i - 1;
      else if (e.key === 'ArrowRight') next = i + 1;
      else if (e.key === 'ArrowUp') next = i - columns;
      else if (e.key === 'ArrowDown') next = i + columns;
    } else if (e.key === prevKey) {
      next = (i - 1 + items.length) % items.length;
    } else if (e.key === nextKey) {
      next = (i + 1) % items.length;
    }
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = items.length - 1;
    if (next >= 0 && next < items.length) {
      e.preventDefault();
      items[next].focus();
    }
  });
}

/** A menu of choices. `checked` marks the current one; `icons` shows icons instead of/before labels. */
export function buildMenu(
  entries: Array<{ value: string; label: string; html?: string; checked?: boolean; title?: string }>,
  onPick: (value: string) => void,
  label: string,
): HTMLElement {
  const menu = h('div', { role: 'menu', 'aria-label': label, class: 'yahe-menu' });
  for (const entry of entries) {
    const item = h('button', {
      type: 'button',
      role: 'menuitemradio',
      class: 'yahe-menu-item',
      'aria-checked': entry.checked ? 'true' : 'false',
      'data-value': entry.value,
      title: entry.title,
      tabindex: '-1',
    });
    item.innerHTML = trustedHtml(entry.html ?? '');
    if (!entry.html) {
      item.textContent = entry.label;
    }
    item.addEventListener('mousedown', (e) => e.preventDefault());
    item.addEventListener('click', () => onPick(entry.value));
    menu.appendChild(item);
  }
  arrowNavigation(menu, '.yahe-menu-item');
  return menu;
}
