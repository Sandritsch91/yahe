# Links, images and tables

## Links

`insertLink` (Ctrl+K) opens a popup with the URL, the text (when nothing is selected), an "Open in new tab"
checkbox, the `linkList` entries and the `linkStyles` classes. With the caret in a link, the same popup edits it.

- URLs typed without a scheme get `linkAutoPrefix` (`example.com` → `https://example.com`). Addresses with an
  `@` become `mailto:` links. Fragments (`#top`), paths (`/about`) and queries stay relative.
- URLs whose scheme is not in `htmlAllowedSchemes` (e.g. `javascript:`) are rejected.
- Links opening a new tab get `rel="noopener noreferrer"` (see `linkNoOpener`, `linkNoReferrer`);
  `linkAlwaysNoFollow` adds `nofollow` to every link.

Clicking a link in the content shows the link bar (open, edit, style, remove) instead of following it.
Ctrl/Cmd+click opens it in a new tab.

```js
new Yahe('#editor', {
  linkList: [{ text: 'Docs', href: 'https://example.com/docs', target: '_blank' }],
  linkStyles: { 'link-button': 'Button', 'link-muted': 'Muted' },
  linkMultipleStyles: false,
});
```

From code: `insertLink(editor, { href, text, blank, classes })` and `removeLink(editor)`, see
[Methods](methods.md#named-exports).

## Images

`insertImage` opens a popup with two tabs: **Upload** (choose or drop a file) and **By URL**. Images can also be
pasted (`imagePaste`) and dropped onto the content.

**Without `imageUploadURL`**, files are embedded as `data:` URLs. That is fine for small images and demos; for
real content, upload them.

**With `imageUploadURL`**, each file is sent as `multipart/form-data`:

```js
new Yahe('#editor', {
  imageUploadURL: '/upload',
  imageUploadParam: 'file',
  imageUploadParams: { _token: csrfToken },
  imageUploadHeaders: { 'X-Requested-With': 'fetch' },
  imageMaxSize: 5 * 1024 * 1024,
  imageAllowedTypes: ['jpeg', 'png', 'webp'],
});
```

The server must answer with JSON containing the image's URL:

```json
{ "link": "/media/2026/12/photo.jpg" }
```

While an upload runs, the editor is marked busy (`.yahe--uploading`). Failures fire `image.error` with a code,
see [Events](events.md#images). Validate type and size on the server as well; the client checks are for the
user's convenience only.

Clicking an image selects it and shows the image bar: replace, align (left/right float, centered block, none),
caption, alternative text, width, remove. Drag the handle at the bottom-right corner to resize; Delete or Backspace
removes a selected image. Drag an image to move it (`imageMove`): an image in text goes where the caret line
shows, a captioned image moves with its figure between blocks.

## Files

`insertFile` uploads attachments and inserts each as a link named after the file. It needs an upload endpoint
and is not in the default toolbar:

```js
new Yahe('#editor', {
  toolbarButtons: [/* ... */ 'insertLink', 'insertImage', 'insertFile'],
  fileUploadURL: '/attachments',
  fileUploadParams: { _token: csrfToken },
  fileMaxSize: 20 * 1024 * 1024,
  fileAllowedTypes: ['pdf', 'docx', 'text/*'],
});
```

The request and the answer are the same as for images (`multipart/form-data`, field `fileUploadParam`, answer
`{"link": "/files/report.pdf"}`). With `fileUploadURL` set, files other than images that are pasted or dropped
onto the content are uploaded too; images go to the image upload, or are attached as files when the image
upload is off (plugin `image` disabled, `imageUpload: false`, or `imagePaste: false` for pastes). Failures fire
`file.error`, see [Events](events.md#files).

`fileAllowedTypes` defaults to any file. Check type and size on the server as well: the client checks are for the
user's convenience only.

### Captions

The caption button of the image bar (`imageCaption`) wraps the image in a `<figure>` with a `<figcaption>` and
puts the caret into the caption:

```html
<figure><img src="cat.jpg" alt="A cat"><figcaption>Our cat in the garden</figcaption></figure>
```

An image that is alone in its paragraph replaces the paragraph; an image inside text moves into a figure after
the paragraph. Enter at the end of the caption continues with a new paragraph after the figure; Backspace and
Delete do not merge the caption with the image or the neighbouring paragraphs: Backspace at the start of the
paragraph after the figure moves to the end of the caption, and removes that paragraph if it is empty. In the
caption, text formats work; headings, lists, quotes, alignment, indentation and inserting a line, image, table or
video are disabled. A captioned image is aligned
through its `<figure>` (float, or `text-align: center`), so the caption moves with it. Pressing the button again
removes the caption and puts the image back into a paragraph of its own; removing the image removes the whole
figure.

## Videos

`insertVideo` takes a YouTube or Vimeo link (`youtube.com/watch?v=...`, `youtu.be/...`, Shorts, `vimeo.com/...`,
also with a start time such as `?t=1m30s`) or the embed code the site offers, and inserts the video in a paragraph
of its own. YouTube videos are embedded from `youtube-nocookie.com`, which sets no cookies until the video plays.

While editing, a video does not play: a click selects it and shows the video bar (align left/right/center,
remove) and a resize handle at the bottom-right corner (`videoResize`), which keeps the aspect ratio and writes the
new size to the `width` and `height` attributes. Drag a selected video to move it between blocks (`videoMove`). Backspace or Delete removes a selected video. In read-only mode the
videos play.

Only providers in `videoAllowedProviders` are accepted, and their iframes are rebuilt by the sanitizer, see
[Security](security.md).

## Tables

`insertTable` shows a size grid (up to `tableInsertMaxSize`, keyboard: arrow keys and Enter). New tables get
`tableDefaultWidth`; with a percentage width, the columns get equal percentage widths, recalculated when columns
are added or removed.

To resize a column, drag the border between two columns (`tableResize`; mouse or pen). The width moves from one
column to the other, so the table keeps its width; the cells of the two columns get widths in % of the table, or
in px if the table's width is in px. Merged cells across the border keep their width.

With the caret in a table, the table bar (`tableEditButtons`) appears:

- **Header**: toggles a `<thead>` row of `<th>` cells.
- **Row** / **Column**: insert above/below or before/after, delete.
- **Cell**: merge right, merge down, split. Merging keeps the content of both cells. A merge that would cut
  through another merged cell is refused.
- Vertical and horizontal cell alignment.
- **Table style** / **Cell style**: classes from `tableStyles` / `tableCellStyles`.
- **Remove table**.

Row and column operations understand `colspan` and `rowspan`: inserting a row through a cell spanning several
rows makes that cell taller; deleting a row shortens it or moves it down.

Tab moves to the next cell and adds a row at the end of the table; Shift+Tab moves back. Enter in a cell inserts
a line break.

```js
new Yahe('#editor', {
  tableStyles: { 'table-striped': 'Striped', 'table-bordered': 'Bordered' },
  events: {
    'table.inserted'(table) { table.classList.add('table'); }, // e.g. Bootstrap's table class
  },
});
```
