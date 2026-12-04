import {
  ZWSP,
  closest,
  countWords,
  escapeHtml,
  h,
  hasContent,
  isBlock,
  isElement,
  isText,
  isTextBlock,
  plainText,
  stripEditorStyles,
} from './dom';
import { cleanZwsp } from './format';
import { History } from './history';
import { ICONS, iconSvg } from './icons';
import { DEFAULTS, type EnterMode, type EventHandler, type Language, type YaheOptions } from './options';
import { PopupManager, arrowNavigation, buildMenu } from './popup';
import { cleanOfficeHtml, isSafeUrl, parseHtml, sanitize, type SanitizeOptions } from './sanitize';
import {
  type SavedSelection,
  caretInto,
  getRange,
  restoreSelection,
  saveSelection,
  setCaret,
  setRange,
} from './selection';
import { figureDelete, insertLineBreak, lineOf, normalizeRoot, splitBlock, wrapLooseInline } from './blocks';
import { moveToCell } from './table';

/** A toolbar command. Register your own with `Yahe.registerCommand()`. */
export interface CommandDefinition {
  /** Tooltip / accessible name (English; translated through the language). */
  title: string;
  /** Icon name (see `Yahe.defineIcon`) or SVG markup. Defaults to the command name. */
  icon?: string;
  /** Text shown instead of an icon. */
  label?: string;
  /** `dropdown` opens a menu or popup below the button. */
  type?: 'button' | 'dropdown';
  /** Plugin the command belongs to (disabled with the plugin). */
  plugin?: string;
  /** Shortcut shown in the tooltip, e.g. `Ctrl+B`. */
  shortcut?: string;
  /** Dropdown entries: value → label. Picking one calls `exec(value)`. */
  options?: Record<string, string> | ((this: Yahe) => Record<string, string>);
  /** Builds custom dropdown content (a form, a grid, ...). Call `close()` when done. */
  popup?: (this: Yahe, close: () => void) => HTMLElement;
  /** Runs the command. */
  exec?: (this: Yahe, value?: string) => void;
  /** True if the command is active at the caret (pressed button). */
  active?: (this: Yahe) => boolean;
  /** Current value at the caret, for dropdowns (marks the checked entry). */
  value?: (this: Yahe) => string;
  /** True if the command cannot be used right now. */
  disabled?: (this: Yahe) => boolean;
  /** Record an undo step around the command (default true). */
  undo?: boolean;
  /** Restore the selection and focus the content before running (default true). */
  focus?: boolean;
  /** Usable while the code view is active (default false). */
  codeView?: boolean;
  /** Usable in read-only mode (default false). */
  readOnly?: boolean;
}

/** A plugin: a function called with the editor when it is created. */
// biome-ignore lint/suspicious/noConfusingVoidType: a plugin may return nothing
export type PluginFactory = (editor: Yahe) => { init?: () => void; destroy?: () => void } | void;

type Target = string | HTMLElement;

const instances = new WeakMap<HTMLElement, Yahe>();

/** Froala's ENTER_* constants were numbers; accept them for an easy migration. */
function enterMode(value: unknown): EnterMode {
  if (value === 0 || value === 'p' || value === 'P') return 'p';
  if (value === 1 || value === 'div' || value === 'DIV') return 'div';
  if (value === 2 || value === 'br' || value === 'BR') return 'br';
  return 'p';
}

/** Froala-style toolbar objects `{ moreText: { buttons: [...] } }` are flattened into groups. */
function toolbarGroups(value: unknown): string[][] {
  if (Array.isArray(value)) {
    const groups: string[][] = [[]];
    for (const item of value) {
      if (Array.isArray(item)) {
        groups.push([...item], []);
      } else if (item === '|') {
        groups.push([]);
      } else if (typeof item === 'string') {
        groups[groups.length - 1].push(item);
      }
    }
    return groups.filter((g) => g.length);
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, { buttons?: string[] }>)
      .map((g) => (g?.buttons ?? []).filter((b) => b !== '|'))
      .filter((g) => g.length);
  }
  return [];
}

/**
 * Yet Another HTML Editor. Attach it to a `<textarea>` (the editor replaces it visually and keeps its value
 * in sync, so forms submit the HTML) or to any other element (the element's HTML becomes the content).
 */
export class Yahe {
  /** Default options of new editors. Change them with `Yahe.setDefaults()`. */
  static DEFAULTS: YaheOptions = { ...DEFAULTS };
  /** Registered languages, e.g. `Yahe.languages.de` after importing `@sandritsch91/yahe/i18n/de`. */
  static languages: Record<string, Language> = {};
  /** Registered commands (toolbar buttons). */
  static COMMANDS: Record<string, CommandDefinition> = {};
  /** Registered icons. */
  static ICONS: Record<string, string> = { ...ICONS };
  /** Registered plugins. */
  static PLUGINS: Record<string, PluginFactory> = {};
  /** Plugins that are always enabled. */
  static CORE_PLUGINS = new Set<string>();
  static readonly ENTER_P = 'p' as const;
  static readonly ENTER_DIV = 'div' as const;
  static readonly ENTER_BR = 'br' as const;
  /** The package version (kept equal to package.json by a test). */
  static readonly version = '0.1.1';

  /** The element the editor was created for. */
  readonly source: HTMLElement;
  /** The editor's outer element. */
  readonly box: HTMLElement;
  /** The toolbar. */
  readonly toolbarEl: HTMLElement;
  /** The scrolling area around the content. */
  readonly wrapper: HTMLElement;
  /** The editable content element. */
  readonly el: HTMLElement;
  /** Options in effect. */
  readonly opts: YaheOptions;
  /** @internal */
  readonly popups: PopupManager;
  /** @internal */
  readonly historyStack: History;

  private readonly codeArea: HTMLTextAreaElement;
  private readonly statusBar: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly wordCounterEl: HTMLElement;
  private readonly placeholderEl: HTMLElement;
  private readonly handlers = new Map<string, Set<EventHandler>>();
  private readonly cleanups: Array<() => void> = [];
  private readonly pluginInstances: Array<{ destroy?: () => void }> = [];
  private readonly sourceDisplay: string;
  private readonly sourceHtml: string;
  private lastRange: Range | null = null;
  private lastHtml = '';
  private typingTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshQueued = false;
  private disabled = false;
  private codeViewActive = false;
  private fullscreenActive = false;
  private savedBodyOverflow = '';
  private language: Language | null = null;
  private destroyed = false;
  private changeOnBlur = false;
  private draggingInside = false;
  /** True while an IME composition is in progress: the content must not be changed then. */
  private composing = false;
  private codeSyncTimer: ReturnType<typeof setTimeout> | null = null;
  /** `toolbarMore`: the row of groups that did not fit, and the "More" button's group that toggles it. */
  private moreRow: HTMLElement | null = null;
  private moreGroup: HTMLElement | null = null;
  private toolbarObserver: ResizeObserver | null = null;
  private toolbarWidth = -1;
  /** @internal The image the user clicked on. */
  selectedImage: HTMLImageElement | null = null;

  // ---------------------------------------------------------------- static API

  /** Sets default options for editors created afterwards. */
  static setDefaults(options: Partial<YaheOptions>): void {
    Object.assign(Yahe.DEFAULTS, options);
  }

  /** Registers (or replaces) a toolbar command. */
  static registerCommand(name: string, definition: CommandDefinition): void {
    Yahe.COMMANDS[name] = definition;
  }

  /** Registers an icon: SVG child markup for a 24×24 viewBox, or a complete `<svg>`. */
  static defineIcon(name: string, svg: string): void {
    Yahe.ICONS[name] = svg;
  }

  /**
   * Registers a plugin, enabled for editors whose `pluginsEnabled` allows it. A `core` plugin always runs
   * (it is part of the editor; disable its features through their own plugin names instead).
   */
  static registerPlugin(name: string, factory: PluginFactory, core = false): void {
    Yahe.PLUGINS[name] = factory;
    if (core) {
      Yahe.CORE_PLUGINS.add(name);
    } else {
      Yahe.CORE_PLUGINS.delete(name);
    }
  }

  /** Registers a language so it can be selected with `language: '<code>'`. */
  static registerLanguage(language: Language): void {
    Yahe.languages[language.code] = language;
  }

  /** Creates an editor for every element matching the selector. */
  static attach(
    selector: string | NodeListOf<HTMLElement> | HTMLElement[],
    options: Partial<YaheOptions> = {},
  ): Yahe[] {
    const els =
      typeof selector === 'string'
        ? Array.from(document.querySelectorAll<HTMLElement>(selector))
        : Array.from(selector);
    return els.map((el) => new Yahe(el, options));
  }

  /** The editor created for an element, if any. */
  static getInstance(el: Target): Yahe | undefined {
    const node = typeof el === 'string' ? document.querySelector<HTMLElement>(el) : el;
    return node ? instances.get(node) : undefined;
  }

  // ---------------------------------------------------------------- construction

  constructor(target: Target, options: Partial<YaheOptions> = {}) {
    const source = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!source) {
      throw new Error(`yahe: no element found for "${String(target)}"`);
    }
    instances.get(source)?.destroy();
    this.source = source;
    this.opts = { ...Yahe.DEFAULTS, ...options } as YaheOptions;
    this.opts.enter = enterMode(this.opts.enter);
    this.language = this.resolveLanguage();
    this.sourceDisplay = source.style.display;
    this.sourceHtml = source instanceof HTMLTextAreaElement ? source.value : source.innerHTML;

    const dir = this.opts.direction === 'auto' ? (this.language?.direction ?? null) : this.opts.direction;
    this.box = h('div', {
      class: [
        'yahe',
        this.opts.editorClass,
        this.opts.toolbarBottom ? 'yahe--toolbar-bottom' : '',
        this.opts.toolbarSticky ? 'yahe--sticky' : '',
      ]
        .filter(Boolean)
        .join(' '),
      'data-theme': this.opts.theme,
      dir,
    });
    if (this.opts.width) {
      this.box.style.width = this.opts.width;
    }
    if (this.opts.toolbarSticky) {
      this.box.style.setProperty('--yahe-sticky-top', `${this.opts.toolbarStickyOffset}px`);
    }
    this.toolbarEl = h('div', { class: 'yahe-toolbar', role: 'toolbar', 'aria-label': this.t('Editor toolbar') });
    this.wrapper = h('div', { class: 'yahe-wrapper' });
    const label =
      source.getAttribute('aria-label') ??
      (source.id
        ? Array.from(document.querySelectorAll('label'))
            .find((l) => l.htmlFor === source.id)
            ?.textContent?.trim()
        : null) ??
      this.t('Rich text editor');
    this.el = h('div', {
      class: 'yahe-element yahe-view',
      contenteditable: 'true',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': label,
      spellcheck: this.opts.spellcheck ? 'true' : 'false',
      tabindex: this.opts.tabIndex ?? null,
      dir,
    });
    this.placeholderEl = h(
      'div',
      { class: 'yahe-placeholder', 'aria-hidden': 'true' },
      this.t(this.opts.placeholderText),
    );
    this.el.setAttribute('aria-placeholder', this.t(this.opts.placeholderText));
    this.codeArea = h('textarea', {
      class: 'yahe-code',
      spellcheck: 'false',
      'aria-label': this.t('Code View'),
      hidden: true,
    });
    this.wordCounterEl = h('span', { class: 'yahe-word-counter' });
    this.counterEl = h('span', { class: 'yahe-counter', 'aria-live': 'polite' });
    this.statusBar = h('div', { class: 'yahe-statusbar' }, this.wordCounterEl, this.counterEl);
    this.wrapper.append(this.placeholderEl, this.el);
    this.box.append(this.toolbarEl, this.wrapper, this.codeArea, this.statusBar);
    if (this.opts.height) this.wrapper.style.height = `${this.opts.height}px`;
    if (this.opts.heightMin) this.wrapper.style.minHeight = `${this.opts.heightMin}px`;
    if (this.opts.heightMax) this.wrapper.style.maxHeight = `${this.opts.heightMax}px`;

    if (source instanceof HTMLTextAreaElement) {
      source.after(this.box);
      source.style.display = 'none';
      if (source.disabled || source.readOnly) {
        this.opts.readOnly = true;
      }
    } else {
      source.innerHTML = '';
      source.appendChild(this.box);
    }
    instances.set(source, this);

    this.popups = new PopupManager(this.box, this.wrapper);
    this.historyStack = new History(this.el, () => this.opts.undoLimit);
    for (const [name, handler] of Object.entries(this.opts.events ?? {})) {
      this.events.on(name, handler);
    }

    this.setContent(this.sourceHtml);
    this.historyStack.reset();
    this.lastHtml = this.html.get();
    this.buildToolbar();
    this.bindEvents();
    this.updateStatusBar();
    this.updateUi();

    for (const [name, factory] of Object.entries(Yahe.PLUGINS)) {
      if (Yahe.CORE_PLUGINS.has(name) || this.pluginEnabled(name)) {
        const plugin = factory(this);
        if (plugin) {
          this.pluginInstances.push(plugin);
          plugin.init?.();
        }
      }
    }
    if (this.opts.readOnly) {
      this.edit.off();
    }
    if (this.opts.autofocus) {
      this.focus();
      caretInto(this.el, true);
    }
    this.events.trigger('initialized');
  }

  // ---------------------------------------------------------------- language

  private resolveLanguage(): Language | null {
    const lang = this.opts.language;
    if (!lang) {
      return null;
    }
    if (typeof lang === 'object') {
      return lang;
    }
    const found = Yahe.languages[lang] ?? Yahe.languages[lang.split('-')[0]];
    if (!found) {
      console.warn(`yahe: language "${lang}" is not registered; import it from @sandritsch91/yahe/i18n/${lang}`);
    }
    return found ?? null;
  }

  /** Translates an English UI string into the editor's language. */
  t(text: string): string {
    return this.language?.translation[text] ?? text;
  }

  // ---------------------------------------------------------------- plugins

  /** True if a plugin is enabled by `pluginsEnabled` / `pluginsDisabled`. */
  pluginEnabled(name: string): boolean {
    const { pluginsEnabled, pluginsDisabled } = this.opts;
    return (!pluginsEnabled || pluginsEnabled.includes(name)) && !pluginsDisabled.includes(name);
  }

  // ---------------------------------------------------------------- content

  /** @internal Sanitizer settings for content (and, with `paste`, for pasted HTML). */
  sanitizeOptions(paste = false): SanitizeOptions {
    const o = this.opts;
    return {
      allowedTags: o.htmlAllowedTags,
      allowedAttrs: o.htmlAllowedAttrs,
      allowedStyleProps: paste && o.pasteAllowedStyleProps ? o.pasteAllowedStyleProps : o.htmlAllowedStyleProps,
      removeTags: paste ? [...o.htmlRemoveTags, ...o.pasteDeniedTags] : o.htmlRemoveTags,
      allowedSchemes: o.htmlAllowedSchemes,
      deniedAttrs: paste ? o.pasteDeniedAttrs : [],
      // Video embeds need the plugin, `iframe` in the allowed tags, and (for pastes) not in the denied ones.
      videoProviders:
        this.pluginEnabled('video') &&
        o.htmlAllowedTags.includes('iframe') &&
        !(paste && o.pasteDeniedTags.includes('iframe'))
          ? o.videoAllowedProviders
          : [],
    };
  }

  private setContent(html: string): void {
    this.el.innerHTML = sanitize(html ?? '', this.sanitizeOptions());
    // Whitespace between blocks (from formatted HTML) is not content.
    for (const parent of [
      this.el,
      ...Array.from(this.el.querySelectorAll('ul,ol,table,thead,tbody,tfoot,tr,blockquote')),
    ]) {
      for (const child of Array.from(parent.childNodes)) {
        if (
          isText(child) &&
          !child.data.trim() &&
          (isBlock(child.previousSibling) ||
            isBlock(child.nextSibling) ||
            (parent !== this.el && parent.tagName !== 'BLOCKQUOTE') ||
            !child.previousSibling ||
            !child.nextSibling)
        ) {
          child.remove();
        }
      }
    }
    this.normalize();
  }

  /** @internal Wraps loose inline content into blocks and makes the empty editor editable. */
  normalize(): void {
    const mode = this.opts.enter;
    // Keep the caret where it is while cleaning up and wrapping.
    const range = getRange(this.el);
    const node = range?.startContainer;
    const offset = range?.startOffset ?? 0;
    stripEditorStyles(this.el);
    if (mode !== 'br') {
      normalizeRoot(this.el, mode);
      if (!this.el.firstChild) {
        const p = this.el.ownerDocument.createElement(mode);
        p.appendChild(this.el.ownerDocument.createElement('br'));
        this.el.appendChild(p);
      }
    }
    const now = getRange(this.el);
    if (node?.isConnected && (!now || now.startContainer !== node)) {
      setCaret(node, offset);
    }
    // A caret right on the root (after Backspace removed the last block) types outside the blocks in WebKit:
    // move it into the neighbouring text block.
    const caretNow = getRange(this.el);
    if (mode !== 'br' && caretNow?.collapsed && caretNow.startContainer === this.el) {
      const after = this.el.childNodes[caretNow.startOffset];
      const before = this.el.childNodes[caretNow.startOffset - 1];
      if (isTextBlock(after)) {
        caretInto(after);
      } else if (isTextBlock(before)) {
        caretInto(before, true);
      }
    }
  }

  /** The cleaned HTML of the content: no editor markers, no placeholder <br>s, '' when empty. */
  private getHtml(): string {
    const clone = this.el.cloneNode(true) as HTMLElement;
    cleanZwsp(clone);
    for (const el of Array.from(clone.querySelectorAll('.yahe-img-selected, .yahe-video-selected'))) {
      el.classList.remove('yahe-img-selected', 'yahe-video-selected');
      if (!el.getAttribute('class')) {
        el.removeAttribute('class');
      }
    }
    // A trailing <br> in a non-empty block is only there for the browser.
    for (const br of Array.from(clone.querySelectorAll('br'))) {
      const parent = br.parentElement!;
      if (br === parent.lastChild && isBlock(parent) && parent !== clone && hasContent(parent)) {
        const prev = br.previousSibling;
        if (!(isElement(prev) && prev.tagName === 'BR')) {
          br.remove();
        }
      }
    }
    if (!hasContent(clone) && !clone.querySelector('img,hr,table,ul,ol')) {
      return '';
    }
    return clone.innerHTML;
  }

  /** Reading and writing the content. */
  readonly html = {
    /** The content as HTML. */
    get: (): string => this.getHtml(),
    /** Replaces the content (the HTML is sanitized). */
    set: (html: string): void => {
      this.setContent(html);
      if (this.codeViewActive) {
        this.codeArea.value = this.beautify(this.getHtml());
      }
      this.historyStack.save();
      this.lastHtml = this.getHtml();
      this.syncSource(false);
      this.updateUi();
      this.events.trigger('html.set');
    },
    /** Inserts HTML at the caret (sanitized unless `clean` is false). */
    insert: (html: string, clean = true): void => {
      this.insertHtml(clean ? sanitize(html, this.sanitizeOptions()) : html);
      this.contentChanged();
    },
    /** The selected content as HTML. */
    getSelected: (): string => {
      const range = this.range();
      const div = document.createElement('div');
      div.appendChild(range.cloneContents());
      return div.innerHTML;
    },
  };

  /** @internal Inserts (already sanitized) HTML at the current range. */
  insertHtml(html: string): void {
    const range = this.range(true);
    range.deleteContents();
    const body = parseHtml(html);
    const doc = this.el.ownerDocument;
    const nodes = Array.from(body.childNodes).map((n) => doc.importNode(n, true));
    if (!nodes.length) {
      return;
    }
    const hasBlocks = nodes.some((n) => isBlock(n));
    const line = lineOf(range.startContainer, this.el);
    let last: Node;
    if (
      hasBlocks &&
      line?.parentNode &&
      (line.parentNode === this.el || ['BLOCKQUOTE', 'DIV'].includes((line.parentNode as HTMLElement).tagName)) &&
      !['LI', 'TD', 'TH'].includes(line.tagName)
    ) {
      // Split the current line and put the blocks in between.
      const tmp = doc.createElement('div');
      tmp.append(...nodes);
      if (this.opts.enter !== 'br') {
        wrapLooseInline(tmp, this.opts.enter);
      }
      const tail = doc.createRange();
      tail.setStart(range.startContainer, range.startOffset);
      tail.setEnd(line, line.childNodes.length);
      const rest = tail.extractContents();
      const after = line.cloneNode(false) as HTMLElement;
      after.appendChild(rest);
      const blocks = Array.from(tmp.childNodes);
      line.after(...blocks, after);
      if (!hasContent(after)) {
        after.remove();
      }
      if (!hasContent(line) && !line.querySelector('img,br')) {
        line.remove();
      } else if (!hasContent(line) && line.childNodes.length === 1) {
        line.remove();
      }
      last = blocks[blocks.length - 1];
      caretInto(last, true);
    } else {
      const frag = doc.createDocumentFragment();
      frag.append(...nodes);
      last = nodes[nodes.length - 1];
      range.insertNode(frag);
      // A placeholder <br> next to inserted content is no longer needed.
      const next = last.nextSibling;
      if (isElement(next) && next.tagName === 'BR' && !next.nextSibling && hasContent(last)) {
        next.remove();
      }
      const after = doc.createRange();
      after.setStartAfter(last);
      after.collapse(true);
      setRange(after);
    }
    this.normalize();
  }

  /** Inserts plain text at the caret; line breaks become paragraphs (blank lines) and <br>s. */
  insertText(text: string): void {
    const norm = text.replace(/\r\n?/g, '\n');
    let html: string;
    if (this.opts.enter === 'br' || !norm.includes('\n')) {
      html = escapeHtml(norm).replace(/\n/g, '<br>');
    } else {
      const tag = this.opts.enter;
      html = norm
        .split(/\n{2,}/)
        .map((p) => `<${tag}>${escapeHtml(p).replace(/\n/g, '<br>') || '<br>'}</${tag}>`)
        .join('');
    }
    this.insertHtml(html);
  }

  // ---------------------------------------------------------------- selection

  /**
   * @internal The current range inside the content: the live selection, else the last known one,
   * else a caret at the end. With `select`, the range is also made the document selection.
   */
  range(select = false): Range {
    const live = getRange(this.el);
    let range = live;
    if (
      !range &&
      this.lastRange &&
      this.el.contains(this.lastRange.startContainer) &&
      this.lastRange.startContainer.isConnected
    ) {
      range = this.lastRange.cloneRange();
    }
    if (!range) {
      range = this.el.ownerDocument.createRange();
      const last = this.el.lastChild;
      if (last && isBlock(last)) {
        range.selectNodeContents(last);
        range.collapse(false);
      } else {
        range.selectNodeContents(this.el);
        range.collapse(false);
      }
    }
    if (select && range !== live) {
      setRange(range);
    }
    return range;
  }

  /** Saving and restoring the selection, e.g. around a dialog of your own. */
  readonly selection = {
    /** The selected text. */
    text: (): string => this.range().toString().replace(new RegExp(ZWSP, 'g'), ''),
    /** True if nothing is selected (only a caret). */
    isCollapsed: (): boolean => this.range().collapsed,
    /** The selection as a Range (a copy). */
    get: (): Range => this.range().cloneRange(),
    /** Remembers the selection. */
    save: (): SavedSelection | null => saveSelection(this.el, this.range()),
    /** Restores a remembered selection. */
    restore: (saved: SavedSelection | null): boolean => restoreSelection(this.el, saved),
    /** Selects the whole content. */
    selectAll: (): void => {
      const r = this.el.ownerDocument.createRange();
      r.selectNodeContents(this.el);
      setRange(r);
    },
  };

  // ---------------------------------------------------------------- events

  /** Event handling: `editor.events.on('contentChanged', fn)`. */
  readonly events = {
    /** Adds a handler. `this` is the editor; return `false` from a `*.before` handler to cancel. */
    on: (name: string, handler: EventHandler): void => {
      if (!this.handlers.has(name)) {
        this.handlers.set(name, new Set());
      }
      this.handlers.get(name)!.add(handler);
    },
    off: (name: string, handler?: EventHandler): void => {
      if (handler) {
        this.handlers.get(name)?.delete(handler);
      } else {
        this.handlers.delete(name);
      }
    },
    /** Calls the handlers of an event. Returns false if one of them returned false. */
    trigger: (name: string, ...args: unknown[]): boolean => {
      let ok = true;
      for (const handler of Array.from(this.handlers.get(name) ?? [])) {
        if (handler.apply(this, args) === false) {
          ok = false;
        }
      }
      return ok;
    },
    /** Calls the handlers in turn, each getting the previous result; returns the final value. */
    chain: <T>(name: string, value: T, ...args: unknown[]): T => {
      let out = value;
      for (const handler of Array.from(this.handlers.get(name) ?? [])) {
        const result = handler.call(this, out, ...args);
        if (result !== undefined && result !== false) {
          out = result as T;
        }
      }
      return out;
    },
  };

  // ---------------------------------------------------------------- commands

  /** Runs commands: `editor.commands.exec('bold')`, `editor.commands.bold()`, ... */
  readonly commands = {
    exec: (name: string, value?: string): void => this.exec(name, value),
    bold: (): void => this.exec('bold'),
    italic: (): void => this.exec('italic'),
    underline: (): void => this.exec('underline'),
    strikeThrough: (): void => this.exec('strikeThrough'),
    subscript: (): void => this.exec('subscript'),
    superscript: (): void => this.exec('superscript'),
    clearFormatting: (): void => this.exec('clearFormatting'),
    indent: (): void => this.exec('indent'),
    outdent: (): void => this.exec('outdent'),
    insertHR: (): void => this.exec('insertHR'),
    selectAll: (): void => this.exec('selectAll'),
    undo: (): void => this.exec('undo'),
    redo: (): void => this.exec('redo'),
    /** True if the command is available (registered, plugin enabled, not disabled now). */
    isEnabled: (name: string): boolean => this.commandEnabled(name),
    /** True if the command is active at the caret. */
    isActive: (name: string): boolean => {
      const def = Yahe.COMMANDS[name];
      return !!def?.active?.call(this);
    },
  };

  private commandEnabled(name: string): boolean {
    const def = Yahe.COMMANDS[name];
    if (!def || (def.plugin && !this.pluginEnabled(def.plugin))) {
      return false;
    }
    if (this.disabled && !def.readOnly) {
      return false;
    }
    if (this.codeViewActive && !def.codeView) {
      return false;
    }
    return !def.disabled?.call(this);
  }

  /** @internal Runs a command with history, events and UI refresh. */
  exec(name: string, value?: string): void {
    const def = Yahe.COMMANDS[name];
    if (!def?.exec || !this.commandEnabled(name)) {
      return;
    }
    if (this.events.trigger('commands.before', name, value) === false) {
      return;
    }
    if (def.focus !== false && !this.codeViewActive) {
      const range = this.range();
      this.el.focus({ preventScroll: true });
      setRange(range);
    }
    const undo = def.undo !== false;
    if (undo) {
      this.flushTyping();
    }
    def.exec.call(this, value);
    if (undo) {
      this.historyStack.save();
      this.contentChanged(false);
    }
    this.updateUi();
    this.events.trigger('commands.after', name, value);
  }

  // ---------------------------------------------------------------- history

  /** Undo/redo: `editor.undo.run()`, `editor.undo.redo()`, `editor.undo.saveStep()`. */
  readonly undo = {
    run: (): void => this.exec('undo'),
    redo: (): void => this.exec('redo'),
    canDo: (): boolean => this.historyStack.canUndo() || this.typingTimer !== null,
    canRedo: (): boolean => this.historyStack.canRedo(),
    /** Records the current content as an undo step. */
    saveStep: (): void => {
      this.flushTyping();
      this.historyStack.save();
    },
    /** Forgets the undo history. */
    reset: (): void => this.historyStack.reset(),
  };

  /** @internal Undo one step. */
  doUndo(): void {
    this.flushTyping();
    if (this.historyStack.undo()) {
      this.afterHistory();
    }
  }

  /** @internal Redo one step. */
  doRedo(): void {
    this.flushTyping();
    if (this.historyStack.redo()) {
      this.afterHistory();
    }
  }

  private afterHistory(): void {
    this.deselectImage();
    this.contentChanged(false);
    this.updateUi();
  }

  private flushTyping(): void {
    if (this.typingTimer) {
      clearTimeout(this.typingTimer);
      this.typingTimer = null;
      this.historyStack.save();
    }
  }

  private scheduleTypingStep(): void {
    if (this.typingTimer) {
      clearTimeout(this.typingTimer);
    }
    this.typingTimer = setTimeout(() => {
      this.typingTimer = null;
      this.historyStack.save();
      this.updateUi();
    }, 500);
  }

  // ---------------------------------------------------------------- change tracking

  /** @internal Call after changing the content: syncs the source, updates the UI and fires contentChanged. */
  contentChanged(saveStep = true): void {
    if (saveStep) {
      this.flushTyping();
      this.historyStack.save();
    }
    const html = this.getHtml();
    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.syncSource(true);
      this.events.trigger('contentChanged');
    }
    this.updateUi();
  }

  private syncSource(fireEvents: boolean): void {
    if (this.source instanceof HTMLTextAreaElement) {
      this.source.value = this.lastHtml;
      if (fireEvents) {
        this.source.dispatchEvent(new Event('input', { bubbles: true }));
        this.changeOnBlur = true;
      }
    }
  }

  /** Number of characters of the content (as the counter shows it). */
  readonly charCounter = {
    count: (): number => (this.el.textContent ?? '').replace(new RegExp(ZWSP, 'g'), '').length,
  };

  /** Number of words of the content. `wordCount()` is the name Froala uses. */
  readonly wordCounter = {
    count: (): number => countWords(plainText(this.el)),
    wordCount: (): number => this.wordCounter.count(),
  };

  /** Shows the character and word counters that are switched on, and the status bar if any is. */
  private updateStatusBar(): void {
    const chars = !!this.opts.charCounterCount && this.pluginEnabled('charCounter');
    const words = !!this.opts.wordCounterCount && this.pluginEnabled('wordCounter');
    this.counterEl.hidden = !chars;
    this.wordCounterEl.hidden = !words;
    this.statusBar.hidden = !chars && !words;
  }

  // ---------------------------------------------------------------- edit mode, focus

  /** Read-only mode: `editor.edit.off()`, `editor.edit.on()`. */
  readonly edit = {
    on: (): void => {
      this.disabled = false;
      this.el.setAttribute('contenteditable', 'true');
      this.el.removeAttribute('aria-readonly');
      this.box.classList.remove('yahe--disabled');
      this.updateUi();
      this.events.trigger('edit.on');
    },
    off: (): void => {
      this.disabled = true;
      this.popups.closeAll();
      this.deselectImage();
      this.el.setAttribute('contenteditable', 'false');
      this.el.setAttribute('aria-readonly', 'true');
      this.box.classList.add('yahe--disabled');
      this.updateUi();
      this.events.trigger('edit.off');
    },
    isDisabled: (): boolean => this.disabled,
  };

  /** Focuses the content (keeping the last selection). */
  focus(): void {
    if (this.codeViewActive) {
      this.codeArea.focus();
      return;
    }
    const range = this.range();
    this.el.focus({ preventScroll: true });
    setRange(range);
  }

  /** Showing, hiding, enabling and disabling the toolbar. */
  readonly toolbar = {
    show: (): void => {
      this.toolbarEl.hidden = false;
    },
    hide: (): void => {
      this.toolbarEl.hidden = true;
    },
    enable: (): void => {
      this.toolbarEl.classList.remove('yahe-toolbar--disabled');
      this.updateUi();
    },
    disable: (): void => {
      this.toolbarEl.classList.add('yahe-toolbar--disabled');
      for (const b of Array.from(this.toolbarEl.querySelectorAll('button'))) {
        b.disabled = true;
      }
    },
  };

  // ---------------------------------------------------------------- code view, fullscreen

  /** HTML source view. */
  readonly codeView = {
    toggle: (): void => this.setCodeView(!this.codeViewActive),
    isActive: (): boolean => this.codeViewActive,
    /** The HTML in the code view. */
    get: (): string => this.codeArea.value,
  };

  private setCodeView(on: boolean): void {
    if (on === this.codeViewActive) {
      return;
    }
    if (on) {
      this.flushTyping();
      this.popups.closeAll();
      this.deselectImage();
      this.codeArea.value = this.beautify(this.getHtml());
      const height = this.wrapper.offsetHeight;
      if (height) {
        this.codeArea.style.height = `${height}px`;
      }
      this.wrapper.hidden = true;
      this.codeArea.hidden = false;
      this.codeViewActive = true;
      this.box.classList.add('yahe--code-view');
      this.codeArea.focus();
    } else {
      this.cancelCodeSync();
      const html = this.events.chain('codeView.update', this.codeArea.value);
      this.codeViewActive = false;
      this.box.classList.remove('yahe--code-view');
      this.codeArea.hidden = true;
      this.wrapper.hidden = false;
      this.setContent(html);
      this.contentChanged();
      this.el.focus({ preventScroll: true });
    }
    this.updateUi();
  }

  /** Indents HTML for the code view: one block per line. */
  private beautify(html: string): string {
    if (!this.opts.codeBeautifier) {
      return html;
    }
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

  /** Fullscreen mode. */
  readonly fullscreen = {
    toggle: (): void => this.setFullscreen(!this.fullscreenActive),
    isActive: (): boolean => this.fullscreenActive,
  };

  private setFullscreen(on: boolean): void {
    if (on === this.fullscreenActive) {
      return;
    }
    this.fullscreenActive = on;
    this.box.classList.toggle('yahe--fullscreen', on);
    const body = this.el.ownerDocument.body;
    if (on) {
      this.savedBodyOverflow = body.style.overflow;
      body.style.overflow = 'hidden';
    } else {
      body.style.overflow = this.savedBodyOverflow;
    }
    this.popups.closeAll();
    this.updateUi();
  }

  // ---------------------------------------------------------------- options

  /** Reads an option, or changes it (options affecting the toolbar rebuild it). */
  option<K extends keyof YaheOptions>(name: K): YaheOptions[K];
  option<K extends keyof YaheOptions>(name: K, value: YaheOptions[K]): void;
  // biome-ignore lint/suspicious/noConfusingVoidType: the overload returns nothing when setting
  option<K extends keyof YaheOptions>(name: K, value?: YaheOptions[K]): YaheOptions[K] | void {
    // biome-ignore lint/complexity/noArguments: option(name) and option(name, undefined) must differ
    if (arguments.length < 2) {
      return this.opts[name];
    }
    this.opts[name] = value as YaheOptions[K];
    switch (name) {
      case 'toolbarButtons':
      case 'toolbarMore':
      case 'pluginsEnabled':
      case 'pluginsDisabled':
        this.buildToolbar();
        this.updateStatusBar();
        break;
      case 'placeholderText':
        this.placeholderEl.textContent = this.t(String(value));
        this.el.setAttribute('aria-placeholder', this.t(String(value)));
        break;
      case 'theme':
        this.box.dataset.theme = String(value);
        break;
      case 'height':
      case 'heightMin':
      case 'heightMax': {
        const prop = ({ height: 'height', heightMin: 'minHeight', heightMax: 'maxHeight' } as const)[name as 'height'];
        this.wrapper.style[prop] = value ? `${value}px` : '';
        break;
      }
      case 'enter':
        this.opts.enter = enterMode(value);
        break;
      case 'readOnly':
        if (value) {
          this.edit.off();
        } else {
          this.edit.on();
        }
        break;
      case 'spellcheck':
        this.el.setAttribute('spellcheck', value ? 'true' : 'false');
        break;
      case 'charCounterCount':
      case 'wordCounterCount':
        this.updateStatusBar();
        break;
    }
    this.updateUi();
  }

  // ---------------------------------------------------------------- UI

  private buildToolbar(): void {
    this.popups.closeAll();
    this.toolbarEl.innerHTML = '';
    let first = true;
    for (const group of toolbarGroups(this.opts.toolbarButtons)) {
      const groupEl = h('div', { class: 'yahe-group', role: 'group' });
      for (const name of group) {
        const def = Yahe.COMMANDS[name];
        if (!def || (def.plugin && !this.pluginEnabled(def.plugin))) {
          continue;
        }
        const btn = this.createButton(name, def);
        btn.tabIndex = first ? 0 : -1;
        first = false;
        groupEl.appendChild(btn);
      }
      if (groupEl.children.length) {
        if (this.toolbarEl.children.length) {
          this.toolbarEl.appendChild(
            h('span', { class: 'yahe-separator', role: 'separator', 'aria-orientation': 'vertical' }),
          );
        }
        this.toolbarEl.appendChild(groupEl);
      }
    }
    this.toolbarEl.hidden = !this.toolbarEl.children.length;
    this.moreRow = null;
    this.moreGroup = null;
    this.toolbarWidth = -1;
    if (this.opts.toolbarMore && !this.toolbarEl.hidden) {
      const id = `yahe-more-${Math.random().toString(36).slice(2, 8)}`;
      const more = h('button', {
        type: 'button',
        class: 'yahe-btn yahe-btn--more',
        title: this.t('More'),
        'aria-label': this.t('More'),
        'aria-expanded': 'false',
        'aria-controls': id,
        tabindex: '-1',
      });
      more.innerHTML = iconSvg(Yahe.ICONS.more);
      more.addEventListener('click', () => this.toggleMore());
      this.moreGroup = h('div', { class: 'yahe-group yahe-group--more', hidden: true }, more);
      this.moreRow = h('div', {
        class: 'yahe-toolbar-more',
        id,
        role: 'group',
        'aria-label': this.t('More'),
        hidden: true,
      });
      this.toolbarEl.append(this.moreGroup, this.moreRow);
      if (typeof ResizeObserver === 'function' && !this.toolbarObserver) {
        // Refit when the width changes (window resize, fullscreen, a layout change around the editor).
        // Refitting changes the toolbar's height: do it in the next frame, not inside the observer's callback
        // (which would make the browser report a "ResizeObserver loop" error).
        this.toolbarObserver = new ResizeObserver(() => {
          requestAnimationFrame(() => {
            if (!this.destroyed && this.toolbarEl.clientWidth !== this.toolbarWidth) this.fitToolbar();
          });
        });
        this.toolbarObserver.observe(this.toolbarEl);
      }
      this.fitToolbar();
    }
  }

  /**
   * `toolbarMore`: moves the groups that do not fit on the first line into the "More" row, from the end, and
   * shows the "More" button while there are any.
   */
  private fitToolbar(): void {
    const row = this.moreRow;
    const moreGroup = this.moreGroup;
    if (!row || !moreGroup) {
      return;
    }
    this.toolbarWidth = this.toolbarEl.clientWidth;
    for (const node of Array.from(row.childNodes)) {
      this.toolbarEl.insertBefore(node, moreGroup);
    }
    moreGroup.hidden = true;
    const main = Array.from(this.toolbarEl.children).filter(
      (c) => c.classList.contains('yahe-group') && c !== moreGroup,
    ) as HTMLElement[];
    const wraps = (els: HTMLElement[]): boolean => els.some((el) => el.offsetTop > els[0].offsetTop);
    if (main.length < 2 || !wraps(main)) {
      this.toggleMore(false);
      return;
    }
    moreGroup.hidden = false;
    while (main.length > 1 && wraps([...main, moreGroup])) {
      const last = main.pop()!;
      const separator = last.previousElementSibling;
      row.prepend(last);
      if (separator?.classList.contains('yahe-separator')) {
        row.prepend(separator);
      }
    }
    this.toggleMore(!row.hidden);
  }

  /** Opens or closes the "More" row (`toolbarMore`). */
  private toggleMore(open = !!this.moreRow?.hidden): void {
    if (!this.moreRow || !this.moreGroup) {
      return;
    }
    this.moreRow.hidden = !open;
    const button = this.moreGroup.firstElementChild as HTMLElement;
    button.setAttribute('aria-expanded', String(open));
    button.classList.toggle('yahe-btn--active', open);
    // The toolbar's tab stop must not be left on a button that is now hidden.
    const buttons = Array.from(this.toolbarEl.querySelectorAll<HTMLButtonElement>('.yahe-btn'));
    const stop = buttons.find((b) => b.tabIndex === 0);
    if (stop?.closest('[hidden]')) {
      stop.tabIndex = -1;
      (buttons.find((b) => !b.disabled && !b.closest('[hidden]')) ?? button).tabIndex = 0;
    }
  }

  /** @internal Creates a toolbar (or popup bar) button for a command. */
  createButton(name: string, def: CommandDefinition): HTMLButtonElement {
    const title = this.t(def.title) + (def.shortcut ? ` (${def.shortcut})` : '');
    const btn = h('button', {
      type: 'button',
      class: `yahe-btn yahe-btn--${name}${def.type === 'dropdown' ? ' yahe-btn--dropdown' : ''}`,
      'data-cmd': name,
      title,
      'aria-label': this.t(def.title),
      'aria-haspopup': def.type === 'dropdown' ? 'true' : null,
      'aria-expanded': def.type === 'dropdown' ? 'false' : null,
    });
    const icon = Yahe.ICONS[def.icon ?? name] ?? (def.icon && /<\w/.test(def.icon) ? def.icon : undefined);
    if (icon && !def.label) {
      btn.innerHTML = iconSvg(icon);
    } else {
      btn.appendChild(h('span', { class: 'yahe-btn-label' }, this.t(def.label ?? def.title)));
    }
    if (def.type === 'dropdown') {
      btn.insertAdjacentHTML('beforeend', iconSvg(Yahe.ICONS.caret, 'yahe-caret'));
    }
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      if (def.type === 'dropdown') {
        this.toggleDropdown(name, btn);
      } else {
        this.popups.close('menu');
        this.exec(name);
      }
    });
    return btn;
  }

  /** @internal Opens (or closes) the dropdown of a command below its button. */
  toggleDropdown(name: string, btn: HTMLElement): void {
    if (this.popups.isOpen('menu', name) && this.popups.anchor('menu') === btn) {
      this.popups.close('menu');
      return;
    }
    if (!this.commandEnabled(name)) {
      return;
    }
    const def = Yahe.COMMANDS[name];
    // Remember the selection: the popup may take the focus.
    const range = this.range();
    this.lastRange = range.cloneRange();
    const close = (): void => {
      this.popups.close('menu');
    };
    let content: HTMLElement;
    if (def.popup) {
      content = def.popup.call(this, close);
    } else {
      const entries = typeof def.options === 'function' ? def.options.call(this) : (def.options ?? {});
      const current = def.value?.call(this);
      content = buildMenu(
        Object.entries(entries).map(([value, label]) => ({
          value,
          label: this.t(label),
          checked: current === value,
          html: Yahe.ICONS[`${name}-${value}`]
            ? `${iconSvg(Yahe.ICONS[`${name}-${value}`])}<span>${escapeHtml(this.t(label))}</span>`
            : undefined,
        })),
        (value) => {
          close();
          this.exec(name, value);
        },
        this.t(def.title),
      );
    }
    const wrapperEl = h('div', {}, content);
    wrapperEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
        btn.focus();
      }
    });
    this.popups.show('menu', wrapperEl, btn, name, () => {
      // Lets the popup's content clean up (e.g. find's highlights).
      content.dispatchEvent(new Event('yahe:close'));
    });
    // Focus the most useful element: a field, the current choice, else the first item.
    const focusTarget = [
      '[autofocus]',
      'input:not([type=file]), select',
      '[aria-checked="true"]',
      '[tabindex="0"]',
      'button',
    ]
      .map((s) => wrapperEl.querySelector<HTMLElement>(s))
      .find(Boolean);
    focusTarget?.focus({ preventScroll: true });
  }

  /** @internal Refreshes button states, placeholder, counter and context bars. */
  updateUi(): void {
    if (this.destroyed) {
      return;
    }
    const empty =
      !hasContent(this.el) &&
      !this.el.querySelector('img,hr,table,ul,ol') &&
      !this.codeViewActive &&
      this.el.querySelectorAll(':scope > *').length <= 1 &&
      !this.el.querySelector('h1,h2,h3,h4,h5,h6,pre,blockquote');
    this.box.classList.toggle('yahe--empty', empty);
    const count = this.charCounter.count();
    const max = this.opts.charCounterMax;
    this.counterEl.textContent = max > 0 ? `${count} / ${max}` : String(count);
    this.counterEl.classList.toggle('yahe-counter--over', max > 0 && count > max);
    if (!this.wordCounterEl.hidden) {
      this.wordCounterEl.textContent = `${this.t('Words')}: ${this.wordCounter.count()}`;
    }
    const toolbarDisabled = this.toolbarEl.classList.contains('yahe-toolbar--disabled');
    // Before the user has put the caret into the content, no format is "active".
    const hasSelection = !!this.lastRange || !!getRange(this.el);
    for (const btn of Array.from(
      this.box.querySelectorAll<HTMLButtonElement>('.yahe-toolbar .yahe-btn, .yahe-popup--context .yahe-btn'),
    )) {
      const name = btn.dataset.cmd!;
      const def = Yahe.COMMANDS[name];
      if (!def) {
        continue;
      }
      btn.disabled = toolbarDisabled || !this.commandEnabled(name);
      let active = false;
      try {
        active = !this.codeViewActive && hasSelection && !!def.active?.call(this);
      } catch {
        active = false;
      }
      if (def.type !== 'dropdown') {
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      btn.classList.toggle('yahe-btn--active', active);
      if (name === 'html') btn.setAttribute('aria-pressed', String(this.codeViewActive));
      if (name === 'fullscreen') {
        btn.setAttribute('aria-pressed', String(this.fullscreenActive));
        btn.innerHTML = iconSvg(Yahe.ICONS[this.fullscreenActive ? 'fullscreenExit' : 'fullscreen']);
      }
    }
    // The toolbar's single tab stop must be on a button that can take the focus.
    const buttons = Array.from(this.toolbarEl.querySelectorAll<HTMLButtonElement>('.yahe-btn'));
    const stop = buttons.find((b) => b.tabIndex === 0);
    const more = this.moreGroup?.querySelector('button');
    if (more) more.disabled = toolbarDisabled;
    if (stop?.disabled) {
      const enabled = buttons.find((b) => !b.disabled && !b.closest('[hidden]'));
      if (enabled) {
        stop.tabIndex = -1;
        enabled.tabIndex = 0;
      }
    }
    this.events.trigger('ui.refresh');
  }

  private queueRefresh(): void {
    if (this.refreshQueued) {
      return;
    }
    this.refreshQueued = true;
    const run = (): void => {
      this.refreshQueued = false;
      this.updateUi();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else {
      setTimeout(run, 0);
    }
  }

  // ---------------------------------------------------------------- images (selection)

  /** @internal Marks an image as selected (shows its popup). */
  selectImage(img: HTMLImageElement): void {
    if (this.selectedImage === img) {
      return;
    }
    this.deselectImage();
    this.selectedImage = img;
    img.classList.add('yahe-img-selected');
    const r = this.el.ownerDocument.createRange();
    r.selectNode(img);
    setRange(r);
    this.lastRange = r.cloneRange();
    this.events.trigger('image.selected', img);
  }

  /** @internal */
  deselectImage(): void {
    const img = this.selectedImage;
    if (!img) {
      return;
    }
    this.selectedImage = null;
    img.classList.remove('yahe-img-selected');
    if (!img.getAttribute('class')) {
      img.removeAttribute('class');
    }
    this.events.trigger('image.deselected', img);
  }

  // ---------------------------------------------------------------- DOM events

  private listen<K extends keyof HTMLElementEventMap>(
    target: EventTarget,
    type: K | string,
    // biome-ignore lint/suspicious/noExplicitAny: handlers take the event type of whatever they listen to
    fn: (e: any) => void,
    opts?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, fn, opts);
    this.cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  private bindEvents(): void {
    const doc = this.el.ownerDocument;
    this.listen(doc, 'selectionchange', () => {
      const range = getRange(this.el);
      if (range) {
        this.lastRange = range.cloneRange();
        this.queueRefresh();
      }
    });
    this.listen(this.el, 'focus', () => {
      this.box.classList.add('yahe--focused');
      this.events.trigger('focus');
    });
    this.listen(this.el, 'blur', () => {
      this.box.classList.remove('yahe--focused');
      this.composing = false;
      this.flushTyping();
      if (this.changeOnBlur && this.source instanceof HTMLTextAreaElement) {
        this.changeOnBlur = false;
        this.source.dispatchEvent(new Event('change', { bubbles: true }));
      }
      this.events.trigger('blur');
    });
    this.listen(this.el, 'keydown', (e: KeyboardEvent) => this.onKeyDown(e));
    this.listen(this.el, 'keyup', (e: KeyboardEvent) => {
      this.events.trigger('keyup', e);
      this.queueRefresh();
    });
    this.listen(this.el, 'beforeinput', (e: InputEvent) => this.onBeforeInput(e));
    // Changing the DOM during an IME composition (Chinese, Japanese, Korean, phone keyboards) breaks it, so
    // normalizing waits for compositionend. The composed text becomes an undo step of its own.
    this.listen(this.el, 'compositionstart', () => {
      this.composing = true;
      this.flushTyping();
    });
    this.listen(this.el, 'compositionend', () => {
      this.composing = false;
      this.normalize();
      this.scheduleTypingStep();
      this.contentChanged(false);
    });
    this.listen(this.el, 'input', (e: InputEvent) => {
      if (this.composing || e.isComposing) {
        this.events.trigger('input', e);
        return;
      }
      this.deselectImage();
      this.normalize();
      this.scheduleTypingStep();
      this.events.trigger('input', e);
      this.contentChanged(false);
    });
    this.listen(this.el, 'paste', (e: ClipboardEvent) => this.onPaste(e));
    this.listen(this.el, 'drop', (e: DragEvent) => this.onDrop(e));
    this.listen(this.el, 'dragstart', () => {
      this.draggingInside = true;
    });
    this.listen(this.el, 'dragend', () => {
      this.draggingInside = false;
    });
    this.listen(this.el, 'click', (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'IMG' && !this.disabled) {
        this.selectImage(target as HTMLImageElement);
      } else {
        this.deselectImage();
      }
      // Links are not followed in the editor; Ctrl/Cmd+click opens them.
      const link = closest(target, this.el, (el) => el.tagName === 'A');
      if (link && !this.disabled) {
        e.preventDefault();
        if ((e.ctrlKey || e.metaKey) && link.getAttribute('href')) {
          window.open(link.getAttribute('href')!, '_blank', 'noopener');
        }
      }
      this.events.trigger('click', e);
      this.queueRefresh();
    });
    this.listen(this.el, 'mousedown', (e: MouseEvent) => {
      if ((e.target as HTMLElement).tagName !== 'IMG') {
        this.deselectImage();
      }
    });
    this.listen(this.toolbarEl, 'keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.popups.close('menu');
        this.focus();
      }
    });
    // Roving focus in the toolbar: the focused button becomes the one Tab returns to.
    this.listen(this.toolbarEl, 'focusin', (e: FocusEvent) => {
      const btn = (e.target as HTMLElement).closest('.yahe-btn');
      if (btn) {
        for (const b of Array.from(this.toolbarEl.querySelectorAll<HTMLElement>('.yahe-btn'))) {
          b.tabIndex = b === btn ? 0 : -1;
        }
      }
    });
    arrowNavigation(this.toolbarEl, '.yahe-btn', true);
    // Sanitizing the whole document is too slow for every keystroke: sync the textarea after a pause, and
    // when the code view loses focus (change).
    this.listen(this.codeArea, 'input', () => {
      if (this.source instanceof HTMLTextAreaElement) {
        this.cancelCodeSync();
        this.codeSyncTimer = setTimeout(() => this.syncCodeToSource(), 300);
      }
    });
    this.listen(this.codeArea, 'change', () => this.syncCodeToSource());
    this.listen(doc, 'keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.fullscreenActive && !this.popups.isOpen('menu')) {
        this.setFullscreen(false);
      }
    });
    if (this.source instanceof HTMLTextAreaElement && this.source.form) {
      this.listen(
        this.source.form,
        'submit',
        () => {
          if (this.codeViewActive) {
            this.setCodeView(false);
          }
          this.lastHtml = this.getHtml();
          this.syncSource(false);
        },
        { capture: true },
      );
      this.listen(this.source.form, 'reset', () => {
        setTimeout(() => this.html.set((this.source as HTMLTextAreaElement).value), 0);
      });
    }
  }

  private cancelCodeSync(): void {
    if (this.codeSyncTimer) {
      clearTimeout(this.codeSyncTimer);
      this.codeSyncTimer = null;
    }
  }

  /** Copies the (sanitized) code view into the source textarea. */
  private syncCodeToSource(): void {
    this.cancelCodeSync();
    if (this.codeViewActive && this.source instanceof HTMLTextAreaElement) {
      this.source.value = sanitize(this.codeArea.value, this.sanitizeOptions());
    }
  }

  /** shortcutsEnabled: true/false for all, or (like Froala) the list of commands whose shortcuts work. */
  private shortcutAllowed(cmd: string): boolean {
    const allowed = this.opts.shortcutsEnabled;
    return Array.isArray(allowed) ? allowed.includes(cmd) : !!allowed;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.events.trigger('keydown', e) === false || e.defaultPrevented) {
      return;
    }
    // Safari fires compositionend before the keydown (keyCode 229) of the Enter that commits a composition.
    if (this.disabled || e.isComposing || e.keyCode === 229) {
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && !e.altKey) {
      const map: Record<string, string> = {
        b: 'bold',
        i: 'italic',
        u: 'underline',
        k: 'insertLink',
        f: 'findReplace',
        z: e.shiftKey ? 'redo' : 'undo',
        y: 'redo',
        '\\': 'clearFormatting',
        ',': 'subscript',
        '.': 'superscript',
      };
      let cmd: string | undefined;
      if (e.shiftKey && key === 's') {
        cmd = 'strikeThrough';
      } else if (e.shiftKey && (key === '7' || key === '&')) {
        cmd = 'formatOL';
      } else if (e.shiftKey && (key === '8' || key === '*')) {
        cmd = 'formatUL';
      } else if (!(e.shiftKey && (key === ',' || key === '.'))) {
        cmd = map[key];
      }
      if (cmd && this.shortcutAllowed(cmd)) {
        e.preventDefault();
        if (cmd === 'insertLink' || cmd === 'findReplace') {
          const btn = this.toolbarEl.querySelector<HTMLElement>(`[data-cmd="${cmd}"]`);
          if (btn && this.commandEnabled(cmd)) {
            this.toggleDropdown(cmd, btn);
          }
        } else {
          this.exec(cmd);
        }
        return;
      }
    }
    if (e.altKey && e.key === 'F10') {
      e.preventDefault();
      (
        this.toolbarEl.querySelector<HTMLElement>('.yahe-btn[tabindex="0"]:not(:disabled)') ??
        this.toolbarEl.querySelector<HTMLElement>('.yahe-btn:not(:disabled)')
      )?.focus();
      return;
    }
    if (e.key === 'Escape') {
      if (this.popups.isOpen('menu') || this.popups.isOpen('context')) {
        e.preventDefault();
        this.popups.closeAll();
      }
      return;
    }
    if (this.selectedImage && (e.key === 'Backspace' || e.key === 'Delete')) {
      e.preventDefault();
      this.exec('imageRemove');
      return;
    }
    if (e.key === 'Enter' && !mod && !e.altKey) {
      // Cancelling the keydown also cancels the beforeinput that would follow.
      e.preventDefault();
      this.insertBreak(e.shiftKey);
      return;
    }
    if (e.key === 'Tab' && this.opts.tabIndent && !mod && !e.altKey) {
      const range = this.range();
      const cell = closest(
        range.startContainer,
        this.el,
        (el) => el.tagName === 'TD' || el.tagName === 'TH',
      ) as HTMLTableCellElement | null;
      const li = closest(range.startContainer, this.el, (el) => el.tagName === 'LI');
      if (li && (!cell || cell.contains(li))) {
        e.preventDefault();
        this.exec(e.shiftKey ? 'outdent' : 'indent');
      } else if (cell) {
        e.preventDefault();
        this.flushTyping();
        moveToCell(cell.closest('table')!, cell, e.shiftKey);
        this.contentChanged();
      }
    }
  }

  /** Enter: a new block, or a <br> (Shift+Enter, or the `br` enter mode). */
  private insertBreak(lineBreak: boolean): void {
    this.flushTyping();
    this.historyStack.save();
    const range = this.range(true);
    if (lineBreak || this.opts.enter === 'br') {
      insertLineBreak(this.el, range);
    } else {
      splitBlock(this.el, range, this.opts.enter);
    }
    this.scrollCaretIntoView();
    this.contentChanged();
  }

  private onBeforeInput(e: InputEvent): void {
    if (this.disabled) {
      e.preventDefault();
      return;
    }
    if (e.defaultPrevented) {
      return; // handled by a plugin (e.g. autoformat)
    }
    if (this.composing || e.isComposing) {
      // Composition input cannot be cancelled; the content is normalized at compositionend.
      return;
    }
    // Phone keyboards and IMEs often send no usable keydown (key "Unidentified", keyCode 229): Enter and
    // Backspace then only show up here.
    // Not deleteByDrag/deleteByCut: dragging or cutting must not remove the selected image.
    if (this.selectedImage && /^delete(Content|Word|SoftLine|HardLine|EntireSoftLine)/.test(e.inputType)) {
      e.preventDefault();
      this.exec('imageRemove');
      return;
    }
    const deleting = /^delete(Content|Word|SoftLine|HardLine)(Backward|Forward)$/.exec(e.inputType);
    if (deleting && this.el.querySelector('figcaption')) {
      let changed = false;
      const beforeChange = (): void => {
        this.flushTyping();
        this.historyStack.save();
        changed = true;
      };
      if (figureDelete(this.el, this.range(), deleting[2] === 'Backward', beforeChange)) {
        e.preventDefault();
        if (changed) {
          this.contentChanged();
        }
        return;
      }
    }
    switch (e.inputType) {
      case 'insertParagraph':
      case 'insertLineBreak':
        e.preventDefault();
        this.insertBreak(e.inputType === 'insertLineBreak');
        return;
      case 'historyUndo':
        e.preventDefault();
        this.exec('undo');
        return;
      case 'historyRedo':
        e.preventDefault();
        this.exec('redo');
        return;
      case 'formatBold':
      case 'formatItalic':
      case 'formatUnderline': {
        e.preventDefault();
        this.exec(e.inputType.slice(6).toLowerCase());
        return;
      }
    }
    const max = this.opts.charCounterMax;
    if (
      max > 0 &&
      e.inputType.startsWith('insert') &&
      e.inputType !== 'insertParagraph' &&
      e.inputType !== 'insertLineBreak'
    ) {
      const adding = (e.data ?? '').length || 1;
      const removing = this.range().toString().length;
      if (this.charCounter.count() - removing + adding > max) {
        e.preventDefault();
        this.events.trigger('charCounter.exceeded');
      }
    }
    // Typing over a selected image replaces it.
    if (this.selectedImage && e.inputType.startsWith('insert')) {
      this.deselectImage();
    }
  }

  private scrollCaretIntoView(): void {
    const range = getRange(this.el);
    const node = range?.startContainer;
    const el = isText(node) ? node.parentElement : (node as HTMLElement | undefined);
    if (el && typeof el.scrollIntoView === 'function' && el !== this.el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }

  private onPaste(e: ClipboardEvent): void {
    if (this.disabled) {
      e.preventDefault();
      return;
    }
    const data = e.clipboardData;
    if (!data) {
      return;
    }
    if (this.events.trigger('paste.before', e) === false) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    const files = Array.from(data.files ?? []).filter((f) => f.type.startsWith('image/'));
    const html = data.getData('text/html');
    const text = data.getData('text/plain');
    if (files.length && !html) {
      if (this.opts.imagePaste && this.pluginEnabled('image')) {
        this.events.trigger('image.paste', files);
        this.uploadImages(files);
      }
      return;
    }
    this.flushTyping();
    this.historyStack.save();
    if (html && !this.opts.pastePlain) {
      let clean = sanitize(cleanOfficeHtml(html), this.sanitizeOptions(true));
      if (!this.opts.imagePaste || !this.pluginEnabled('image')) {
        const body = parseHtml(clean);
        for (const img of Array.from(body.querySelectorAll('img'))) {
          img.remove();
        }
        clean = body.innerHTML;
      }
      clean = this.events.chain('paste.afterCleanup', clean);
      if (!this.fitsCounter(parseHtml(clean).textContent ?? '')) {
        return;
      }
      this.insertHtml(clean);
    } else {
      const plain = this.events.chain('paste.afterCleanup', text);
      if (!this.fitsCounter(plain)) {
        return;
      }
      this.insertText(plain);
    }
    this.contentChanged();
    this.events.trigger('paste.after');
  }

  private fitsCounter(text: string): boolean {
    const max = this.opts.charCounterMax;
    if (max > 0 && this.charCounter.count() - this.range().toString().length + text.length > max) {
      this.events.trigger('charCounter.exceeded');
      return false;
    }
    return true;
  }

  private onDrop(e: DragEvent): void {
    const data = e.dataTransfer;
    if (!data || this.disabled) {
      return;
    }
    const files = Array.from(data.files ?? []).filter((f) => f.type.startsWith('image/'));
    const html = data.getData('text/html');
    const external = !this.draggingInside;
    if (!files.length && !(html && external)) {
      // Moving content inside the editor: let the browser do it, then clean up.
      setTimeout(() => this.contentChanged(), 0);
      return;
    }
    e.preventDefault();
    this.placeCaretAt(e.clientX, e.clientY);
    if (files.length) {
      if (this.pluginEnabled('image') && this.opts.imageUpload) {
        this.uploadImages(files);
      }
      return;
    }
    this.flushTyping();
    this.historyStack.save();
    this.insertHtml(sanitize(cleanOfficeHtml(html), this.sanitizeOptions(true)));
    this.contentChanged();
  }

  private placeCaretAt(x: number, y: number): void {
    const doc = this.el.ownerDocument as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    const pos = doc.caretPositionFromPoint?.(x, y);
    if (pos && this.el.contains(pos.offsetNode)) {
      setCaret(pos.offsetNode, pos.offset);
      return;
    }
    const range = doc.caretRangeFromPoint?.(x, y);
    if (range && this.el.contains(range.startContainer)) {
      setRange(range);
    }
  }

  // ---------------------------------------------------------------- images (upload)

  /** @internal Validates, uploads (or embeds) and inserts image files. */
  uploadImages(files: File[]): void {
    const allowed = this.opts.imageAllowedTypes.map((t) => t.toLowerCase());
    for (const file of files) {
      const ext = (file.name.split('.').pop() ?? '').toLowerCase();
      const sub = (file.type.split('/')[1] ?? '').toLowerCase();
      if (!file.type.startsWith('image/') || !(allowed.includes(ext) || allowed.includes(sub))) {
        this.imageError(1, 'File type is not allowed.', file);
        continue;
      }
      if (file.size > this.opts.imageMaxSize) {
        this.imageError(2, 'The file is too large.', file);
        continue;
      }
      if (this.events.trigger('image.beforeUpload', [file]) === false) {
        continue;
      }
      const range = this.range().cloneRange();
      if (this.opts.imageUploadURL) {
        void this.sendImage(file, range);
      } else {
        const reader = new FileReader();
        reader.onload = () => this.insertImage(String(reader.result), { alt: '' }, range);
        reader.onerror = () => this.imageError(3, 'The file could not be read.', file);
        reader.readAsDataURL(file);
      }
    }
  }

  private async sendImage(file: File, range: Range): Promise<void> {
    const body = new FormData();
    body.append(this.opts.imageUploadParam, file, file.name);
    for (const [k, v] of Object.entries(this.opts.imageUploadParams)) {
      body.append(k, v);
    }
    this.box.classList.add('yahe--uploading');
    try {
      const res = await fetch(this.opts.imageUploadURL!, {
        method: this.opts.imageUploadMethod,
        headers: this.opts.imageUploadHeaders,
        body,
        credentials: 'same-origin',
      });
      const text = await res.text();
      if (!res.ok) {
        this.imageError(4, 'Upload failed.', file, text, res.status);
        return;
      }
      let json: { link?: string } | null = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      if (this.events.trigger('image.uploaded', text, json) === false) {
        return;
      }
      if (!json?.link || !isSafeUrl(json.link, this.opts.htmlAllowedSchemes)) {
        this.imageError(5, 'The server response has no valid "link".', file, text);
        return;
      }
      this.insertImage(json.link, { alt: '' }, range);
    } catch (err) {
      this.imageError(4, 'Upload failed.', file, String(err));
    } finally {
      this.box.classList.remove('yahe--uploading');
    }
  }

  private imageError(code: number, message: string, file?: File, response?: string, status?: number): void {
    this.events.trigger(
      'image.error',
      { code, message: this.t(message) + (status ? ` (HTTP ${status})` : ''), status },
      file,
      response,
    );
  }

  /** Inserts an image at the caret (or at `range`), or replaces the selected image's source. */
  insertImage(src: string, attrs: { alt?: string; width?: string } = {}, range?: Range): HTMLImageElement | null {
    if (!isSafeUrl(src, this.opts.htmlAllowedSchemes, true)) {
      this.imageError(6, 'The image URL is not allowed.');
      return null;
    }
    this.flushTyping();
    this.historyStack.save();
    let img: HTMLImageElement;
    if (this.selectedImage?.isConnected && !range) {
      img = this.selectedImage;
      img.src = src;
      if (attrs.alt !== undefined) img.alt = attrs.alt;
      this.events.trigger('image.replaced', img);
    } else {
      img = this.el.ownerDocument.createElement('img');
      img.src = src;
      img.alt = attrs.alt ?? '';
      const width = attrs.width ?? this.opts.imageDefaultWidth;
      if (width) {
        // Froala gives the width as a number of px.
        img.style.width = typeof width === 'number' ? `${width}px` : width;
      }
      if (range && this.el.contains(range.startContainer)) {
        setRange(range);
      } else {
        this.range(true);
      }
      const r = this.range(true);
      r.deleteContents();
      if (r.startContainer === this.el && this.opts.enter !== 'br') {
        const p = this.el.ownerDocument.createElement(this.opts.enter);
        p.appendChild(img);
        r.insertNode(p);
      } else {
        r.insertNode(img);
      }
      const block = img.parentElement;
      const br = img.nextSibling;
      if (block && isElement(br) && br.tagName === 'BR' && !br.nextSibling) {
        br.remove();
      }
      const after = this.el.ownerDocument.createRange();
      after.setStartAfter(img);
      after.collapse(true);
      setRange(after);
      this.events.trigger('image.inserted', img);
    }
    this.contentChanged();
    return img;
  }

  // ---------------------------------------------------------------- destroy

  /** Removes the editor and restores the original element (with the current content). */
  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.events.trigger('destroy');
    if (this.codeViewActive) {
      this.setCodeView(false);
    }
    this.setFullscreen(false);
    if (this.typingTimer) {
      clearTimeout(this.typingTimer);
    }
    this.cancelCodeSync();
    this.toolbarObserver?.disconnect();
    const html = this.getHtml();
    for (const p of this.pluginInstances) {
      p.destroy?.();
    }
    this.popups.destroy();
    for (const fn of this.cleanups) {
      fn();
    }
    this.destroyed = true;
    this.box.remove();
    if (this.source instanceof HTMLTextAreaElement) {
      this.source.value = html;
      this.source.style.display = this.sourceDisplay;
    } else {
      this.source.innerHTML = html;
    }
    instances.delete(this.source);
    this.handlers.clear();
  }

  /** True once destroy() was called. */
  get isDestroyed(): boolean {
    return this.destroyed;
  }
}
