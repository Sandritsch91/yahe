import { readFileSync } from 'node:fs';
import { Yahe } from '../src/index';

it('Yahe.version is the package version', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  expect(Yahe.version).toBe(pkg.version);
});
