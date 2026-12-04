/**
 * File attachments (plugin `file`): files from the file picker, paste or drop are uploaded to `fileUploadURL` and
 * inserted as links named after the file.
 */
import { insertLink, linkAt } from './links';
import { isSafeUrl } from './sanitize';
import { postFile } from './upload';
import type { Yahe } from './yahe';

/** True if the editor can take file attachments. */
export function filesEnabled(editor: Yahe): boolean {
  return !!editor.opts.fileUploadURL && editor.pluginEnabled('file');
}

/** True if a file passes `fileAllowedTypes` (extensions, MIME types like `application/pdf` or `image/*`, or `*`). */
export function fileAllowed(editor: Yahe, file: File): boolean {
  const ext = (file.name.includes('.') ? (file.name.split('.').pop() ?? '') : '').toLowerCase();
  const type = file.type.toLowerCase();
  return editor.opts.fileAllowedTypes.some((t) => {
    const want = t.toLowerCase().replace(/^\./, '');
    if (want === '*') return true;
    if (want.endsWith('/*')) return type.startsWith(want.slice(0, -1));
    return want.includes('/') ? type === want : want === ext;
  });
}

/** Validates, uploads and inserts files as links, at `range` (default: the caret). */
export function uploadFiles(editor: Yahe, files: File[], range: Range = editor.range().cloneRange()): void {
  if (!filesEnabled(editor)) {
    return;
  }
  // The links of one batch go one after the other, in the order the files were given.
  let queue = Promise.resolve();
  let first = true;
  for (const file of files) {
    if (!fileAllowed(editor, file)) {
      fileError(editor, 1, 'File type is not allowed.', file);
      continue;
    }
    if (file.size > editor.opts.fileMaxSize) {
      fileError(editor, 2, 'The file is too large.', file);
      continue;
    }
    if (editor.events.trigger('file.beforeUpload', [file]) === false) {
      continue;
    }
    const upload = sendFile(editor, file);
    queue = queue.then(async () => {
      const link = await upload;
      if (link) {
        range = insertFileLink(editor, file, link, range, first);
        first = false;
      }
    });
  }
}

/** Uploads a file; resolves to its link, or null after an error. */
async function sendFile(editor: Yahe, file: File): Promise<string | null> {
  const o = editor.opts;
  try {
    const res = await postFile(editor, file, {
      url: o.fileUploadURL!,
      param: o.fileUploadParam,
      params: o.fileUploadParams,
      method: o.fileUploadMethod,
      headers: o.fileUploadHeaders,
    });
    if (!res.ok) {
      fileError(editor, 4, 'Upload failed.', file, res.text, res.status);
      return null;
    }
    if (editor.events.trigger('file.uploaded', res.text, res.json, file) === false) {
      return null;
    }
    const link = res.json?.link;
    if (!link || !isSafeUrl(link, o.htmlAllowedSchemes)) {
      fileError(editor, 5, 'The server response has no valid "link".', file, res.text);
      return null;
    }
    return link;
  } catch (err) {
    fileError(editor, 4, 'Upload failed.', file, String(err));
    return null;
  }
}

/** Inserts the link of an uploaded file and returns the position after it. */
function insertFileLink(editor: Yahe, file: File, href: string, range: Range, first: boolean): Range {
  const doc = editor.el.ownerDocument;
  let target = editor.el.contains(range.startContainer) ? range : editor.range(true);
  editor.undo.saveStep();
  // Inside a link the file's link goes after it (insertLink would change the existing link instead).
  const existing = linkAt(editor, target);
  if (existing) {
    target = doc.createRange();
    target.setStartAfter(existing);
    target.collapse(true);
  }
  if (!first) {
    // Links of one batch are separated by a space.
    const space = doc.createTextNode(' ');
    target.insertNode(space);
    target = doc.createRange();
    target.setStartAfter(space);
    target.collapse(true);
  }
  const a = insertLink(editor, { href, text: file.name }, target);
  if (!a) {
    return target;
  }
  const after = doc.createRange();
  after.setStartAfter(a);
  after.collapse(true);
  editor.contentChanged();
  editor.events.trigger('file.inserted', a, file);
  return after;
}

/** Fires `file.error` with a translated message. */
export function fileError(
  editor: Yahe,
  code: number,
  message: string,
  file?: File,
  response?: string,
  status?: number,
): void {
  editor.events.trigger(
    'file.error',
    { code, message: editor.t(message) + (status ? ` (HTTP ${status})` : ''), status },
    file,
    response,
  );
}
