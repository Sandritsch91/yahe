# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.0] - 2026-12-31

### Added

- A [security policy](SECURITY.md): how to report a vulnerability privately.

### Changed

- The published types no longer list the editor's internal members (`popups`, `historyStack`, `exec`,
  `insertHtml`, `updateUi`, `createButton`, `selectImage` and others that were marked internal). Use the
  documented API instead: `commands.exec()`, `html.insert()`, `undo`. `range()`, `contentChanged()` and
  `insertText()` are now documented in [Methods](docs/methods.md).

### Fixed

- TypeScript projects with `moduleResolution` `node16` or `nodenext` get the package's types. Before, the
  declaration files did not resolve there and everything imported from the package was `any`, without an error
  when `skipLibCheck` is on. CommonJS projects get their own declaration files (`.d.cts`).
- The declaration files no longer import the stylesheet, which was an error without `skipLibCheck`.
- Resizing an image, a video or a table column no longer fails when the browser refuses to capture the pointer.

## [0.2.2] - 2026-12-09

### Fixed

- Escape closes the link, image, video or table bar until the caret leaves that element or the content is
  clicked; before, the bar opened again right away.
- Shift+Enter (or Enter with `enter: 'br'`) at the start or end of a link puts the line break outside the
  link, so the new line no longer becomes part of the link.

## [0.2.1] - 2026-12-09

### Added

- Options playground on the [demo site](https://sandritsch91.github.io/yahe/demo/playground.html): change any
  option, see the editor update, and copy the configuration. It has its own light/dark switch.

### Changed

- The package description and keywords no longer mention Froala. In the documentation, Froala is only named in
  the [migration guide](docs/migrating-from-froala.md).

## [0.2.0] - 2026-12-04

### Added

- Videos can be resized with a handle, like images (option `videoResize`). The new size is kept in the video's
  `width` and `height` attributes, with the aspect ratio unchanged.
- Table columns can be resized by dragging the border between two columns (option `tableResize`).
- Images and videos can be moved by dragging them (options `imageMove`, `videoMove`; events `image.moved`,
  `video.moved`). A captioned image moves with its figure, a video with its paragraph.
- File attachments: the `insertFile` command (plugin `file`) uploads files to `fileUploadURL` and inserts each
  as a link named after it. Pasted and dropped files other than images (and images, when the image upload is off)
  are uploaded too. Options `fileUploadParam`, `fileUploadParams`, `fileUploadMethod`, `fileUploadHeaders`,
  `fileMaxSize`, `fileAllowedTypes`; events `file.beforeUpload`, `file.uploaded`, `file.inserted`, `file.error`.
- Markdown output: `editor.markdown.get()` and the named export `toMarkdown(html)` (CommonMark with GitHub's tables
  and strikethrough).
- Works on pages that enforce Trusted Types: the editor writes HTML through its own policy, `yahe`, which the
  page allows with `trusted-types yahe`. See [Security](docs/security.md#content-security-policy-and-trusted-types)
  for the Content Security Policy the editor needs.
- On pages whose Content Security Policy forbids inline styles, the content's styles (colours, sizes, alignment)
  now show while editing. No `'unsafe-inline'` is needed.

### Fixed

- The checked item of a menu, an active toolbar button and the image drop area showed the accent colour as text
  below the 4.5:1 contrast WCAG asks for. Text now uses `--yahe-accent-text`, derived from the accent (the Bootstrap
  theme uses Bootstrap's `--bs-primary-text-emphasis`). Browser tests check the editor with axe-core.
- Selecting an image no longer adds an undo step that changes nothing, and undo no longer leaves an image
  outlined as selected when it is not.
- Backspace at the start of a paragraph after a captioned image now moves to the end of the caption instead of
  doing nothing, and Delete removes an empty paragraph before one.
- In an image caption, the buttons for headings, lists, quotes, alignment, indentation and for inserting a line,
  image, table or video are disabled. They did nothing there, or put the line or image into the caption.

## [0.1.1] - 2026-12-04

### Fixed

- The built package was missing the typing shortcuts (`autoformat`) and the inline toolbar (`toolbarInline`):
  `package.json` declared that only CSS files have side effects, so bundling dropped modules that are imported
  only to register themselves. The build is now checked for every command and plugin before publishing.

## [0.1.0] - 2026-12-04

First release: a dependency-free WYSIWYG HTML editor.

### Added

- API: `html`, `events`, `commands`, `undo`, `edit`, `selection`, `codeView`, `fullscreen`, `toolbar`,
  `charCounter`, `wordCounter`; `registerCommand`, `defineIcon`, `registerPlugin`, `registerLanguage`,
  `setDefaults`.
- Its own editing engine (no `document.execCommand`) for inline formats, paragraph formats, lists, quotes,
  alignment and indentation, with its own undo history (typing grouped per pause). Enter and Backspace also work
  when phone keyboards and IMEs only send `beforeinput`; IME composition (Chinese, Japanese, Korean) is never
  interrupted.
- Links (popup, `linkList`, `linkStyles`, rel handling, automatic links for typed URLs and e-mail addresses).
- Images: upload with `imageUploadURL`, data-URL fallback, paste, drop, alignment, alt text, width, resize handle,
  and captions (`<figure>` / `<figcaption>`).
- Videos: YouTube and Vimeo links or embed code (`insertVideo`), with a video bar to align or remove them.
- Tables: insert grid, header row, row/column insert and delete, merge and split with colspan/rowspan, cell
  alignment, table and cell styles.
- Typing shortcuts (plugin `autoformat`): `# ` headings, `- ` / `1. ` lists, `> ` quotes, `---` + Enter
  horizontal lines, `**bold**`, `*italic*`, `~~strike~~` and `` `code` ``; Ctrl+Z right after one brings back
  the typed text.
- Find and replace (Ctrl+F): match case, whole words, replace one or all; highlights with the CSS Custom Highlight
  API without changing the content.
- Autosave of drafts to localStorage (`autosaveKey`), offered for restoring when the editor starts.
- Colours, font size and family, special characters, horizontal rule, code view with beautifier, fullscreen,
  character and word counters, read-only mode.
- Toolbar layouts: classic (wrapping, or with a "More" row for narrow screens: `toolbarMore`), sticky, at the
  bottom, or inline over the selected text (`toolbarInline`).
- Allowlist sanitizer for initial content, `html.set`/`html.insert`, paste, drop and the code view; cleanup of
  Word, LibreOffice and Google Docs clipboard markup. Iframes are removed except YouTube and Vimeo embeds, which
  are rebuilt from the video ID (`videoAllowedProviders: []` removes them too).
- Keyboard shortcuts, roving focus in the toolbar, Alt+F10, keyboard-operable popups and ARIA roles.
- Languages: English, German, French, Italian, Spanish, Dutch, Portuguese, Polish, Japanese and Simplified
  Chinese; RTL support through the language's direction.
- Light, dark and auto colour modes; Bootstrap 5 theme.
- Builds: ES module, CommonJS, UMD (`window.yahe`), per-language modules and `yahe-i18n.umd.js`.

[Unreleased]: https://github.com/Sandritsch91/yahe/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/Sandritsch91/yahe/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/Sandritsch91/yahe/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/Sandritsch91/yahe/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Sandritsch91/yahe/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/Sandritsch91/yahe/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Sandritsch91/yahe/releases/tag/v0.1.0
