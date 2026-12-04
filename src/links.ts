/**
 * Links: finding, inserting and removing them. Registers nothing: the commands are in commands/links.ts.
 */
import { closest, isElement } from './dom';
import { applyInline, removeInline } from './format';
import { isSafeUrl } from './sanitize';
import { setRange } from './selection';
import type { Yahe } from './yahe';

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
