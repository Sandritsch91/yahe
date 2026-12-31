// Type-checks a small consumer of the built package under the module settings people use. Run after
// `npm run build`. The unit tests import the source, so they cannot notice declaration files that do not resolve.
//
// The consumer contains `@ts-expect-error` lines over wrong assignments: if the package's types fail to
// resolve they become `any`, the assignment is no longer an error, and tsc reports the unused directive.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tsc = join(process.cwd(), 'node_modules', 'typescript', 'bin', 'tsc');

const consumer = `
import { Yahe, toMarkdown, type YaheOptions } from '@sandritsch91/yahe';
import { languages } from '@sandritsch91/yahe/i18n';
import { de } from '@sandritsch91/yahe/i18n/de';

const options: Partial<YaheOptions> = { language: 'de', heightMin: 200 };
Yahe.registerLanguage(de);
Yahe.registerLanguage(languages.fr);
const editor = new Yahe('#editor', options);
export const html: string = editor.html.get();
export const md: string = toMarkdown(html);

// What the docs tell authors of commands and plugins to use must be in the published types.
Yahe.registerCommand('stamp', {
  title: 'Stamp',
  value() { return this.range().startContainer.nodeName; },
  exec() {
    this.html.insert('<p>stamp</p>');
    this.insertText('text');
    this.contentChanged();
  },
});
Yahe.registerPlugin('counter', (editor) => ({
  init() {
    editor.box.append(editor.t('Words'));
    editor.events.on('contentChanged', () => editor.wordCounter.count());
  },
  destroy() {},
}));

// @ts-expect-error html.get() returns a string
export const a: number = editor.html.get();
// @ts-expect-error a language is not a number
export const b: number = de;
// @ts-expect-error not an option
export const c: Partial<YaheOptions> = { noSuchOption: true };
// @ts-expect-error internal members are not part of the published types
editor.historyStack;
`;

const setups = [
  { name: 'ES module, bundler', type: 'module', args: ['--module', 'esnext', '--moduleResolution', 'bundler'] },
  { name: 'ES module, nodenext', type: 'module', args: ['--module', 'nodenext', '--moduleResolution', 'nodenext'] },
  { name: 'CommonJS, nodenext', type: 'commonjs', args: ['--module', 'nodenext', '--moduleResolution', 'nodenext'] },
  { name: 'CommonJS, node16', type: 'commonjs', args: ['--module', 'node16', '--moduleResolution', 'node16'] },
];

const dir = mkdtempSync(join(tmpdir(), 'yahe-types-'));
let failed = false;
try {
  const pkg = join(dir, 'node_modules', '@sandritsch91', 'yahe');
  mkdirSync(pkg, { recursive: true });
  cpSync('package.json', join(pkg, 'package.json'));
  cpSync('dist', join(pkg, 'dist'), { recursive: true });
  writeFileSync(join(dir, 'consumer.ts'), consumer);
  for (const setup of setups) {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: setup.type }));
    let output = '';
    try {
      // skipLibCheck off: the declaration files themselves must be free of errors too.
      execFileSync(
        process.execPath,
        [tsc, '--noEmit', '--strict', '--skipLibCheck', 'false', '--lib', 'es2022,dom', ...setup.args, 'consumer.ts'],
        { cwd: dir, encoding: 'utf8', stdio: 'pipe' },
      );
    } catch (error) {
      output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim() || String(error);
    }
    failed ||= output !== '';
    console.log(`${output ? '✗' : '✓'} ${setup.name}${output ? `\n${output}` : ''}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (failed) {
  console.error('\nThe published types do not work for every consumer (see scripts/fix-dts.mjs).');
  process.exit(1);
}
