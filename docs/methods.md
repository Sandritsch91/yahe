# Methods

## Instance

```js
const editor = new Yahe('#editor', options);
```

### Content: `editor.html`

| Method | Description |
|---|---|
| `html.get()` | The content as clean HTML: no editor markers or placeholder `<br>`s; `''` when the editor is empty. |
| `html.set(html)` | Replaces the content. The HTML is sanitized. Records an undo step and fires `html.set`. |
| `html.insert(html, clean = true)` | Inserts HTML at the caret, replacing the selection. Sanitized unless `clean` is `false`; only pass `false` for HTML you built yourself. |
| `insertText(text)` | Inserts plain text at the caret, replacing the selection. Line breaks become `<br>`s, blank lines new paragraphs. |
| `html.getSelected()` | The selected content as HTML. |
| `markdown.get()` | The content as Markdown, see `toMarkdown()` below. |

### Selection: `editor.selection`

| Method | Description |
|---|---|
| `selection.text()` | The selected text. |
| `selection.isCollapsed()` | `true` if there is only a caret. |
| `selection.get()` | A copy of the current `Range` (the last one if the editor is not focused). |
| `range()` | The live `Range` the editor works on: the selection, else the last known one, else a caret at the end. `range(true)` also makes it the document selection. For your own commands. |
| `selection.save()` | Remembers the selection (as node paths, so it survives re-renders). |
| `selection.restore(saved)` | Restores a remembered selection. Returns `false` if it no longer fits the content. |
| `selection.selectAll()` | Selects the whole content. |

Save the selection before opening a dialog of your own and restore it before inserting:

```js
const saved = editor.selection.save();
const url = await myDialog();
editor.selection.restore(saved);
editor.html.insert(`<a href="${url}">${url}</a>`);
```

### Events: `editor.events`

| Method | Description |
|---|---|
| `events.on(name, handler)` | Adds a handler; `this` is the editor. |
| `events.off(name[, handler])` | Removes one handler, or all handlers of the event. |
| `events.trigger(name, ...args)` | Calls the handlers. Returns `false` if one of them returned `false`. |
| `events.chain(name, value, ...args)` | Passes `value` through the handlers; each may return a replacement. |

See [Events](events.md).

### Commands: `editor.commands`

| Method | Description |
|---|---|
| `commands.exec(name[, value])` | Runs any command, e.g. `exec('paragraphFormat', 'H2')`, `exec('align', 'center')`. |
| `commands.bold()`, `italic()`, `underline()`, `strikeThrough()`, `subscript()`, `superscript()` | Toggle inline formats. |
| `commands.clearFormatting()`, `indent()`, `outdent()`, `insertHR()`, `selectAll()`, `undo()`, `redo()` | Shortcuts for `exec(...)`. |
| `commands.isEnabled(name)` | `true` if the command exists, its plugin is enabled and it can run now. |
| `commands.isActive(name)` | `true` if the command is active at the caret (e.g. bold text). |

### Undo: `editor.undo`

| Method | Description |
|---|---|
| `undo.run()` / `undo.redo()` | Undo / redo one step. |
| `undo.canDo()` / `undo.canRedo()` | Whether there is something to undo / redo. |
| `undo.saveStep()` | Records the current content as an undo step, e.g. after changing `editor.el` yourself. |
| `contentChanged()` | Call after changing `editor.el` yourself: records an undo step, syncs the textarea, refreshes the toolbar and fires `contentChanged` if the HTML differs. `contentChanged(false)` records no undo step. |
| `undo.reset()` | Forgets the history. |

Typing is grouped into one undo step until the user pauses for half a second or does something else.

### Mode and UI

| Method | Description |
|---|---|
| `edit.off()` / `edit.on()` / `edit.isDisabled()` | Read-only mode. |
| `codeView.toggle()` / `codeView.isActive()` / `codeView.get()` | HTML source view. Leaving it sanitizes the HTML and fires `codeView.update`. |
| `fullscreen.toggle()` / `fullscreen.isActive()` | Fullscreen mode. |
| `toolbar.show()` / `toolbar.hide()` / `toolbar.enable()` / `toolbar.disable()` | The toolbar. |
| `charCounter.count()` | Number of characters, as the counter shows it. |
| `wordCounter.count()` | Number of words (also `wordCounter.wordCount()`). Works whether or not the word counter is shown. |
| `focus()` | Focuses the content and restores the last selection. |
| `option(name)` / `option(name, value)` | Reads or changes an option, see [Options](options.md). |
| `insertImage(src, {alt, width}?)` | Inserts an image at the caret (or replaces the selected image's source). |
| `t(text)` | Translates an English UI string into the editor's language. |
| `pluginEnabled(name)` | Whether a plugin is enabled for this editor. |
| `destroy()` | Removes the editor and restores the original element with the current content. |
| `isDestroyed` | `true` after `destroy()`. |

### Properties

| Property | Description |
|---|---|
| `el` | The `contenteditable` element. |
| `box` | The editor's outer element (`.yahe`). |
| `toolbarEl` | The toolbar element. |
| `wrapper` | The scrolling element around the content. |
| `source` | The element the editor was created for. |
| `opts` | The options in effect. |

## Static

| Member | Description |
|---|---|
| `Yahe.attach(selector, options)` | Creates an editor for each matching element; returns them. |
| `Yahe.getInstance(elementOrSelector)` | The editor of an element. |
| `Yahe.setDefaults(options)` | Changes the defaults of editors created afterwards. |
| `Yahe.DEFAULTS` | The current defaults. |
| `Yahe.registerCommand(name, definition)` | Adds or replaces a command, see [Commands](commands.md#your-own-commands). |
| `Yahe.defineIcon(name, svg)` | Adds or replaces an icon. |
| `Yahe.registerPlugin(name, factory[, core])` | Adds a plugin, see [Plugins](commands.md#your-own-plugins). With `core` set to `true` the plugin is always on: `pluginsEnabled` cannot leave it out. |
| `Yahe.registerLanguage(language)` | Adds a language, see [Localisation](localization.md). |
| `Yahe.languages`, `Yahe.COMMANDS`, `Yahe.ICONS`, `Yahe.PLUGINS` | The registries. |
| `Yahe.ENTER_P`, `Yahe.ENTER_DIV`, `Yahe.ENTER_BR` | Values of the `enter` option. |
| `Yahe.version` | The version string. |

## Named exports

```js
import {
  Yahe, DEFAULTS, sanitize, isSafeUrl, cleanOfficeHtml, insertLink, removeLink, insertTable, normalizeUrl,
  findMatches, replaceRange, clearDraft, readDraft, videoEmbedUrl, toMarkdown,
} from '@sandritsch91/yahe';
```

| Export | Description |
|---|---|
| `sanitize(html, options)` | The sanitizer the editor uses, see [Security](security.md). |
| `isSafeUrl(url, schemes, allowDataImage?)` | Whether a URL passes the scheme check. |
| `cleanOfficeHtml(html)` | Removes Word/Google Docs markup. |
| `insertLink(editor, {href, text?, blank?, classes?})` | Inserts or updates a link at the selection; returns the `<a>` or `null`. |
| `removeLink(editor)` | Unwraps the link at the caret. |
| `insertTable(editor, rows, cols)` | Inserts a table at the caret; returns it. |
| `normalizeUrl(editor, url)` | Applies `linkAutoPrefix` and the scheme check; returns `null` for unsafe URLs. |
| `findMatches(editor.el, query, {matchCase?, wholeWord?})` | Ranges of every occurrence of `query`, in document order. Matches can span inline markup, not blocks. |
| `replaceRange(range, text)` | Replaces the text of a range (e.g. a match), keeping the formatting where it starts. Wrap changes in `editor.undo.saveStep()` / `editor.contentChanged()`. |
| `clearDraft(editor)` | Removes the autosaved draft of an editor (`autosaveKey`), e.g. after your code saved the content. |
| `readDraft(editor)` | The autosaved draft, `{html, time}`, or `null`. |
| `toMarkdown(html)` | Converts HTML to Markdown: CommonMark with GitHub's tables and strikethrough. Headings, paragraphs, line breaks, bold, italic, strikethrough, inline code, links, images, lists, quotes, code blocks, horizontal lines and tables convert; underline, sub- and superscript stay as inline HTML; colours, fonts, alignment and merged cells are dropped (a merged cell becomes a cell followed by empty ones). Captions become an italic line below the image, videos a link. Text that would read as Markdown is escaped. |
| `videoEmbedUrl(url, providers)` | The canonical embed URL for a YouTube/Vimeo page or embed URL (`providers`: e.g. `['youtube', 'vimeo']`), or `null`. |

Types: `YaheOptions`, `Language`, `EventHandler`, `CommandDefinition`, `PluginFactory`, `LinkData`,
`LinkListItem`, `ToolbarButtons`, `EnterMode`, `SanitizeOptions`, `SavedSelection`, `FindOptions`, `Draft`.
