import { language } from '../language';
import { en, type Strings } from './en';
import { fi } from './fi';

/** All user-facing text, in the language in use. */
export const strings: Strings = { en, fi }[language];
