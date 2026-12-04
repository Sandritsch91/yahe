// Loads each built format in jsdom and checks that every command and plugin of the source made it into the
// bundle. Run after `npm run build`. (A bundler drops modules imported only for their side effects when
// package.json says they have none; the unit and browser tests run the unbundled source and would not notice.)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!doctype html><html><body></body></html>');
for (const key of Object.getOwnPropertyNames(window)) {
  if (!(key in globalThis) && /^[A-Z]|^(document|navigator|getComputedStyle|requestAnimationFrame)$/.test(key)) {
    globalThis[key] = window[key];
  }
}
globalThis.window = window;

const expected = JSON.parse(readFileSync('test/fixtures/registry.json', 'utf8'));

/** Evaluates a CommonJS or UMD file and returns its exports. */
function loadCommonJs(file) {
  const module = { exports: {} };
  new Function('module', 'exports', readFileSync(file, 'utf8'))(module, module.exports);
  return module.exports;
}

const builds = {
  'dist/yahe.js': async () => import(pathToFileURL('dist/yahe.js').href),
  'dist/yahe.cjs': async () => loadCommonJs('dist/yahe.cjs'),
  'dist/yahe.umd.js': async () => loadCommonJs('dist/yahe.umd.js'),
};

let failed = false;
for (const [file, load] of Object.entries(builds)) {
  const { Yahe } = await load();
  const problems = [];
  for (const [what, list] of [
    ['commands', Object.keys(Yahe.COMMANDS)],
    ['plugins', Object.keys(Yahe.PLUGINS)],
  ]) {
    const missing = expected[what].filter((name) => !list.includes(name));
    if (missing.length) problems.push(`missing ${what}: ${missing.join(', ')}`);
    else if (list.join() !== expected[what].join()) problems.push(`${what} register in a different order`);
  }
  failed ||= problems.length > 0;
  console.log(`${problems.length ? '✗' : '✓'} ${file}${problems.length ? `: ${problems.join('; ')}` : ''}`);
}
if (failed) {
  console.error('\nThe build differs from the source (test/fixtures/registry.json).');
  process.exit(1);
}
