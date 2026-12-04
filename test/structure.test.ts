import * as i18n from '../src/i18n/index';
import * as api from '../src/index';
import registry from './fixtures/registry.json';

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
    // The same list is checked against the built files by scripts/check-build.mjs.
    expect(Object.keys(api.Yahe.COMMANDS)).toEqual(registry.commands);
    expect(Object.keys(api.Yahe.PLUGINS)).toEqual(registry.plugins);
    expect(Object.keys(api.Yahe.ICONS)).toHaveLength(registry.icons);
  });
});
