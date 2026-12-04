import { readdirSync, readFileSync } from 'node:fs';

type Global = { trustedTypes?: unknown };

describe('Trusted Types', () => {
  afterEach(() => {
    delete (globalThis as Global).trustedTypes;
    vi.restoreAllMocks();
  });

  it('every HTML sink in the source goes through trustedHtml()', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .map((f) => f.replace(/\\/g, '/'))
      .filter((f) => f.endsWith('.ts') && f !== 'trusted.ts');
    const sinks = [
      /\b(?:inner|outer)HTML\s*\+?=(?!\s*trustedHtml\()/g,
      /\binsertAdjacentHTML\(\s*[^,]+,(?!\s*trustedHtml\()/g,
      /\bparseFromString\((?!\s*trustedHtml\()/g,
      /\b(?:createContextualFragment|setHTMLUnsafe|parseHTMLUnsafe|srcdoc|document\.write)\b/g,
    ];
    const found: string[] = [];
    let checked = 0;
    for (const f of files) {
      const src = readFileSync(`src/${f}`, 'utf8');
      checked += src.match(/trustedHtml\(/g)?.length ?? 0;
      for (const re of sinks) {
        for (const m of src.matchAll(re)) found.push(`${f}: ${m[0]}`);
      }
    }
    expect(found).toEqual([]);
    expect(checked).toBeGreaterThan(10); // the scan still finds the sinks it is about
  });

  it('passes strings through where Trusted Types do not exist', async () => {
    vi.resetModules();
    const { trustedHtml } = await import('../src/trusted');
    expect(trustedHtml('<b>x</b>')).toBe('<b>x</b>');
  });

  it('creates the "yahe" policy once and uses it', async () => {
    const createHTML = vi.fn((s: string) => ({ trusted: s }));
    const createPolicy = vi.fn((_name: string, rules: { createHTML: (s: string) => string }) => ({
      createHTML: (s: string) => createHTML(rules.createHTML(s)),
    }));
    (globalThis as Global).trustedTypes = { createPolicy };
    vi.resetModules();
    const { trustedHtml } = await import('../src/trusted');
    expect(trustedHtml('<b>x</b>')).toEqual({ trusted: '<b>x</b>' });
    trustedHtml('<i>y</i>');
    expect(createPolicy).toHaveBeenCalledTimes(1);
    expect(createPolicy.mock.calls[0][0]).toBe('yahe');
  });

  it('warns once and falls back to strings when the page does not allow the policy', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (globalThis as Global).trustedTypes = {
      createPolicy: () => {
        throw new TypeError('Policy "yahe" disallowed.');
      },
    };
    vi.resetModules();
    const { trustedHtml } = await import('../src/trusted');
    expect(trustedHtml('a')).toBe('a');
    expect(trustedHtml('b')).toBe('b');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('trusted-types');
  });
});
