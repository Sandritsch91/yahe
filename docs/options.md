# Options

Pass options to the constructor, set defaults for all editors with `Yahe.setDefaults()`, or read and change one
later with `editor.option(name[, value])`.

```js
const editor = new Yahe('#editor', { heightMin: 200, language: 'de' });
editor.option('placeholderText', 'Your reply');
editor.option('heightMax');  // read
```

Options marked **live** take effect when changed with `option()`. Others are read when the editor is created or
each time they are used (for example the link options when the link popup opens).

## General

| Option | Type | Default | Description |
|---|---|---|---|
| `toolbarButtons` | `Array<string \| string[]>` or Froala object | full set, see below | Commands in the toolbar. `'\|'` starts a new group; nested arrays are groups. **Live.** |
| `toolbarSticky` | `boolean` | `false` | Keep the toolbar at the top of the viewport while scrolling a long editor. |
| `toolbarStickyOffset` | `number` | `0` | Distance in px from the top of the viewport for the sticky toolbar (height of a fixed navbar). |
| `toolbarBottom` | `boolean` | `false` | Show the toolbar below the content. |
| `toolbarInline` | `boolean` | `false` | Inline mode: the toolbar floats above the selected text (below it near the top of the window) and is hidden while nothing is selected. Escape hides it, Alt+F10 shows it and moves into it. In the code view it sits at the top. Set when the editor is created. |
| `toolbarMore` | `boolean` | `false` | Instead of wrapping onto more lines, groups that do not fit move into a row opened with the "More" button at the end of the toolbar. Refits when the editor's width changes. |
| `toolbarVisibleWithoutSelection` | `boolean` | `false` | Inline mode: show the toolbar at the caret too. |
| `placeholderText` | `string` | `'Type something'` | Text shown while the editor is empty (translated). **Live.** |
| `height` | `number \| null` | `null` | Fixed height of the editing area in px. **Live.** |
| `heightMin` | `number \| null` | `null` | Minimum height in px. **Live.** |
| `heightMax` | `number \| null` | `null` | Maximum height in px; the content scrolls beyond it. **Live.** |
| `width` | `string \| null` | `null` | Width of the editor (any CSS length). |
| `enter` | `'p' \| 'div' \| 'br'` | `'p'` | What Enter inserts. `Yahe.ENTER_P/DIV/BR` and Froala's numbers 0/1/2 work too. Shift+Enter always inserts a `<br>`. **Live.** |
| `language` | `string \| Language \| null` | `null` | A registered language code (`'de'`) or a language object. See [Localisation](localization.md). |
| `direction` | `'auto' \| 'ltr' \| 'rtl'` | `'auto'` | Text direction. `auto` takes it from the language. |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'light'` | Colour mode; `auto` follows the operating system. **Live.** |
| `pluginsEnabled` | `string[] \| null` | `null` | Plugins to enable (`null`: all). See [plugins](commands.md#plugins). **Live.** |
| `pluginsDisabled` | `string[]` | `[]` | Plugins to disable, applied after `pluginsEnabled`. **Live.** |
| `readOnly` | `boolean` | `false` | Start read-only (`edit.off()`). **Live.** |
| `autofocus` | `boolean` | `false` | Focus the editor when it is created. |
| `spellcheck` | `boolean` | `true` | The `spellcheck` attribute of the editing area. **Live.** |
| `tabIndex` | `number \| null` | `null` | Tab index of the editing area. |
| `shortcutsEnabled` | `boolean \| string[]` | `true` | Keyboard shortcuts, see [Keyboard](keyboard-and-accessibility.md). A list of command names (as in Froala) enables only their shortcuts. |
| `tabIndent` | `boolean` | `true` | Tab / Shift+Tab indent list items and move between table cells. Elsewhere, and always when `false`, Tab moves the focus out of the editor. |
| `undoLimit` | `number` | `100` | Maximum number of undo steps. |
| `editorClass` | `string` | `''` | Extra classes for the editor's outer element. |
| `events` | `Record<string, Function>` | `{}` | Event handlers by name, see [Events](events.md). |
| `indentStep` | `number` | `20` | Indentation step in px for blocks outside lists. |
| `codeBeautifier` | `boolean` | `true` | Put one block per line in the code view. |

The default `toolbarButtons`:

```js
['undo', 'redo', '|',
 'paragraphFormat', '|',
 'bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript', '|',
 'textColor', 'backgroundColor', '|',
 'align', 'formatOL', 'formatUL', 'outdent', 'indent', 'quote', '|',
 'insertLink', 'insertImage', 'insertTable', 'specialCharacters', 'insertHR', '|',
 'clearFormatting', 'html', 'fullscreen']
```

## HTML filtering

See [Security and HTML filtering](security.md).

| Option | Type | Default | Description |
|---|---|---|---|
| `htmlAllowedTags` | `string[]` | text, list, table and section tags, `iframe` | Tags kept. Others are unwrapped: their content stays. `iframe` is never unwrapped: it allows video embeds (`videoAllowedProviders`); every other iframe is removed. |
| `htmlAllowedAttrs` | `string[]` | `href`, `src`, `alt`, `class`, `style`, `colspan`, ... | Attributes kept. A trailing `*` matches a prefix (`'data-*'`). |
| `htmlAllowedStyleProps` | `string[]` | `color`, `background-color`, `text-align`, `font-size`, ... | CSS properties kept in `style`. |
| `htmlRemoveTags` | `string[]` | `script`, `style`, `iframe`, `object`, `form`, `svg`, ... | Tags removed together with their content. Video embeds are decided by `htmlAllowedTags` and `videoAllowedProviders` instead. |
| `htmlAllowedSchemes` | `string[]` | `['http', 'https', 'mailto', 'tel']` | URL schemes allowed in `href`/`src`, besides relative URLs. |

## Paste

| Option | Type | Default | Description |
|---|---|---|---|
| `pastePlain` | `boolean` | `false` | Paste everything as plain text. |
| `pasteDeniedTags` | `string[]` | `[]` | Tags removed with their content from pasted HTML, on top of `htmlRemoveTags`. |
| `pasteDeniedAttrs` | `string[]` | `['class', 'id']` | Attributes removed from pasted HTML. |
| `pasteAllowedStyleProps` | `string[] \| null` | `null` | CSS properties kept in pasted HTML (`null`: `htmlAllowedStyleProps`). Use `[]` to drop all inline styles. |

Word, LibreOffice and Google Docs markup is cleaned before the sanitizer runs: conditional comments, `<o:p>`,
`mso-*` styles and `Mso*` classes are removed, and Google Docs' bold/italic/underline spans become
`<strong>`/`<em>`/`<u>`.

## Character counter

| Option | Type | Default | Description |
|---|---|---|---|
| `charCounterCount` | `boolean` | `true` | Show the character count in the status bar. **Live.** |
| `charCounterMax` | `number` | `-1` | Maximum number of characters (`-1`: no limit). Typing and pasting beyond it is blocked and `charCounter.exceeded` fires. |
| `wordCounterCount` | `boolean` | `false` | Show the number of words in the status bar (plugin `wordCounter`). Words joined by a hyphen count once; text in scripts without spaces (Chinese, Japanese, Thai) is split into words where the browser supports `Intl.Segmenter`. **Live.** |

## Paragraph format, fonts and colours

| Option | Type | Default | Description |
|---|---|---|---|
| `paragraphFormat` | `Record<string, string>` | `{N: 'Normal', H1..H4, PRE: 'Code'}` | Entries of the paragraph format dropdown: tag (or `N` for the default block) → label. |
| `fontSize` | `string[]` | `['8', '10', ..., '48']` | Sizes (px) offered by the `fontSize` dropdown. |
| `fontFamily` | `Record<string, string>` | Arial, Georgia, Tahoma, Times New Roman, Verdana, Courier New | CSS font-family value → label. |
| `colorsText` | `string[]` | 17 colours + `'REMOVE'` | Swatches of `textColor`. `'REMOVE'` removes the colour. |
| `colorsBackground` | `string[]` | 17 colours + `'REMOVE'` | Swatches of `backgroundColor`. |
| `colorsHEXInput` | `boolean` | `true` | Show a hex input below the swatches. |

## Links

| Option | Type | Default | Description |
|---|---|---|---|
| `linkAutoPrefix` | `string` | `'https://'` | Prefix for URLs typed without a scheme (`example.com` → `https://example.com`). |
| `linkStyles` | `Record<string, string>` | `{}` | Classes offered for links: class → label. |
| `linkMultipleStyles` | `boolean` | `true` | Allow more than one class from `linkStyles`. |
| `linkList` | `{text, href, target?}[]` | `[]` | Predefined links offered in the link popup. |
| `linkAlwaysBlank` | `boolean` | `false` | Always open links in a new tab. |
| `linkNoOpener` | `boolean` | `true` | Add `rel="noopener"` to links opening a new tab. |
| `linkNoReferrer` | `boolean` | `true` | Add `rel="noreferrer"` to links opening a new tab. |
| `linkAlwaysNoFollow` | `boolean` | `false` | Add `rel="nofollow"` to every link. |
| `linkTargetCheckbox` | `boolean` | `true` | Show the "Open in new tab" checkbox. |

## Images

| Option | Type | Default | Description |
|---|---|---|---|
| `imagePaste` | `boolean` | `true` | Accept images pasted from the clipboard. |
| `imageUpload` | `boolean` | `true` | Allow choosing files (otherwise images can only be inserted by URL). |
| `imageUploadURL` | `string \| null` | `null` | Upload endpoint; it must answer `{"link": "<url>"}`. Without it, files are embedded as data URLs. |
| `imageUploadParam` | `string` | `'file'` | Name of the file field. |
| `imageUploadParams` | `Record<string, string>` | `{}` | Extra form fields (a CSRF token, ...). |
| `imageUploadMethod` | `string` | `'POST'` | HTTP method. |
| `imageUploadHeaders` | `Record<string, string>` | `{}` | Extra request headers. |
| `imageMaxSize` | `number` | `10485760` (10 MB) | Maximum file size in bytes. |
| `imageAllowedTypes` | `string[]` | `['jpeg', 'jpg', 'png', 'gif', 'webp']` | Allowed types (MIME subtype or extension). |
| `imageDefaultWidth` | `string \| number` | `''` | Width of inserted images: a CSS length, a number of px, or `''` for the natural size. |
| `imageResize` | `boolean` | `true` | Show a resize handle on the selected image. |
| `imageMove` | `boolean` | `true` | Move images by dragging them with the mouse or a pen. A captioned image moves with its `<figure>`. `false` leaves dragging to the browser. |

## Files

| Option | Type | Default | Description |
|---|---|---|---|
| `fileUploadURL` | `string \| null` | `null` | Upload endpoint for attachments (`insertFile`, plugin `file`); it must answer `{"link": "<url>"}`. The file goes in as a link named after it. Without it, `insertFile` is disabled and other files are not taken from paste or drop. |
| `fileUploadParam` | `string` | `'file'` | Name of the file field. |
| `fileUploadParams` | `Record<string, string>` | `{}` | Extra form fields (a CSRF token, ...). |
| `fileUploadMethod` | `string` | `'POST'` | HTTP method. |
| `fileUploadHeaders` | `Record<string, string>` | `{}` | Extra request headers. |
| `fileMaxSize` | `number` | `10485760` (10 MB) | Maximum file size in bytes. |
| `fileAllowedTypes` | `string[]` | `['*']` | Allowed files: extensions (`'pdf'`), MIME types (`'application/pdf'`, `'text/*'`), or `'*'` for any. |

## Videos

| Option | Type | Default | Description |
|---|---|---|---|
| `videoAllowedProviders` | `string[]` | `['youtube', 'vimeo']` | Providers whose embeds (`<iframe>`) are kept and can be inserted with `insertVideo` (plugin `video`). Every other iframe is removed; `[]` removes all, and so does leaving `iframe` out of `htmlAllowedTags` (or adding it to `pasteDeniedTags`, for pastes). See [Security](security.md). |
| `videoMove` | `boolean` | `true` | Move the selected video by dragging it with the mouse or a pen, together with the paragraph it stands in. |
| `videoResize` | `boolean` | `true` | Show a resize handle on the selected video. It changes the video's `width` and `height` attributes and keeps its aspect ratio. |

## Tables

| Option | Type | Default | Description |
|---|---|---|---|
| `tableInsertMaxSize` | `number` | `10` | Size of the insert grid (columns × rows). |
| `tableStyles` | `Record<string, string>` | `{}` | Classes offered for tables: class → label. |
| `tableMultipleStyles` | `boolean` | `true` | Allow more than one class from `tableStyles`. |
| `tableCellStyles` | `Record<string, string>` | `{}` | Classes offered for cells: class → label. |
| `tableEditButtons` | `string[]` | header, remove, rows, columns, style, cells, alignment, cell style | Buttons of the bar shown while the caret is in a table. |
| `tableDefaultWidth` | `string` | `'100%'` | CSS width of new tables. With a percentage, columns get equal percentage widths. |
| `tableResize` | `boolean` | `true` | Resize columns by dragging the border between two columns with the mouse or a pen. The two columns' cells get new widths in % of the table (in px if the table's width is in px); the table keeps its width. |

## Special characters

| Option | Type | Default | Description |
|---|---|---|---|
| `specialCharactersSets` | `{title, chars}[]` | Latin, Greek, Mathematical, Currency, Arrows | Character sets of the special characters popup. |

## Autosave

Plugin `autosave`. The content is saved to the browser's `localStorage` shortly after each change, when the
editor loses the focus and when the page is left. When the editor starts and the saved draft differs from its
content, a bar offers to restore or discard it. Submitting the textarea's form removes the draft; after saving
through your own code, call `clearDraft(editor)` (see [Methods](methods.md#named-exports)).

`localStorage` belongs to one browser and site: autosave protects against a closed tab or a crash, it does not
replace saving on the server. It also keeps the text on the device, so leave it off for sensitive content on
shared computers.

| Option | Type | Default | Description |
|---|---|---|---|
| `autosaveKey` | `string \| null` | `null` | Storage key for this editor, e.g. `'post-42'`; unique per editor and page. `null`: autosave is off. |
| `autosaveInterval` | `number` | `1000` | Milliseconds after the last change before saving. |

## Typing shortcuts

Plugin `autoformat`; see [Typing shortcuts](keyboard-and-accessibility.md#typing-shortcuts).

| Option | Type | Default | Description |
|---|---|---|---|
| `markdownShortcuts` | `boolean` | `true` | Markdown-style shortcuts while typing: `# ` headings, `- ` / `1. ` lists, `> ` quote, `---` + Enter horizontal line, `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``. **Live.** |
| `linkAutoDetect` | `boolean` | `true` | Turn URLs (`https://…`, `www.…`) and e-mail addresses into links when a space or Enter follows them. Needs the `link` plugin. **Live.** |
