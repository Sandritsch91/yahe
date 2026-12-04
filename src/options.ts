import type { Yahe } from './yahe';

/** A translation table: English UI string → translated string. Missing keys fall back to English. */
export interface Language {
  /** Language code, e.g. `de` */
  code: string;
  /** `rtl` for right-to-left languages */
  direction?: 'ltr' | 'rtl';
  translation: Record<string, string>;
}

/** An event handler; `this` is the editor. Returning `false` from a `*.before` event cancels the action. */
// biome-ignore lint/suspicious/noExplicitAny: each event passes different arguments
export type EventHandler = (this: Yahe, ...args: any[]) => unknown;

/** An entry of {@link YaheOptions.linkList}: a predefined link offered in the link popup. */
export interface LinkListItem {
  text: string;
  href: string;
  target?: string;
}

/** Toolbar layout: a flat list of command names (with `'|'` separators), or groups of commands. */
export type ToolbarButtons = Array<string | string[]>;

/** How Enter behaves: start a new `<p>`, a new `<div>`, or insert a `<br>`. */
export type EnterMode = 'p' | 'div' | 'br';

export interface YaheOptions {
  /** Commands shown in the toolbar, in order. `'|'` draws a separator; nested arrays are button groups. */
  toolbarButtons: ToolbarButtons;
  /** Keep the toolbar visible at the top of the viewport while scrolling a long editor. */
  toolbarSticky: boolean;
  /** Offset (in px) from the top of the viewport for the sticky toolbar, e.g. the height of a fixed navbar. */
  toolbarStickyOffset: number;
  /** Show the toolbar at the bottom of the editor instead of at the top. */
  toolbarBottom: boolean;
  /**
   * Inline mode: the toolbar floats over the selected text instead of sitting above the content, and is hidden
   * while nothing is selected. Set when the editor is created.
   */
  toolbarInline: boolean;
  /**
   * Instead of wrapping onto more lines, groups that do not fit move into a row that the "More" button at the
   * end of the toolbar opens.
   */
  toolbarMore: boolean;
  /** Inline mode: show the toolbar at the caret too, not only for a selection. */
  toolbarVisibleWithoutSelection: boolean;
  /** Text shown while the editor is empty. */
  placeholderText: string;
  /** Fixed height of the editing area in px (`null`: grow with the content). */
  height: number | null;
  /** Minimum height of the editing area in px. */
  heightMin: number | null;
  /** Maximum height of the editing area in px; the content scrolls beyond it. */
  heightMax: number | null;
  /** Width of the whole editor (any CSS length). */
  width: string | null;
  /** What Enter inserts. Shift+Enter always inserts a `<br>`. */
  enter: EnterMode;
  /** Language: a code registered in `Yahe.languages` (e.g. `'de'`) or a language object. */
  language: string | Language | null;
  /** Text direction of the content. `auto` takes it from the language. */
  direction: 'auto' | 'ltr' | 'rtl';
  /** Colour mode: `light` (default), `dark` or `auto` (follow the operating system). */
  theme: 'light' | 'dark' | 'auto';
  /** Plugins to enable (`null`: all). Buttons of disabled plugins are left out of the toolbar. */
  pluginsEnabled: string[] | null;
  /** Plugins to disable, applied after `pluginsEnabled`. */
  pluginsDisabled: string[];
  /** Start in read-only mode (`edit.off()`). */
  readOnly: boolean;
  /** Focus the editor when it is created. */
  autofocus: boolean;
  /** Value of the `spellcheck` attribute of the editing area. */
  spellcheck: boolean;
  /** Tab index of the editing area. */
  tabIndex: number | null;
  /** Keyboard shortcuts (Ctrl/Cmd+B, I, U, K, Z, Y, ...): all on or off, or the commands whose shortcuts work. */
  shortcutsEnabled: boolean | string[];
  /** Tab / Shift+Tab indent and outdent list items and move between table cells. */
  tabIndent: boolean;
  /** Maximum number of undo steps. */
  undoLimit: number;
  /** Extra CSS classes for the editor container. */
  editorClass: string;
  /** Event handlers, keyed by event name: `{ contentChanged() {...}, 'table.inserted'(table) {...} }`. */
  events: Record<string, EventHandler>;

  // --- HTML filtering ---
  /** Tags kept in the content. Others are unwrapped (their text is kept). */
  htmlAllowedTags: string[];
  /** Attributes kept on any allowed tag. A trailing `*` matches a prefix, e.g. `data-*`. */
  htmlAllowedAttrs: string[];
  /** CSS properties kept in `style` attributes. */
  htmlAllowedStyleProps: string[];
  /** Tags removed together with their content. */
  htmlRemoveTags: string[];
  /** URL schemes allowed in `href` and `src`, besides relative URLs. */
  htmlAllowedSchemes: string[];

  // --- Paste ---
  /** Paste everything as plain text. */
  pastePlain: boolean;
  /** Tags removed (with their content) from pasted HTML, on top of `htmlRemoveTags`. */
  pasteDeniedTags: string[];
  /** Attributes removed from pasted HTML. */
  pasteDeniedAttrs: string[];
  /** CSS properties kept in pasted HTML (`null`: the same as `htmlAllowedStyleProps`). */
  pasteAllowedStyleProps: string[] | null;

  // --- Character counter ---
  /** Show the character counter in the status bar. */
  charCounterCount: boolean;
  /** Maximum number of characters (-1: no limit). */
  charCounterMax: number;
  /** Show the number of words in the status bar (plugin `wordCounter`). */
  wordCounterCount: boolean;

  // --- Paragraph format, fonts, colours ---
  /** Entries of the paragraph format dropdown: tag (or `N` for normal) → label. */
  paragraphFormat: Record<string, string>;
  /** Font sizes offered by the `fontSize` dropdown. */
  fontSize: string[];
  /** Font families offered by the `fontFamily` dropdown: CSS value → label. */
  fontFamily: Record<string, string>;
  /** Colours offered by `textColor`. `REMOVE` removes the colour. */
  colorsText: string[];
  /** Colours offered by `backgroundColor`. `REMOVE` removes the colour. */
  colorsBackground: string[];
  /** Show a hex input below the colour swatches. */
  colorsHEXInput: boolean;
  /** Indentation step for blocks outside lists, in px. */
  indentStep: number;

  // --- Links ---
  /** Prefix added to URLs typed without a scheme, e.g. `example.com` → `https://example.com`. */
  linkAutoPrefix: string;
  /** Classes offered in the link popup: class → label. */
  linkStyles: Record<string, string>;
  /** Allow more than one class from `linkStyles` on a link. */
  linkMultipleStyles: boolean;
  /** Predefined links offered in the link popup. */
  linkList: LinkListItem[];
  /** Always open links in a new tab. */
  linkAlwaysBlank: boolean;
  /** Add `rel="noopener"` to links that open in a new tab. */
  linkNoOpener: boolean;
  /** Add `rel="noreferrer"` to links that open in a new tab. */
  linkNoReferrer: boolean;
  /** Add `rel="nofollow"` to every link. */
  linkAlwaysNoFollow: boolean;
  /** Show the "open in new tab" checkbox in the link popup. */
  linkTargetCheckbox: boolean;

  // --- Images ---
  /** Allow pasting images from the clipboard. */
  imagePaste: boolean;
  /** Allow images to be uploaded or inserted from a file (otherwise only by URL). */
  imageUpload: boolean;
  /** Upload URL. The server must answer with JSON `{ "link": "<image url>" }`. Without it, files are embedded as data URLs. */
  imageUploadURL: string | null;
  /** Name of the file field in the upload request. */
  imageUploadParam: string;
  /** Extra fields sent with each upload (e.g. a CSRF token). */
  imageUploadParams: Record<string, string>;
  /** HTTP method of the upload request. */
  imageUploadMethod: string;
  /** Extra request headers of the upload request. */
  imageUploadHeaders: Record<string, string>;
  /** Maximum file size in bytes. */
  imageMaxSize: number;
  /** Allowed file types (extensions / MIME subtypes). */
  imageAllowedTypes: string[];

  // --- Files ---
  /**
   * Upload URL for file attachments (plugin `file`, command `insertFile`). The server must answer with JSON
   * `{ "link": "<file url>" }`; the file is inserted as a link named after it. Without it there are no attachments.
   */
  fileUploadURL: string | null;
  /** Name of the file field in the upload request. */
  fileUploadParam: string;
  /** Extra fields sent with each upload (e.g. a CSRF token). */
  fileUploadParams: Record<string, string>;
  /** HTTP method of the upload request. */
  fileUploadMethod: string;
  /** Extra request headers of the upload request. */
  fileUploadHeaders: Record<string, string>;
  /** Maximum file size in bytes. */
  fileMaxSize: number;
  /** Allowed files: extensions (`pdf`), MIME types (`application/pdf`, `text/*`) or `*` for any file. */
  fileAllowedTypes: string[];

  // --- Videos ---
  /**
   * Providers whose videos can be embedded (plugin `video`): `'youtube'`, `'vimeo'`. Their `<iframe>` embeds
   * are kept in the content (rebuilt with a canonical URL); every other iframe is removed. `[]`: no videos.
   */
  videoAllowedProviders: string[];
  /** Show a resize handle on a selected video. */
  videoResize: boolean;
  /** Move videos by dragging them. */
  videoMove: boolean;
  /** Default width of inserted images: a CSS length, a number of px (as in Froala), or `''` for the natural size. */
  imageDefaultWidth: string | number;
  /** Show a resize handle on a selected image. */
  imageResize: boolean;
  /** Move images by dragging them. */
  imageMove: boolean;

  // --- Tables ---
  /** Largest table offered by the insert grid (columns × rows). */
  tableInsertMaxSize: number;
  /** Classes offered by the table style dropdown: class → label. */
  tableStyles: Record<string, string>;
  /** Allow more than one class from `tableStyles`. */
  tableMultipleStyles: boolean;
  /** Classes offered by the cell style dropdown: class → label. */
  tableCellStyles: Record<string, string>;
  /** Buttons of the table popup shown while the caret is in a table. */
  tableEditButtons: string[];
  /** Default CSS width of new tables. */
  tableDefaultWidth: string;
  /** Resize table columns by dragging the border between them. */
  tableResize: boolean;

  // --- Special characters ---
  /** Character sets of the special characters popup. */
  specialCharactersSets: Array<{ title: string; chars: string[] }>;

  // --- Code view ---
  /** Indent the HTML shown in code view. */
  codeBeautifier: boolean;

  // --- Typing shortcuts (plugin `autoformat`) ---
  /**
   * Markdown-style shortcuts while typing: `# ` to `###### ` headings, `- ` / `1. ` lists, `> ` quote,
   * `---` + Enter horizontal line, `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``.
   */
  markdownShortcuts: boolean;
  /** Turn URLs (`https://…`, `www.…`) and e-mail addresses into links when a space or Enter follows them. */
  linkAutoDetect: boolean;

  // --- Autosave (plugin `autosave`) ---
  /**
   * Saves the content to localStorage under this key (unique per editor and page) and offers to restore it the
   * next time the editor starts. `null`: off.
   */
  autosaveKey: string | null;
  /** Milliseconds after the last change before the content is saved. */
  autosaveInterval: number;
}

export const ALL_TAGS = [
  'p',
  'div',
  'br',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'del',
  'ins',
  'sub',
  'sup',
  'mark',
  'small',
  'code',
  'pre',
  'blockquote',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'caption',
  'colgroup',
  'col',
  'hr',
  'figure',
  'figcaption',
  'abbr',
  'cite',
  'q',
  'kbd',
  'dl',
  'dt',
  'dd',
  'address',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'nav',
  'main',
  'iframe',
];

export const DEFAULT_SPECIAL_CHARACTERS: Array<{ title: string; chars: string[] }> = [
  {
    title: 'Latin',
    chars: [
      ...'¡¿«»‹›„“”‚‘’–—…·•§¶†‡©®™°±×÷¹²³¼½¾µ¢£¥€¤ªºßÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØŒŠÙÚÛÜÝŸŽÞàáâãäåæçèéêëìíîïðñòóôõöøœšùúûüýÿžþ',
    ],
  },
  { title: 'Greek', chars: [...'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρσςτυφχψω'] },
  { title: 'Mathematical', chars: [...'≈≠≡≤≥∞∑∏∫√∂∆∇∈∉∩∪⊂⊃⊆⊇∧∨¬∀∃∅∝∠⊥‰′″'] },
  { title: 'Currency', chars: [...'$€£¥¢₣₤₧₨₩₪₫₭₮₱₲₴₵₸₹₺₼₽₿'] },
  { title: 'Arrows', chars: [...'←↑→↓↔↕↖↗↘↙⇐⇑⇒⇓⇔⇕↩↪↺↻'] },
];

export const DEFAULTS: YaheOptions = {
  toolbarButtons: [
    'undo',
    'redo',
    '|',
    'paragraphFormat',
    '|',
    'bold',
    'italic',
    'underline',
    'strikeThrough',
    'subscript',
    'superscript',
    '|',
    'textColor',
    'backgroundColor',
    '|',
    'align',
    'formatOL',
    'formatUL',
    'outdent',
    'indent',
    'quote',
    '|',
    'insertLink',
    'insertImage',
    'insertVideo',
    'insertTable',
    'specialCharacters',
    'insertHR',
    '|',
    'clearFormatting',
    'findReplace',
    'html',
    'fullscreen',
  ],
  toolbarSticky: false,
  toolbarStickyOffset: 0,
  toolbarBottom: false,
  toolbarInline: false,
  toolbarMore: false,
  toolbarVisibleWithoutSelection: false,
  placeholderText: 'Type something',
  height: null,
  heightMin: null,
  heightMax: null,
  width: null,
  enter: 'p',
  language: null,
  direction: 'auto',
  theme: 'light',
  pluginsEnabled: null,
  pluginsDisabled: [],
  readOnly: false,
  autofocus: false,
  spellcheck: true,
  tabIndex: null,
  shortcutsEnabled: true,
  tabIndent: true,
  undoLimit: 100,
  editorClass: '',
  events: {},

  htmlAllowedTags: ALL_TAGS,
  htmlAllowedAttrs: [
    'href',
    'target',
    'rel',
    'title',
    'src',
    'alt',
    'width',
    'height',
    'class',
    'style',
    'colspan',
    'rowspan',
    'dir',
    'lang',
    'start',
    'reversed',
    'type',
    'scope',
    'headers',
    'abbr',
    'cite',
    'datetime',
    'span',
  ],
  htmlAllowedStyleProps: [
    'color',
    'background-color',
    'text-align',
    'font-size',
    'font-family',
    'font-weight',
    'font-style',
    'text-decoration',
    'text-decoration-line',
    'margin-left',
    'margin-right',
    'padding-left',
    'width',
    'height',
    'max-width',
    'float',
    'vertical-align',
    'display',
    'margin',
    'border',
    'border-collapse',
    'line-height',
  ],
  htmlRemoveTags: [
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'noscript',
    'template',
    'title',
    'meta',
    'link',
    'head',
    'base',
    'form',
    'input',
    'button',
    'select',
    'textarea',
    'svg',
    'math',
    'frame',
    'frameset',
    'applet',
  ],
  htmlAllowedSchemes: ['http', 'https', 'mailto', 'tel'],

  pastePlain: false,
  pasteDeniedTags: [],
  pasteDeniedAttrs: ['class', 'id'],
  pasteAllowedStyleProps: null,

  charCounterCount: true,
  charCounterMax: -1,
  wordCounterCount: false,

  paragraphFormat: {
    N: 'Normal',
    H1: 'Heading 1',
    H2: 'Heading 2',
    H3: 'Heading 3',
    H4: 'Heading 4',
    PRE: 'Code',
  },
  fontSize: ['8', '10', '12', '14', '16', '18', '24', '30', '36', '48'],
  fontFamily: {
    'Arial,Helvetica,sans-serif': 'Arial',
    'Georgia,serif': 'Georgia',
    'Tahoma,Geneva,sans-serif': 'Tahoma',
    "'Times New Roman',Times,serif": 'Times New Roman',
    'Verdana,Geneva,sans-serif': 'Verdana',
    "'Courier New',Courier,monospace": 'Courier New',
  },
  colorsText: [
    '#000000',
    '#434343',
    '#666666',
    '#999999',
    '#cccccc',
    '#ffffff',
    '#e03131',
    '#f08c00',
    '#fab005',
    '#2f9e44',
    '#1971c2',
    '#7048e8',
    '#c2255c',
    '#0c8599',
    '#66a80f',
    '#e8590c',
    '#364fc7',
    'REMOVE',
  ],
  colorsBackground: [
    '#ffc9c9',
    '#ffec99',
    '#b2f2bb',
    '#a5d8ff',
    '#d0bfff',
    '#fcc2d7',
    '#ff8787',
    '#ffd43b',
    '#69db7c',
    '#4dabf7',
    '#9775fa',
    '#f783ac',
    '#e9ecef',
    '#ced4da',
    '#868e96',
    '#343a40',
    '#000000',
    'REMOVE',
  ],
  colorsHEXInput: true,
  indentStep: 20,

  linkAutoPrefix: 'https://',
  linkStyles: {},
  linkMultipleStyles: true,
  linkList: [],
  linkAlwaysBlank: false,
  linkNoOpener: true,
  linkNoReferrer: true,
  linkAlwaysNoFollow: false,
  linkTargetCheckbox: true,

  imagePaste: true,
  imageUpload: true,
  imageUploadURL: null,
  imageUploadParam: 'file',
  imageUploadParams: {},
  imageUploadMethod: 'POST',
  imageUploadHeaders: {},
  imageMaxSize: 10 * 1024 * 1024,
  imageAllowedTypes: ['jpeg', 'jpg', 'png', 'gif', 'webp'],
  fileUploadURL: null,
  fileUploadParam: 'file',
  fileUploadParams: {},
  fileUploadMethod: 'POST',
  fileUploadHeaders: {},
  fileMaxSize: 10 * 1024 * 1024,
  fileAllowedTypes: ['*'],
  videoAllowedProviders: ['youtube', 'vimeo'],
  videoResize: true,
  videoMove: true,
  imageDefaultWidth: '',
  imageResize: true,
  imageMove: true,

  tableInsertMaxSize: 10,
  tableStyles: {},
  tableMultipleStyles: true,
  tableCellStyles: {},
  tableEditButtons: [
    'tableHeader',
    'tableRemove',
    '|',
    'tableRows',
    'tableColumns',
    'tableStyle',
    '|',
    'tableCells',
    'tableCellVerticalAlign',
    'tableCellHorizontalAlign',
    'tableCellStyle',
  ],
  tableDefaultWidth: '100%',
  tableResize: true,

  specialCharactersSets: DEFAULT_SPECIAL_CHARACTERS,

  codeBeautifier: true,

  markdownShortcuts: true,
  linkAutoDetect: true,

  autosaveKey: null,
  autosaveInterval: 1000,
};
