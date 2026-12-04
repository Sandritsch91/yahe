// Completes the demo site in site/ (npm run build:pages): the UMD demo loads the built bundles from ../dist/.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('site/dist', { recursive: true });
mkdirSync('site/demo', { recursive: true });
for (const file of ['yahe.css', 'yahe.umd.js', 'yahe-i18n.umd.js']) {
  copyFileSync(`dist/${file}`, `site/dist/${file}`);
}
copyFileSync('demo/umd.html', 'site/demo/umd.html');
console.log('✓ site/: index.html, demo/bootstrap5.html, demo/playground.html, demo/umd.html');
