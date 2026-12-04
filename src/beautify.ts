/** Indents HTML for the code view: one block per line. */
export function beautify(html: string): string {
  const blocks =
    'p|div|h[1-6]|ul|ol|li|table|thead|tbody|tfoot|tr|td|th|blockquote|pre|hr|figure|figcaption|dl|dt|dd|caption|section|article|header|footer|aside|nav|main|address';
  let depth = 0;
  const out: string[] = [];
  const tokens = html.split(new RegExp(`(<\\/?(?:${blocks})\\b[^>]*>)`, 'i')).filter((s) => s !== '');
  let line = '';
  const flush = (): void => {
    if (line.trim()) {
      out.push('  '.repeat(Math.max(0, depth)) + line.trim());
    }
    line = '';
  };
  let inPre = 0;
  for (const token of tokens) {
    const m = new RegExp(`^<(\\/?)(${blocks})\\b`, 'i').exec(token);
    if (inPre) {
      line += token;
      if (m && m[2].toLowerCase() === 'pre') {
        inPre += m[1] ? -1 : 1;
        if (!inPre) {
          flush();
        }
      }
      continue;
    }
    if (!m) {
      line += token;
      continue;
    }
    const closing = !!m[1];
    const tag = m[2].toLowerCase();
    const inlineBlock = [
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'li',
      'td',
      'th',
      'dt',
      'dd',
      'figcaption',
      'caption',
    ].includes(tag);
    if (tag === 'pre' && !closing) {
      flush();
      line = token;
      inPre = 1;
      continue;
    }
    if (closing) {
      if (inlineBlock) {
        line += token;
        depth--;
        flush();
      } else {
        flush();
        depth--;
        out.push('  '.repeat(Math.max(0, depth)) + token);
      }
    } else if (tag === 'hr') {
      flush();
      out.push('  '.repeat(depth) + token);
    } else {
      flush();
      if (inlineBlock) {
        line = token;
        depth++;
      } else {
        out.push('  '.repeat(depth) + token);
        depth++;
      }
    }
  }
  flush();
  return out.join('\n');
}
