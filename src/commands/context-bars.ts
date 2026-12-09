/**
 * The bars shown for the link, image, video or table under the caret.
 */
import { h } from '../dom';
import { arrowNavigation } from '../popup';
import { linkAt } from '../links';
import { currentCell } from '../table';
import { videoAt } from '../video';
import { Yahe } from '../yahe';

// ------------------------------------------------------------------ context bars (link, image, table)

/** Bars shown under a link, a selected image or a table cell. */
Yahe.registerPlugin(
  'contextBars',
  (editor) => {
    let target: Element | null = null;
    let dismissed: Element | null = null;
    const bar = (buttons: string[], label: string): HTMLElement => {
      const el = h('div', { class: 'yahe-context-bar', role: 'toolbar', 'aria-label': editor.t(label) });
      for (const name of buttons) {
        if (name === '|' || name === '-') {
          el.appendChild(h('span', { class: 'yahe-separator', role: 'separator' }));
          continue;
        }
        const def = Yahe.COMMANDS[name];
        if (!def || (def.plugin && !editor.pluginEnabled(def.plugin))) continue;
        if (name === 'linkStyle' && !Object.keys(editor.opts.linkStyles).length) continue;
        if (
          (name === 'tableStyle' && !Object.keys(editor.opts.tableStyles).length) ||
          (name === 'tableCellStyle' && !Object.keys(editor.opts.tableCellStyles).length)
        )
          continue;
        el.appendChild(editor.createButton(name, def));
      }
      arrowNavigation(el, '.yahe-btn', true);
      return el;
    };
    const refresh = (): void => {
      if (editor.edit.isDisabled() || editor.codeView.isActive() || editor.isDestroyed) {
        if (target) {
          target = null;
          editor.popups.close('context');
        }
        return;
      }
      const range = editor.range();
      const inEditor =
        editor.el.contains(range.startContainer) &&
        (editor.el.ownerDocument.activeElement === editor.el ||
          editor.popups.isOpen('menu') ||
          editor.box.contains(editor.el.ownerDocument.activeElement));
      let next: Element | null = null;
      let kind = '';
      if (editor.selectedImage && editor.pluginEnabled('image')) {
        next = editor.selectedImage;
        kind = 'image';
      } else if (inEditor && editor.pluginEnabled('video') && videoAt(editor, range)) {
        next = videoAt(editor, range);
        kind = 'video';
      } else if (inEditor && editor.pluginEnabled('link') && linkAt(editor, range)) {
        next = linkAt(editor, range);
        kind = 'link';
      } else if (inEditor && editor.pluginEnabled('table') && currentCell(editor)) {
        next = currentCell(editor);
        kind = 'table';
      }
      // A bar closed with Escape stays closed until the caret leaves its element.
      if (dismissed && next !== dismissed) {
        dismissed = null;
      }
      if (next && next === dismissed) {
        return;
      }
      if (next === target) {
        if (target) editor.popups.position('context');
        return;
      }
      // Keep a menu opened from the bar alive while it is open.
      if (editor.popups.isOpen('menu') && editor.popups.element('context')?.contains(editor.popups.anchor('menu'))) {
        return;
      }
      if (!next) {
        target = null;
        editor.popups.close('context');
        return;
      }
      const buttons =
        kind === 'image'
          ? ['imageReplace', 'imageAlign', 'imageCaption', 'imageAlt', 'imageSize', '|', 'imageRemove']
          : kind === 'video'
            ? ['videoAlign', '|', 'videoRemove']
            : kind === 'link'
              ? ['linkOpen', 'linkEdit', 'linkStyle', 'linkRemove']
              : editor.opts.tableEditButtons;
      const el = bar(buttons, { image: 'Image', video: 'Video', link: 'Link' }[kind] ?? 'Table');
      const shown = next;
      // The table bar goes below the table, not the cell, so it does not cover the next row.
      const anchor = kind === 'table' ? (next.closest('table') ?? next) : next;
      // Closing the previous bar (inside show) must not forget the new target.
      editor.popups.show('context', el, anchor, kind, () => {
        if (target === shown) {
          target = null;
        }
      });
      target = next;
      editor.updateUi();
    };
    editor.events.on('ui.refresh', refresh);
    editor.events.on('image.selected', refresh);
    editor.events.on('image.deselected', refresh);
    const onScroll = (): void => editor.popups.position('context');
    editor.wrapper.addEventListener('scroll', onScroll);
    // Capture phase: runs before the editor's own Escape handler closes the bar (and forgets its target).
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && target && editor.popups.isOpen('context')) {
        dismissed = target;
      }
    };
    // Clicking brings a dismissed bar back.
    const onMouseDown = (): void => {
      dismissed = null;
    };
    editor.el.addEventListener('keydown', onKeyDown, true);
    editor.el.addEventListener('mousedown', onMouseDown);
    return {
      destroy() {
        editor.wrapper.removeEventListener('scroll', onScroll);
        editor.el.removeEventListener('keydown', onKeyDown, true);
        editor.el.removeEventListener('mousedown', onMouseDown);
      },
    };
  },
  true,
);

Yahe.registerCommand('linkStyle', {
  title: 'Style',
  icon: 'tableCellStyle',
  type: 'dropdown',
  plugin: 'link',
  options() {
    return this.opts.linkStyles;
  },
  value() {
    const a = linkAt(this);
    return (
      Object.keys(this.opts.linkStyles).find((cls) => cls.split(/\s+/).every((c) => a?.classList.contains(c))) ?? ''
    );
  },
  exec(value) {
    const a = linkAt(this);
    if (!a || !value) return;
    const classes = value.split(/\s+/);
    const on = classes.every((c) => a.classList.contains(c));
    if (!this.opts.linkMultipleStyles) {
      for (const other of Object.keys(this.opts.linkStyles)) a.classList.remove(...other.split(/\s+/));
    }
    if (on) {
      a.classList.remove(...classes);
    } else {
      a.classList.add(...classes);
    }
    if (!a.getAttribute('class')) a.removeAttribute('class');
  },
});
