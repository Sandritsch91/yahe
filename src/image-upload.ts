/**
 * Image files from the file picker, paste or drop: checks, upload (or data URL) and errors.
 */
import { isSafeUrl } from './sanitize';
import { postFile } from './upload';
import type { Yahe } from './yahe';

/** Validates, uploads (or embeds) and inserts image files. */
export function uploadImages(editor: Yahe, files: File[]): void {
  const allowed = editor.opts.imageAllowedTypes.map((t) => t.toLowerCase());
  for (const file of files) {
    const ext = (file.name.split('.').pop() ?? '').toLowerCase();
    const sub = (file.type.split('/')[1] ?? '').toLowerCase();
    if (!file.type.startsWith('image/') || !(allowed.includes(ext) || allowed.includes(sub))) {
      imageError(editor, 1, 'File type is not allowed.', file);
      continue;
    }
    if (file.size > editor.opts.imageMaxSize) {
      imageError(editor, 2, 'The file is too large.', file);
      continue;
    }
    if (editor.events.trigger('image.beforeUpload', [file]) === false) {
      continue;
    }
    const range = editor.range().cloneRange();
    if (editor.opts.imageUploadURL) {
      void sendImage(editor, file, range);
    } else {
      const reader = new FileReader();
      reader.onload = () => editor.insertImage(String(reader.result), { alt: '' }, range);
      reader.onerror = () => imageError(editor, 3, 'The file could not be read.', file);
      reader.readAsDataURL(file);
    }
  }
}

async function sendImage(editor: Yahe, file: File, range: Range): Promise<void> {
  const o = editor.opts;
  try {
    const res = await postFile(editor, file, {
      url: o.imageUploadURL!,
      param: o.imageUploadParam,
      params: o.imageUploadParams,
      method: o.imageUploadMethod,
      headers: o.imageUploadHeaders,
    });
    if (!res.ok) {
      imageError(editor, 4, 'Upload failed.', file, res.text, res.status);
      return;
    }
    if (editor.events.trigger('image.uploaded', res.text, res.json) === false) {
      return;
    }
    const link = res.json?.link;
    if (!link || !isSafeUrl(link, o.htmlAllowedSchemes)) {
      imageError(editor, 5, 'The server response has no valid "link".', file, res.text);
      return;
    }
    editor.insertImage(link, { alt: '' }, range);
  } catch (err) {
    imageError(editor, 4, 'Upload failed.', file, String(err));
  }
}

/** Fires `image.error` with a translated message. */
export function imageError(
  editor: Yahe,
  code: number,
  message: string,
  file?: File,
  response?: string,
  status?: number,
): void {
  editor.events.trigger(
    'image.error',
    { code, message: editor.t(message) + (status ? ` (HTTP ${status})` : ''), status },
    file,
    response,
  );
}
