/**
 * HTML sanitizer. Parses the HTML inertly (DOMParser: no scripts run, no resources load), then walks the
 * tree with allowlists for tags, attributes, CSS properties and URL schemes. Used for every way HTML gets
 * into the editor: initial content, html.set(), html.insert(), paste, drop and the code view.
 */

export interface SanitizeOptions {
  /** Tags kept. Others are unwrapped: the element goes, its children stay. */
  allowedTags: string[];
  /** Attributes kept. A trailing `*` matches a prefix (`data-*`). */
  allowedAttrs: string[];
  /** CSS properties kept in `style`. */
  allowedStyleProps: string[];
  /** Tags removed together with their content. */
  removeTags: string[];
  /** URL schemes allowed in href/src besides relative URLs. */
  allowedSchemes: string[];
  /** Attributes always removed (applied after allowedAttrs). */
  deniedAttrs?: string[];
}

const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'cite', 'action', 'formaction', 'background', 'poster', 'longdesc']);
/** Attributes holding a list of URLs ("a.png 1x, b.png 2x"). Not in the default allowlist, but may be added. */
const SRCSET_ATTRS = new Set(['srcset', 'imagesrcset']);
/** Image types that can be embedded as data URLs. SVG is left out: it can carry scripts. */
const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/=\s]+$/i;
const STYLE_VALUE_DENY = /url\s*\(|expression\s*\(|javascript:|@import|behaviou?r\s*:|-moz-binding/i;

/** Parses HTML into an inert document's body. */
export function parseHtml(html: string): HTMLElement {
  const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${html}</body></html>`, 'text/html');
  return doc.body;
}

/** True if a URL is safe to keep in an href/src attribute. */
export function isSafeUrl(value: string, schemes: string[], allowDataImage = false): boolean {
  // Browsers ignore control characters and whitespace inside the scheme ("java\tscript:").
  const url = value.replace(/[\u0000- \u007f-\u009f]/g, '');
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  if (!match) {
    return true; // relative URL, fragment or query
  }
  const scheme = match[1].toLowerCase();
  if (scheme === 'data') {
    return allowDataImage && DATA_IMAGE.test(value.trim());
  }
  return schemes.includes(scheme);
}

/**
 * True if every URL of a srcset is safe. Splitting at every comma cuts data: URLs apart, so they fail the
 * check; that is on purpose (data: URLs are not allowed in srcset).
 */
export function isSafeSrcset(value: string, schemes: string[]): boolean {
  return value.split(',').every((candidate) => isSafeUrl(candidate.trim().split(/\s+/)[0] ?? '', schemes));
}

function attrAllowed(name: string, list: string[]): boolean {
  return list.some((entry) => (entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : entry === name));
}

/** Keeps only allowed, harmless declarations of a style attribute. Returns '' if nothing is left. */
export function sanitizeStyle(style: string, allowedProps: string[]): string {
  const out: string[] = [];
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 1) {
      continue;
    }
    const prop = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (!value || !allowedProps.includes(prop) || STYLE_VALUE_DENY.test(value) || /[<>]/.test(value)) {
      continue;
    }
    out.push(`${prop}: ${value}`);
  }
  return out.join('; ');
}

function cleanElement(el: Element, opts: SanitizeOptions): void {
  const tag = el.tagName.toLowerCase();
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const keep =
      !name.startsWith('on') &&
      attrAllowed(name, opts.allowedAttrs) &&
      !(opts.deniedAttrs && attrAllowed(name, opts.deniedAttrs));
    if (!keep) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (URL_ATTRS.has(name) && !isSafeUrl(attr.value, opts.allowedSchemes, tag === 'img' && name === 'src')) {
      el.removeAttribute(attr.name);
    } else if (SRCSET_ATTRS.has(name) && !isSafeSrcset(attr.value, opts.allowedSchemes)) {
      el.removeAttribute(attr.name);
    } else if (name === 'style') {
      const style = sanitizeStyle(attr.value, opts.allowedStyleProps);
      if (style) {
        el.setAttribute('style', style);
      } else {
        el.removeAttribute('style');
      }
    } else if (name === 'target' && !/^_(blank|self|parent|top)$/.test(attr.value)) {
      el.removeAttribute('target');
    }
  }
  // A link opening a new window must not get access to the opener.
  if (tag === 'a' && el.getAttribute('target') === '_blank') {
    const rel = new Set((el.getAttribute('rel') ?? '').split(/\s+/).filter(Boolean));
    rel.add('noopener');
    el.setAttribute('rel', [...rel].join(' '));
  }
}

/** Sanitizes a subtree in place. */
export function sanitizeNode(root: Node, opts: SanitizeOptions): void {
  const allowed = new Set(opts.allowedTags.map((t) => t.toLowerCase()));
  const remove = new Set(opts.removeTags.map((t) => t.toLowerCase()));
  const walk = (parent: Node): void => {
    let child = parent.firstChild;
    while (child) {
      const next = child.nextSibling;
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        const tag = el.tagName.toLowerCase();
        if (remove.has(tag)) {
          el.remove();
        } else if (!allowed.has(tag)) {
          // Unwrap: keep the content, drop the element. Sanitize the children first, then move them up.
          walk(el);
          while (el.firstChild) {
            parent.insertBefore(el.firstChild, el);
          }
          el.remove();
        } else {
          cleanElement(el, opts);
          walk(el);
          // A <span> without attributes does nothing.
          if (tag === 'span' && !el.attributes.length) {
            while (el.firstChild) {
              parent.insertBefore(el.firstChild, el);
            }
            el.remove();
          }
        }
      } else if (child.nodeType === Node.COMMENT_NODE || child.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
        parent.removeChild(child);
      } else if (child.nodeType !== Node.TEXT_NODE) {
        parent.removeChild(child);
      }
      child = next;
    }
  };
  walk(root);
}

/** Sanitizes an HTML string and returns the cleaned HTML. */
export function sanitize(html: string, opts: SanitizeOptions): string {
  const body = parseHtml(html);
  sanitizeNode(body, opts);
  return body.innerHTML;
}

/**
 * Removes the noise Microsoft Word, LibreOffice and Google Docs put on the clipboard: conditional comments,
 * Office namespaced tags (<o:p>), mso-* styles and Mso* classes, and Google Docs' wrapping <b> element.
 */
export function cleanOfficeHtml(html: string): string {
  let out = html
    .replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '')
    .replace(/<!\[if[\s\S]*?<!\[endif\]>/gi, '')
    .replace(/<\/?[a-z]+:[a-z]+[^>]*>/gi, '')
    .replace(/<!--StartFragment-->|<!--EndFragment-->/g, '');
  const body = parseHtml(out);
  for (const el of Array.from(body.querySelectorAll('[style]'))) {
    const style = (el.getAttribute('style') ?? '')
      .split(';')
      .filter((d) => d.trim() && !/^\s*mso-/i.test(d))
      .join(';');
    if (style.trim()) {
      el.setAttribute('style', style);
    } else {
      el.removeAttribute('style');
    }
  }
  for (const el of Array.from(body.querySelectorAll('[class]'))) {
    const cls = (el.getAttribute('class') ?? '')
      .split(/\s+/)
      .filter((c) => c && !/^Mso/i.test(c))
      .join(' ');
    if (cls) {
      el.setAttribute('class', cls);
    } else {
      el.removeAttribute('class');
    }
  }
  // Google Docs wraps the whole fragment in <b style="font-weight:normal" id="docs-internal-guid-...">
  for (const el of Array.from(body.querySelectorAll('b[id^="docs-internal-guid"]'))) {
    while (el.firstChild) {
      el.parentNode!.insertBefore(el.firstChild, el);
    }
    el.remove();
  }
  // Google Docs marks bold/italic with spans styles; turn the common ones into semantic tags.
  for (const span of Array.from(body.querySelectorAll('span[style]')) as HTMLElement[]) {
    const weight = span.style.fontWeight;
    const italic = span.style.fontStyle === 'italic';
    const underline = /underline/.test(span.style.textDecoration);
    let inner: Node = span;
    const wrap = (tag: string): void => {
      const el = span.ownerDocument.createElement(tag);
      while (inner.firstChild) {
        el.appendChild(inner.firstChild);
      }
      inner.appendChild(el);
      inner = el;
    };
    if (weight === 'bold' || Number(weight) >= 600) {
      span.style.removeProperty('font-weight');
      wrap('strong');
    }
    if (italic) {
      span.style.removeProperty('font-style');
      wrap('em');
    }
    if (underline) {
      span.style.removeProperty('text-decoration');
      wrap('u');
    }
    if (span.style.fontWeight === 'normal' || span.style.fontWeight === '400') {
      span.style.removeProperty('font-weight');
    }
    if (span.style.fontStyle === 'normal') {
      span.style.removeProperty('font-style');
    }
  }
  out = body.innerHTML;
  return out;
}
