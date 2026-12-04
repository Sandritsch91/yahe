import type { Language } from '../options';
import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { ja } from './ja';
import { nl } from './nl';
import { pl } from './pl';
import { pt } from './pt';
import { zh } from './zh';

export { de, en, es, fr, it, ja, nl, pl, pt, zh };

/** All bundled languages by code. Register them with `Object.values(languages).forEach(Yahe.registerLanguage)`. */
export const languages: Record<string, Language> = { de, en, es, fr, it, ja, nl, pl, pt, zh };
