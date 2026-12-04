/**
 * Autosave (plugin `autosave`): with `autosaveKey` set, the content is saved to localStorage shortly after each
 * change and when the editor loses the focus. When the editor starts and a saved draft differs from its
 * content, a bar offers to restore or discard it. Submitting the textarea's form clears the draft.
 *
 * localStorage is per browser and origin: this protects against a closed tab or a crash, it is not a backup.
 */
import { h } from './dom';
import { Yahe } from './yahe';

export interface Draft {
  html: string;
  /** When it was saved, in ms since the epoch. */
  time: number;
}

const PREFIX = 'yahe-draft:';

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // blocked (sandboxed iframe, privacy settings)
  }
}

function keyOf(editor: Yahe): string | null {
  const key = editor.opts.autosaveKey;
  return key ? PREFIX + key : null;
}

/** The draft saved for this editor, or null. */
export function readDraft(editor: Yahe): Draft | null {
  const key = keyOf(editor);
  if (!key) {
    return null;
  }
  try {
    const raw = storage()?.getItem(key);
    const draft = raw ? (JSON.parse(raw) as Partial<Draft>) : null;
    return draft && typeof draft.html === 'string' && typeof draft.time === 'number' ? (draft as Draft) : null;
  } catch {
    return null;
  }
}

function writeDraft(editor: Yahe, html: string): boolean {
  const key = keyOf(editor);
  if (!key) {
    return false;
  }
  try {
    storage()?.setItem(key, JSON.stringify({ html, time: Date.now() } satisfies Draft));
    return true;
  } catch {
    return false; // full or blocked
  }
}

/** Removes the saved draft, e.g. after the content was saved on the server. */
export function clearDraft(editor: Yahe): void {
  const key = keyOf(editor);
  if (key) {
    try {
      storage()?.removeItem(key);
    } catch {
      // blocked: nothing to remove
    }
  }
}

Yahe.registerPlugin('autosave', (editor) => {
  if (!keyOf(editor) || !storage()) {
    return;
  }
  const initial = editor.html.get();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let notice: HTMLElement | null = null;
  // While the restore bar is shown, saving would overwrite the draft it offers.
  let paused = false;

  const save = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (paused || editor.isDestroyed) {
      return;
    }
    const html = editor.html.get();
    if (html === initial) {
      // Back to the original content: nothing worth restoring.
      clearDraft(editor);
      return;
    }
    if (writeDraft(editor, html)) {
      editor.events.trigger('autosave.saved', html);
    }
  };
  const schedule = (): void => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(save, Math.max(0, editor.opts.autosaveInterval));
  };
  const closeNotice = (): void => {
    notice?.remove();
    notice = null;
    paused = false;
  };

  const draft = readDraft(editor);
  if (draft && draft.html !== initial) {
    paused = true;
    const t = (s: string): string => editor.t(s);
    const time = new Date(draft.time);
    const lang = editor.opts.language;
    const locale = (typeof lang === 'string' ? lang : lang?.code) || undefined;
    const restore = h('button', { type: 'button', class: 'yahe-button' }, t('Restore'));
    const discard = h('button', { type: 'button', class: 'yahe-button yahe-button--secondary' }, t('Discard'));
    notice = h(
      'div',
      { class: 'yahe-notice', role: 'status' },
      h('span', { class: 'yahe-notice-text' }, `${t('Unsaved changes were found')} (${time.toLocaleString(locale)}).`),
      restore,
      discard,
    );
    restore.addEventListener('click', () => {
      closeNotice();
      if (editor.events.trigger('autosave.beforeRestore', draft.html) === false) {
        return;
      }
      editor.undo.saveStep();
      editor.html.set(draft.html);
      editor.contentChanged();
      editor.events.trigger('autosave.restored', draft.html);
      editor.focus();
    });
    discard.addEventListener('click', () => {
      closeNotice();
      clearDraft(editor);
      editor.focus();
    });
    // Between the toolbar and the content.
    const content = editor.el.parentElement!;
    content.parentElement!.insertBefore(notice, content);
  }

  const onChange = (): void => {
    if (!editor.edit.isDisabled()) {
      schedule();
    }
  };
  const onBlur = (): void => {
    if (timer) {
      save();
    }
  };
  const onSubmit = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    clearDraft(editor);
  };
  editor.events.on('contentChanged', onChange);
  editor.events.on('blur', onBlur);
  const form = editor.source instanceof HTMLTextAreaElement ? editor.source.form : null;
  form?.addEventListener('submit', onSubmit);
  // Leaving the page: write what is pending.
  const onPageHide = onBlur;
  globalThis.addEventListener?.('pagehide', onPageHide);

  return {
    destroy() {
      if (timer) {
        save();
      }
      form?.removeEventListener('submit', onSubmit);
      globalThis.removeEventListener?.('pagehide', onPageHide);
      notice?.remove();
    },
  };
});
