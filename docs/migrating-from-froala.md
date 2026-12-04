# Migrating from Froala

yahe uses Froala's names for most options, methods and events, so many integrations only need a new import and a
new class name. yahe is not a drop-in replacement, though: it has fewer features and no jQuery integration.
Check the differences below.

## Mapping

| Froala | yahe |
|---|---|
| `new FroalaEditor('#e', opts)` | `new Yahe('#e', opts)` |
| `new FroalaEditor('#e', opts, function () {...})` | `events: { initialized() {...} }` |
| `editor.html.get()` / `set()` / `insert()` | the same |
| `editor.html.getSelected()` | the same |
| `editor.events.on('contentChanged', fn)` | the same |
| `editor.commands.bold()`, `editor.commands.exec(...)` | the same |
| `editor.undo.run()` / `redo()` / `saveStep()` / `reset()` / `canDo()` / `canRedo()` | the same |
| `editor.edit.on()` / `off()` / `isDisabled()` | the same |
| `editor.codeView.toggle()` / `isActive()` | the same |
| `editor.fullscreen.toggle()` / `isActive()` | the same |
| `editor.toolbar.show()` / `hide()` / `enable()` / `disable()` | the same |
| `editor.charCounter.count()` | the same |
| `editor.wordCounter.wordCount()` | the same (also `wordCounter.count()`) |
| `editor.selection.text()` / `save()` / `restore()` | the same (`save()` returns the saved selection) |
| `editor.opts.x = y` | `editor.option('x', y)` (applies it) |
| `FroalaEditor.DEFAULTS` | `Yahe.DEFAULTS` / `Yahe.setDefaults()` |
| `FroalaEditor.ENTER_P` / `ENTER_DIV` / `ENTER_BR` | `Yahe.ENTER_P` / ... (Froala's numbers 0/1/2 still work) |
| `FroalaEditor.RegisterCommand(name, {...})` | `Yahe.registerCommand(name, {...})`, see [Commands](commands.md#your-own-commands) |
| `FroalaEditor.DefineIcon(name, {...})` | `Yahe.defineIcon(name, svgMarkup)` |
| `FroalaEditor.PLUGINS.x = function (editor) {...}` | `Yahe.registerPlugin('x', (editor) => {...})` |
| `editor.destroy()` | the same |

Options named as in Froala (check [Options](options.md) for the value types yahe accepts): `toolbarButtons`
(also the object form), `toolbarSticky`, `toolbarStickyOffset`, `toolbarBottom`, `toolbarInline`, `toolbarVisibleWithoutSelection`, `placeholderText`, `height`,
`heightMin`, `heightMax`, `width`, `enter`, `language`, `direction`, `pluginsEnabled`, `spellcheck`, `tabIndex`,
`shortcutsEnabled` (`true`/`false` or a list of commands), `editorClass`, `events`, `htmlAllowedTags`, `htmlAllowedAttrs`, `htmlAllowedStyleProps`, `htmlRemoveTags`,
`pastePlain`, `pasteDeniedTags`, `pasteDeniedAttrs`, `pasteAllowedStyleProps`, `charCounterCount`,
`charCounterMax`, `wordCounterCount` (off by default here; `wordCounterMax` is not supported), `paragraphFormat`, `fontSize`, `fontFamily`, `colorsText`, `colorsBackground`,
`colorsHEXInput`, `linkAutoPrefix`, `linkStyles`, `linkMultipleStyles`, `linkList`, `linkAlwaysBlank`,
`linkNoOpener`, `linkNoReferrer`, `linkAlwaysNoFollow`, `imagePaste`, `imageUpload`, `imageUploadURL`,
`imageUploadParam`, `imageUploadParams`, `imageUploadMethod`, `imageMaxSize`, `imageAllowedTypes`,
`imageDefaultWidth` (a number of px or a CSS length), `imageResize`, `imageMove`, `videoResize`, `videoMove`,
`tableInsertMaxSize`, `tableResize`, `tableStyles`, `tableMultipleStyles`, `tableCellStyles`, `tableEditButtons`.

Options of yahe's own: `tabIndent`, `codeBeautifier` (a switch; Froala configures its beautifier with
`codeBeautifierOptions`), `theme`, `undoLimit`, `indentStep`, `tableDefaultWidth`, `htmlAllowedSchemes`,
`linkTargetCheckbox`, `markdownShortcuts`, `linkAutoDetect` (both on by default: typing `# ` makes a heading,
a typed URL becomes a link). `specialCharactersSets` has its own shape here: `[{ title, chars: ['€', '£', ...] }]`.

Commands with the same names: `bold`, `italic`, `underline`, `strikeThrough`, `subscript`, `superscript`,
`paragraphFormat`, `align`, `formatOL`, `formatUL`, `outdent`, `indent`, `quote`, `fontSize`, `fontFamily`,
`textColor`, `backgroundColor`, `insertLink`, `insertImage`, `insertTable`, `specialCharacters`, `insertHR`,
`clearFormatting`, `selectAll`, `undo`, `redo`, `html`, `fullscreen`, and the table and image bar commands.

Event names follow Froala's (`contentChanged`, `initialized`, `paste.afterCleanup`, `image.beforeUpload`,
`image.uploaded`, `image.error`, `link.beforeInsert`, `commands.before`, ...); see [Events](events.md) for the
arguments, which are plain DOM objects instead of jQuery objects.

## Differences

- **No jQuery.** There is no `$('#e').froalaEditor(...)`; events receive DOM elements.
- **Language files** register themselves differently, see [Localisation](localization.md). The keys are the
  English strings, like Froala's.
- **Icons** are SVG markup, not Font Awesome names or templates.
- **"More" menus:** set `toolbarMore: true` to collapse the groups that do not fit into a "More" row (one for
  the whole toolbar, not one per group); `buttonsVisible` is ignored. Without it, the toolbar wraps.
- **Upload response:** yahe expects `{"link": "..."}` from the server, like Froala.
- **Videos:** `insertVideo` embeds YouTube and Vimeo links or embed code. `videoAllowedProviders` takes provider
  names (`'youtube'`, `'vimeo'`), not regular expressions; other providers, video upload and `<video>` files are
  not supported.
- **File insert:** `insertFile` with `fileUploadURL`, `fileUploadParam`, `fileUploadParams`, `fileUploadMethod`,
  `fileMaxSize` and `fileAllowedTypes`. Files go in as plain links named after the file; there is no file manager.
- **Not included:** emoticons, the font awesome plugin,
  image manager, spell checker, track changes, markdown mode, Word paste options dialog, `iframe` mode,
  `toolbarButtonsXS`/`SM`/`MD` breakpoints and the licensing key options.
- **Stricter by default:** `iframe`s (except YouTube/Vimeo embeds), `form` elements and `style` blocks are removed; `data:` URLs are only
  allowed for raster images. Unknown options are ignored.

Check your app's flows (paste from Word, upload, links) after switching, and keep server-side sanitizing in
place.
