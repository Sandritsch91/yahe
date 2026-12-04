/**
 * The resize handle of the selected image.
 */
import { h } from '../dom';
import { Yahe } from '../yahe';

// ------------------------------------------------------------------ resize handle

/** Gives an image a new width in px (as a style, so it stays when the image's natural size changes). */
function resizeImage(img: HTMLImageElement, width: number): void {
  img.style.width = `${width}px`;
  img.removeAttribute('width');
  img.removeAttribute('height');
  img.style.removeProperty('height');
}

Yahe.registerPlugin(
  'imageResize',
  (editor) => {
    if (!editor.opts.imageResize || !editor.pluginEnabled('image')) {
      return;
    }
    /** The element the handle resizes. */
    const target = (): HTMLImageElement | null => (editor.selectedImage?.isConnected ? editor.selectedImage : null);
    const handle = h('span', { class: 'yahe-resize-handle', 'aria-hidden': 'true', hidden: true });
    editor.box.appendChild(handle);
    const place = (): void => {
      const el = target();
      if (!el) {
        handle.hidden = true;
        return;
      }
      const box = editor.box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      handle.hidden = false;
      handle.style.left = `${r.right - box.left - 6}px`;
      handle.style.top = `${r.bottom - box.top - 6}px`;
    };
    handle.addEventListener('pointerdown', (e) => {
      const el = target();
      if (!el) return;
      e.preventDefault();
      handle.setPointerCapture?.(e.pointerId);
      const startX = e.clientX;
      const startW = el.getBoundingClientRect().width;
      const maxW = editor.el.clientWidth || Infinity;
      editor.undo.saveStep();
      const move = (ev: PointerEvent): void => {
        const dir = editor.box.getAttribute('dir') === 'rtl' ? -1 : 1;
        resizeImage(el, Math.round(Math.max(20, Math.min(maxW, startW + (ev.clientX - startX) * dir))));
        place();
        editor.popups.position('context');
      };
      const up = (): void => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        editor.contentChanged();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    });
    editor.events.on('image.selected', place);
    editor.events.on('image.deselected', place);
    editor.events.on('ui.refresh', place);
    return {
      destroy() {
        handle.remove();
      },
    };
  },
  true,
);
