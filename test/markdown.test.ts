import { toMarkdown } from '../src/index';
import { make } from './helpers';

describe('toMarkdown', () => {
  it.each([
    [
      '<p>Hello <strong>bold</strong>, <em>it</em>, <s>gone</s> and <code>a`b</code></p>',
      'Hello **bold**, *it*, ~~gone~~ and ``a`b``',
    ],
    ['<h1>Title</h1><h3>Sub</h3><p>text</p>', '# Title\n\n### Sub\n\ntext'],
    ['<p>a<br>b</p>', 'a\\\nb'],
    ['<p><strong>bold </strong>x</p>', '**bold** x'],
    ['<p><u>under</u> H<sub>2</sub>O x<sup>2</sup></p>', '<u>under</u> H<sub>2</sub>O x<sup>2</sup>'],
    ['<p><span style="color: red">plain</span></p>', 'plain'],
    [
      '<p><a href="https://example.com" title="Ex">link</a> <a href="/a b">space</a></p>',
      '[link](https://example.com "Ex") [space](</a b>)',
    ],
    ['<p><img src="/x.png" alt="An *x*"></p>', '![An \\*x\\*](/x.png)'],
    ['<p>1. not a list</p><p># not a heading</p><p>- no</p>', '1\\. not a list\n\n\\# not a heading\n\n\\- no'],
    ['<p>*stars* and _under_ [x]</p>', '\\*stars\\* and \\_under\\_ \\[x\\]'],
    ['<p>a | b &gt; c</p><p>&gt; not a quote</p>', 'a | b > c\n\n\\> not a quote'],
    ['<table><tbody><tr><td>a<br>b</td></tr></tbody></table>', '| a b |\n| --- |'],
    ['<ul><li>one</li><li>two<ul><li>nested</li></ul></li></ul>', '- one\n- two\n  - nested'],
    ['<ol start="3"><li>three</li><li>four</li></ol>', '3. three\n4. four'],
    ['<blockquote><p>quoted</p><p>more</p></blockquote>', '> quoted\n>\n> more'],
    ['<pre>let a = `x`;\nb();</pre>', '```\nlet a = `x`;\nb();\n```'],
    ['<p>a</p><hr><p>b</p>', 'a\n\n---\n\nb'],
    [
      '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td colspan="2">wide | cell</td></tr></tbody></table>',
      '| A | B |\n| --- | --- |\n| wide \\| cell |  |',
    ],
    ['<figure><img src="/x.png" alt="cat"><figcaption>Our cat</figcaption></figure>', '![cat](/x.png)\n*Our cat*'],
    [
      '<p><iframe src="https://www.youtube-nocookie.com/embed/abc" title="Video"></iframe></p>',
      '[Video](https://www.youtube-nocookie.com/embed/abc)',
    ],
    ['', ''],
  ])('%s', (html, md) => {
    expect(toMarkdown(html)).toBe(md ? `${md}\n` : '');
  });

  it('is available on the editor', () => {
    const ed = make('<p>Hello <b>world</b></p><ul><li>x</li></ul>');
    expect(ed.markdown.get()).toBe('Hello **world**\n\n- x\n');
  });
});
