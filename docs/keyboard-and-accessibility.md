# Keyboard and accessibility

## Shortcuts

Ctrl on Windows and Linux, Cmd on macOS. Turn them off with `shortcutsEnabled: false`, or keep only some with a
list of command names (`shortcutsEnabled: ['bold', 'italic']`).

| Keys | Action |
|---|---|
| Ctrl+B / I / U | Bold / italic / underline |
| Ctrl+Shift+S | Strikethrough |
| Ctrl+, / Ctrl+. | Subscript / superscript |
| Ctrl+K | Insert or edit a link |
| Ctrl+Shift+7 / Ctrl+Shift+8 | Numbered / bulleted list |
| Ctrl+\ | Clear formatting |
| Ctrl+Z | Undo |
| Ctrl+Y, Ctrl+Shift+Z | Redo |
| Enter | New paragraph (see the `enter` option); in an empty list item, leaves the list |
| Shift+Enter | Line break |
| Tab / Shift+Tab | In a list: indent / outdent. In a table: next / previous cell (Tab in the last cell adds a row). Elsewhere: moves the focus out of the editor. |
| Delete / Backspace | Removes the selected image |
| Alt+F10 | Moves the focus to the toolbar |
| Escape | Closes a popup; in the toolbar, returns to the content; leaves fullscreen |

The browser's own undo/redo and formatting input (for example from the Edit menu or a touch keyboard's
formatting bar) go through yahe's history and commands too.

## Toolbar

The toolbar is one tab stop (`role="toolbar"`). Inside it:

| Keys | Action |
|---|---|
| ← / → | Previous / next button |
| Home / End | First / last button |
| Enter / Space | Press the button or open its dropdown |
| Escape | Close the dropdown, or go back to the content |

The last focused button is remembered as the tab stop. Disabled buttons are skipped.

## Dropdowns and popups

Opening a dropdown moves the focus into it: to the checked entry of a menu, to the first field of a form.
Menus (`role="menu"`, entries `menuitemradio` with `aria-checked`) are navigated with the arrow keys, Home and
End; the colour swatches and the table size grid with all four arrow keys. Escape closes the popup and returns
the focus to its button. The image popup's tabs follow the tabs pattern (`role="tablist"`).

## ARIA structure

- The content is a `role="textbox"` with `aria-multiline="true"`. Its accessible name is the textarea's
  `aria-label`, else the text of its `<label for>`, else "Rich text editor" (translated).
- The placeholder is exposed as `aria-placeholder`; read-only mode sets `aria-readonly="true"`.
- Toggle buttons expose `aria-pressed`; dropdown buttons `aria-haspopup` and `aria-expanded`.
- Every button has an `aria-label` (its translated title) and a tooltip with the shortcut.
- The character counter is an `aria-live="polite"` region.
- The link, image and table bars are labelled toolbars that appear next to the element they act on.

Focus rings are visible on keyboard focus (`:focus-visible`), and animations are disabled when the user prefers
reduced motion.
