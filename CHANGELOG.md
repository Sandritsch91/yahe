# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
