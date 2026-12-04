/**
 * The built-in commands (toolbar buttons) and the popups they open.
 */
import {
  align,
  alignAt,
  inQuote,
  indent,
  lineOf,
  listTypeAt,
  paragraphFormatAt,
  setParagraphFormat,
  toggleList,
  toggleQuote,
} from './blocks';
import { alignmentOf, closest, escapeHtml, fillEmpty, h, hasContent, isElement, setAlignment } from './dom';
import {
  INLINE_FORMATS,
  applyInline,
  applyStyle,
  clearFormatting,
  isFormatted,
  removeInline,
  styleAt,
  tagMatcher,
  toggleInline,
} from './format';
import { iconSvg } from './icons';
import { arrowNavigation } from './popup';
import { isSafeUrl } from './sanitize';
import { caretInto, setRange } from './selection';
import {
  cellHorizontalAlign,
  cellVerticalAlign,
  createTable,
  deleteColumn,
  deleteRow,
  insertColumn,
  insertRow,
  mergeCells,
  splitCell,
  toggleHeader,
} from './table';
import { videoAt } from './video';
import { type CommandDefinition, Yahe } from './yahe';

type Def = CommandDefinition;

/** Runs a change from a popup: restores the selection, records undo steps, fires contentChanged. */
function act(editor: Yahe, fn: (range: Range) => void): void {
  editor.focus();
  editor.undo.saveStep();
  fn(editor.range(true));
  editor.contentChanged();
}

const blockEnter = (editor: Yahe): 'p' | 'div' | 'br' => editor.opts.enter;

// ------------------------------------------------------------------ inline formats

const INLINE_TITLES: Record<string, [string, string]> = {
  bold: ['Bold', 'Ctrl+B'],
  italic: ['Italic', 'Ctrl+I'],
  underline: ['Underline', 'Ctrl+U'],
  strikeThrough: ['Strikethrough', 'Ctrl+Shift+S'],
  subscript: ['Subscript', 'Ctrl+,'],
  superscript: ['Superscript', 'Ctrl+.'],
};

for (const [name, [title, shortcut]] of Object.entries(INLINE_TITLES)) {
  Yahe.registerCommand(name, {
    title,
    shortcut,
    exec() {
      toggleInline(this.el, this.range(true), name);
    },
    active() {
      return isFormatted(this.range(), this.el, tagMatcher(INLINE_FORMATS[name].tags));
    },
  });
}

// ------------------------------------------------------------------ history, selection, misc

Yahe.registerCommand('undo', {
  title: 'Undo',
  shortcut: 'Ctrl+Z',
  undo: false,
  focus: false,
  exec() {
    this.doUndo();
  },
  disabled() {
    return !this.undo.canDo();
  },
});

Yahe.registerCommand('redo', {
  title: 'Redo',
  shortcut: 'Ctrl+Y',
  undo: false,
  focus: false,
  exec() {
    this.doRedo();
  },
  disabled() {
    return !this.undo.canRedo();
  },
});

Yahe.registerCommand('clearFormatting', {
  title: 'Clear Formatting',
  exec() {
    clearFormatting(this.el, this.range(true));
  },
});

Yahe.registerCommand('selectAll', {
  title: 'Select All',
  undo: false,
  exec() {
    this.selection.selectAll();
  },
});

Yahe.registerCommand('indent', {
  title: 'Increase Indent',
  exec() {
    indent(this.el, this.range(true), this.opts.indentStep, blockEnter(this));
  },
});

Yahe.registerCommand('outdent', {
  title: 'Decrease Indent',
  exec() {
    indent(this.el, this.range(true), this.opts.indentStep, blockEnter(this), true);
  },
});

Yahe.registerCommand('insertHR', {
  title: 'Insert Horizontal Line',
  exec() {
    const range = this.range(true);
    const doc = this.el.ownerDocument;
    const hr = doc.createElement('hr');
    const line = lineOf(range.startContainer, this.el);
    let top: HTMLElement | null = line;
    while (top && top.parentElement !== this.el) {
      top = top.parentElement;
    }
    if (top && !['TD', 'TH'].includes(line?.tagName ?? '')) {
      if (!hasContent(top) && !top.querySelector('img')) {
        top.replaceWith(hr);
      } else {
        top.after(hr);
      }
    } else {
      range.insertNode(hr);
    }
    let next = hr.nextElementSibling as HTMLElement | null;
    if (!next && this.opts.enter !== 'br' && hr.parentElement === this.el) {
      next = doc.createElement(this.opts.enter);
      next.appendChild(doc.createElement('br'));
      hr.after(next);
    }
    if (next) {
      caretInto(next);
    }
  },
});

Yahe.registerCommand('html', {
  title: 'Code View',
  plugin: 'codeView',
  undo: false,
  focus: false,
  codeView: true,
  exec() {
    this.codeView.toggle();
  },
  active() {
    return this.codeView.isActive();
  },
});

Yahe.registerCommand('fullscreen', {
  title: 'Fullscreen',
  plugin: 'fullscreen',
  undo: false,
  focus: false,
  codeView: true,
  readOnly: true,
  exec() {
    this.fullscreen.toggle();
  },
  active() {
    return this.fullscreen.isActive();
  },
});

// ------------------------------------------------------------------ blocks

Yahe.registerCommand('paragraphFormat', {
  title: 'Paragraph Format',
  type: 'dropdown',
  plugin: 'paragraphFormat',
  options() {
    return this.opts.paragraphFormat;
  },
  value() {
    return paragraphFormatAt(this.el, this.range());
  },
  exec(value) {
    setParagraphFormat(this.el, this.range(true), value ?? 'N', blockEnter(this));
  },
});

const ALIGNMENTS: Record<string, string> = {
  left: 'Align Left',
  center: 'Align Center',
  right: 'Align Right',
  justify: 'Align Justify',
};

Yahe.registerCommand('align', {
  title: 'Align',
  type: 'dropdown',
  plugin: 'align',
  options: ALIGNMENTS,
  value() {
    return alignAt(this.el, this.range());
  },
  exec(value) {
    align(this.el, this.range(true), value ?? 'left', blockEnter(this));
  },
});
for (const [value, title] of Object.entries(ALIGNMENTS)) {
  const name = `align${value[0].toUpperCase()}${value.slice(1)}`;
  Yahe.defineIcon(`align-${value}`, Yahe.ICONS[name]);
  Yahe.registerCommand(name, {
    title,
    plugin: 'align',
    exec() {
      align(this.el, this.range(true), value, blockEnter(this));
    },
    active() {
      return alignAt(this.el, this.range()) === value;
    },
  });
}

Yahe.registerCommand('formatOL', {
  title: 'Ordered List',
  shortcut: 'Ctrl+Shift+7',
  plugin: 'lists',
  exec() {
    toggleList(this.el, this.range(true), 'OL', blockEnter(this));
  },
  active() {
    return listTypeAt(this.el, this.range()) === 'OL';
  },
});

Yahe.registerCommand('formatUL', {
  title: 'Unordered List',
  shortcut: 'Ctrl+Shift+8',
  plugin: 'lists',
  exec() {
    toggleList(this.el, this.range(true), 'UL', blockEnter(this));
  },
  active() {
    return listTypeAt(this.el, this.range()) === 'UL';
  },
});

Yahe.registerCommand('quote', {
  title: 'Quote',
  plugin: 'quote',
  exec() {
    toggleQuote(this.el, this.range(true), blockEnter(this));
  },
  active() {
    return inQuote(this.el, this.range());
  },
});

// ------------------------------------------------------------------ fonts and colours

Yahe.registerCommand('fontSize', {
  title: 'Font Size',
  type: 'dropdown',
  plugin: 'fontSize',
  options() {
    return Object.fromEntries([['', 'Default'], ...this.opts.fontSize.map((s) => [`${s}px`, s])]);
  },
  value() {
    return styleAt(this.range(), this.el, 'font-size');
  },
  exec(value) {
    applyStyle(this.el, this.range(true), 'font-size', value || null);
  },
});

Yahe.registerCommand('fontFamily', {
  title: 'Font Family',
  type: 'dropdown',
  plugin: 'fontFamily',
  options() {
    return { '': 'Default', ...this.opts.fontFamily };
  },
  value() {
    return styleAt(this.range(), this.el, 'font-family').replace(/"/g, "'").replace(/,\s+/g, ',');
  },
  exec(value) {
    applyStyle(this.el, this.range(true), 'font-family', value || null);
  },
});

function colorPopup(
  editor: Yahe,
  close: () => void,
  prop: 'color' | 'background-color',
  colors: string[],
): HTMLElement {
  const current = styleAt(editor.range(), editor.el, prop);
  const apply = (value: string | null): void => {
    close();
    act(editor, (range) => applyStyle(editor.el, range, prop, value));
  };
  const grid = h('div', {
    class: 'yahe-colors',
    role: 'listbox',
    'aria-label': editor.t(prop === 'color' ? 'Text Color' : 'Background Color'),
  });
  for (const color of colors) {
    const remove = color === 'REMOVE';
    const swatch = h('button', {
      type: 'button',
      class: `yahe-swatch${remove ? ' yahe-swatch--remove' : ''}`,
      role: 'option',
      title: remove ? editor.t('Clear Formatting') : color,
      'aria-label': remove ? editor.t('Clear Formatting') : color,
      'aria-selected': !remove && current && normalizeColor(current) === normalizeColor(color) ? 'true' : 'false',
      tabindex: '-1',
    });
    if (remove) {
      swatch.innerHTML = iconSvg(Yahe.ICONS.remove);
    } else {
      swatch.style.background = color;
    }
    swatch.addEventListener('mousedown', (e) => e.preventDefault());
    swatch.addEventListener('click', () => apply(remove ? null : color));
    grid.appendChild(swatch);
  }
  (
    (grid.querySelector('[aria-selected="true"]') as HTMLElement) ?? (grid.firstElementChild as HTMLElement)
  )?.setAttribute('tabindex', '0');
  arrowNavigation(grid, '.yahe-swatch', true, 6);
  const box = h('div', { class: 'yahe-color-popup' }, grid);
  if (editor.opts.colorsHEXInput) {
    const input = h('input', {
      type: 'text',
      class: 'yahe-input',
      placeholder: '#rrggbb',
      'aria-label': editor.t('HEX Color'),
      value: current ? normalizeColor(current) : '',
    });
    const ok = h('button', { type: 'submit', class: 'yahe-button' }, editor.t('OK'));
    const form = h('form', { class: 'yahe-form yahe-form--inline' }, input, ok);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
        apply(v.startsWith('#') ? v : `#${v}`);
      } else {
        input.setAttribute('aria-invalid', 'true');
      }
    });
    box.appendChild(form);
  }
  return box;
}

/** rgb(1, 2, 3) → #010203; other values lower-cased. */
function normalizeColor(value: string): string {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(value);
  if (m) {
    return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  }
  return value.toLowerCase();
}

Yahe.registerCommand('textColor', {
  title: 'Text Color',
  type: 'dropdown',
  plugin: 'colors',
  popup(close) {
    return colorPopup(this, close, 'color', this.opts.colorsText);
  },
});

Yahe.registerCommand('backgroundColor', {
  title: 'Background Color',
  type: 'dropdown',
  plugin: 'colors',
  popup(close) {
    return colorPopup(this, close, 'background-color', this.opts.colorsBackground);
  },
});

// ------------------------------------------------------------------ links

const isLink = (el: HTMLElement): boolean => el.tagName === 'A';

/** The link at the caret (or around the selection). */
export function linkAt(editor: Yahe, range: Range = editor.range()): HTMLAnchorElement | null {
  const a = closest(range.startContainer, editor.el, isLink) as HTMLAnchorElement | null;
  if (a) {
    return a;
  }
  // A selection exactly around a link.
  if (!range.collapsed && range.startContainer === range.endContainer && isElement(range.startContainer)) {
    const child = range.startContainer.childNodes[range.startOffset];
    if (isElement(child) && child.tagName === 'A' && range.endOffset === range.startOffset + 1) {
      return child as HTMLAnchorElement;
    }
  }
  return null;
}

/**
 * Turns what the user typed into a URL: e-mail addresses get mailto:, bare domains get `linkAutoPrefix`.
 * Returns null for URLs with a scheme that is not allowed (javascript:, data:, ...).
 */
export function normalizeUrl(editor: Yahe, raw: string): string | null {
  let url = raw.trim();
  if (!url) {
    return null;
  }
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(url)) {
    url = `mailto:${url}`;
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^[/#?.]/.test(url) && /^[^\s/]+\.[^\s/]{2,}/.test(url)) {
    url = editor.opts.linkAutoPrefix + url;
  }
  return isSafeUrl(url, editor.opts.htmlAllowedSchemes) ? url : null;
}

function setLinkAttrs(editor: Yahe, a: HTMLAnchorElement, href: string, blank: boolean, classes: string[]): void {
  a.setAttribute('href', href);
  const o = editor.opts;
  const rel = new Set(
    (a.getAttribute('rel') ?? '').split(/\s+/).filter((r) => r && !['noopener', 'noreferrer', 'nofollow'].includes(r)),
  );
  if (blank || o.linkAlwaysBlank) {
    a.setAttribute('target', '_blank');
    if (o.linkNoOpener) rel.add('noopener');
    if (o.linkNoReferrer) rel.add('noreferrer');
  } else {
    a.removeAttribute('target');
  }
  if (o.linkAlwaysNoFollow) rel.add('nofollow');
  if (rel.size) {
    a.setAttribute('rel', [...rel].join(' '));
  } else {
    a.removeAttribute('rel');
  }
  const styleClasses = Object.keys(o.linkStyles).flatMap((c) => c.split(/\s+/));
  for (const c of styleClasses) {
    a.classList.remove(c);
  }
  for (const c of classes.flatMap((x) => x.split(/\s+/)).filter(Boolean)) {
    a.classList.add(c);
  }
  if (!a.getAttribute('class')) {
    a.removeAttribute('class');
  }
}

export interface LinkData {
  href: string;
  text?: string;
  blank?: boolean;
  classes?: string[];
}

/** Inserts a link at the selection (or updates the link at the caret). Returns the link, or null. */
export function insertLink(editor: Yahe, data: LinkData, range: Range = editor.range(true)): HTMLAnchorElement | null {
  const href = normalizeUrl(editor, data.href);
  if (!href) {
    return null;
  }
  if (editor.events.trigger('link.beforeInsert', href, data.text, data) === false) {
    return null;
  }
  const existing = linkAt(editor, range);
  const blank = !!data.blank;
  const classes = data.classes ?? [];
  const doc = editor.el.ownerDocument;
  let link: HTMLAnchorElement;
  if (existing) {
    link = existing;
    if (data.text && data.text !== existing.textContent) {
      existing.textContent = data.text;
    }
  } else if (range.collapsed || (data.text && data.text !== range.toString())) {
    range.deleteContents();
    link = doc.createElement('a');
    link.textContent = data.text || href.replace(/^mailto:/, '');
    range.insertNode(link);
  } else {
    const r = removeInline(editor.el, range, isLink) ?? range;
    applyInline(editor.el, r, () => doc.createElement('a'), isLink);
    const links = Array.from(editor.el.querySelectorAll('a:not([href])')) as HTMLAnchorElement[];
    for (const a of links) {
      setLinkAttrs(editor, a, href, blank, classes);
    }
    link = links[0];
    if (!link) {
      return null;
    }
  }
  setLinkAttrs(editor, link, href, blank, classes);
  const after = doc.createRange();
  after.setStartAfter(link);
  after.collapse(true);
  setRange(after);
  editor.events.trigger('link.inserted', link);
  return link;
}

/** Removes the link at the caret, keeping its text. */
export function removeLink(editor: Yahe, range: Range = editor.range(true)): void {
  const link = linkAt(editor, range);
  if (link) {
    const r = editor.el.ownerDocument.createRange();
    r.selectNodeContents(link);
    removeInline(editor.el, r, isLink);
    editor.events.trigger('link.removed', link);
  } else if (!range.collapsed) {
    removeInline(editor.el, range, isLink);
  }
}

function linkPopup(editor: Yahe, close: () => void): HTMLElement {
  const range = editor.range().cloneRange();
  const existing = linkAt(editor, range);
  const o = editor.opts;
  const selectedText = existing ? (existing.textContent ?? '') : range.toString();
  const showText = !!existing || !range.cloneContents().querySelector('p,div,li,td,h1,h2,h3,h4,h5,h6,img,table');
  const id = `yahe-${Math.random().toString(36).slice(2, 8)}`;
  const url = h('input', {
    type: 'text',
    class: 'yahe-input',
    id: `${id}-url`,
    value: existing?.getAttribute('href') ?? '',
    placeholder: 'https://',
    autocomplete: 'off',
    required: true,
  });
  const text = h('input', { type: 'text', class: 'yahe-input', id: `${id}-text`, value: selectedText });
  const blank = h('input', {
    type: 'checkbox',
    id: `${id}-blank`,
    checked: existing?.getAttribute('target') === '_blank' || o.linkAlwaysBlank,
  });
  const form = h('form', {
    class: 'yahe-form yahe-link-form',
    'aria-label': editor.t(existing ? 'Edit Link' : 'Insert Link'),
  });
  form.append(h('label', { for: url.id }, editor.t('URL')), url);
  if (o.linkList.length) {
    const select = h(
      'select',
      { class: 'yahe-input', 'aria-label': editor.t('Choose Link') },
      h('option', { value: '' }, editor.t('Choose Link')),
    );
    for (const [i, item] of o.linkList.entries()) {
      select.appendChild(h('option', { value: String(i) }, item.text));
    }
    select.addEventListener('change', () => {
      const item = o.linkList[Number(select.value)];
      if (item) {
        url.value = item.href;
        if (!text.value) text.value = item.text;
        blank.checked = item.target === '_blank';
      }
    });
    form.append(select);
  }
  if (showText) {
    form.append(h('label', { for: text.id }, editor.t('Text')), text);
  }
  if (o.linkTargetCheckbox && !o.linkAlwaysBlank) {
    form.append(h('label', { class: 'yahe-check' }, blank, ` ${editor.t('Open in new tab')}`));
  }
  const styleInputs: HTMLInputElement[] = [];
  const styles = Object.entries(o.linkStyles);
  if (styles.length) {
    const fieldset = h('fieldset', { class: 'yahe-fieldset' }, h('legend', {}, editor.t('Style')));
    for (const [cls, label] of styles) {
      const checked = !!existing && cls.split(/\s+/).every((c) => existing.classList.contains(c));
      const input = h('input', {
        type: o.linkMultipleStyles ? 'checkbox' : 'radio',
        name: `${id}-style`,
        value: cls,
        checked,
      });
      if (!o.linkMultipleStyles) {
        // A second click on the chosen radio clears it.
        input.addEventListener('click', () => {
          if (input.dataset.was === '1') {
            input.checked = false;
          }
          for (const other of styleInputs) other.dataset.was = other.checked ? '1' : '0';
        });
        input.dataset.was = checked ? '1' : '0';
      }
      styleInputs.push(input);
      fieldset.append(h('label', { class: 'yahe-check' }, input, ` ${editor.t(label)}`));
    }
    form.append(fieldset);
  }
  const error = h('p', { class: 'yahe-error', role: 'alert', hidden: true });
  const buttons = h('div', { class: 'yahe-form-buttons' });
  if (existing) {
    const remove = h('button', { type: 'button', class: 'yahe-button yahe-button--secondary' }, editor.t('Remove'));
    remove.addEventListener('click', () => {
      close();
      act(editor, (r) => removeLink(editor, r));
    });
    buttons.append(remove);
  }
  buttons.append(h('button', { type: 'submit', class: 'yahe-button' }, editor.t(existing ? 'Update' : 'Insert')));
  form.append(error, buttons);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const href = normalizeUrl(editor, url.value);
    if (!href) {
      error.textContent = editor.t('Please enter a valid URL.');
      error.hidden = false;
      url.setAttribute('aria-invalid', 'true');
      url.focus();
      return;
    }
    close();
    act(editor, (r) => {
      const target = r.startContainer.isConnected ? r : range;
      insertLink(
        editor,
        {
          href,
          text: showText ? text.value : undefined,
          blank: blank.checked,
          classes: styleInputs.filter((i) => i.checked).map((i) => i.value),
        },
        target,
      );
    });
  });
  setTimeout(() => url.focus(), 0);
  return form;
}

Yahe.registerCommand('insertLink', {
  title: 'Insert Link',
  shortcut: 'Ctrl+K',
  type: 'dropdown',
  plugin: 'link',
  popup(close) {
    return linkPopup(this, close);
  },
  active() {
    return !!linkAt(this);
  },
});

Yahe.registerCommand('linkOpen', {
  title: 'Open Link',
  plugin: 'link',
  undo: false,
  focus: false,
  readOnly: true,
  exec() {
    const href = linkAt(this)?.getAttribute('href');
    if (href) {
      window.open(href, '_blank', 'noopener');
    }
  },
});

Yahe.registerCommand('linkEdit', {
  title: 'Edit Link',
  icon: 'linkEdit',
  type: 'dropdown',
  plugin: 'link',
  popup(close) {
    return linkPopup(this, close);
  },
});

Yahe.registerCommand('linkRemove', {
  title: 'Unlink',
  plugin: 'link',
  exec() {
    removeLink(this, this.range(true));
  },
});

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
    drop.innerHTML = `${iconSvg(Yahe.ICONS.upload)}<span>${escapeHtml(editor.t('Drop image or click'))}</span>`;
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

// ------------------------------------------------------------------ tables

function currentCell(editor: Yahe): HTMLTableCellElement | null {
  return closest(
    editor.range().startContainer,
    editor.el,
    (el) => el.tagName === 'TD' || el.tagName === 'TH',
  ) as HTMLTableCellElement | null;
}

function currentTable(editor: Yahe): HTMLTableElement | null {
  return currentCell(editor)?.closest('table') ?? null;
}

/** Inserts a rows × cols table after the current block. */
export function insertTable(
  editor: Yahe,
  rows: number,
  cols: number,
  range: Range = editor.range(true),
): HTMLTableElement {
  const doc = editor.el.ownerDocument;
  const table = createTable(doc, rows, cols, editor.opts.tableDefaultWidth);
  let top: Node | null =
    lineOf(range.startContainer, editor.el) ?? (range.startContainer === editor.el ? null : range.startContainer);
  while (top && top.parentNode !== editor.el) {
    top = top.parentNode;
  }
  if (top && isElement(top) && !hasContent(top) && !top.querySelector('img,hr,table')) {
    top.replaceWith(table);
  } else if (top) {
    top.parentNode!.insertBefore(table, top.nextSibling);
  } else {
    range.insertNode(table);
  }
  if (!table.nextElementSibling && editor.opts.enter !== 'br') {
    const p = doc.createElement(editor.opts.enter);
    p.appendChild(doc.createElement('br'));
    table.after(p);
  }
  caretInto(table.rows[0].cells[0]);
  editor.events.trigger('table.inserted', table);
  return table;
}

function tableGridPopup(editor: Yahe, close: () => void): HTMLElement {
  const max = Math.max(1, editor.opts.tableInsertMaxSize);
  const range = editor.range().cloneRange();
  const label = h('div', { class: 'yahe-grid-label', 'aria-live': 'polite' }, '1 × 1');
  const grid = h('div', { class: 'yahe-grid', role: 'grid', 'aria-label': editor.t('Insert Table') });
  grid.style.setProperty('--yahe-grid-cols', String(max));
  const highlight = (r: number, c: number): void => {
    for (const cell of Array.from(grid.children) as HTMLElement[]) {
      const on = Number(cell.dataset.row) <= r && Number(cell.dataset.col) <= c;
      cell.classList.toggle('yahe-grid-cell--on', on);
    }
    label.textContent = `${c} × ${r}`;
  };
  for (let r = 1; r <= max; r++) {
    for (let c = 1; c <= max; c++) {
      const cell = h('button', {
        type: 'button',
        class: 'yahe-grid-cell',
        'data-row': r,
        'data-col': c,
        'aria-label': `${c} × ${r}`,
        tabindex: r === 1 && c === 1 ? '0' : '-1',
      });
      cell.addEventListener('mouseenter', () => highlight(r, c));
      cell.addEventListener('focus', () => highlight(r, c));
      cell.addEventListener('mousedown', (e) => e.preventDefault());
      cell.addEventListener('click', () => {
        close();
        act(editor, () => insertTable(editor, r, c, range.startContainer.isConnected ? range : editor.range(true)));
      });
      grid.appendChild(cell);
    }
  }
  arrowNavigation(grid, '.yahe-grid-cell', true, max);
  highlight(1, 1);
  return h('div', { class: 'yahe-table-popup' }, grid, label);
}

Yahe.registerCommand('insertTable', {
  title: 'Insert Table',
  type: 'dropdown',
  plugin: 'table',
  popup(close) {
    return tableGridPopup(this, close);
  },
});

/** A table command acting on the cell at the caret. */
function tableCommand(
  name: string,
  def: Omit<Def, 'plugin'> & { run?: (cell: HTMLTableCellElement, table: HTMLTableElement, value?: string) => void },
): void {
  const { run, ...rest } = def;
  Yahe.registerCommand(name, {
    plugin: 'table',
    disabled() {
      return !currentCell(this);
    },
    exec: run
      ? function (this: Yahe, value?: string) {
          const cell = currentCell(this);
          if (cell) {
            const table = cell.closest('table')!;
            const rowIndex = (cell.parentElement as HTMLTableRowElement).rowIndex;
            const cellIndex = cell.cellIndex;
            run(cell, table, value);
            if (cell.isConnected) {
              caretInto(cell);
            } else if (table.isConnected && table.rows.length) {
              // The cell was deleted: continue in the nearest remaining one.
              const row = table.rows[Math.min(rowIndex, table.rows.length - 1)];
              const next = row.cells[Math.min(cellIndex, row.cells.length - 1)];
              if (next) {
                caretInto(next);
              }
            }
          }
        }
      : undefined,
    ...rest,
  });
}

tableCommand('tableHeader', {
  title: 'Table Header',
  run: (_cell, table) => toggleHeader(table),
  active() {
    return !!currentTable(this)?.tHead;
  },
});

tableCommand('tableRemove', {
  title: 'Remove Table',
  run: (_cell, table) => {
    const next = table.nextElementSibling ?? table.previousElementSibling;
    table.remove();
    if (next) {
      caretInto(next);
    }
  },
});

tableCommand('tableRows', {
  title: 'Row',
  type: 'dropdown',
  options: { above: 'Insert row above', below: 'Insert row below', delete: 'Delete row' },
  run: (cell, table, value) => {
    if (value === 'delete') {
      deleteRow(table, cell);
    } else {
      insertRow(table, cell, value === 'below');
    }
  },
});

tableCommand('tableColumns', {
  title: 'Column',
  type: 'dropdown',
  options: { before: 'Insert column before', after: 'Insert column after', delete: 'Delete column' },
  run: (cell, table, value) => {
    if (value === 'delete') {
      deleteColumn(table, cell);
    } else {
      insertColumn(table, cell, value === 'after');
    }
  },
});

tableCommand('tableCells', {
  title: 'Cell',
  type: 'dropdown',
  options: { mergeRight: 'Merge right', mergeDown: 'Merge down', split: 'Split cell' },
  run: (cell, table, value) => {
    if (value === 'split') {
      splitCell(table, cell);
    } else {
      mergeCells(table, cell, value === 'mergeDown' ? 'down' : 'right');
    }
  },
});

tableCommand('tableCellVerticalAlign', {
  title: 'Vertical Align',
  type: 'dropdown',
  options: { top: 'Align Top', middle: 'Align Middle', bottom: 'Align Bottom' },
  value() {
    return currentCell(this)?.style.verticalAlign || 'middle';
  },
  run: (cell, _table, value) => cellVerticalAlign(cell, value ?? 'middle'),
});

tableCommand('tableCellHorizontalAlign', {
  title: 'Horizontal Align',
  type: 'dropdown',
  options: ALIGNMENTS,
  value() {
    return currentCell(this)?.style.textAlign || 'left';
  },
  run: (cell, _table, value) => cellHorizontalAlign(cell, value ?? 'left'),
});

function classDropdown(
  name: string,
  title: string,
  key: 'tableStyles' | 'tableCellStyles',
  multipleKey: 'tableMultipleStyles' | null,
  target: (editor: Yahe) => HTMLElement | null,
): void {
  tableCommand(name, {
    title,
    type: 'dropdown',
    options() {
      return this.opts[key];
    },
    disabled() {
      return !currentCell(this) || !Object.keys(this.opts[key]).length;
    },
    value() {
      const el = target(this);
      return Object.keys(this.opts[key]).find((cls) => cls.split(/\s+/).every((c) => el?.classList.contains(c))) ?? '';
    },
    exec(value) {
      const el = target(this);
      if (!el || !value) return;
      const classes = value.split(/\s+/);
      const on = classes.every((c) => el.classList.contains(c));
      if (on) {
        el.classList.remove(...classes);
      } else {
        if (multipleKey && !this.opts[multipleKey]) {
          for (const other of Object.keys(this.opts[key])) {
            el.classList.remove(...other.split(/\s+/));
          }
        }
        el.classList.add(...classes);
      }
      if (!el.getAttribute('class')) el.removeAttribute('class');
    },
  });
}

classDropdown('tableStyle', 'Table Style', 'tableStyles', 'tableMultipleStyles', (editor) => currentTable(editor));
classDropdown('tableCellStyle', 'Cell Style', 'tableCellStyles', null, (editor) => currentCell(editor));

// ------------------------------------------------------------------ special characters

function charsPopup(editor: Yahe, close: () => void): HTMLElement {
  const sets = editor.opts.specialCharactersSets;
  const range = editor.range().cloneRange();
  const select = h('select', { class: 'yahe-input', 'aria-label': editor.t('Special Characters') });
  for (const [i, s] of sets.entries()) {
    select.appendChild(h('option', { value: String(i) }, editor.t(s.title)));
  }
  const grid = h('div', { class: 'yahe-chars', role: 'grid', 'aria-label': editor.t('Special Characters') });
  const show = (i: number): void => {
    grid.innerHTML = '';
    sets[i]?.chars.forEach((ch, j) => {
      const b = h('button', { type: 'button', class: 'yahe-char', title: ch, tabindex: j === 0 ? '0' : '-1' }, ch);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        close();
        act(editor, (r) => {
          const target = range.startContainer.isConnected ? range : r;
          setRange(target);
          target.deleteContents();
          const text = editor.el.ownerDocument.createTextNode(ch);
          target.insertNode(text);
          const after = editor.el.ownerDocument.createRange();
          after.setStart(text, text.length);
          after.collapse(true);
          setRange(after);
          editor.el.normalize();
        });
      });
      grid.appendChild(b);
    });
  };
  select.addEventListener('change', () => show(Number(select.value)));
  arrowNavigation(grid, '.yahe-char', true, 10);
  show(0);
  const box = h('div', { class: 'yahe-chars-popup' });
  if (sets.length > 1) box.appendChild(select);
  box.appendChild(grid);
  setTimeout(() => (grid.firstElementChild as HTMLElement | null)?.focus(), 0);
  return box;
}

Yahe.registerCommand('specialCharacters', {
  title: 'Special Characters',
  type: 'dropdown',
  plugin: 'specialCharacters',
  popup(close) {
    return charsPopup(this, close);
  },
});

// ------------------------------------------------------------------ context bars (link, image, table)

/** Bars shown under a link, a selected image or a table cell. */
Yahe.registerPlugin(
  'contextBars',
  (editor) => {
    let target: Element | null = null;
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
    return {
      destroy() {
        editor.wrapper.removeEventListener('scroll', onScroll);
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
