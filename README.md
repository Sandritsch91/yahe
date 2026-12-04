# yahe — Yet Another HTML Editor

[![npm](https://img.shields.io/npm/v/@sandritsch91/yahe)](https://www.npmjs.com/package/@sandritsch91/yahe)
[![Tests](https://github.com/Sandritsch91/yahe/actions/workflows/test.yml/badge.svg)](https://github.com/Sandritsch91/yahe/actions/workflows/test.yml)

A dependency-free WYSIWYG HTML editor written in TypeScript, with an API modelled on
[Froala Editor](https://froala.com/wysiwyg-editor/)'s: `editor.html.get()`, `editor.events.on()`,
`toolbarButtons`, `pluginsEnabled` and so on. yahe is an independent project and has no connection with Froala.

**[Try the demo](https://sandritsch91.github.io/yahe/)** · **[Options playground](https://sandritsch91.github.io/yahe/demo/playground.html)**: change any option and copy the configuration

- Formatting, headings, lists, quotes, alignment, indentation, colours, fonts
- Links with styles and predefined lists; images with upload, paste, drop, alignment, captions and resizing
- YouTube and Vimeo videos, from a link or embed code
- Tables with header rows, merged cells, row/column/cell operations and styles
- Find and replace, word and character counters, autosave of drafts
- Markdown-style typing shortcuts (`# `, `- `, `**bold**`, ...) and automatic links for typed URLs
- Its own editing engine (no `document.execCommand`) and its own undo history
- An allowlist sanitizer for everything that enters the editor (iframes only for rebuilt video embeds), with cleanup for Word and Google Docs pastes
- Keyboard accessible toolbar and popups, ARIA roles, translated UI (de, fr, it, es, nl, pt, pl, ja, zh)
- A classic toolbar (wrapping, or collapsing into a "More" row on narrow screens), or an inline one that floats
  over the selected text
- Light, dark and auto colour modes; a Bootstrap 5 theme

## Usage

```bash
npm install @sandritsch91/yahe
```

```js
import { Yahe } from '@sandritsch91/yahe';
import '@sandritsch91/yahe/yahe.css';

// On a <textarea>: the textarea is kept in sync, so forms submit the HTML.
const editor = new Yahe('#body', {
  heightMin: 200,
  imageUploadURL: '/upload',  // answers {"link": "<url>"}
  events: {
    contentChanged() { console.log(this.html.get()); },
  },
});
```

### Without a build step

As an ES module:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.css">
<script type="module">
  import { Yahe } from 'https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.js';
  new Yahe('#body');
</script>
```

As a classic script, which sets `window.yahe`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.css">
<script src="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.umd.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe-i18n.umd.js"></script> <!-- optional -->
<script>
  new yahe.Yahe('#body', { language: 'de' });
</script>
```

Pin a version in production, e.g. `@sandritsch91/yahe@0.1.0`.

### Coming from Froala

| Froala | yahe |
|---|---|
| `new FroalaEditor('#e', opts)` | `new Yahe('#e', opts)` |
| `editor.html.get()` / `set()` / `insert()` | the same |
| `editor.events.on('contentChanged', fn)` | the same |
| `editor.commands.bold()` / `exec(...)` | the same |
| `editor.undo.run()` / `redo()` / `saveStep()` | the same |
| `editor.edit.on()` / `off()`, `codeView.toggle()`, `fullscreen.toggle()` | the same |
| `FroalaEditor.DEFAULTS` | `Yahe.DEFAULTS` / `Yahe.setDefaults()` |
| `FroalaEditor.RegisterCommand` / `DefineIcon` | `Yahe.registerCommand` / `Yahe.defineIcon` (SVG) |
| `FroalaEditor.PLUGINS.x = fn` | `Yahe.registerPlugin('x', fn)` |
| `FroalaEditor.ENTER_P` / `ENTER_DIV` / `ENTER_BR` | `Yahe.ENTER_P` / ... |

Most options keep their Froala names (`toolbarButtons`, `placeholderText`, `heightMin`, `pluginsEnabled`,
`pasteDeniedAttrs`, `linkStyles`, `imageUploadURL`, `tableStyles`, `charCounterMax`, ...). What differs and what is
not included is listed in [Migrating from Froala](docs/migrating-from-froala.md).

### Themes

Override the CSS custom properties (`.yahe { --yahe-accent: hotpink; }`), set `theme: 'dark'` or `'auto'`, or
load the Bootstrap 5 theme after `yahe.css`:

```js
import 'bootstrap/dist/css/bootstrap.min.css';
import '@sandritsch91/yahe/yahe.css';
import '@sandritsch91/yahe/themes/bootstrap5.css';
```

### Security

Everything that enters the editor is sanitized with allowlists (tags, attributes, CSS properties, URL schemes).
That protects the editing page; it does not replace sanitizing the HTML **on your server**, which anyone can
send any HTML to. See [Security](docs/security.md).

## Documentation

Full documentation is in [`docs/`](docs/README.md):

- [Getting started](docs/getting-started.md): installation, loading, textarea vs. element, forms
- [Options](docs/options.md): every option with type, default and description
- [Methods](docs/methods.md): instance and static API, named exports
- [Events](docs/events.md): every event and its arguments
- [Toolbar, commands and plugins](docs/commands.md): built-in commands, custom commands, icons and plugins
- [Links, images and tables](docs/links-images-tables.md): link popup, image upload, table editing
- [Localisation](docs/localization.md): bundled languages and writing your own
- [Theming](docs/theming.md): CSS custom properties, dark mode, Bootstrap 5, content styles
- [Keyboard and accessibility](docs/keyboard-and-accessibility.md)
- [Security and HTML filtering](docs/security.md)
- [Migrating from Froala](docs/migrating-from-froala.md)

## Browser support

Current versions of Chrome, Edge, Firefox and Safari.

## Development

```bash
npm install
npm run dev      # demo page at http://localhost:5173 (also /demo/bootstrap5.html, /demo/playground.html)
npm run build:pages      # the demo site in site/, as published on GitHub Pages
npm test
npm run test:coverage
npm run lint     # Biome: lint and formatting (npm run lint:fix applies the fixes)
npx playwright install   # once: the browsers for the end-to-end tests
npm run test:e2e         # real typing in Chromium, Firefox and WebKit (e2e/)
npm run build    # dist/: ESM, CJS, UMD, CSS, languages, .d.ts
```

The screenshots in `e2e/__screenshots__` (`e2e/visual.spec.ts`) are checked in CI only, in Chromium on Linux. After
a visual change, run the **Update screenshots** workflow and commit the images it uploads.

## License

[MIT](LICENSE)
