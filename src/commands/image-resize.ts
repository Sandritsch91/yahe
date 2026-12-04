/**
 * The resize handle of the selected image.
 */
import { h } from '../dom';
import { Yahe } from '../yahe';

// ------------------------------------------------------------------ image resize handle

Yahe.registerPlugin(
  'imageResize',
  (editor) => {
    if (!editor.opts.imageResize || !editor.pluginEnabled('image')) {
      return;
    }
    const handle = h('span', { class: 'yahe-resize-handle', 'aria-hidden': 'true', hidden: true });
    editor.box.appendChild(handle);
    const place = (): void => {
      const img = editor.selectedImage;
      if (!img?.isConnected) {
        handle.hidden = true;
        return;
      }
      const box = editor.box.getBoundingClientRect();
      const r = img.getBoundingClientRect();
      handle.hidden = false;
      handle.style.left = `${r.right - box.left - 6}px`;
      handle.style.top = `${r.bottom - box.top - 6}px`;
    };
    handle.addEventListener('pointerdown', (e) => {
      const img = editor.selectedImage;
      if (!img) return;
      e.preventDefault();
      handle.setPointerCapture?.(e.pointerId);
      const startX = e.clientX;
      const startW = img.getBoundingClientRect().width;
      const maxW = editor.el.clientWidth || Infinity;
      editor.undo.saveStep();
      const move = (ev: PointerEvent): void => {
        const dir = editor.box.getAttribute('dir') === 'rtl' ? -1 : 1;
        const w = Math.round(Math.max(20, Math.min(maxW, startW + (ev.clientX - startX) * dir)));
        img.style.width = `${w}px`;
        img.removeAttribute('width');
        img.removeAttribute('height');
        img.style.removeProperty('height');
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
