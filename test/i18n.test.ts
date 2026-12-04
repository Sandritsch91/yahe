import { readdirSync, readFileSync } from 'node:fs';
import { Yahe } from '../src/index';
import { en, languages } from '../src/i18n/index';

const keys = Object.keys(en.translation).sort();

describe('languages', () => {
  it.each(Object.values(languages))('$code translates every string', (lang) => {
    expect(Object.keys(lang.translation).sort()).toEqual(keys);
    for (const value of Object.values(lang.translation)) {
      expect(value.trim()).not.toBe('');
    }
  });

  it('English is the identity', () => {
    for (const [k, v] of Object.entries(en.translation)) {
      expect(v).toBe(k);
    }
  });

  it('every UI string used by the source is in the English list', () => {
    // Every source file except the languages, so strings stay checked when code moves between files.
    const src = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => f.endsWith('.ts') && !f.startsWith('i18n/'))
      .map((f) => readFileSync(`src/${f}`, 'utf8'))
      .join('\n');
    const used = new Set<string>();
    for (const m of src.matchAll(/\bt\('([^']+)'\)/g)) used.add(m[1]);
    for (const m of src.matchAll(/\btitle: '([^']+)'/g)) used.add(m[1]);
    for (const m of src.matchAll(
      /'(Insert (?:row|column) \w+|Delete (?:row|column)|Merge \w+|Split cell|Align \w+|Heading \d)'/g,
    ))
      used.add(m[1]);
    for (const m of src.matchAll(/imageError\((?:\w+, )?\d, '([^']+)'/g)) used.add(m[1]);
    // The patterns above must keep finding strings, or this test would pass without checking anything.
    for (const sample of ['Restore', 'Undo', 'Insert row above', 'Upload failed.', 'The image URL is not allowed.']) {
      expect(used).toContain(sample);
    }
    const missing = [...used].filter((s) => !(s in en.translation));
    expect(missing).toEqual([]);
  });

  it('the UMD entry registers the languages on window.yahe', () => {
    // The entry registers every bundled language on window.yahe.Yahe.
    (globalThis as unknown as { yahe: unknown }).yahe = { Yahe };
    return import('../src/i18n/umd').then(() => {
      expect(Yahe.languages.fr?.translation.Bold).toBe('Gras');
      delete (globalThis as unknown as { yahe?: unknown }).yahe;
    });
  });
});
