# Theming

## Colour mode

```js
new Yahe('#editor', { theme: 'auto' });   // 'light' (default), 'dark' or 'auto' (follow the OS)
editor.option('theme', 'dark');
```

The option sets `data-theme` on the editor. The classes `yahe--light` and `yahe--dark` (e.g. via `editorClass`)
force a mode regardless of the option.

## Custom properties

Every colour and size is a CSS custom property. yahe declares them inside `:where()`, so any rule of yours on
`.yahe` wins, whatever the load order:

```css
.yahe {
  --yahe-accent: #7c3aed;
  --yahe-radius: 4px;
  --yahe-min-height: 240px;
}
```

| Property | Used for |
|---|---|
| `--yahe-font`, `--yahe-font-size` | The editor's UI (toolbar, popups). |
| `--yahe-content-font` | The content (`inherit` by default: the page's font). |
| `--yahe-bg`, `--yahe-fg`, `--yahe-muted` | Background, text, secondary text. |
| `--yahe-border`, `--yahe-radius`, `--yahe-shadow` | Borders, corners, popup shadow. |
| `--yahe-toolbar-bg` | Toolbar and status bar background. |
| `--yahe-hover-bg`, `--yahe-active-bg` | Button hover and pressed states. |
| `--yahe-accent`, `--yahe-accent-fg`, `--yahe-accent-text`, `--yahe-focus-ring` | Primary colour, text on it, the primary colour as a text colour (derived from `--yahe-accent`, darker in light mode and lighter in dark mode for contrast), focus ring. |
| `--yahe-selected` | Outline of the selected image and highlighted grid cells. |
| `--yahe-code-bg`, `--yahe-quote-border`, `--yahe-table-border` | Content: code, quotes, tables. |
| `--yahe-error` | Validation errors and the exceeded counter. |
| `--yahe-find-match`, `--yahe-find-current` | Highlight of find matches and of the current match (needs the CSS Custom Highlight API). |
| `--yahe-padding`, `--yahe-min-height` | Padding and minimum height of the content. |
| `--yahe-btn` | Toolbar button size. |
| `--yahe-z` | z-index of popups (and the fullscreen editor). |

The dark values are a second set of the same properties; override them under
`.yahe[data-theme='dark']` (and inside `@media (prefers-color-scheme: dark)` for `.yahe[data-theme='auto']`).

## Bootstrap 5

```html
<link rel="stylesheet" href="bootstrap.min.css">
<link rel="stylesheet" href="node_modules/@sandritsch91/yahe/dist/yahe.css">
<link rel="stylesheet" href="node_modules/@sandritsch91/yahe/dist/themes/bootstrap5.css">
```

The theme takes colours, radii, fonts and shadows from Bootstrap's CSS variables, so a customised Bootstrap and
`data-bs-theme="dark"` apply automatically (leave the `theme` option at `light` and let Bootstrap switch). It
raises `--yahe-z` above Bootstrap's modals and shows `.is-invalid` / `.is-valid` on the textarea as a red or
green editor border.

## Content styles

The content element has the class `yahe-view`. The editor's stylesheet gives it sensible defaults for paragraphs,
headings, lists, quotes, code, tables, images and rules. To show saved HTML the same way outside the editor,
wrap it in an element with that class:

```html
<article class="yahe-view"><?= $savedHtml ?></article>
```

Outside the editor the `--yahe-*` properties are not set and the light defaults apply; on a dark page, set
`--yahe-table-border`, `--yahe-quote-border`, `--yahe-code-bg` and `--yahe-accent` on the article.

Or style the content yourself with `.yahe .yahe-view p { ... }`.

## CSS classes

| Class | Element |
|---|---|
| `.yahe` | Outer element. Modifiers: `--focused`, `--disabled`, `--code-view`, `--fullscreen`, `--uploading`, `--empty`, `--toolbar-bottom`, `--sticky`. |
| `.yahe-toolbar`, `.yahe-group`, `.yahe-separator` | Toolbar and its groups. |
| `.yahe-btn`, `.yahe-btn--<command>`, `.yahe-btn--active` | Buttons. |
| `.yahe-wrapper`, `.yahe-element` | Scrolling area and the `contenteditable` element. |
| `.yahe-placeholder` | Placeholder. |
| `.yahe-code` | Code view textarea. |
| `.yahe-statusbar`, `.yahe-counter` | Status bar and character counter. |
| `.yahe-popup`, `.yahe-menu`, `.yahe-context-bar` | Popups, menus, link/image/table bars. |
