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

- Serve uploaded images from a domain or path that cannot run scripts, check their type on the server, and
  don't trust the file name.
- Add a Content Security Policy to pages that show user content.
- `html.insert(html, false)` skips the sanitizer: only use it with HTML you built yourself.
