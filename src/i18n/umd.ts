// Entry of dist/yahe-i18n.umd.js: registers every bundled language on window.yahe.Yahe.
import type { Yahe } from '../yahe';
import { languages } from './index';

const Y = (globalThis as unknown as { yahe?: { Yahe: typeof Yahe } }).yahe?.Yahe;
if (Y) {
  for (const lang of Object.values(languages)) {
    Y.registerLanguage(lang);
  }
}

export { languages };
