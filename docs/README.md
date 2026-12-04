# yahe documentation

yahe (Yet Another HTML Editor) is a dependency-free WYSIWYG HTML editor for the browser. Its API follows
[Froala Editor](https://froala.com/wysiwyg-editor/docs/)'s naming (`editor.html.get()`, `editor.events.on()`,
`toolbarButtons`, `pluginsEnabled`, ...), so much of an existing integration carries over. It is not a drop-in replacement: see
[Migrating from Froala](migrating-from-froala.md) for what differs. The code, styles and icons are its own.

## Contents

| Guide | What it covers |
|---|---|
| [Getting started](getting-started.md) | Installing, loading (bundler, ES module, `<script>` tag), textarea vs. element, forms |
| [Options](options.md) | Every option with its type, default and behaviour |
| [Methods](methods.md) | Instance API (`html`, `events`, `commands`, `undo`, ...), static methods, named exports |
| [Events](events.md) | Every event, its arguments, and which ones can cancel an action |
| [Toolbar, commands and plugins](commands.md) | Built-in commands, toolbar layouts, plugins, writing your own commands and icons |
| [Links, images and tables](links-images-tables.md) | Link popup and styles, image upload, the table popup and merged cells |
| [Localisation](localization.md) | Bundled languages, switching language, writing your own |
| [Theming](theming.md) | CSS custom properties, dark mode, the Bootstrap 5 theme, content styles |
| [Keyboard and accessibility](keyboard-and-accessibility.md) | Shortcuts, toolbar navigation, ARIA structure |
| [Security and HTML filtering](security.md) | What the sanitizer removes, configuring the allowlists, server-side advice |
| [Migrating from Froala](migrating-from-froala.md) | Mapping Froala calls to yahe, and the differences |

## A first example

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.css">

<textarea id="body" name="body"><p>Hello <strong>world</strong></p></textarea>

<script type="module">
  import { Yahe } from 'https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.js';

  const editor = new Yahe('#body', {
    placeholderText: 'Write something…',
    heightMin: 200,
    events: {
      contentChanged() {
        console.log(this.html.get());
      },
    },
  });
</script>
```
