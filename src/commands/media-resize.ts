/**
 * The resize handle of the selected image or video.
 */
import { h } from '../dom';
import { videoAt } from '../video';
import { Yahe } from '../yahe';

// ------------------------------------------------------------------ resize handle

/** Gives an image a new width in px (as a style, so it stays when the image's natural size changes). */
function resizeImage(img: HTMLImageElement, width: number): void {
  img.style.width = `${width}px`;
  img.removeAttribute('width');
  img.removeAttribute('height');
  img.style.removeProperty('height');
}

/**
 * Gives a video a new width in px and the height of the same aspect ratio. Both go into the attributes, which the
 * sanitizer keeps (a size in the style would be dropped unless `htmlAllowedStyleProps` allows it).
 */
function resizeVideo(frame: HTMLIFrameElement, width: number, ratio: number): void {
  frame.setAttribute('width', String(width));
  frame.setAttribute('height', String(Math.round(width * ratio)));
  frame.style.removeProperty('width');
  frame.style.removeProperty('height');
  if (!frame.getAttribute('style')) frame.removeAttribute('style');
}

/**
 * Height ÷ width of a video: from its attributes, else as shown, else 16:9. The attributes come first: in an editor
 * narrower than the video, `max-width` shrinks only the width that is shown, not the height.
 */
function aspectRatio(frame: HTMLIFrameElement): number {
  const w = Number(frame.getAttribute('width'));
  const h = Number(frame.getAttribute('height'));
  if (w > 0 && h > 0) return h / w;
  const r = frame.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r.height / r.width : 9 / 16;
}

Yahe.registerPlugin(
  'imageResize',
  (editor) => {
    const images = editor.opts.imageResize && editor.pluginEnabled('image');
    const videos = editor.opts.videoResize && editor.pluginEnabled('video');
    if (!images && !videos) {
      return;
    }
    /** The element the handle resizes: the selected image, else the selected video. */
    const target = (): HTMLImageElement | HTMLIFrameElement | null => {
      if (images && editor.selectedImage?.isConnected) return editor.selectedImage;
      if (!videos || editor.edit.isDisabled() || editor.codeView.isActive()) return null;
      return videoAt(editor);
    };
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
      try {
        handle.setPointerCapture?.(e.pointerId);
      } catch {
        // No such active pointer (a synthetic event, or the pointer is already up): drag without capture.
      }
      const startX = e.clientX;
      const startW = el.getBoundingClientRect().width || Number(el.getAttribute('width')) || 0;
      const ratio = el.tagName === 'IFRAME' ? aspectRatio(el as HTMLIFrameElement) : 0;
      const maxW = editor.el.clientWidth || Infinity;
      editor.undo.saveStep();
      const move = (ev: PointerEvent): void => {
        const dir = editor.box.getAttribute('dir') === 'rtl' ? -1 : 1;
        const width = Math.round(Math.max(20, Math.min(maxW, startW + (ev.clientX - startX) * dir)));
        if (el.tagName === 'IFRAME') {
          resizeVideo(el as HTMLIFrameElement, width, ratio);
        } else {
          resizeImage(el as HTMLImageElement, width);
        }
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
