/**
 * Moving images and videos by dragging them (plugin `mediaMove`, options `imageMove` and `videoMove`). The editor
 * moves them itself instead of leaving it to the browser's drag and drop: a captioned image moves with its
 * `<figure>`, a video with the paragraph it stands in, and videos (which take no pointer events while editing)
 * can be dragged at all. An image without a caption goes where the text caret would go; a figure or a video goes
 * between blocks.
 */
import { fillEmpty, h, hasContent } from '../dom';
import { selectVideo, videoAt } from '../video';
import { Yahe } from '../yahe';

/** How far (px) the pointer has to move before a press becomes a drag. */
const THRESHOLD = 5;

type Media = HTMLImageElement | HTMLIFrameElement;

/** What moves: the element itself (an image in text) or the block around it. */
function unitOf(editor: Yahe, media: Media): { el: HTMLElement; block: boolean } {
  const figure = media.closest('figure');
  if (figure && editor.el.contains(figure)) return { el: figure, block: true };
  const parent = media.parentElement;
  if (media.tagName === 'IFRAME') {
    // A video alone in its paragraph moves with the paragraph.
    const alone =
      parent &&
      parent !== editor.el &&
      Array.from(parent.childNodes).every((n) => n === media || (n.nodeName === 'BR' ? true : !hasContent(n)));
    return { el: alone ? parent : media, block: true };
  }
  return { el: media, block: false };
}

/** The caret position at a point, or null outside the editor. */
function rangeAt(editor: Yahe, x: number, y: number): Range | null {
  const doc = editor.el.ownerDocument as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const pos = doc.caretPositionFromPoint?.(x, y);
  if (pos) {
    const r = doc.createRange();
    r.setStart(pos.offsetNode, pos.offset);
    return editor.el.contains(pos.offsetNode) ? r : null;
  }
  const r = doc.caretRangeFromPoint?.(x, y);
  return r && editor.el.contains(r.startContainer) ? r : null;
}

/** The top-level block at a point and whether the point is in its lower half. */
function blockAt(editor: Yahe, y: number): { block: HTMLElement; after: boolean } | null {
  const blocks = Array.from(editor.el.children) as HTMLElement[];
  if (!blocks.length) return null;
  let best = blocks[0];
  for (const block of blocks) {
    const r = block.getBoundingClientRect();
    if (y >= r.top) best = block;
    if (y >= r.top && y <= r.bottom) break;
  }
  const r = best.getBoundingClientRect();
  return { block: best, after: y > r.top + r.height / 2 };
}

Yahe.registerPlugin(
  'mediaMove',
  (editor) => {
    const images = editor.opts.imageMove && editor.pluginEnabled('image');
    const videos = editor.opts.videoMove && editor.pluginEnabled('video');
    if (!images && !videos) {
      return;
    }
    const marker = h('div', { class: 'yahe-drop-marker', 'aria-hidden': 'true', hidden: true });
    editor.box.appendChild(marker);

    /** The image or video a press at (x, y) on `target` would drag, or null. */
    const mediaAt = (target: Element, x: number, y: number): Media | null => {
      if (images && target.tagName === 'IMG' && editor.el.contains(target)) return target as HTMLImageElement;
      if (!videos) return null;
      // Videos take no pointer events: a press lands on the block around the selected video.
      const video = videoAt(editor);
      if (!video) return null;
      const r = video.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? video : null;
    };

    /** Where a drop at (x, y) would go: a caret range (inline) or a block edge (block). Shows the marker. */
    const target = (
      unit: { el: HTMLElement; block: boolean },
      x: number,
      y: number,
    ): { range: Range } | { block: HTMLElement; after: boolean } | null => {
      const box = editor.box.getBoundingClientRect();
      if (!unit.block) {
        const range = rangeAt(editor, x, y);
        if (!range || unit.el.contains(range.startContainer)) {
          marker.hidden = true;
          return null;
        }
        const rect = range.getClientRects()[0] ?? (range.startContainer as Element).getBoundingClientRect?.();
        if (!rect) return null;
        marker.className = 'yahe-drop-marker yahe-drop-marker--caret';
        Object.assign(marker.style, {
          left: `${rect.left - box.left}px`,
          top: `${rect.top - box.top}px`,
          width: '',
          height: `${rect.height || 18}px`,
        });
        marker.hidden = false;
        return { range };
      }
      const at = blockAt(editor, y);
      if (!at || at.block === unit.el) {
        marker.hidden = true;
        return null;
      }
      const r = at.block.getBoundingClientRect();
      const content = editor.el.getBoundingClientRect();
      marker.className = 'yahe-drop-marker yahe-drop-marker--block';
      Object.assign(marker.style, {
        left: `${content.left - box.left}px`,
        top: `${(at.after ? r.bottom : r.top) - box.top - 1}px`,
        width: `${content.width}px`,
        height: '',
      });
      marker.hidden = false;
      return at;
    };

    const move = (media: Media, unit: { el: HTMLElement; block: boolean }, to: ReturnType<typeof target>): void => {
      if (!to) return;
      editor.undo.saveStep();
      const from = unit.el.parentElement;
      if ('range' in to) {
        to.range.insertNode(unit.el);
      } else if (to.after) {
        to.block.after(unit.el);
      } else {
        to.block.before(unit.el);
      }
      // The block the image left: remove it if nothing is left, else keep it editable.
      if (from && from !== editor.el && editor.el.contains(from) && !from.contains(unit.el)) {
        if (!hasContent(from) && from.parentElement === editor.el) from.remove();
        else fillEmpty(from);
      }
      editor.contentChanged();
      if (media.tagName === 'IMG') {
        editor.selectImage(media as HTMLImageElement);
      } else {
        selectVideo(editor, media as HTMLIFrameElement);
      }
      editor.events.trigger(media.tagName === 'IMG' ? 'image.moved' : 'video.moved', media);
      editor.updateUi();
    };

    // The browser's own drag of an image is replaced by this one.
    const onDragStart = (e: DragEvent): void => {
      if (images && (e.target as Element).tagName === 'IMG') e.preventDefault();
    };
    editor.el.addEventListener('dragstart', onDragStart);

    editor.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch' || editor.edit.isDisabled() || editor.codeView.isActive()) {
        return;
      }
      const media = mediaAt(e.target as Element, e.clientX, e.clientY);
      if (!media) return;
      if (media.tagName === 'IFRAME') e.preventDefault(); // no text selection through the paragraph
      const startX = e.clientX;
      const startY = e.clientY;
      const unit = unitOf(editor, media);
      let dragging = false;
      let to: ReturnType<typeof target> = null;
      const onMove = (ev: PointerEvent): void => {
        if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < THRESHOLD) return;
        if (!dragging) {
          dragging = true;
          editor.box.classList.add('yahe--moving');
          editor.popups.close('context');
        }
        ev.preventDefault();
        to = target(unit, ev.clientX, ev.clientY);
      };
      const end = (ev: PointerEvent): void => {
        const doc = editor.el.ownerDocument;
        doc.removeEventListener('pointermove', onMove);
        doc.removeEventListener('pointerup', end);
        doc.removeEventListener('pointercancel', end);
        marker.hidden = true;
        editor.box.classList.remove('yahe--moving');
        if (dragging && ev.type === 'pointerup') {
          // The click that follows the drag (if any) must not select something else.
          const swallow = (c: Event): void => c.stopPropagation();
          doc.addEventListener('click', swallow, { capture: true, once: true });
          setTimeout(() => {
            doc.removeEventListener('click', swallow, { capture: true });
            move(media, unit, to);
          }, 0);
        }
      };
      const doc = editor.el.ownerDocument;
      doc.addEventListener('pointermove', onMove);
      doc.addEventListener('pointerup', end);
      doc.addEventListener('pointercancel', end);
    });

    return {
      destroy() {
        marker.remove();
        editor.el.removeEventListener('dragstart', onDragStart);
      },
    };
  },
  true,
);
