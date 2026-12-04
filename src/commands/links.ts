/**
 * Links: the link popup and commands, and helpers to insert and remove links.
 */
import { closest, h, isElement } from '../dom';
import { applyInline, removeInline } from '../format';
import { isSafeUrl } from '../sanitize';
import { setRange } from '../selection';
import { Yahe } from '../yahe';
import { act } from './shared';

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
