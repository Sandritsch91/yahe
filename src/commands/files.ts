/**
 * File attachments: the `insertFile` command (plugin `file`) with its upload popup. It needs `fileUploadURL`.
 */
import { escapeHtml, h } from '../dom';
import { filesEnabled, uploadFiles } from '../file-upload';
import { iconSvg } from '../icons';
import { setRange } from '../selection';
import { trustedHtml } from '../trusted';
import { Yahe } from '../yahe';
import { inCaption } from './shared';

function filePopup(editor: Yahe, close: () => void): HTMLElement {
  const range = editor.range().cloneRange();
  const id = `yahe-${Math.random().toString(36).slice(2, 8)}`;
  const file = h('input', { type: 'file', class: 'yahe-file', id: `${id}-file`, multiple: true });
  const types = editor.opts.fileAllowedTypes;
  if (!types.includes('*')) {
    // The picker offers the allowed files: extensions as `.pdf`, MIME types as they are.
    file.accept = types.map((t) => (t.includes('/') ? t : `.${t.replace(/^\./, '')}`)).join(',');
  }
  const drop = h('label', { class: 'yahe-drop', for: file.id });
  drop.innerHTML = trustedHtml(
    `${iconSvg(Yahe.ICONS.upload)}<span>${escapeHtml(editor.t('Drop file or click'))}</span>`,
  );
  const pick = (files: File[]): void => {
    if (!files.length) return;
    close();
    editor.focus();
    setRange(range);
    uploadFiles(editor, files, range);
  };
  file.addEventListener('change', () => pick(Array.from(file.files ?? [])));
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('yahe-drop--over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('yahe-drop--over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    pick(Array.from(e.dataTransfer?.files ?? []));
  });
  setTimeout(() => file.focus(), 0);
  return h('div', { class: 'yahe-file-popup' }, h('div', { class: 'yahe-panel' }, file, drop));
}

Yahe.registerCommand('insertFile', {
  title: 'Insert File',
  type: 'dropdown',
  plugin: 'file',
  disabled() {
    return !filesEnabled(this) || inCaption(this);
  },
  popup(close) {
    return filePopup(this, close);
  },
});
