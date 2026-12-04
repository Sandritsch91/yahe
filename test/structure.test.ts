import * as i18n from '../src/i18n/index';
import * as api from '../src/index';

// Guards refactors of the module layout: what the package exports, and the order in which commands and plugins
// register (plugins are created, and their event handlers run, in this order).
describe('package structure', () => {
  it('exports the public API', () => {
    expect(Object.keys(api).sort()).toEqual([
      'DEFAULTS',
      'Yahe',
      'cleanOfficeHtml',
      'clearDraft',
      'findMatches',
      'insertLink',
      'insertTable',
      'isSafeUrl',
      'normalizeUrl',
      'readDraft',
      'removeLink',
      'replaceRange',
      'sanitize',
      'videoEmbedUrl',
    ]);
    expect(Object.keys(i18n).sort()).toEqual(['de', 'en', 'es', 'fr', 'it', 'ja', 'languages', 'nl', 'pl', 'pt', 'zh']);
  });

  it('registers commands and plugins in a fixed order', () => {
    expect(Object.keys(api.Yahe.COMMANDS)).toEqual([
      'insertVideo',
      'videoRemove',
      'videoAlign',
      'bold',
      'italic',
      'underline',
      'strikeThrough',
      'subscript',
      'superscript',
      'undo',
      'redo',
      'clearFormatting',
      'selectAll',
      'indent',
      'outdent',
      'insertHR',
      'html',
      'fullscreen',
      'paragraphFormat',
      'align',
      'alignLeft',
      'alignCenter',
      'alignRight',
      'alignJustify',
      'formatOL',
      'formatUL',
      'quote',
      'fontSize',
      'fontFamily',
      'textColor',
      'backgroundColor',
      'insertLink',
      'linkOpen',
      'linkEdit',
      'linkRemove',
      'insertImage',
      'imageReplace',
      'imageRemove',
      'imageAlign',
      'imageCaption',
      'imageAlt',
      'imageSize',
      'insertTable',
      'tableHeader',
      'tableRemove',
      'tableRows',
      'tableColumns',
      'tableCells',
      'tableCellVerticalAlign',
      'tableCellHorizontalAlign',
      'tableStyle',
      'tableCellStyle',
      'specialCharacters',
      'linkStyle',
      'findReplace',
    ]);
    expect(Object.keys(api.Yahe.PLUGINS)).toEqual([
      'video',
      'contextBars',
      'imageResize',
      'autoformat',
      'autosave',
      'inlineToolbar',
    ]);
    expect(Object.keys(api.Yahe.ICONS)).toHaveLength(69);
  });
});
