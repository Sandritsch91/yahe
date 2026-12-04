# Events

Register handlers with the `events` option or with `editor.events.on()`. In a handler, `this` is the editor.

```js
const editor = new Yahe('#editor', {
  events: {
    initialized() { console.log('ready', this.html.get()); },
    'image.error'(error, file) { alert(error.message); },
  },
});

editor.events.on('contentChanged', function () {
  save(this.html.get());
});
```

Events marked **cancel** stop the action when a handler returns `false`. Events marked **chain** pass a value
through the handlers; a handler may return a replacement.

## Lifecycle

| Event | Arguments | Description |
|---|---|---|
| `initialized` | | The editor is ready. |
| `destroy` | | `destroy()` was called, before the editor is removed. |
| `contentChanged` | | The content changed (typing, commands, paste, undo, ...). Not fired by `html.set()`. |
| `html.set` | | `html.set()` replaced the content. |
| `ui.refresh` | | Button states were refreshed (after each selection change or command). |

## Input

| Event | Arguments | Description |
|---|---|---|
| `focus` / `blur` | | The editor got or lost the focus. |
| `keydown` | `KeyboardEvent` | **cancel**: return `false` (or call `preventDefault()`) to stop yahe's own handling of the key. |
| `keyup` | `KeyboardEvent` | |
| `input` | `InputEvent` | The browser's input event of the content. |
| `click` | `MouseEvent` | A click in the content. |

## Commands

| Event | Arguments | Description |
|---|---|---|
| `commands.before` | `name, value` | **cancel**: before a command runs. |
| `commands.after` | `name, value` | After a command ran. |
| `edit.on` / `edit.off` | | Read-only mode was switched off / on. |
| `codeView.update` | `html` | **chain**: leaving the code view; return changed HTML (it is still sanitized). |
| `charCounter.exceeded` | | Typing or pasting was blocked by `charCounterMax`. |
| `autosave.saved` | `html` | The content was saved to localStorage (`autosaveKey`). |
| `autosave.beforeRestore` | `html` | **cancel**: the user chose to restore a draft. |
| `autosave.restored` | `html` | A draft was restored. |
| `findReplace.replaced` | `count` | Find and replace changed `count` matches (1 for Replace, all for Replace all). |

## Paste

| Event | Arguments | Description |
|---|---|---|
| `paste.before` | `ClipboardEvent` | **cancel**: return `false` to stop the paste completely. |
| `paste.afterCleanup` | `html` (or plain text) | **chain**: the sanitized HTML (or the text, for plain-text pastes) before it is inserted. |
| `paste.after` | | The pasted content was inserted. |

```js
editor.events.on('paste.afterCleanup', (html) => html.replace(/<h1>/g, '<h2>').replace(/<\/h1>/g, '</h2>'));
```

## Links

| Event | Arguments | Description |
|---|---|---|
| `link.beforeInsert` | `href, text, data` | **cancel**: before a link is inserted or changed. |
| `link.inserted` | `HTMLAnchorElement` | A link was inserted or changed. |
| `link.removed` | `HTMLAnchorElement` | A link was removed. |

## Images

| Event | Arguments | Description |
|---|---|---|
| `image.paste` | `File[]` | Image files were pasted. |
| `image.beforeUpload` | `File[]` | **cancel**: before a file is uploaded (or embedded). Called once per file. |
| `image.uploaded` | `responseText, json` | The server answered an upload. |
| `image.inserted` | `HTMLImageElement` | An image was inserted. |
| `image.moved` | `HTMLImageElement` | An image was moved by dragging it (`imageMove`). |
| `image.replaced` | `HTMLImageElement` | The source of the selected image was replaced. |
| `image.removed` | `HTMLImageElement` | An image was removed with the image bar. |
| `image.selected` / `image.deselected` | `HTMLImageElement` | An image was clicked / lost the selection. |
| `image.error` | `{code, message, status?}, file?, responseText?` | Something went wrong, see below. |

Error codes of `image.error`:

| Code | Meaning |
|---|---|
| 1 | File type is not in `imageAllowedTypes`. |
| 2 | File is larger than `imageMaxSize`. |
| 3 | The file could not be read. |
| 4 | The upload failed (network error or HTTP error; `status` is set for HTTP errors). |
| 5 | The server response has no valid `link`. |
| 6 | The image URL was rejected (unsafe scheme). |

`message` is translated into the editor's language.

## Files

| Event | Arguments | Description |
|---|---|---|
| `file.beforeUpload` | `File[]` | **cancel**: before a file is uploaded. Called once per file. |
| `file.uploaded` | `responseText, json, File` | **cancel**: the server answered an upload; `false` inserts no link. |
| `file.inserted` | `HTMLAnchorElement, File` | The link to an uploaded file was inserted. |
| `file.error` | `{code, message, status?}, file?, responseText?` | Something went wrong: the codes of `image.error` 1, 2, 4 and 5 (`fileAllowedTypes`, `fileMaxSize`, upload failed, no valid `link`). |

## Videos

| Event | Arguments | Description |
|---|---|---|
| `video.inserted` | `HTMLIFrameElement` | A video was inserted with `insertVideo`. |
| `video.removed` | `HTMLIFrameElement` | A video was removed with the video bar or Backspace/Delete. |
| `video.moved` | `HTMLIFrameElement` | A video was moved by dragging it (`videoMove`). |

## Tables

| Event | Arguments | Description |
|---|---|---|
| `table.inserted` | `HTMLTableElement` | A table was inserted, e.g. to add a class: `table.classList.add('table')`. |
