# Security and HTML filtering

## What yahe does

All HTML that enters the editor (the initial content, `html.set()`, `html.insert()`, pasting, dropping and the
code view) is parsed with `DOMParser` into an inert document, where no scripts run and nothing loads, and then
filtered with allowlists:

- **Tags** not in `htmlAllowedTags` are unwrapped: the tag goes, its text stays.
- **Tags** in `htmlRemoveTags` (`script`, `style`, `iframe`, `object`, `embed`, `form`, `svg`, `math`, ...) are
  removed together with their content.
- **Attributes** not in `htmlAllowedAttrs` are removed. Event handler attributes (`on*`) are always removed,
  even if you allow them.
- **URLs** in `href`, `src` and similar attributes must be relative or use a scheme from `htmlAllowedSchemes`.
  Control characters and whitespace that browsers ignore (`java\tscript:`) are stripped before the check.
  `data:` URLs are only accepted in `<img src>`, and only for raster images (PNG, JPEG, GIF, WebP, AVIF, BMP),
  never SVG.
- **Styles** keep only properties from `htmlAllowedStyleProps`, and never values containing `url(`,
  `expression(`, `javascript:`, `@import`, `behavior` or `-moz-binding`.
- `target` must be `_blank`, `_self`, `_parent` or `_top`; links with `target="_blank"` get `rel="noopener"`.
- Comments are removed, and so are `<span>`s left without attributes.
- **Iframes** are removed with their content, except video embeds of the providers in `videoAllowedProviders`
  (YouTube and Vimeo by default; plugin `video`). Those are not filtered but rebuilt: the video ID is taken
  from the URL (exact host names, `https`, no user, password or port), a new canonical embed URL is made from
  it (`https://www.youtube-nocookie.com/embed/<id>`, `https://player.vimeo.com/video/<id>`), and a new
  `<iframe>` gets a fixed set of attributes; only the size, the title and allowed styles are taken over.
  `srcdoc`, `sandbox`, `name`, event handlers and anything inside the iframe never survive. Set
  `videoAllowedProviders: []`, leave `iframe` out of `htmlAllowedTags`, or disable the `video` plugin to remove
  all iframes again.

Pasted HTML is filtered once more with `pasteDeniedTags`, `pasteDeniedAttrs` and `pasteAllowedStyleProps`,
after Office markup has been cleaned.

The same sanitizer is exported for your own use:

```js
import { sanitize, DEFAULTS } from '@sandritsch91/yahe';

const clean = sanitize(html, {
  allowedTags: DEFAULTS.htmlAllowedTags,
  allowedAttrs: DEFAULTS.htmlAllowedAttrs,
  allowedStyleProps: DEFAULTS.htmlAllowedStyleProps,
  removeTags: DEFAULTS.htmlRemoveTags,
  allowedSchemes: DEFAULTS.htmlAllowedSchemes,
  videoProviders: ['youtube', 'vimeo'], // optional: without it, all iframes are removed
});
```

## Tightening the rules

```js
new Yahe('#comment', {
  htmlAllowedTags: ['p', 'br', 'strong', 'em', 'a', 'ul', 'ol', 'li', 'blockquote'],
  htmlAllowedAttrs: ['href', 'title'],
  htmlAllowedStyleProps: [],
  htmlAllowedSchemes: ['https', 'mailto'],
  toolbarButtons: ['bold', 'italic', 'insertLink', 'formatUL', 'formatOL', 'quote'],
});
```

This list has no `iframe`, so it also removes video embeds. Remove the buttons whose output your rules drop, so users don't format text that disappears on save.

## Content Security Policy and Trusted Types

yahe needs no `'unsafe-eval'` and no inline scripts. A policy such as this one works:

```
default-src 'self'; img-src 'self' data:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com;
style-src 'self'
```

- `img-src data:` is only needed for images embedded as data URLs (no `imageUploadURL`, or pasted images).
- `frame-src` is only needed for video embeds (`videoAllowedProviders`).
- No `'unsafe-inline'` is needed for styles. The `style` attributes of the content (colours, font sizes, image
  widths, alignment) still show while editing: yahe parses HTML in an inert document, moves the nodes into the
  editor, and sets a style the policy blocked again through the CSSOM, which the policy allows (Firefox applies the
  policy to the inert document too, and to the sanitizer's own style writes). Browsers may still
  log a CSP message for such attributes (Safari: "Refused to apply a stylesheet"); the styles do show.

**Trusted Types.** On a page that enforces Trusted Types (`require-trusted-types-for 'script'`), yahe writes HTML
through its own policy named `yahe`. Allow it in the `trusted-types` directive:

```
require-trusted-types-for 'script'; trusted-types yahe
```

If yahe is loaded more than once on the page (two bundles), add `'allow-duplicates'`. If the policy cannot be
created, yahe logs a warning and the browser blocks the editor's HTML writes.

The policy passes HTML through unchanged and is not exposed: yahe only writes sanitized content, its own
snapshots of the content for undo, and markup built from icons and escaped text. Untrusted HTML is parsed only in
an inert document, by the sanitizer. Icons registered with `Yahe.defineIcon()` and the HTML a plugin builds are
trusted as code: don't build them from user input.

## What yahe cannot do for you

**Always sanitize on the server.** The editor runs in the user's browser; anyone can send any HTML to your
endpoint without it. Clean the HTML on the server with a maintained library for your platform (e.g.
HTML Purifier for PHP, `bleach`/`nh3` for Python, `sanitize-html` or DOMPurify for Node, OWASP Java HTML
Sanitizer, `Ganss.Xss` for .NET), with rules at least as strict as the editor's.

If you allow videos, your server must allow the same iframes, and only those: `src` starting with
`https://www.youtube-nocookie.com/embed/`, `https://www.youtube.com/embed/` or `https://player.vimeo.com/video/`
followed by the ID (and optionally `?start=<seconds>` / `?h=<hash>`). Most server-side sanitizers have an
iframe host allowlist for this.

Also:

- Serve uploaded images and files from a domain or path that cannot run scripts, check their type and size on
  the server (`fileAllowedTypes` allows any file by default), and don't
  trust the file name.
- Add a Content Security Policy to pages that show user content.
- `html.insert(html, false)` skips the sanitizer: only use it with HTML you built yourself.
