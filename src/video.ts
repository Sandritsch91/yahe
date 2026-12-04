/**
 * Video embeds (plugin `video`): YouTube and Vimeo `<iframe>`s. Command `insertVideo` takes a video link or
 * embed code; a click on a video selects it and shows the video bar (align, remove).
 *
 * Which iframes survive is decided by the sanitizer (`videoEmbedUrl`, `videoFrame`): only embeds of the providers
 * in `videoAllowedProviders`, rebuilt with a canonical URL and a fixed set of attributes.
 */
import { alignmentOf, closest, fillEmpty, h, setAlignment } from './dom';
import { parseHtml, videoEmbedUrl, videoFrame } from './sanitize';
import { setRange } from './selection';
import { Yahe } from './yahe';

/** The video iframe a range selects (a clicked video is selected as a node), or null. */
export function videoAt(editor: Yahe, range: Range = editor.range()): HTMLIFrameElement | null {
  const container = range.startContainer;
  if (container !== range.endContainer || range.endOffset !== range.startOffset + 1 || !editor.el.contains(container)) {
    return null;
  }
  const node = container.childNodes[range.startOffset];
  return node?.nodeName === 'IFRAME' ? (node as HTMLIFrameElement) : null;
}

function selectVideo(editor: Yahe, frame: HTMLIFrameElement): void {
  const range = editor.el.ownerDocument.createRange();
  range.selectNode(frame);
  setRange(range);
}

function videoPopup(editor: Yahe, close: () => void): HTMLElement {
  const range = editor.range().cloneRange();
  const id = `yahe-${Math.random().toString(36).slice(2, 8)}`;
  const input = h('input', { type: 'text', class: 'yahe-input', id: `${id}-url`, placeholder: 'https://' });
  const error = h('p', { class: 'yahe-error', role: 'alert', hidden: true });
  const form = h(
    'form',
    { class: 'yahe-form' },
    h('label', { for: input.id }, editor.t('Video link or embed code')),
    input,
    error,
    h('div', { class: 'yahe-form-buttons' }, h('button', { type: 'submit', class: 'yahe-button' }, editor.t('Insert'))),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    let value = input.value.trim();
    // Embed code: take the iframe's address (and its size), nothing else.
    const from = /<iframe/i.test(value) ? parseHtml(value).querySelector('iframe') : null;
    if (from) {
      value = from.getAttribute('src') ?? '';
    }
    const src = videoEmbedUrl(value, editor.sanitizeOptions().videoProviders ?? []);
    if (!src) {
      error.textContent = editor.t('This video link is not supported.');
      error.hidden = false;
      input.focus();
      return;
    }
    close();
    editor.focus();
    setRange(range);
    const frame = videoFrame(editor.el.ownerDocument, src, from, editor.opts.htmlAllowedStyleProps);
    const before = new Set(editor.el.querySelectorAll('iframe'));
    editor.undo.saveStep();
    // A paragraph of its own (in the enter mode's tag), except where blocks do not belong.
    const tag = editor.opts.enter;
    const bare =
      tag === 'br' ||
      !!closest(range.startContainer, editor.el, (el) => ['LI', 'TD', 'TH', 'DT', 'DD'].includes(el.tagName));
    editor.html.insert(bare ? frame.outerHTML : `<${tag}>${frame.outerHTML}</${tag}>`);
    const inserted = Array.from(editor.el.querySelectorAll('iframe')).find((f) => !before.has(f));
    if (inserted) {
      editor.events.trigger('video.inserted', inserted);
    }
  });
  setTimeout(() => input.focus(), 0);
  return form;
}

Yahe.registerCommand('insertVideo', {
  title: 'Insert Video',
  type: 'dropdown',
  plugin: 'video',
  disabled() {
    return !this.sanitizeOptions().videoProviders?.length;
  },
  popup(close) {
    return videoPopup(this, close);
  },
});

Yahe.registerCommand('videoRemove', {
  title: 'Remove',
  icon: 'imageRemove',
  plugin: 'video',
  exec() {
    const frame = videoAt(this);
    if (!frame) return;
    const parent = frame.parentElement;
    const r = this.el.ownerDocument.createRange();
    r.setStartBefore(frame);
    r.collapse(true);
    frame.remove();
    if (parent && parent !== this.el) {
      fillEmpty(parent);
    }
    setRange(r);
    this.events.trigger('video.removed', frame);
  },
});

for (const v of ['left', 'center', 'right']) {
  Yahe.defineIcon(`videoAlign-${v}`, Yahe.ICONS[`imageAlign${v[0].toUpperCase()}${v.slice(1)}`]);
}

Yahe.registerCommand('videoAlign', {
  title: 'Align',
  icon: 'imageAlignCenter',
  type: 'dropdown',
  plugin: 'video',
  options: { left: 'Align Left', center: 'Align Center', right: 'Align Right', '': 'None' },
  value() {
    const frame = videoAt(this);
    return frame ? alignmentOf(frame) : '';
  },
  exec(value) {
    const frame = videoAt(this);
    if (frame) {
      setAlignment(frame, value ?? '');
      selectVideo(this, frame);
    }
  },
});

Yahe.registerPlugin('video', (editor) => {
  // Videos do not take clicks in the editor (CSS pointer-events: none), so the click lands on the block around
  // the video: find the video under the pointer.
  editor.events.on('click', (e: MouseEvent) => {
    if (editor.edit.isDisabled()) return;
    const target = e.target as Element;
    const frame =
      target.tagName === 'IFRAME'
        ? (target as HTMLIFrameElement)
        : Array.from(editor.el.querySelectorAll('iframe')).find((f) => {
            const r = f.getBoundingClientRect();
            return (
              r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
            );
          });
    if (frame) {
      selectVideo(editor, frame);
      editor.updateUi();
    }
  });
  editor.events.on('keydown', (e: KeyboardEvent) => {
    if ((e.key === 'Backspace' || e.key === 'Delete') && videoAt(editor)) {
      e.preventDefault();
      editor.commands.exec('videoRemove');
      return false;
    }
    return undefined;
  });
  // Mark the selected video (removed again from html.get()).
  editor.events.on('ui.refresh', () => {
    const selected = editor.edit.isDisabled() ? null : videoAt(editor);
    for (const frame of Array.from(editor.el.querySelectorAll('iframe.yahe-video-selected'))) {
      if (frame !== selected) {
        frame.classList.remove('yahe-video-selected');
        if (!frame.getAttribute('class')) frame.removeAttribute('class');
      }
    }
    selected?.classList.add('yahe-video-selected');
  });
  return {};
});
