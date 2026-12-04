# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Enter on phone keyboards and IMEs, which send it only as a `beforeinput` (`insertParagraph`,
  `insertLineBreak`), now goes through the editor's own Enter handling: it follows the `enter` mode and is undoable.
- Backspace/Delete on a selected image works when it only arrives as a `beforeinput`.
- The content is no longer normalized during an IME composition, which could break Chinese, Japanese and Korean
  input; composed text becomes its own undo step.
- Safari: the Enter that commits an IME composition no longer also splits the block.
- Safari: joining blocks with Backspace/Delete, or typing over a selection across blocks, no longer leaves
  `<span style="font-family: var(--yahe-content-font); ...">` in the content.
- Safari: typing after Backspace emptied the editor no longer leaves an extra empty paragraph.
- Cutting or dragging no longer removes a selected image.
- The code view syncs the source textarea after a 300 ms pause and on `change`, instead of sanitizing the whole
  document on every keystroke.

### Added

- Typing shortcuts (plugin `autoformat`): markdown-style `# ` headings, `- ` / `1. ` lists, `> ` quotes,
  `---` + Enter horizontal lines, `**bold**`, `*italic*`, `~~strike~~` and `` `code` `` (option
  `markdownShortcuts`), and links for typed URLs and e-mail addresses (option `linkAutoDetect`). Both are on by
  default; Ctrl+Z right after a shortcut brings back the typed text.
- Word counter: `wordCounterCount` shows the number of words in the status bar (off by default);
  `editor.wordCounter.count()` / `wordCount()` return it. Uses `Intl.Segmenter`, so Chinese, Japanese and Thai
  text is counted in words.
- Find and replace (`findReplace`, Ctrl+F, in the default toolbar): match case, whole words, previous/next,
  replace one or all (one undo step each), find-only in read-only mode. Matches are highlighted with the CSS
  Custom Highlight API, without changing the content. New exports `findMatches` and `replaceRange`, event
  `findReplace.replaced`.
- Autosave (`autosaveKey`, `autosaveInterval`): drafts are kept in localStorage and offered for restoring when
  the editor starts; submitting the form or `clearDraft(editor)` removes them. Events `autosave.saved`,
  `autosave.beforeRestore`, `autosave.restored`.
- Image captions: the caption button of the image bar (`imageCaption`) wraps the image in `<figure>` with an
  editable `<figcaption>`; alignment moves to the figure, and removing the image removes the figure.
- Video embeds (plugin `video`, `insertVideo` in the default toolbar): YouTube and Vimeo links or embed code,
  with a video bar (align, remove) on click. YouTube videos are embedded from youtube-nocookie.com. Option
  `videoAllowedProviders`, events `video.inserted` and `video.removed`, export `videoEmbedUrl`.
- Inline toolbar (`toolbarInline`): the toolbar floats above the selected text and hides when nothing is selected;
  `toolbarVisibleWithoutSelection` also shows it at the caret. Escape hides it, Alt+F10 moves into it.
- "More" row for narrow toolbars (`toolbarMore`): the groups that do not fit on one line move into a row that
  the "More" button opens; the toolbar refits when the editor's width changes.
- Languages: Dutch (`nl`), Portuguese (`pt`), Polish (`pl`), Japanese (`ja`) and Simplified Chinese (`zh`).
- End-to-end tests in real Chromium, Firefox and WebKit with Playwright (`npm run test:e2e`), run in CI.

### Security

- Iframes of YouTube and Vimeo embeds are now kept by default (`videoAllowedProviders: ['youtube', 'vimeo']`).
  They are rebuilt from the video ID with a fixed set of attributes, never filtered or unwrapped; every other
  iframe is still removed. Set `videoAllowedProviders: []` to remove all iframes as before, and allow the same
  embed URLs in your server-side sanitizer if you keep videos.
- `srcset` (and `imagesrcset`) is checked URL by URL when it is added to `htmlAllowedAttrs`; `xlink:href` is
  checked like `href`.

## [0.1.0] - 2026-12-04

### Added

- First release: a dependency-free WYSIWYG HTML editor with a Froala-like API (`html`, `events`, `commands`,
  `undo`, `edit`, `selection`, `codeView`, `fullscreen`, `toolbar`, `charCounter`; `registerCommand`,
  `defineIcon`, `registerPlugin`, `setDefaults`).
- Its own editing engine for inline formats, paragraph formats, lists, quotes, alignment and indentation, with
  its own undo history (typing grouped per pause).
- Links (popup, `linkList`, `linkStyles`, rel handling), images (upload with `imageUploadURL`, data-URL
  fallback, paste, drop, alignment, alt text, width, resize handle) and tables (insert grid, header row,
  row/column insert and delete, merge and split with colspan/rowspan, cell alignment, table and cell styles).
- Colours, font size and family, special characters, horizontal rule, code view with beautifier, fullscreen,
  character counter with limit, read-only mode, sticky toolbar.
- Allowlist sanitizer for initial content, `html.set`/`html.insert`, paste, drop and the code view; cleanup of
  Word, LibreOffice and Google Docs clipboard markup.
- Keyboard shortcuts, roving focus in the toolbar, Alt+F10, keyboard-operable popups and ARIA roles.
- Languages: English, German, French, Italian, Spanish; RTL support through the language's direction.
- Light, dark and auto colour modes; Bootstrap 5 theme.
- Builds: ES module, CommonJS, UMD (`window.yahe`), per-language modules and `yahe-i18n.umd.js`.
