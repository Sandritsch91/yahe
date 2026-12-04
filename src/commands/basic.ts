/**
 * Commands without a plugin of their own: inline formats, history, blocks, fonts and colours.
 */
import {
  align,
  alignAt,
  inQuote,
  indent,
  lineOf,
  listTypeAt,
  paragraphFormatAt,
  setParagraphFormat,
  toggleList,
  toggleQuote,
} from '../blocks';
import { h, hasContent } from '../dom';
import { INLINE_FORMATS, applyStyle, clearFormatting, isFormatted, styleAt, tagMatcher, toggleInline } from '../format';
import { iconSvg } from '../icons';
import { arrowNavigation } from '../popup';
import { caretInto } from '../selection';
import { Yahe } from '../yahe';
import { ALIGNMENTS, act, blockEnter, inCaption } from './shared';
import { trustedHtml } from '../trusted';

// ------------------------------------------------------------------ inline formats

const INLINE_TITLES: Record<string, [string, string]> = {
  bold: ['Bold', 'Ctrl+B'],
  italic: ['Italic', 'Ctrl+I'],
  underline: ['Underline', 'Ctrl+U'],
  strikeThrough: ['Strikethrough', 'Ctrl+Shift+S'],
  subscript: ['Subscript', 'Ctrl+,'],
  superscript: ['Superscript', 'Ctrl+.'],
};

for (const [name, [title, shortcut]] of Object.entries(INLINE_TITLES)) {
  Yahe.registerCommand(name, {
    title,
    shortcut,
    exec() {
      toggleInline(this.el, this.range(true), name);
    },
    active() {
      return isFormatted(this.range(), this.el, tagMatcher(INLINE_FORMATS[name].tags));
    },
  });
}

// ------------------------------------------------------------------ history, selection, misc

Yahe.registerCommand('undo', {
  title: 'Undo',
  shortcut: 'Ctrl+Z',
  undo: false,
  focus: false,
  exec() {
    this.doUndo();
  },
  disabled() {
    return !this.undo.canDo();
  },
});

Yahe.registerCommand('redo', {
  title: 'Redo',
  shortcut: 'Ctrl+Y',
  undo: false,
  focus: false,
  exec() {
    this.doRedo();
  },
  disabled() {
    return !this.undo.canRedo();
  },
});

Yahe.registerCommand('clearFormatting', {
  title: 'Clear Formatting',
  exec() {
    clearFormatting(this.el, this.range(true));
  },
});

Yahe.registerCommand('selectAll', {
  title: 'Select All',
  undo: false,
  exec() {
    this.selection.selectAll();
  },
});

Yahe.registerCommand('indent', {
  title: 'Increase Indent',
  disabled() {
    return inCaption(this);
  },
  exec() {
    indent(this.el, this.range(true), this.opts.indentStep, blockEnter(this));
  },
});

Yahe.registerCommand('outdent', {
  title: 'Decrease Indent',
  disabled() {
    return inCaption(this);
  },
  exec() {
    indent(this.el, this.range(true), this.opts.indentStep, blockEnter(this), true);
  },
});

Yahe.registerCommand('insertHR', {
  title: 'Insert Horizontal Line',
  disabled() {
    return inCaption(this);
  },
  exec() {
    const range = this.range(true);
    const doc = this.el.ownerDocument;
    const hr = doc.createElement('hr');
    const line = lineOf(range.startContainer, this.el);
    let top: HTMLElement | null = line;
    while (top && top.parentElement !== this.el) {
      top = top.parentElement;
    }
    if (top && !['TD', 'TH'].includes(line?.tagName ?? '')) {
      if (!hasContent(top) && !top.querySelector('img')) {
        top.replaceWith(hr);
      } else {
        top.after(hr);
      }
    } else {
      range.insertNode(hr);
    }
    let next = hr.nextElementSibling as HTMLElement | null;
    if (!next && this.opts.enter !== 'br' && hr.parentElement === this.el) {
      next = doc.createElement(this.opts.enter);
      next.appendChild(doc.createElement('br'));
      hr.after(next);
    }
    if (next) {
      caretInto(next);
    }
  },
});

Yahe.registerCommand('html', {
  title: 'Code View',
  plugin: 'codeView',
  undo: false,
  focus: false,
  codeView: true,
  exec() {
    this.codeView.toggle();
  },
  active() {
    return this.codeView.isActive();
  },
});

Yahe.registerCommand('fullscreen', {
  title: 'Fullscreen',
  plugin: 'fullscreen',
  undo: false,
  focus: false,
  codeView: true,
  readOnly: true,
  exec() {
    this.fullscreen.toggle();
  },
  active() {
    return this.fullscreen.isActive();
  },
});

// ------------------------------------------------------------------ blocks

Yahe.registerCommand('paragraphFormat', {
  title: 'Paragraph Format',
  type: 'dropdown',
  plugin: 'paragraphFormat',
  disabled() {
    return inCaption(this);
  },
  options() {
    return this.opts.paragraphFormat;
  },
  value() {
    return paragraphFormatAt(this.el, this.range());
  },
  exec(value) {
    setParagraphFormat(this.el, this.range(true), value ?? 'N', blockEnter(this));
  },
});

Yahe.registerCommand('align', {
  title: 'Align',
  type: 'dropdown',
  plugin: 'align',
  disabled() {
    return inCaption(this);
  },
  options: ALIGNMENTS,
  value() {
    return alignAt(this.el, this.range());
  },
  exec(value) {
    align(this.el, this.range(true), value ?? 'left', blockEnter(this));
  },
});
for (const [value, title] of Object.entries(ALIGNMENTS)) {
  const name = `align${value[0].toUpperCase()}${value.slice(1)}`;
  Yahe.defineIcon(`align-${value}`, Yahe.ICONS[name]);
  Yahe.registerCommand(name, {
    title,
    plugin: 'align',
    disabled() {
      return inCaption(this);
    },
    exec() {
      align(this.el, this.range(true), value, blockEnter(this));
    },
    active() {
      return alignAt(this.el, this.range()) === value;
    },
  });
}

Yahe.registerCommand('formatOL', {
  title: 'Ordered List',
  shortcut: 'Ctrl+Shift+7',
  plugin: 'lists',
  disabled() {
    return inCaption(this);
  },
  exec() {
    toggleList(this.el, this.range(true), 'OL', blockEnter(this));
  },
  active() {
    return listTypeAt(this.el, this.range()) === 'OL';
  },
});

Yahe.registerCommand('formatUL', {
  title: 'Unordered List',
  shortcut: 'Ctrl+Shift+8',
  plugin: 'lists',
  disabled() {
    return inCaption(this);
  },
  exec() {
    toggleList(this.el, this.range(true), 'UL', blockEnter(this));
  },
  active() {
    return listTypeAt(this.el, this.range()) === 'UL';
  },
});

Yahe.registerCommand('quote', {
  title: 'Quote',
  plugin: 'quote',
  disabled() {
    return inCaption(this);
  },
  exec() {
    toggleQuote(this.el, this.range(true), blockEnter(this));
  },
  active() {
    return inQuote(this.el, this.range());
  },
});

// ------------------------------------------------------------------ fonts and colours

Yahe.registerCommand('fontSize', {
  title: 'Font Size',
  type: 'dropdown',
  plugin: 'fontSize',
  options() {
    return Object.fromEntries([['', 'Default'], ...this.opts.fontSize.map((s) => [`${s}px`, s])]);
  },
  value() {
    return styleAt(this.range(), this.el, 'font-size');
  },
  exec(value) {
    applyStyle(this.el, this.range(true), 'font-size', value || null);
  },
});

Yahe.registerCommand('fontFamily', {
  title: 'Font Family',
  type: 'dropdown',
  plugin: 'fontFamily',
  options() {
    return { '': 'Default', ...this.opts.fontFamily };
  },
  value() {
    return styleAt(this.range(), this.el, 'font-family').replace(/"/g, "'").replace(/,\s+/g, ',');
  },
  exec(value) {
    applyStyle(this.el, this.range(true), 'font-family', value || null);
  },
});

function colorPopup(
  editor: Yahe,
  close: () => void,
  prop: 'color' | 'background-color',
  colors: string[],
): HTMLElement {
  const current = styleAt(editor.range(), editor.el, prop);
  const apply = (value: string | null): void => {
    close();
    act(editor, (range) => applyStyle(editor.el, range, prop, value));
  };
  const grid = h('div', {
    class: 'yahe-colors',
    role: 'listbox',
    'aria-label': editor.t(prop === 'color' ? 'Text Color' : 'Background Color'),
  });
  for (const color of colors) {
    const remove = color === 'REMOVE';
    const swatch = h('button', {
      type: 'button',
      class: `yahe-swatch${remove ? ' yahe-swatch--remove' : ''}`,
      role: 'option',
      title: remove ? editor.t('Clear Formatting') : color,
      'aria-label': remove ? editor.t('Clear Formatting') : color,
      'aria-selected': !remove && current && normalizeColor(current) === normalizeColor(color) ? 'true' : 'false',
      tabindex: '-1',
    });
    if (remove) {
      swatch.innerHTML = trustedHtml(iconSvg(Yahe.ICONS.remove));
    } else {
      swatch.style.background = color;
    }
    swatch.addEventListener('mousedown', (e) => e.preventDefault());
    swatch.addEventListener('click', () => apply(remove ? null : color));
    grid.appendChild(swatch);
  }
  (
    (grid.querySelector('[aria-selected="true"]') as HTMLElement) ?? (grid.firstElementChild as HTMLElement)
  )?.setAttribute('tabindex', '0');
  arrowNavigation(grid, '.yahe-swatch', true, 6);
  const box = h('div', { class: 'yahe-color-popup' }, grid);
  if (editor.opts.colorsHEXInput) {
    const input = h('input', {
      type: 'text',
      class: 'yahe-input',
      placeholder: '#rrggbb',
      'aria-label': editor.t('HEX Color'),
      value: current ? normalizeColor(current) : '',
    });
    const ok = h('button', { type: 'submit', class: 'yahe-button' }, editor.t('OK'));
    const form = h('form', { class: 'yahe-form yahe-form--inline' }, input, ok);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
        apply(v.startsWith('#') ? v : `#${v}`);
      } else {
        input.setAttribute('aria-invalid', 'true');
      }
    });
    box.appendChild(form);
  }
  return box;
}

/** rgb(1, 2, 3) → #010203; other values lower-cased. */
function normalizeColor(value: string): string {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(value);
  if (m) {
    return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  }
  return value.toLowerCase();
}

Yahe.registerCommand('textColor', {
  title: 'Text Color',
  type: 'dropdown',
  plugin: 'colors',
  popup(close) {
    return colorPopup(this, close, 'color', this.opts.colorsText);
  },
});

Yahe.registerCommand('backgroundColor', {
  title: 'Background Color',
  type: 'dropdown',
  plugin: 'colors',
  popup(close) {
    return colorPopup(this, close, 'background-color', this.opts.colorsBackground);
  },
});
