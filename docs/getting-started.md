# Getting started

## Installing

```bash
npm install @sandritsch91/yahe
```

```js
import { Yahe } from '@sandritsch91/yahe';
import '@sandritsch91/yahe/yahe.css';

const editor = new Yahe('#editor', { heightMin: 200 });
```

The package ships ES modules (`dist/yahe.js`), CommonJS (`dist/yahe.cjs`), a UMD build for `<script>` tags
(`dist/yahe.umd.js`) and TypeScript declarations.

## Without a build step

As an ES module:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.css">
<script type="module">
  import { Yahe } from 'https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.js';
  new Yahe('#editor');
</script>
```

As a classic script, which sets `window.yahe`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.css">
<script src="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.umd.js"></script>
<!-- optional: every bundled language -->
<script src="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe-i18n.umd.js"></script>
<script>
  new yahe.Yahe('#editor', { language: 'de' });
</script>
```

Pin a version in production, e.g. `@sandritsch91/yahe@0.1.0`.

## What to attach it to

**A `<textarea>`.** The editor is inserted after the textarea and the textarea is hidden. Its value is kept in
sync with the editor's HTML, so a surrounding `<form>` submits the content as usual. The textarea receives
`input` events while the user types and a `change` event when the editor loses focus. Resetting the form resets
the editor to the textarea's initial content. The text of a `<label for="...">` pointing at the textarea becomes the editor's accessible name (an
`aria-label` on the textarea wins over it).

```html
<form method="post">
  <label for="body">Message</label>
  <textarea id="body" name="body"></textarea>
  <button>Send</button>
</form>
<script type="module">
  import { Yahe } from '@sandritsch91/yahe';
  new Yahe('#body');
</script>
```

**Any other element** (`<div>`, `<section>`, ...). The element's HTML becomes the content and the editor is
built inside the element. Read the content with `editor.html.get()`.

`destroy()` removes the editor and puts the original element back with the current content.

## Several editors

```js
const editors = Yahe.attach('textarea.rich', { toolbarButtons: ['bold', 'italic', 'insertLink'] });
Yahe.getInstance(document.querySelector('#body')); // the editor of an element
```

## Defaults for every editor

```js
Yahe.setDefaults({ language: 'de', theme: 'auto' });
```

Options passed to the constructor win over the defaults. See [Options](options.md) for the full list.

## Reading and writing the content

```js
editor.html.get();              // '<p>Hello</p>' ('' when the editor is empty)
editor.html.set('<p>New</p>');  // replaces the content (sanitized)
editor.html.insert('<em>x</em>'); // inserts at the caret (sanitized)
```

All HTML that enters the editor goes through the sanitizer, see [Security](security.md).
