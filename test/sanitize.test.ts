import { DEFAULTS } from '../src/options';
import {
  cleanOfficeHtml,
  isSafeSrcset,
  isSafeUrl,
  sanitize,
  sanitizeStyle,
  type SanitizeOptions,
} from '../src/sanitize';

const opts: SanitizeOptions = {
  allowedTags: DEFAULTS.htmlAllowedTags,
  allowedAttrs: DEFAULTS.htmlAllowedAttrs,
  allowedStyleProps: DEFAULTS.htmlAllowedStyleProps,
  removeTags: DEFAULTS.htmlRemoveTags,
  allowedSchemes: DEFAULTS.htmlAllowedSchemes,
};
const clean = (html: string, o: Partial<SanitizeOptions> = {}): string => sanitize(html, { ...opts, ...o });

describe('sanitize', () => {
  it('keeps allowed markup', () => {
    const html = '<p>a <strong>b</strong> <a href="https://x.org" title="t">c</a></p><ul><li>d</li></ul>';
    expect(clean(html)).toBe(html);
  });

  // Payloads collected from common XSS cheat sheets.
  const payloads: Array<[string, RegExp]> = [
    ['<script>alert(1)</script>', /script|alert/i],
    ['<img src=x onerror=alert(1)>', /onerror/i],
    ['<svg onload=alert(1)><circle/></svg>', /svg|onload/i],
    ['<a href="javascript:alert(1)">x</a>', /javascript/i],
    ['<a href="JaVaScRiPt:alert(1)">x</a>', /javascript/i],
    ['<a href="java\tscript:alert(1)">x</a>', /script:/i],
    ['<a href="&#106;avascript:alert(1)">x</a>', /script:/i],
    ['<a href=" javascript:alert(1)">x</a>', /javascript/i],
    ['<a href="vbscript:msgbox(1)">x</a>', /vbscript/i],
    ['<a href="data:text/html,<script>alert(1)</script>">x</a>', /data:/i],
    ['<img src="data:image/svg+xml;base64,PHN2Zz4=">', /svg/i],
    ['<iframe src="https://evil"></iframe>', /iframe/i],
    ['<object data="x"></object><embed src="x">', /object|embed/i],
    ['<style>body{display:none}</style>', /style|display/i],
    ['<p style="background:url(javascript:alert(1))">x</p>', /url\(|javascript/i],
    ['<p style="width: expression(alert(1))">x</p>', /expression/i],
    ['<form action="x"><input name="a"><button>b</button></form>', /form|input|button/i],
    ['<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', /onerror|math/i],
    ['<details open ontoggle=alert(1)>', /ontoggle/i],
    ['<p onclick="alert(1)" onmouseover="x()">x</p>', /onclick|onmouseover/i],
    ['<a href="#" target="evil">x</a>', /target/],
    ['<base href="https://evil/">', /base/i],
    ['<meta http-equiv="refresh" content="0;url=javascript:alert(1)">', /meta|refresh/i],
    ['<noscript><p title="</noscript><img src=x onerror=alert(1)>">', /onerror/i],
    ['<template><img src=x onerror=alert(1)></template>', /onerror/i],
    ['<!-- <img src=x onerror=alert(1)> -->', /onerror/i],
  ];
  it.each(payloads)('neutralises %s', (payload, bad) => {
    expect(clean(payload)).not.toMatch(bad);
  });

  it('unwraps unknown tags but keeps their text', () => {
    expect(clean('<custom-el><em>text</em></custom-el>')).toBe('<em>text</em>');
    expect(clean('<span>plain</span> <span style="color: red">red</span>')).toBe(
      'plain <span style="color: red">red</span>',
    );
    expect(clean('<font color="red">red</font>')).toBe('red');
  });

  it('adds rel=noopener to links opening a new tab', () => {
    expect(clean('<a href="https://x.org" target="_blank">x</a>')).toContain('rel="noopener"');
    expect(clean('<a href="https://x.org" target="_blank" rel="nofollow">x</a>')).toContain('rel="nofollow noopener"');
  });

  it('keeps raster data URLs in img src only', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    expect(clean(`<img src="${png}">`)).toContain(png);
    expect(clean(`<a href="${png}">x</a>`)).not.toContain('data:');
  });

  it('allows relative URLs and the configured schemes', () => {
    expect(isSafeUrl('/path', ['https'])).toBe(true);
    expect(isSafeUrl('#top', ['https'])).toBe(true);
    expect(isSafeUrl('mailto:a@b.c', ['mailto'])).toBe(true);
    expect(isSafeUrl('ftp://x', ['https'])).toBe(false);
    expect(isSafeUrl('data:image/png;base64,AAAA', ['https'])).toBe(false);
    expect(isSafeUrl('data:image/png;base64,AAAA', ['https'], true)).toBe(true);
  });

  it('checks every URL of a srcset when srcset is allowed', () => {
    const o = { allowedAttrs: [...opts.allowedAttrs, 'srcset'] };
    expect(clean('<img src="a.png" srcset="a.png 1x, https://x.org/b.png 2x">', o)).toContain(
      'srcset="a.png 1x, https://x.org/b.png 2x"',
    );
    expect(clean('<img src="a.png" srcset="a.png 1x, javascript:alert(1) 2x">', o)).not.toMatch(/srcset|javascript/);
    expect(clean('<img src="a.png" srcset="data:image/png;base64,AAAA 1x">', o)).not.toContain('srcset');
    expect(isSafeSrcset('a.png, b.png 2x', ['https'])).toBe(true);
    expect(isSafeSrcset('a.png, ftp://x/b.png 2x', ['https'])).toBe(false);
  });

  it('filters style properties', () => {
    expect(sanitizeStyle('color: red; position: fixed; font-weight: bold', ['color', 'font-weight'])).toBe(
      'color: red; font-weight: bold',
    );
    expect(sanitizeStyle('color: red<', ['color'])).toBe('');
    expect(sanitizeStyle('nonsense; :x; color:', ['color'])).toBe('');
  });

  it('supports wildcard and denied attributes', () => {
    expect(clean('<p data-x="1" data-y="2">x</p>', { allowedAttrs: ['data-*'] })).toBe(
      '<p data-x="1" data-y="2">x</p>',
    );
    expect(clean('<p class="a" id="b">x</p>', { allowedAttrs: ['class', 'id'], deniedAttrs: ['id'] })).toBe(
      '<p class="a">x</p>',
    );
  });
});

describe('cleanOfficeHtml', () => {
  it('removes Word noise', () => {
    const word =
      '<!--[if gte mso 9]><xml>x</xml><![endif]--><p class="MsoNormal special" style="mso-bidi-font-weight:bold;color:red">A<o:p></o:p></p><p class="MsoListParagraph">B</p>';
    const out = cleanOfficeHtml(word);
    expect(out).not.toMatch(/mso|Mso|o:p|xml/);
    expect(out).toContain('class="special"');
    expect(out).toContain('color:red');
  });

  it('unwraps the Google Docs wrapper and converts styled spans', () => {
    const gdoc =
      '<b style="font-weight:normal;" id="docs-internal-guid-123"><p><span style="font-weight:700">B</span><span style="font-style:italic">I</span><span style="text-decoration:underline">U</span><span style="font-weight:400;font-style:normal">N</span></p></b>';
    const out = cleanOfficeHtml(gdoc);
    expect(out).not.toContain('docs-internal-guid');
    expect(out).toContain('<strong>B</strong>');
    expect(out).toContain('<em>I</em>');
    expect(out).toContain('<u>U</u>');
    expect(out).not.toMatch(/font-weight|font-style/);
  });
});

describe('setStyleAttribute', () => {
  it('leaves an unchanged style alone, and falls back to the CSSOM when the attribute write is blocked', async () => {
    const { setStyleAttribute } = await import('../src/dom');
    const el = document.createElement('span');
    el.setAttribute('style', 'color: red');
    const spy = vi.spyOn(el, 'setAttribute');
    setStyleAttribute(el, 'color: red');
    expect(spy).not.toHaveBeenCalled();
    // Firefox under a policy that forbids style attributes: the write leaves the attribute empty.
    spy.mockImplementation(function (this: Element) {
      Element.prototype.setAttribute.call(this, 'style', '');
    });
    setStyleAttribute(el, 'color: blue; width: 3px !important; bad');
    expect(el.style.color).toBe('blue');
    expect(el.style.getPropertyPriority('width')).toBe('important');
  });
});

describe('importHtml', () => {
  it('sets the styles again when the import empties style attributes (Firefox under a strict CSP)', async () => {
    const { importHtml } = await import('../src/sanitize');
    const importNode = document.importNode.bind(document);
    const spy = vi.spyOn(document, 'importNode').mockImplementation((node, deep) => {
      const copy = importNode(node, deep) as Element;
      for (const el of [copy, ...Array.from(copy.querySelectorAll?.('[style]') ?? [])]) {
        if (el.hasAttribute?.('style')) el.setAttribute('style', '');
      }
      return copy;
    });
    const [p, text] = importHtml(document, '<p style="text-align: center">a <b style="color: red">b</b></p>x');
    spy.mockRestore();
    expect((p as HTMLElement).style.textAlign).toBe('center');
    expect((p as HTMLElement).querySelector('b')!.style.color).toBe('red');
    expect(text.textContent).toBe('x');
  });
});
