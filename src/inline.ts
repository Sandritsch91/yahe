/**
 * Inline toolbar (option `toolbarInline`): instead of sitting above the content, the toolbar floats over the
 * selected text and is hidden while there is no selection (unless `toolbarVisibleWithoutSelection`).
 */
import { getRange } from './selection';
import { videoAt } from './video';
import { Yahe } from './yahe';

/** Where the inline toolbar points to: the selection, or the line of the caret when the range has no box. */
function selectionRect(range: Range): DOMRect | null {
  // (Not every DOM implementation has these on ranges.)
  const rect = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null;
  if (rect && (rect.width || rect.height)) {
    return rect;
  }
  const first = typeof range.getClientRects === 'function' ? range.getClientRects()[0] : undefined;
  if (first) {
    return first;
  }
  const node = range.startContainer;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return el?.getBoundingClientRect() ?? null;
}

const rangeKey = (r: Range): string =>
  [r.startOffset, r.endOffset, r.startContainer.textContent, r.endContainer.textContent].join('|');

Yahe.registerPlugin(
  'inlineToolbar',
  (editor) => {
    if (!editor.opts.toolbarInline) {
      return {};
    }
    const { box, toolbarEl, el } = editor;
    const doc = box.ownerDocument;
    box.classList.add('yahe--inline');
    let mouseDown = false;
    // Escape hides the toolbar until the selection changes.
    let dismissed: string | null = null;

    const shown = (): boolean => toolbarEl.classList.contains('yahe-toolbar--shown');

    const hide = (): void => {
      if (!shown()) return;
      toolbarEl.classList.remove('yahe-toolbar--shown');
      // A menu opened from the toolbar goes with it.
      if (editor.popups.isOpen('menu') && toolbarEl.contains(editor.popups.anchor('menu'))) {
        editor.popups.close('menu');
      }
    };

    const showAt = (range: Range): void => {
      const rect = selectionRect(range);
      if (!rect) {
        hide();
        return;
      }
      toolbarEl.classList.add('yahe-toolbar--shown');
      const outer = box.getBoundingClientRect();
      const height = toolbarEl.offsetHeight;
      const width = toolbarEl.offsetWidth;
      // Above the selection; below it when there is no room above in the window.
      const above = rect.top - height - 8;
      const top = above >= 0 ? above - outer.top : rect.bottom + 8 - outer.top;
      const left = rect.left - outer.left + rect.width / 2 - width / 2;
      toolbarEl.style.top = `${top}px`;
      toolbarEl.style.left = `${Math.max(4, Math.min(left, outer.width - width - 4))}px`;
    };

    const refresh = (force = false): void => {
      if (editor.isDestroyed) return;
      if (editor.codeView.isActive()) {
        // In the code view the toolbar sits at the top as usual, so the view can be switched back.
        toolbarEl.classList.add('yahe-toolbar--shown');
        toolbarEl.style.top = '';
        toolbarEl.style.left = '';
        return;
      }
      const active = doc.activeElement;
      // Working in the toolbar or one of its menus: keep it where it is.
      if (shown() && active !== el && box.contains(active)) return;
      if (editor.popups.isOpen('menu') && toolbarEl.contains(editor.popups.anchor('menu'))) return;
      const range = getRange(el);
      if (active !== el || mouseDown || !range) {
        hide();
        return;
      }
      const key = rangeKey(range);
      if (dismissed !== null && dismissed !== key) {
        dismissed = null;
      }
      const wanted =
        force ||
        (dismissed === null &&
          (!range.collapsed || editor.opts.toolbarVisibleWithoutSelection) &&
          !editor.selectedImage &&
          !videoAt(editor, range));
      if (wanted) {
        showAt(range);
      } else {
        hide();
      }
    };

    const onMouseDown = (): void => {
      mouseDown = true;
      hide();
    };
    const onMouseUp = (): void => {
      if (!mouseDown) return;
      mouseDown = false;
      // Let the browser finish the selection first.
      setTimeout(() => refresh(), 0);
    };
    const onFocusOut = (): void => {
      setTimeout(() => {
        if (!box.contains(doc.activeElement)) hide();
      }, 0);
    };
    const onScroll = (): void => {
      if (shown()) refresh();
    };
    editor.events.on('ui.refresh', () => refresh());
    editor.events.on('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && shown() && !editor.popups.isOpen('menu') && !editor.popups.isOpen('context')) {
        const range = getRange(el);
        dismissed = range ? rangeKey(range) : null;
        hide();
        return false;
      }
      if (e.altKey && e.key === 'F10') {
        // Alt+F10 moves to the toolbar: show it at the caret first.
        dismissed = null;
        const range = getRange(el);
        if (range) showAt(range);
      }
      return undefined;
    });
    el.addEventListener('mousedown', onMouseDown);
    doc.addEventListener('mouseup', onMouseUp);
    box.addEventListener('focusout', onFocusOut);
    editor.wrapper.addEventListener('scroll', onScroll);
    doc.defaultView?.addEventListener('scroll', onScroll, true);
    doc.defaultView?.addEventListener('resize', onScroll);
    return {
      destroy() {
        el.removeEventListener('mousedown', onMouseDown);
        doc.removeEventListener('mouseup', onMouseUp);
        box.removeEventListener('focusout', onFocusOut);
        editor.wrapper.removeEventListener('scroll', onScroll);
        doc.defaultView?.removeEventListener('scroll', onScroll, true);
        doc.defaultView?.removeEventListener('resize', onScroll);
      },
    };
  },
  true,
);
