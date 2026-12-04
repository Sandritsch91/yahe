/**
 * Markdown output: `toMarkdown(html)` turns (sanitized) editor HTML into CommonMark with GitHub's tables and
 * strikethrough. What Markdown cannot express is kept as inline HTML where Markdown allows it (underline, sub- and
 * superscript) and dropped otherwise (colours, fonts, alignment, cell merging).
 */
import { parseHtml } from './sanitize';

const BLOCKS = new Set([
  'P',
  'DIV',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'HR',
  'TABLE',
  'FIGURE',
  'FIGCAPTION',
  'ADDRESS',
  'DL',
  'DT',
  'DD',
]);

/** Escapes text so it is not read as Markdown. */
function escapeText(text: string): string {
  return text.replace(/[\\`*_[\]<~]/g, '\\$&');
}

/** Escapes what would start a block at the beginning of a line (a heading, a list item, a quote, a rule). */
function escapeLineStart(line: string): string {
  if (/^(#{1,6}(\s|$)|[-+](\s|$)|>|=+$|-{3,}$)/.test(line)) return `\\${line}`;
  return line.replace(/^(\d+)([.)])(\s|$)/, '$1\\$2$3');
}

/** A code span: as many backticks as needed around text that may contain backticks. */
function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((m) => m.length));
  const fence = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

function linkTarget(url: string, title: string | null): string {
  const href = /[\s()<>]/.test(url) ? `<${url.replace(/[<>]/g, encodeURIComponent)}>` : url;
  return title ? `${href} "${title.replace(/"/g, '\\"')}"` : href;
}

/** The inline Markdown of a node's children. */
function inline(node: Node): string {
  let out = '';
  for (const child of Array.from(node.childNodes)) {
    out += inlineNode(child);
  }
  return out;
}

function wrap(mark: string, content: string): string {
  // Markdown emphasis cannot start or end with a space: keep the spaces outside.
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(content)!;
  return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : content;
}

function inlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeText((node.textContent ?? '').replace(/\s+/g, ' ').replace(/​/g, ''));
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  switch (el.tagName) {
    case 'BR':
      return '\\\n';
    case 'STRONG':
    case 'B':
      return wrap('**', inline(el));
    case 'EM':
    case 'I':
      return wrap('*', inline(el));
    case 'S':
    case 'DEL':
    case 'STRIKE':
      return wrap('~~', inline(el));
    case 'CODE':
      return codeSpan(el.textContent ?? '');
    case 'U':
    case 'SUB':
    case 'SUP': {
      const tag = el.tagName.toLowerCase();
      return `<${tag}>${inline(el)}</${tag}>`;
    }
    case 'A': {
      const href = el.getAttribute('href');
      const text = inline(el);
      return href ? `[${text}](${linkTarget(href, el.getAttribute('title'))})` : text;
    }
    case 'IMG':
      return `![${escapeText(el.getAttribute('alt') ?? '')}](${linkTarget(el.getAttribute('src') ?? '', el.getAttribute('title'))})`;
    case 'IFRAME': {
      const src = el.getAttribute('src');
      return src ? `[${escapeText(el.getAttribute('title') || 'Video')}](${linkTarget(src, null)})` : '';
    }
    default:
      return BLOCKS.has(el.tagName) ? block(el).trim() : inline(el);
  }
}

/** Puts `prefix` before the first line and `rest` before the others. */
function indent(text: string, prefix: string, rest = ' '.repeat(prefix.length)): string {
  return text
    .split('\n')
    .map((line, i) => (i === 0 ? prefix + line : line ? rest + line : line))
    .join('\n');
}

/** Inline content as lines of a block, with line starts escaped. */
function paragraph(el: Element): string {
  return inline(el)
    .trim()
    .split('\n')
    .map((line) => escapeLineStart(line.trim()))
    .join('\n');
}

function list(el: Element): string {
  const ordered = el.tagName === 'OL';
  let n = Number(el.getAttribute('start') ?? 1) || 1;
  const items: string[] = [];
  for (const li of Array.from(el.children)) {
    if (li.tagName !== 'LI') continue;
    const marker = ordered ? `${n++}. ` : '- ';
    const content = blocks(li).trim() || '';
    items.push(indent(content, marker));
  }
  return items.join('\n');
}

function table(el: HTMLTableElement): string {
  const rows = Array.from(el.rows).map((row) => {
    const cells: string[] = [];
    for (const cell of Array.from(row.cells)) {
      // A cell is one line: line breaks become spaces, and a pipe would end the cell.
      cells.push(inline(cell).trim().replace(/\\?\n/g, ' ').replace(/\|/g, '\\|'));
      for (let i = 1; i < cell.colSpan; i++) cells.push('');
    }
    return cells;
  });
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const line = (cells: string[]): string =>
    `| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`;
  return [line(rows[0]), line(Array(width).fill('---')), ...rows.slice(1).map(line)].join('\n');
}

/** The Markdown of one block element. */
function block(el: HTMLElement): string {
  const tag = el.tagName;
  if (/^H[1-6]$/.test(tag)) return `${'#'.repeat(Number(tag[1]))} ${inline(el).trim().replace(/\n/g, ' ')}`;
  switch (tag) {
    case 'UL':
    case 'OL':
      return list(el);
    case 'BLOCKQUOTE':
      return blocks(el)
        .trim()
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
    case 'PRE': {
      const code = (el.textContent ?? '').replace(/\n$/, '');
      const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((m) => m.length));
      const fence = '`'.repeat(longest + 1);
      return `${fence}\n${code}\n${fence}`;
    }
    case 'HR':
      return '---';
    case 'TABLE':
      return table(el as HTMLTableElement);
    case 'FIGURE': {
      const media = Array.from(el.childNodes)
        .filter((n) => n.nodeName !== 'FIGCAPTION')
        .map(inlineNode)
        .join('')
        .trim();
      const caption = el.querySelector('figcaption');
      const text = caption ? inline(caption).trim() : '';
      return text ? `${media}\n${wrap('*', text)}` : media;
    }
    case 'LI':
    case 'DIV':
    case 'DD':
    case 'DL':
      return blocks(el);
    default:
      return paragraph(el);
  }
}

/** The Markdown of a container's children: blocks separated by blank lines, loose inline content as paragraphs. */
function blocks(container: Element): string {
  const parts: string[] = [];
  let run: Node[] = [];
  const flush = (): void => {
    if (!run.length) return;
    const holder = container.ownerDocument.createElement('p');
    for (const n of run) holder.appendChild(n.cloneNode(true));
    const text = paragraph(holder);
    if (text) parts.push(text);
    run = [];
  };
  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE && BLOCKS.has((child as Element).tagName)) {
      flush();
      const md = block(child as HTMLElement);
      if (md.trim()) parts.push(md);
    } else {
      run.push(child);
    }
  }
  flush();
  // List items with nested lists stay tight; everything else gets a blank line between blocks.
  return parts.join(container.tagName === 'LI' ? '\n' : '\n\n');
}

/** Converts editor HTML to Markdown (CommonMark with GitHub's tables and strikethrough). */
export function toMarkdown(html: string): string {
  const md = blocks(parseHtml(html));
  return md ? `${md.replace(/\n{3,}/g, '\n\n').trim()}\n` : '';
}
