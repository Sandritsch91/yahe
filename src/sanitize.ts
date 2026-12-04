/**
 * HTML sanitizer. Parses the HTML inertly (DOMParser: no scripts run, no resources load), then walks the
 * tree with allowlists for tags, attributes, CSS properties and URL schemes. Used for every way HTML gets
 * into the editor: initial content, html.set(), html.insert(), paste, drop and the code view.
 */
import { setStyleAttribute } from './dom';
import { trustedHtml } from './trusted';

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
  /**
   * Video providers whose embeds (`<iframe>`) are kept: `'youtube'`, `'vimeo'`. Every other iframe is removed.
   * A kept iframe is rebuilt from scratch with a canonical embed URL and a fixed set of attributes.
   */
  videoProviders?: string[];
}

const URL_ATTRS = new Set([
  'href',
  'xlink:href',
  'src',
  'cite',
  'action',
  'formaction',
  'background',
  'poster',
  'longdesc',
]);
/** Attributes holding a list of URLs ("a.png 1x, b.png 2x"). Not in the default allowlist, but may be added. */
const SRCSET_ATTRS = new Set(['srcset', 'imagesrcset']);
/** Image types that can be embedded as data URLs. SVG is left out: it can carry scripts. */
const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/=\s]+$/i;
const STYLE_VALUE_DENY = /url\s*\(|expression\s*\(|javascript:|@import|behaviou?r\s*:|-moz-binding/i;

/** Parses HTML into an inert document's body. */
export function parseHtml(html: string): HTMLElement {
  const doc = new DOMParser().parseFromString(
    trustedHtml(`<!doctype html><html><body>${html}</body></html>`),
    'text/html',
  );
  return doc.body;
}

/**
 * Parses HTML into nodes of `doc`, keeping the styles of the content visible on a page whose Content Security
 * Policy forbids style attributes in markup. The HTML is parsed in an inert document and the nodes are imported,
 * which Chromium and Safari accept; where the policy blocked a style anyway (Firefox applies it to the inert
 * document too), the style is set again through the CSSOM, which the policy allows
 * (property by property: Firefox also blocks assigning `cssText`).
 */
export function importHtml(doc: Document, html: string): Node[] {
  const nodes = Array.from(parseHtml(html).childNodes, (node) => doc.importNode(node, true));
  for (const node of nodes) {
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as Element;
    for (const styled of [el, ...Array.from(el.querySelectorAll('[style]'))]) {
      const css = styled.getAttribute('style');
      const style = (styled as HTMLElement).style;
      if (css?.trim() && style && !style.length) {
        // One property at a time: Firefox blocks a cssText assignment like the attribute itself.
        for (const declaration of css.split(';')) {
          const colon = declaration.indexOf(':');
          if (colon < 1) continue;
          const value = declaration.slice(colon + 1).trim();
          const important = /!\s*important$/i.test(value);
          style.setProperty(
            declaration.slice(0, colon).trim(),
            important ? value.replace(/!\s*important$/i, '').trim() : value,
            important ? 'important' : '',
          );
        }
      }
    }
  }
  return nodes;
}

/** Replaces the content of `el` with `html` (see importHtml). */
export function setHtml(el: Element, html: string): void {
  el.replaceChildren(...importHtml(el.ownerDocument, html));
}

/** True if a URL is safe to keep in an href/src attribute. */
export function isSafeUrl(value: string, schemes: string[], allowDataImage = false): boolean {
  // Browsers ignore control characters and whitespace inside the scheme ("java\tscript:").
  // biome-ignore lint/suspicious/noControlCharactersInRegex: browsers ignore these characters in URL schemes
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

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);

/** Seconds of a start time: `90`, `90s`, `1m30s`, `1h2m3s`. */
function startSeconds(value: string | null): number {
  const m = /^(?:(\d{1,2})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(value ?? '');
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/**
 * The embed URL for a video page or embed URL of an allowed provider (`'youtube'`, `'vimeo'`), or `null`.
 * The URL is rebuilt from the video's ID (plus a start time, or Vimeo's privacy hash); nothing else of the input
 * is kept. YouTube videos are embedded from youtube-nocookie.com unless the input already was a youtube.com embed.
 */
export function videoEmbedUrl(input: string, providers: string[]): string | null {
  let value = input.trim();
  // The URL parser drops tabs and newlines; such input is not a URL someone typed or copied.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this rejects
  if (!value || /[\u0000- \u007f-\u009f]/.test(value)) {
    return null;
  }
  if (value.startsWith('//')) {
    value = `https:${value}`;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || url.port) {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  if (providers.includes('youtube') && (host === 'youtu.be' || YOUTUBE_HOSTS.has(host))) {
    let id: string | null = null;
    if (host === 'youtu.be') {
      id = parts.length === 1 ? parts[0] : null;
    } else if (parts.length === 1 && parts[0] === 'watch') {
      id = url.searchParams.get('v');
    } else if (parts.length === 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
      id = parts[1];
    }
    // videoseries and live_stream are playlists and channels, not video IDs, though they have 11 characters.
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id) || id === 'videoseries' || id === 'live_stream') {
      return null;
    }
    const start = startSeconds(url.searchParams.get('start') ?? url.searchParams.get('t'));
    const base =
      host.endsWith('.youtube.com') || host === 'youtube.com'
        ? parts[0] === 'embed'
          ? 'https://www.youtube.com/embed/'
          : 'https://www.youtube-nocookie.com/embed/'
        : 'https://www.youtube-nocookie.com/embed/';
    return `${base}${id}${start ? `?start=${start}` : ''}`;
  }
  if (providers.includes('vimeo') && VIMEO_HOSTS.has(host)) {
    let id: string | undefined;
    let hash: string | null = url.searchParams.get('h');
    if (host === 'player.vimeo.com') {
      id = parts.length === 2 && parts[0] === 'video' ? parts[1] : undefined;
    } else {
      // vimeo.com/123, vimeo.com/123/abcdef (unlisted), vimeo.com/channels/x/123, vimeo.com/groups/x/videos/123
      const i = parts.findIndex((p) => /^\d+$/.test(p));
      const prefixOk =
        i === 0 || (i === 2 && parts[0] === 'channels') || (i === 3 && parts[0] === 'groups' && parts[2] === 'videos');
      if (i >= 0 && prefixOk && parts.length <= i + 2) {
        id = parts[i];
        hash = parts[i + 1] ?? hash;
      }
    }
    if (!id || !/^\d{1,12}$/.test(id)) {
      return null;
    }
    return `https://player.vimeo.com/video/${id}${hash && /^[0-9a-f]{6,20}$/.test(hash) ? `?h=${hash}` : ''}`;
  }
  return null;
}

/** A width/height attribute: 1–4000 pixels (or a percentage for the width), else the fallback. */
function frameSize(value: string | null | undefined, fallback: number, percent: boolean): string {
  const v = (value ?? '').trim();
  if (/^\d{1,4}$/.test(v) && Number(v) >= 1 && Number(v) <= 4000) {
    return v;
  }
  return percent && /^\d{1,3}%$/.test(v) && Number(v.slice(0, -1)) <= 100 ? v : String(fallback);
}

/**
 * A new video iframe for an embed URL from `videoEmbedUrl()`, with a fixed set of attributes. `from` is the
 * iframe being replaced: only its size, title and (sanitized) style are taken over.
 */
export function videoFrame(
  doc: Document,
  src: string,
  from?: Element | null,
  allowedStyleProps: string[] = [],
): HTMLIFrameElement {
  const frame = doc.createElement('iframe');
  frame.setAttribute('src', src);
  frame.setAttribute('width', frameSize(from?.getAttribute('width'), 560, true));
  frame.setAttribute('height', frameSize(from?.getAttribute('height'), 315, false));
  frame.setAttribute('title', from?.getAttribute('title')?.trim().slice(0, 200) || 'Video');
  frame.setAttribute('frameborder', '0');
  frame.setAttribute('allow', 'clipboard-write; encrypted-media; picture-in-picture; web-share');
  frame.setAttribute('allowfullscreen', '');
  frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  frame.setAttribute('loading', 'lazy');
  const style = sanitizeStyle(from?.getAttribute('style') ?? '', allowedStyleProps);
  if (style) {
    setStyleAttribute(frame, style);
  }
  return frame;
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
        setStyleAttribute(el, style);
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
        if (tag === 'iframe') {
          // Never unwrapped: only a rebuilt embed of an allowed video provider stays.
          const src = opts.videoProviders?.length
            ? videoEmbedUrl(el.getAttribute('src') ?? '', opts.videoProviders)
            : null;
          if (src) {
            const styled =
              attrAllowed('style', opts.allowedAttrs) && !(opts.deniedAttrs && attrAllowed('style', opts.deniedAttrs));
            el.replaceWith(videoFrame(el.ownerDocument, src, el, styled ? opts.allowedStyleProps : []));
          } else {
            el.remove();
          }
        } else if (remove.has(tag)) {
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
      setStyleAttribute(el, style);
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
