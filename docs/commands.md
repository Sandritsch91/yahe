# Toolbar, commands and plugins

## Built-in commands

Use these names in `toolbarButtons` and with `editor.commands.exec(name, value)`.

| Command | Plugin | Value | Description |
|---|---|---|---|
| `bold`, `italic`, `underline`, `strikeThrough` | | | Toggle `<strong>`, `<em>`, `<u>`, `<s>`. |
| `subscript`, `superscript` | | | Toggle `<sub>` / `<sup>` (one replaces the other). |
| `undo`, `redo` | | | History. |
| `clearFormatting` | | | Removes inline formatting and inline styles from the selection. |
| `selectAll` | | | Selects the whole content. |
| `indent`, `outdent` | | | Nests list items; indents other blocks by `indentStep`. |
| `insertHR` | | | Inserts a horizontal rule. |
| `paragraphFormat` | `paragraphFormat` | `N`, `H1`...`H6`, `PRE`, ... | Dropdown with the entries of the `paragraphFormat` option. |
| `align` | `align` | `left`, `center`, `right`, `justify` | Dropdown. |
| `alignLeft`, `alignCenter`, `alignRight`, `alignJustify` | `align` | | Single alignment buttons. |
| `formatOL`, `formatUL` | `lists` | | Toggle numbered / bulleted lists; switching converts the list. |
| `quote` | `quote` | | Toggles a `<blockquote>` around the selected blocks. |
| `fontSize` | `fontSize` | e.g. `'18'` (px) | Dropdown. Not in the default toolbar. |
| `fontFamily` | `fontFamily` | a CSS font-family | Dropdown. Not in the default toolbar. |
| `textColor`, `backgroundColor` | `colors` | a CSS colour or `REMOVE` | Swatches and a hex input. |
| `insertLink` | `link` | | Link popup (also edits the link at the caret). |
| `linkOpen`, `linkEdit`, `linkStyle`, `linkRemove` | `link` | | Buttons of the link bar. |
| `insertImage` | `image` | | Image popup: upload, drop or URL. |
| `imageReplace`, `imageAlign`, `imageCaption`, `imageAlt`, `imageSize`, `imageRemove` | `image` | `imageAlign`: `left`, `center`, `right`, `''` | Buttons of the image bar; `imageCaption` toggles a `<figure>`/`<figcaption>` around the selected image. |
| `insertFile` | `file` | | Upload popup for attachments: choose or drop files, each goes in as a link. Needs `fileUploadURL`. Not in the default toolbar. |
| `insertVideo` | `video` | | Video popup: a YouTube or Vimeo link, or embed code (`videoAllowedProviders`). |
| `videoAlign`, `videoRemove` | `video` | `videoAlign`: `left`, `center`, `right`, `''` | Buttons of the video bar, shown when a video is clicked. |
| `insertTable` | `table` | | Size grid. |
| `tableHeader`, `tableRemove` | `table` | | Toggle the header row; delete the table. |
| `tableRows` | `table` | `above`, `below`, `delete` | |
| `tableColumns` | `table` | `before`, `after`, `delete` | |
| `tableCells` | `table` | `mergeRight`, `mergeDown`, `split` | |
| `tableCellVerticalAlign` | `table` | `top`, `middle`, `bottom` | |
| `tableCellHorizontalAlign` | `table` | `left`, `center`, `right`, `justify` | |
| `tableStyle`, `tableCellStyle` | `table` | a class from `tableStyles` / `tableCellStyles` | Toggle a class. |
| `specialCharacters` | `specialCharacters` | | Character picker. |
| `findReplace` | `findReplace` | | Find and replace popup (Ctrl+F): match case, whole words, previous/next, replace one or all. Works in read-only mode (find only). |
| `html` | `codeView` | | Toggles the HTML source view. |
| `fullscreen` | `fullscreen` | | Toggles fullscreen. |

```js
editor.commands.exec('paragraphFormat', 'H2');
editor.commands.exec('textColor', '#e03131');
editor.commands.exec('tableRows', 'below');
```

## Toolbar layout

A flat list with `'|'` between groups:

```js
toolbarButtons: ['bold', 'italic', '|', 'formatUL', 'formatOL', '|', 'insertLink']
```

Or groups as nested arrays:

```js
toolbarButtons: [['bold', 'italic'], ['formatUL', 'formatOL'], ['insertLink']]
```

Froala's object form is accepted too; each entry becomes a group:

```js
toolbarButtons: {
  moreText: { buttons: ['bold', 'italic', 'underline'] },
  moreParagraph: { buttons: ['formatOL', 'formatUL', 'quote'] },
}
```

When space runs out, the toolbar wraps onto further lines. With `toolbarMore: true` it keeps one line instead:
the groups that do not fit move, from the end, into a row that the "More" button opens.

Unknown names and buttons of disabled plugins are left out. Change the toolbar later with
`editor.option('toolbarButtons', [...])`.

## Plugins

Each feature group belongs to a plugin: `paragraphFormat`, `align`, `lists`, `quote`, `fontSize`, `fontFamily`,
`colors`, `link`, `image`, `file`, `video`, `table`, `specialCharacters`, `findReplace`, `codeView`, `fullscreen`, `charCounter`,
`wordCounter`, `autosave`, and `autoformat` (the
[typing shortcuts](keyboard-and-accessibility.md#typing-shortcuts)). Disabling a plugin removes its buttons,
shortcuts and popups:

```js
new Yahe('#a', { pluginsEnabled: ['lists', 'link'] });   // only these (plus the basic commands)
new Yahe('#b', { pluginsDisabled: ['image', 'table'] }); // everything except these
```

The basic commands (inline formats, undo/redo, indent/outdent, clearFormatting, insertHR) don't belong to a
plugin and are always available; leave them out of `toolbarButtons` to hide their buttons.

Disabling `image` also stops images from being pasted or dropped.

## Your own commands

```js
Yahe.defineIcon('stamp', '<path d="M5 20h14M7 16h10l-1-5H8l-1 5zM12 4a3 3 0 0 0-3 3v4h6V7a3 3 0 0 0-3-3z"/>');

Yahe.registerCommand('insertSignature', {
  title: 'Insert signature',   // tooltip and accessible name; translated through the language
  icon: 'stamp',
  exec() {
    this.html.insert('<p>— Kind regards</p>');
  },
});

new Yahe('#editor', { toolbarButtons: [...Yahe.DEFAULTS.toolbarButtons, 'insertSignature'] });
```

Icons are the inside of a 24×24 `<svg>` drawn with strokes (`stroke="currentColor"`, no fill), or a whole
`<svg>` element. Instead of an icon, a command can show a text `label`.

A dropdown:

```js
Yahe.registerCommand('lineHeight', {
  title: 'Line height',
  type: 'dropdown',
  label: '↕',
  options: { '1': 'Single', '1.5': '1.5', '2': 'Double' },
  value() { return getComputedStyle(this.range().startContainer.parentElement).lineHeight; },
  exec(value) { /* ... */ },
});
```

A dropdown with its own content: `popup(close)` returns an element and calls `close()` when done.

All fields of a command definition:

| Field | Description |
|---|---|
| `title` | Tooltip and accessible name (English; translated). |
| `icon` | Icon name or SVG markup. Defaults to the command's name. |
| `label` | Text shown instead of an icon. |
| `type` | `'button'` (default) or `'dropdown'`. |
| `plugin` | The plugin the command belongs to. |
| `shortcut` | Shortcut shown in the tooltip (the shortcut itself is not bound). |
| `options` | Dropdown entries `value → label`, or a function returning them. |
| `popup(close)` | Builds custom dropdown content. |
| `exec(value)` | Runs the command. `this` is the editor. |
| `active()` | `true` shows the button pressed. |
| `value()` | The current value, marks the checked dropdown entry. |
| `disabled()` | `true` disables the button. |
| `undo` | Record an undo step around the command (default `true`). |
| `focus` | Restore the selection and focus before running (default `true`). |
| `codeView` | Usable in the code view (default `false`). |
| `readOnly` | Usable in read-only mode (default `false`). |

## Your own plugins

A plugin is a function called with each editor when it is created. It may return `init` (called once the editor
is ready) and `destroy` (called by `editor.destroy()`).

```js
Yahe.registerPlugin('wordCount', (editor) => {
  const out = document.createElement('span');
  const update = () => { out.textContent = `${editor.el.textContent.trim().split(/\s+/).filter(Boolean).length} words`; };
  return {
    init() {
      editor.box.appendChild(out);
      editor.events.on('contentChanged', update);
      update();
    },
    destroy() { out.remove(); },
  };
});
```

Plugins obey `pluginsEnabled` / `pluginsDisabled` like the built-in ones.
