import { beforeInput, button, caretIn, key, make, menu, type } from './helpers';

const click = (el: Element): void => {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
};
const bar = (ed: ReturnType<typeof make>): Element => ed.box.querySelector('.yahe-popup--context')!;
const captionButton = (ed: ReturnType<typeof make>): HTMLElement =>
  bar(ed).querySelector<HTMLElement>('[data-cmd="imageCaption"]')!;

describe('image captions', () => {
  it('wraps an image that is alone in its paragraph in a figure and puts the caret into the caption', () => {
    const ed = make('<p>a</p><p><img src="/x.png" alt="x"></p><p>b</p>');
    click(ed.el.querySelector('img')!);
    expect(captionButton(ed).getAttribute('aria-pressed')).toBe('false');
    captionButton(ed).click();
    expect(ed.el.querySelector('figure')).not.toBeNull();
    expect(ed.selectedImage).toBeNull();
    type(ed, 'A cat');
    expect(ed.html.get()).toBe(
      '<p>a</p><figure><img src="/x.png" alt="x"><figcaption>A cat</figcaption></figure><p>b</p>',
    );
    ed.undo.run();
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>a</p><p><img src="/x.png" alt="x"></p><p>b</p>');
  });

  it('moves an image out of surrounding text into a figure after the paragraph', () => {
    const ed = make('<p>before<img src="/x.png" alt="">after</p>');
    click(ed.el.querySelector('img')!);
    ed.commands.exec('imageCaption');
    expect(ed.html.get()).toBe(
      '<p>beforeafter</p><figure><img src="/x.png" alt=""><figcaption><br></figcaption></figure>',
    );
  });

  it('keeps the figure in place in list items and adds a caption to a figure without one', () => {
    const ed = make('<ul><li>x<img src="/x.png" alt=""></li></ul><figure><img src="/y.png" alt=""></figure>');
    const [li, fig] = Array.from(ed.el.querySelectorAll('img'));
    ed.selectImage(li);
    ed.commands.exec('imageCaption');
    expect(ed.el.querySelector('li')!.innerHTML).toBe(
      'x<figure><img src="/x.png" alt=""><figcaption><br></figcaption></figure>',
    );
    ed.selectImage(fig);
    ed.commands.exec('imageCaption');
    expect(ed.el.querySelectorAll('figure')[1].innerHTML).toBe(
      '<img src="/y.png" alt=""><figcaption><br></figcaption>',
    );
  });

  it('keeps the link around a linked image', () => {
    const ed = make('<p><a href="/a"><img src="/x.png" alt=""></a></p>');
    const img = ed.el.querySelector('img')!;
    ed.selectImage(img);
    ed.commands.exec('imageCaption');
    expect(ed.html.get()).toBe(
      '<figure><a href="/a"><img src="/x.png" alt=""></a><figcaption><br></figcaption></figure>',
    );
    ed.selectImage(img);
    expect(ed.commands.isActive('imageCaption')).toBe(true);
    ed.commands.exec('imageCaption');
    expect(ed.html.get()).toBe('<p><a href="/a"><img src="/x.png" alt=""></a></p>');
  });

  it('leaves block commands and markdown shortcuts alone in a caption', () => {
    const ed = make('<figure><img src="/x.png" alt=""><figcaption><br></figcaption></figure>');
    caretIn(ed.el.querySelector('figcaption')!);
    for (const [cmd, v] of [['paragraphFormat', 'H2'], ['formatUL'], ['quote']]) {
      ed.commands.exec(cmd, v);
    }
    type(ed, '# x');
    expect(ed.html.get()).toBe('<figure><img src="/x.png" alt=""><figcaption># x</figcaption></figure>');
  });

  it('removes the caption again, keeping the alignment', () => {
    const ed = make(
      '<figure style="float: right; margin: 0px 0px 1em 1em;"><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>',
    );
    const img = ed.el.querySelector('img')!;
    click(img);
    expect(captionButton(ed).getAttribute('aria-pressed')).toBe('true');
    captionButton(ed).click();
    expect(ed.html.get()).toBe('<p><img src="/x.png" alt="" style="float: right; margin: 0px 0px 1em 1em;"></p>');
    expect(ed.selectedImage).toBe(img);
  });

  it('moves the alignment of the image to the figure', () => {
    const ed = make('<p><img src="/x.png" alt="" style="display: block; margin: 0px auto;"></p>');
    const img = ed.el.querySelector('img')!;
    ed.selectImage(img);
    ed.commands.exec('imageCaption');
    const figure = ed.el.querySelector('figure')!;
    expect(figure.getAttribute('style')).toBe('text-align: center;');
    expect(img.hasAttribute('style')).toBe(false);

    ed.selectImage(img);
    click(bar(ed).querySelector('[data-cmd="imageAlign"]')!);
    expect(menu(ed).querySelector('[aria-checked="true"]')!.getAttribute('data-value')).toBe('center');
    click(menu(ed).querySelector('[data-value="left"]')!);
    expect(figure.style.float).toBe('left');
    expect(img.hasAttribute('style')).toBe(false);
  });

  it('removes the whole figure with the image', () => {
    const ed = make('<p>a</p><figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>');
    ed.selectImage(ed.el.querySelector('img')!);
    ed.commands.exec('imageRemove');
    expect(ed.html.get()).toBe('<p>a</p>');
  });

  it('continues with a paragraph after the figure on Enter at the end of the caption', () => {
    const ed = make('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>');
    caretIn(ed.el.querySelector('figcaption')!, true);
    key(ed, 'Enter');
    type(ed, 'next');
    expect(ed.html.get()).toBe('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p>next</p>');
  });

  it('breaks the line on Enter inside the caption', () => {
    const ed = make('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>');
    caretIn(ed.el.querySelector('figcaption')!.firstChild!);
    key(ed, 'Enter');
    expect(ed.el.querySelector('figcaption')!.innerHTML).toBe('<br>Cap');
  });

  it('does not merge the caption with the image or the next block', () => {
    const ed = make('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p>next</p>');
    const caption = ed.el.querySelector('figcaption')!;
    caretIn(caption);
    expect(beforeInput(ed, 'deleteContentBackward').defaultPrevented).toBe(true);
    caretIn(caption, true);
    expect(beforeInput(ed, 'deleteContentForward').defaultPrevented).toBe(true);
    caretIn(ed.el.querySelector('p')!);
    expect(beforeInput(ed, 'deleteContentBackward').defaultPrevented).toBe(true);
    // Backspace at the start of the next block moves to the end of the caption instead.
    const caretAt = ed.range();
    expect(caretAt.startContainer.textContent).toBe('Cap');
    expect(caretAt.startOffset).toBe(3);
    // In the middle of the text, the browser deletes as usual.
    caretIn(ed.el.querySelector('p')!, true);
    expect(beforeInput(ed, 'deleteContentBackward').defaultPrevented).toBe(false);
    expect(ed.html.get()).toBe('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p>next</p>');
  });

  it('removes an empty paragraph after the figure with Backspace and moves into the caption', () => {
    const changed = vi.fn();
    const ed = make('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p><br></p>', {
      events: { contentChanged: changed },
    });
    caretIn(ed.el.querySelector('p')!);
    expect(beforeInput(ed, 'deleteContentBackward').defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>');
    expect(changed).toHaveBeenCalled();
    expect(ed.el.querySelector('figcaption')!.contains(ed.range().startContainer)).toBe(true);
    ed.undo.run();
    expect(ed.html.get()).toBe('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p><br></p>');
  });

  it('removes an empty paragraph before the figure with Delete and moves to the start of the caption', () => {
    const ed = make('<p><br></p><figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>');
    caretIn(ed.el.querySelector('p')!);
    expect(beforeInput(ed, 'deleteContentForward').defaultPrevented).toBe(true);
    expect(ed.html.get()).toBe('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>');
    expect(ed.range().startContainer.textContent).toBe('Cap');
    expect(ed.range().startOffset).toBe(0);
    ed.undo.run();
    expect(ed.html.get()).toBe('<p><br></p><figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure>');
  });

  it('disables block formats and inserted blocks in the caption', () => {
    const ed = make('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p>next</p>', {
      toolbarButtons: [
        'bold',
        'paragraphFormat',
        'formatUL',
        'quote',
        'alignCenter',
        'indent',
        'insertHR',
        'insertImage',
        'insertTable',
        'insertVideo',
      ],
    });
    const blockCommands = [
      'paragraphFormat',
      'formatUL',
      'quote',
      'alignCenter',
      'indent',
      'insertHR',
      'insertImage',
      'insertTable',
      'insertVideo',
    ];
    caretIn(ed.el.querySelector('figcaption')!);
    ed.updateUi();
    for (const name of blockCommands) {
      expect((button(ed, name) as HTMLButtonElement).disabled, name).toBe(true);
    }
    expect((button(ed, 'bold') as HTMLButtonElement).disabled).toBe(false);
    ed.commands.exec('insertHR');
    expect(ed.html.get()).toBe('<figure><img src="/x.png" alt=""><figcaption>Cap</figcaption></figure><p>next</p>');

    caretIn(ed.el.querySelector('p')!);
    ed.updateUi();
    for (const name of blockCommands) {
      expect((button(ed, name) as HTMLButtonElement).disabled, name).toBe(false);
    }
  });
});
