import type { Language } from '../options';
import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';

export { de, en, es, fr, it };

/** All bundled languages by code. Register them with `Object.values(languages).forEach(Yahe.registerLanguage)`. */
export const languages: Record<string, Language> = { de, en, es, fr, it };
