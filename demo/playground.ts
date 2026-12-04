/**
 * The options playground (demo/playground.html): every option from docs/options.md with a control, an editor that
 * is rebuilt as the options change, and the configuration to copy. The configuration is kept in the URL hash, so a
 * link to the page shares it.
 */
import optionsDoc from '../docs/options.md?raw';
import { languages } from '../src/i18n/index';
import { Yahe, type YaheOptions } from '../src/index';

for (const lang of Object.values(languages)) Yahe.registerLanguage(lang);

interface OptionDoc {
  name: string;
  section: string;
  type: string;
  defaultText: string;
  description: string;
}

type Options = Record<string, unknown>;

const DOCS_URL = 'https://github.com/Sandritsch91/yahe/blob/master/docs/';
const DEFAULTS = Yahe.DEFAULTS as unknown as Options;
/** Options the playground leaves out: functions cannot be written in a form. */
const SKIPPED = new Set(['events']);

/** The option tables of docs/options.md: `| \`name\` | type | default | description |`. */
function parseDocs(md: string): OptionDoc[] {
  const out: OptionDoc[] = [];
  let section = '';
  for (const line of md.split('\n')) {
    const heading = /^## (.+)/.exec(line);
    if (heading) {
      section = heading[1].trim();
      continue;
    }
    if (!line.startsWith('| `')) continue;
    // Cells are separated by pipes that are not escaped (`\|` is a pipe inside a cell).
    const cells = line
      .slice(1, -1)
      .split(/(?<!\\)\|/)
      .map((c) => c.trim().replace(/\\\|/g, '|'));
    const name = /^`([^`]+)`$/.exec(cells[0])?.[1];
    if (!name || !(name in DEFAULTS) || SKIPPED.has(name)) continue;
    out.push({ name, section, type: cells[1], defaultText: cells[2], description: cells[3] ?? '' });
  }
  return out;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/** The bit of Markdown the option descriptions use: code, bold and links. */
function inlineMarkdown(md: string): string {
  return escapeHtml(md)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text: string, href: string) => {
      const url = /^[a-z]+:/.test(href) ? href : DOCS_URL + href;
      return `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
    });
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------ state

const docs = parseDocs(optionsDoc);
let config: Options = readHash();
let editor: Yahe | null = null;

function readHash(): Options {
  const m = /^#config=(.*)$/.exec(location.hash);
  if (!m) return {};
  try {
    const parsed = JSON.parse(decodeURIComponent(m[1]));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeHash(): void {
  const hash = Object.keys(config).length ? `#config=${encodeURIComponent(JSON.stringify(config))}` : '';
  history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
}

/** Sets an option; a value equal to the default is removed from the configuration. */
function setOption(name: string, value: unknown): void {
  if (same(value, DEFAULTS[name])) delete config[name];
  else config[name] = value;
  writeHash();
  rebuild();
}

// ------------------------------------------------------------------ editor and output

const source = document.getElementById('editor') as HTMLTextAreaElement;
const output = document.getElementById('config') as HTMLElement;
const status = document.getElementById('status') as HTMLElement;

function rebuild(): void {
  const html = editor ? editor.html.get() : source.value;
  editor?.destroy();
  source.value = html;
  try {
    editor = new Yahe(source, config as Partial<YaheOptions>);
    status.textContent = '';
  } catch (err) {
    editor = null;
    status.textContent = `The editor could not be created: ${String(err)}`;
  }
  output.textContent = code();
  (window as unknown as { editor: Yahe | null }).editor = editor;
}

/** The configuration as JavaScript: keys without quotes where possible. */
function code(): string {
  const body = Object.keys(config).length
    ? JSON.stringify(config, null, 2).replace(/^( +)"([A-Za-z_$][\w$]*)":/gm, '$1$2:')
    : '{}';
  return `new Yahe('#editor', ${body});`;
}

// ------------------------------------------------------------------ controls

/** The literals of a type like `'p' | 'div' | 'br'`, or null. */
function literals(type: string): string[] | null {
  const parts = type
    .replace(/`/g, '')
    .split('|')
    .map((p) => p.trim());
  return parts.every((p) => /^'[^']*'$/.test(p)) ? parts.map((p) => p.slice(1, -1)) : null;
}

function control(doc: OptionDoc): HTMLElement {
  const { name } = doc;
  const id = `opt-${name}`;
  const value = name in config ? config[name] : DEFAULTS[name];
  const type = doc.type.replace(/`/g, '');
  const nullable = /\|\s*null\b/.test(type);
  const choices = name === 'language' ? ['', ...Object.keys(Yahe.languages).sort()] : literals(doc.type);

  if (choices) {
    const select = document.createElement('select');
    select.id = id;
    for (const c of choices) select.add(new Option(c || '(none)', c));
    select.value = value == null ? '' : String(value);
    select.addEventListener('change', () => setOption(name, select.value === '' && nullable ? null : select.value));
    return select;
  }
  if (type === 'boolean') {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = id;
    box.checked = !!value;
    box.addEventListener('change', () => setOption(name, box.checked));
    return box;
  }
  const debounced = (fn: () => void): (() => void) => {
    let timer = 0;
    return () => {
      clearTimeout(timer);
      timer = window.setTimeout(fn, 300);
    };
  };
  if (/^number( \| null)?$/.test(type) || /^(string|string \| null|string \| number)$/.test(type)) {
    const input = document.createElement('input');
    const numeric = type.startsWith('number');
    input.type = numeric ? 'number' : 'text';
    input.id = id;
    input.value = value == null ? '' : String(value);
    input.addEventListener(
      'input',
      debounced(() => {
        const raw = input.value;
        let v: unknown = raw;
        if (raw === '' && nullable) v = null;
        else if (numeric) v = raw === '' ? DEFAULTS[name] : Number(raw);
        else if (type === 'string | number' && /^\d+$/.test(raw)) v = Number(raw);
        setOption(name, v);
      }),
    );
    return input;
  }
  // Everything else (lists, maps, unions) is edited as JSON.
  const area = document.createElement('textarea');
  area.id = id;
  area.spellcheck = false;
  area.value = JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ');
  area.rows = Math.min(6, Math.max(1, Math.ceil(area.value.length / 48)));
  area.addEventListener(
    'input',
    debounced(() => {
      try {
        const v = JSON.parse(area.value);
        area.removeAttribute('aria-invalid');
        setOption(name, v);
      } catch {
        area.setAttribute('aria-invalid', 'true');
      }
    }),
  );
  return area;
}

const list = document.getElementById('options') as HTMLElement;
const search = document.getElementById('search') as HTMLInputElement;
const count = document.getElementById('count') as HTMLElement;

function render(): void {
  list.replaceChildren();
  let current = '';
  let group: HTMLElement | null = null;
  for (const doc of docs) {
    if (doc.section !== current) {
      current = doc.section;
      group = document.createElement('section');
      group.className = 'group';
      group.innerHTML = `<h2>${escapeHtml(current)}</h2>`;
      list.appendChild(group);
    }
    const row = document.createElement('div');
    row.className = 'option';
    row.dataset.name = doc.name;
    row.dataset.search = `${doc.name} ${doc.description} ${doc.section}`.toLowerCase();
    const changed = doc.name in config;
    row.classList.toggle('changed', changed);
    const label = document.createElement('label');
    label.htmlFor = `opt-${doc.name}`;
    label.innerHTML = `<code>${escapeHtml(doc.name)}</code> <span class="type">${escapeHtml(doc.type.replace(/`/g, ''))}</span>`;
    const help = document.createElement('p');
    help.className = 'help';
    help.innerHTML = inlineMarkdown(doc.description);
    row.append(label, control(doc), help);
    group!.appendChild(row);
  }
  filter();
}

function filter(): void {
  const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const group of Array.from(list.querySelectorAll<HTMLElement>('.group'))) {
    let any = false;
    for (const row of Array.from(group.querySelectorAll<HTMLElement>('.option'))) {
      const hit = words.every((w) => row.dataset.search!.includes(w));
      row.hidden = !hit;
      if (hit) {
        any = true;
        shown++;
      }
    }
    group.hidden = !any;
  }
  count.textContent = `${shown} of ${docs.length} options`;
}

search.addEventListener('input', filter);

// Marks changed options without rebuilding the form (that would take the focus away).
const markChanged = (): void => {
  for (const row of Array.from(list.querySelectorAll<HTMLElement>('.option'))) {
    row.classList.toggle('changed', row.dataset.name! in config);
  }
};
list.addEventListener('change', markChanged);
list.addEventListener('input', () => setTimeout(markChanged, 350));

document.getElementById('reset')!.addEventListener('click', () => {
  config = {};
  writeHash();
  render();
  rebuild();
});

const copy = document.getElementById('copy') as HTMLButtonElement;
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(code());
    copy.textContent = 'Copied';
  } catch {
    // No clipboard access: select the code so it can be copied by hand.
    getSelection()?.selectAllChildren(output);
    copy.textContent = 'Press Ctrl+C';
  }
  setTimeout(() => (copy.textContent = 'Copy'), 1500);
});

// The page's own light/dark mode (shared with the other demo pages). The editor's colours are its `theme` option.
const THEME_KEY = 'yahe-demo-theme';
const applyPageTheme = (theme: string): void => {
  document.documentElement.style.colorScheme = theme === 'auto' ? 'light dark' : theme;
};
const savedTheme = (() => {
  try {
    return localStorage.getItem(THEME_KEY) ?? 'auto';
  } catch {
    return 'auto';
  }
})();
applyPageTheme(savedTheme);
for (const input of Array.from(document.querySelectorAll<HTMLInputElement>('input[name="page-theme"]'))) {
  input.checked = input.value === savedTheme;
  input.addEventListener('change', () => {
    applyPageTheme(input.value);
    try {
      localStorage.setItem(THEME_KEY, input.value);
    } catch {
      // Storage blocked: the choice lasts until the page is left.
    }
  });
}

window.addEventListener('hashchange', () => {
  config = readHash();
  render();
  rebuild();
});

render();
rebuild();
