/**
 * Images: the image popup, image bar commands and captions.
 */
import { alignmentOf, closest, escapeHtml, fillEmpty, h, hasContent, isElement, setAlignment } from '../dom';
import { iconSvg } from '../icons';
import { arrowNavigation } from '../popup';
import { isSafeUrl } from '../sanitize';
import { caretInto, setRange } from '../selection';
import { Yahe } from '../yahe';
import { act, inCaption } from './shared';
import { trustedHtml } from '../trusted';

// ------------------------------------------------------------------ images

function imagePopup(editor: Yahe, close: () => void): HTMLElement {
  const range = editor.range().cloneRange();
  const replacing = editor.selectedImage;
  const box = h('div', { class: 'yahe-image-popup' });
  const id = `yahe-${Math.random().toString(36).slice(2, 8)}`;
  const tabs = h('div', { class: 'yahe-tabs', role: 'tablist' });
  const panels: HTMLElement[] = [];
  const addTab = (label: string, panel: HTMLElement): void => {
    const i = panels.length;
    const tab = h(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'yahe-tab',
        id: `${id}-tab${i}`,
        'aria-controls': `${id}-panel${i}`,
        'aria-selected': i === 0 ? 'true' : 'false',
        tabindex: i === 0 ? '0' : '-1',
      },
      editor.t(label),
    );
    panel.id = `${id}-panel${i}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.hidden = i !== 0;
    tab.addEventListener('click', () => {
      for (const [j, p] of panels.entries()) {
        p.hidden = j !== i;
        const t = tabs.children[j] as HTMLElement;
        t.setAttribute('aria-selected', j === i ? 'true' : 'false');
        t.tabIndex = j === i ? 0 : -1;
      }
      panel.querySelector<HTMLElement>('input')?.focus();
    });
    tabs.appendChild(tab);
    panels.push(panel);
  };
  if (editor.opts.imageUpload) {
    const file = h('input', {
      type: 'file',
      accept: editor.opts.imageAllowedTypes.map((t) => `image/${t === 'jpg' ? 'jpeg' : t}`).join(','),
      class: 'yahe-file',
      id: `${id}-file`,
      multiple: !replacing,
    });
    const drop = h('label', { class: 'yahe-drop', for: file.id });
    drop.innerHTML = trustedHtml(
      `${iconSvg(Yahe.ICONS.upload)}<span>${escapeHtml(editor.t('Drop image or click'))}</span>`,
    );
    const pick = (files: File[]): void => {
      if (!files.length) return;
      close();
      editor.focus();
      setRange(range);
      if (replacing) {
        editor.deselectImage();
        replacing.remove();
      }
      editor.uploadImages(files);
    };
    file.addEventListener('change', () => pick(Array.from(file.files ?? [])));
    drop.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('yahe-drop--over');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('yahe-drop--over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      pick(Array.from(e.dataTransfer?.files ?? []));
    });
    addTab('Upload Image', h('div', { class: 'yahe-panel' }, file, drop));
  }
  const url = h('input', {
    type: 'text',
    class: 'yahe-input',
    id: `${id}-url`,
    placeholder: 'https://',
    value: replacing?.getAttribute('src')?.startsWith('data:') ? '' : (replacing?.getAttribute('src') ?? ''),
  });
  const alt = h('input', { type: 'text', class: 'yahe-input', id: `${id}-alt`, value: replacing?.alt ?? '' });
  const error = h('p', { class: 'yahe-error', role: 'alert', hidden: true });
  const form = h(
    'form',
    { class: 'yahe-form' },
    h('label', { for: url.id }, editor.t('URL')),
    url,
    h('label', { for: alt.id }, editor.t('Alternative Text')),
    alt,
    error,
    h(
      'div',
      { class: 'yahe-form-buttons' },
      h('button', { type: 'submit', class: 'yahe-button' }, editor.t(replacing ? 'Replace' : 'Insert')),
    ),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const src = url.value.trim();
    if (!src || !isSafeUrl(src, editor.opts.htmlAllowedSchemes, true)) {
      error.textContent = editor.t('Please enter a valid URL.');
      error.hidden = false;
      url.focus();
      return;
    }
    close();
    editor.focus();
    if (replacing) {
      editor.insertImage(src, { alt: alt.value });
    } else {
      editor.insertImage(src, { alt: alt.value }, range);
    }
  });
  addTab('By URL', h('div', { class: 'yahe-panel' }, form));
  arrowNavigation(tabs, '.yahe-tab', true);
  if (panels.length > 1) {
    box.appendChild(tabs);
  }
  box.append(...panels);
  setTimeout(
    () =>
      (
        panels[0].querySelector<HTMLElement>('input:not([type=file])') ?? (tabs.firstElementChild as HTMLElement)
      )?.focus(),
    0,
  );
  return box;
}

Yahe.registerCommand('insertImage', {
  title: 'Insert Image',
  type: 'dropdown',
  plugin: 'image',
  disabled() {
    return inCaption(this);
  },
  popup(close) {
    return imagePopup(this, close);
  },
});

Yahe.registerCommand('imageReplace', {
  title: 'Replace',
  icon: 'insertImage',
  type: 'dropdown',
  plugin: 'image',
  popup(close) {
    return imagePopup(this, close);
  },
});

Yahe.registerCommand('imageRemove', {
  title: 'Remove',
  plugin: 'image',
  exec() {
    const img = this.selectedImage;
    if (img) {
      this.deselectImage();
      // An image with a caption goes together with its <figure>.
      const figure = figureOf(img);
      const gone = figure ?? img;
      const parent = gone.parentElement;
      const r = this.el.ownerDocument.createRange();
      r.setStartBefore(gone);
      r.collapse(true);
      gone.remove();
      if (parent && parent !== this.el) {
        fillEmpty(parent);
      }
      setRange(r);
      this.events.trigger('image.removed', img);
    }
  },
});

const IMAGE_ALIGN: Record<string, string> = {
  left: 'Align Left',
  center: 'Align Center',
  right: 'Align Right',
  '': 'None',
};
for (const v of ['left', 'center', 'right']) {
  Yahe.defineIcon(`imageAlign-${v}`, Yahe.ICONS[`imageAlign${v[0].toUpperCase()}${v.slice(1)}`]);
}

Yahe.registerCommand('imageAlign', {
  title: 'Align',
  icon: 'imageAlignCenter',
  type: 'dropdown',
  plugin: 'image',
  options: IMAGE_ALIGN,
  value() {
    const img = this.selectedImage;
    return img ? alignmentOf(alignTarget(img)) : '';
  },
  exec(value) {
    const img = this.selectedImage;
    if (img) {
      setAlignment(alignTarget(img), value ?? '');
    }
  },
});

/** The image, or the link around it when the link holds nothing else: what goes into a <figure>. */
function imageUnit(img: HTMLImageElement): HTMLElement {
  const parent = img.parentElement;
  return parent?.tagName === 'A' && !Array.from(parent.childNodes).some((n) => n !== img && hasContent(n))
    ? parent
    : img;
}

/** The <figure> of a captioned image. */
function figureOf(img: HTMLImageElement): HTMLElement | null {
  const parent = imageUnit(img).parentElement;
  return parent?.tagName === 'FIGURE' && parent.querySelector(':scope > figcaption') ? parent : null;
}

/** A captioned image is aligned through its <figure>, so the caption moves with it. */
function alignTarget(img: HTMLImageElement): HTMLElement {
  return figureOf(img) ?? img;
}

const CAPTION_BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'ADDRESS']);

/** Wraps the image in a <figure> with an empty <figcaption> and puts the caret into the caption. */
function addCaption(editor: Yahe, img: HTMLImageElement): void {
  const doc = editor.el.ownerDocument;
  const caption = doc.createElement('figcaption');
  caption.appendChild(doc.createElement('br'));
  const unit = imageUnit(img);
  if (unit.parentElement?.tagName === 'FIGURE') {
    // A <figure> without a caption (pasted, or from html.set) only needs the caption.
    unit.parentElement.appendChild(caption);
    editor.deselectImage();
    caretInto(caption);
    return;
  }
  const figure = doc.createElement('figure');
  const block = closest(unit, editor.el, (el) => isElement(el) && CAPTION_BLOCKS.has(el.tagName));
  const alignment = alignmentOf(img);
  if (block?.parentElement && !Array.from(block.childNodes).some((n) => n !== unit && hasContent(n))) {
    // The image is alone in its paragraph: the figure takes the paragraph's place.
    block.replaceWith(figure);
  } else if (block?.parentElement) {
    // Text around the image stays in the paragraph; the figure follows it.
    block.after(figure);
    unit.remove();
    fillEmpty(block);
  } else {
    // In a list item, a table cell or directly in the content (enter mode br): the figure stays in place.
    unit.replaceWith(figure);
  }
  setAlignment(img, '');
  figure.append(unit, caption);
  setAlignment(figure, alignment);
  editor.deselectImage();
  caretInto(caption);
}

/** Unwraps a captioned image into a paragraph of its own; the caption text is removed. */
function removeCaption(editor: Yahe, figure: HTMLElement, img: HTMLImageElement): void {
  const alignment = alignmentOf(figure);
  const mode = editor.opts.enter;
  const unit = imageUnit(img);
  let target = unit;
  if (mode !== 'br' && !closest(figure, editor.el, (el) => ['LI', 'TD', 'TH'].includes(el.tagName))) {
    target = editor.el.ownerDocument.createElement(mode);
    target.appendChild(unit);
  }
  figure.replaceWith(target);
  setAlignment(img, alignment);
  editor.selectImage(img);
}

Yahe.registerCommand('imageCaption', {
  title: 'Image Caption',
  plugin: 'image',
  active() {
    const img = this.selectedImage;
    return !!img && !!figureOf(img);
  },
  exec() {
    const img = this.selectedImage;
    if (!img) return;
    const figure = figureOf(img);
    if (figure) {
      removeCaption(this, figure, img);
    } else {
      addCaption(this, img);
    }
  },
});

function imageFieldPopup(editor: Yahe, close: () => void, field: 'alt' | 'width'): HTMLElement {
  const img = editor.selectedImage;
  const input = h('input', {
    type: 'text',
    class: 'yahe-input',
    value: field === 'alt' ? (img?.alt ?? '') : (img?.style.width ?? ''),
    placeholder: field === 'width' ? 'auto, 300px, 50%' : '',
    'aria-label': editor.t(field === 'alt' ? 'Alternative Text' : 'Width'),
  });
  const form = h(
    'form',
    { class: 'yahe-form yahe-form--inline' },
    input,
    h('button', { type: 'submit', class: 'yahe-button' }, editor.t('Update')),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    close();
    if (!img) return;
    act(editor, () => {
      if (field === 'alt') {
        img.alt = input.value;
      } else {
        const v = input.value.trim();
        img.style.width = /^\d+$/.test(v) ? `${v}px` : /^(\d+(\.\d+)?(px|%|em|rem)|auto)$/.test(v) ? v : '';
        img.removeAttribute('width');
        img.style.removeProperty('height');
        img.removeAttribute('height');
        if (!img.getAttribute('style')) img.removeAttribute('style');
      }
      editor.selectImage(img);
    });
  });
  setTimeout(() => input.focus(), 0);
  return form;
}

Yahe.registerCommand('imageAlt', {
  title: 'Alternative Text',
  type: 'dropdown',
  plugin: 'image',
  popup(close) {
    return imageFieldPopup(this, close, 'alt');
  },
});

Yahe.registerCommand('imageSize', {
  title: 'Change Size',
  icon: 'fullscreen',
  type: 'dropdown',
  plugin: 'image',
  popup(close) {
    return imageFieldPopup(this, close, 'width');
  },
});
