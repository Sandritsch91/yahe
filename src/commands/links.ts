/**
 * Links: the link popup and commands.
 */
import { h } from '../dom';
import { insertLink, linkAt, normalizeUrl, removeLink } from '../links';
import { Yahe } from '../yahe';
import { act } from './shared';

// ------------------------------------------------------------------ links

function linkPopup(editor: Yahe, close: () => void): HTMLElement {
  const range = editor.range().cloneRange();
  const existing = linkAt(editor, range);
  const o = editor.opts;
  const selectedText = existing ? (existing.textContent ?? '') : range.toString();
  const showText = !!existing || !range.cloneContents().querySelector('p,div,li,td,h1,h2,h3,h4,h5,h6,img,table');
  const id = `yahe-${Math.random().toString(36).slice(2, 8)}`;
  const url = h('input', {
    type: 'text',
    class: 'yahe-input',
    id: `${id}-url`,
    value: existing?.getAttribute('href') ?? '',
    placeholder: 'https://',
    autocomplete: 'off',
    required: true,
  });
  const text = h('input', { type: 'text', class: 'yahe-input', id: `${id}-text`, value: selectedText });
  const blank = h('input', {
    type: 'checkbox',
    id: `${id}-blank`,
    checked: existing?.getAttribute('target') === '_blank' || o.linkAlwaysBlank,
  });
  const form = h('form', {
    class: 'yahe-form yahe-link-form',
    'aria-label': editor.t(existing ? 'Edit Link' : 'Insert Link'),
  });
  form.append(h('label', { for: url.id }, editor.t('URL')), url);
  if (o.linkList.length) {
    const select = h(
      'select',
      { class: 'yahe-input', 'aria-label': editor.t('Choose Link') },
      h('option', { value: '' }, editor.t('Choose Link')),
    );
    for (const [i, item] of o.linkList.entries()) {
      select.appendChild(h('option', { value: String(i) }, item.text));
    }
    select.addEventListener('change', () => {
      const item = o.linkList[Number(select.value)];
      if (item) {
        url.value = item.href;
        if (!text.value) text.value = item.text;
        blank.checked = item.target === '_blank';
      }
    });
    form.append(select);
  }
  if (showText) {
    form.append(h('label', { for: text.id }, editor.t('Text')), text);
  }
  if (o.linkTargetCheckbox && !o.linkAlwaysBlank) {
    form.append(h('label', { class: 'yahe-check' }, blank, ` ${editor.t('Open in new tab')}`));
  }
  const styleInputs: HTMLInputElement[] = [];
  const styles = Object.entries(o.linkStyles);
  if (styles.length) {
    const fieldset = h('fieldset', { class: 'yahe-fieldset' }, h('legend', {}, editor.t('Style')));
    for (const [cls, label] of styles) {
      const checked = !!existing && cls.split(/\s+/).every((c) => existing.classList.contains(c));
      const input = h('input', {
        type: o.linkMultipleStyles ? 'checkbox' : 'radio',
        name: `${id}-style`,
        value: cls,
        checked,
      });
      if (!o.linkMultipleStyles) {
        // A second click on the chosen radio clears it.
        input.addEventListener('click', () => {
          if (input.dataset.was === '1') {
            input.checked = false;
          }
          for (const other of styleInputs) other.dataset.was = other.checked ? '1' : '0';
        });
        input.dataset.was = checked ? '1' : '0';
      }
      styleInputs.push(input);
      fieldset.append(h('label', { class: 'yahe-check' }, input, ` ${editor.t(label)}`));
    }
    form.append(fieldset);
  }
  const error = h('p', { class: 'yahe-error', role: 'alert', hidden: true });
  const buttons = h('div', { class: 'yahe-form-buttons' });
  if (existing) {
    const remove = h('button', { type: 'button', class: 'yahe-button yahe-button--secondary' }, editor.t('Remove'));
    remove.addEventListener('click', () => {
      close();
      act(editor, (r) => removeLink(editor, r));
    });
    buttons.append(remove);
  }
  buttons.append(h('button', { type: 'submit', class: 'yahe-button' }, editor.t(existing ? 'Update' : 'Insert')));
  form.append(error, buttons);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const href = normalizeUrl(editor, url.value);
    if (!href) {
      error.textContent = editor.t('Please enter a valid URL.');
      error.hidden = false;
      url.setAttribute('aria-invalid', 'true');
      url.focus();
      return;
    }
    close();
    act(editor, (r) => {
      const target = r.startContainer.isConnected ? r : range;
      insertLink(
        editor,
        {
          href,
          text: showText ? text.value : undefined,
          blank: blank.checked,
          classes: styleInputs.filter((i) => i.checked).map((i) => i.value),
        },
        target,
      );
    });
  });
  setTimeout(() => url.focus(), 0);
  return form;
}

Yahe.registerCommand('insertLink', {
  title: 'Insert Link',
  shortcut: 'Ctrl+K',
  type: 'dropdown',
  plugin: 'link',
  popup(close) {
    return linkPopup(this, close);
  },
  active() {
    return !!linkAt(this);
  },
});

Yahe.registerCommand('linkOpen', {
  title: 'Open Link',
  plugin: 'link',
  undo: false,
  focus: false,
  readOnly: true,
  exec() {
    const href = linkAt(this)?.getAttribute('href');
    if (href) {
      window.open(href, '_blank', 'noopener');
    }
  },
});

Yahe.registerCommand('linkEdit', {
  title: 'Edit Link',
  icon: 'linkEdit',
  type: 'dropdown',
  plugin: 'link',
  popup(close) {
    return linkPopup(this, close);
  },
});

Yahe.registerCommand('linkRemove', {
  title: 'Unlink',
  plugin: 'link',
  exec() {
    removeLink(this, this.range(true));
  },
});
