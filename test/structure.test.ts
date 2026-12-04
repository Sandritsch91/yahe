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
      'toMarkdown',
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

  // Each feature module, imported alone, registers only its own commands and plugins: no feature pulls in another
  // through an import (shared lookups such as linkAt or videoAt live in modules that register nothing).
  it.each([
    ['commands/basic', () => import('../src/commands/basic'), [], 28],
    ['commands/links', () => import('../src/commands/links'), [], 4],
    ['commands/images', () => import('../src/commands/images'), [], 7],
    ['commands/files', () => import('../src/commands/files'), [], 1],
    ['commands/tables', () => import('../src/commands/tables'), [], 10],
    ['commands/characters', () => import('../src/commands/characters'), [], 1],
    ['commands/video', () => import('../src/commands/video'), ['video'], 3],
    ['commands/context-bars', () => import('../src/commands/context-bars'), ['contextBars'], 1],
    ['commands/media-resize', () => import('../src/commands/media-resize'), ['imageResize'], 0],
    ['commands/table-resize', () => import('../src/commands/table-resize'), ['tableResize'], 0],
    ['commands/media-move', () => import('../src/commands/media-move'), ['mediaMove'], 0],
    ['autoformat', () => import('../src/autoformat'), ['autoformat'], 0],
    ['find', () => import('../src/find'), [], 1],
    ['autosave', () => import('../src/autosave'), ['autosave'], 0],
    ['inline', () => import('../src/inline'), ['inlineToolbar'], 0],
  ] as const)('%s registers only its own commands and plugins', async (_, load, plugins, commands) => {
    vi.resetModules();
    await load();
    const { Yahe } = await import('../src/yahe');
    expect(Object.keys(Yahe.PLUGINS)).toEqual(plugins);
    expect(Object.keys(Yahe.COMMANDS)).toHaveLength(commands);
  });
});
