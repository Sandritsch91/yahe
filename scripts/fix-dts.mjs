// Makes the declaration files tsc wrote to dist/ usable with every `moduleResolution`. Part of `npm run build`.
//
// - Relative imports get their file extension (`./yahe` → `./yahe.js`, `./commands` → `./commands/index.js`):
//   node16/nodenext do not resolve them without, and the types would silently become `any`.
// - The stylesheet import is removed: it is for the bundler, a declaration file has no use for it.
// - Every `.d.ts` gets a `.d.cts` twin (importing `./yahe.cjs`) for the `require` condition: a `.d.ts` in this
//   `"type": "module"` package describes an ES module, which a CommonJS file may not `require`.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = 'dist';

function declarationFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return declarationFiles(path);
    return name.endsWith('.d.ts') ? [path] : [];
  });
}

/** `./yahe` → `./yahe.js`, a directory → `./dir/index.js`; anything else is left alone. */
function withExtension(file, specifier) {
  const target = join(dirname(file), specifier);
  if (existsSync(`${target}.d.ts`)) return `${specifier}.js`;
  if (existsSync(join(target, 'index.d.ts'))) return `${specifier}/index.js`;
  return specifier;
}

const files = declarationFiles(root);
for (const file of files) {
  const esm = readFileSync(file, 'utf8')
    .replace(/^import '[^']+\.css';\r?\n/gm, '')
    .replace(
      /(\bfrom '|\bimport '|\bimport\(')(\.{1,2}\/[^']*)'/g,
      (_, before, specifier) => `${before}${withExtension(file, specifier)}'`,
    );
  writeFileSync(file, esm);
  const cjs = esm.replace(/(\bfrom '|\bimport '|\bimport\(')(\.{1,2}\/[^']*)\.js'/g, "$1$2.cjs'");
  writeFileSync(file.replace(/\.d\.ts$/, '.d.cts'), cjs);
}
console.log(`✓ ${files.length} declaration files: extensions added, .d.cts twins written`);
