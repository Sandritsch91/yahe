/**
 * Special characters picker.
 */
import { h } from '../dom';
import { arrowNavigation } from '../popup';
import { setRange } from '../selection';
import { Yahe } from '../yahe';
import { act } from './shared';

// ------------------------------------------------------------------ special characters

function charsPopup(editor: Yahe, close: () => void): HTMLElement {
  const sets = editor.opts.specialCharactersSets;
  const range = editor.range().cloneRange();
  const select = h('select', { class: 'yahe-input', 'aria-label': editor.t('Special Characters') });
  for (const [i, s] of sets.entries()) {
    select.appendChild(h('option', { value: String(i) }, editor.t(s.title)));
  }
  const grid = h('div', { class: 'yahe-chars', role: 'grid', 'aria-label': editor.t('Special Characters') });
  const show = (i: number): void => {
    grid.replaceChildren();
    sets[i]?.chars.forEach((ch, j) => {
      const b = h('button', { type: 'button', class: 'yahe-char', title: ch, tabindex: j === 0 ? '0' : '-1' }, ch);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        close();
        act(editor, (r) => {
          const target = range.startContainer.isConnected ? range : r;
          setRange(target);
          target.deleteContents();
          const text = editor.el.ownerDocument.createTextNode(ch);
          target.insertNode(text);
          const after = editor.el.ownerDocument.createRange();
          after.setStart(text, text.length);
          after.collapse(true);
          setRange(after);
          editor.el.normalize();
        });
      });
      grid.appendChild(b);
    });
  };
  select.addEventListener('change', () => show(Number(select.value)));
  arrowNavigation(grid, '.yahe-char', true, 10);
  show(0);
  const box = h('div', { class: 'yahe-chars-popup' });
  if (sets.length > 1) box.appendChild(select);
  box.appendChild(grid);
  setTimeout(() => (grid.firstElementChild as HTMLElement | null)?.focus(), 0);
  return box;
}

Yahe.registerCommand('specialCharacters', {
  title: 'Special Characters',
  type: 'dropdown',
  plugin: 'specialCharacters',
  popup(close) {
    return charsPopup(this, close);
  },
});
