# Localisation

The UI is in English by default. Bundled languages: German (`de`), French (`fr`), Italian (`it`), Spanish
(`es`), Dutch (`nl`), Portuguese (`pt`), Polish (`pl`), Japanese (`ja`) and Simplified Chinese (`zh`), plus `en`
as the template.

## Using a bundled language

With a bundler, import the language and register it:

```js
import { Yahe } from '@sandritsch91/yahe';
import { de } from '@sandritsch91/yahe/i18n/de';

Yahe.registerLanguage(de);
new Yahe('#editor', { language: 'de' });
```

All languages at once:

```js
import { languages } from '@sandritsch91/yahe/i18n';
Object.values(languages).forEach(Yahe.registerLanguage);
```

A language object can also be passed directly: `new Yahe('#editor', { language: de })`.

With `<script>` tags, `yahe-i18n.umd.js` registers every bundled language on `window.yahe.Yahe`; load it after
`yahe.umd.js`:

```html
<script src="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe.umd.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@sandritsch91/yahe/dist/yahe-i18n.umd.js"></script>
<script>new yahe.Yahe('#editor', { language: 'fr' });</script>
```

For every editor: `Yahe.setDefaults({ language: 'de' })`.

## What gets translated

Button titles, dropdown entries, popups, the placeholder, the accessible names and the messages of
`image.error`. The content itself is never touched. Option values that are labels (the values of
`paragraphFormat`, `fontFamily`, `linkStyles`, `tableStyles`, ...) are translated too when the language has
an entry for them, so `{ N: 'Normal', H1: 'Heading 1' }` shows "Normal" / "Überschrift 1" in German.

## Writing a language

A language maps each English UI string to its translation. Copy `src/i18n/en.ts` (it lists every string) and
translate the values; strings you leave out fall back to English.

```js
Yahe.registerLanguage({
  code: 'sv',
  direction: 'ltr',
  translation: {
    Bold: 'Fet',
    Italic: 'Kursiv',
    'Insert Link': 'Infoga länk',
    // ...
  },
});
```

For right-to-left languages set `direction: 'rtl'`; with the `direction` option left at `'auto'`, the content
and the UI follow it. Use `editor.t('Bold')` to translate strings in your own commands and plugins; titles of
registered commands are translated automatically.

Contributions of new languages are welcome: add `src/i18n/<code>.ts`, export it from `src/i18n/index.ts`, and the
tests check that it has every key.
