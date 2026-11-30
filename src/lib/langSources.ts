import { ROUTES } from '../../shared/routes/routes';
import { DRUG_FACTS, FOLK_FACTS, SAFE_PHRASES } from '../../shared/safety/knowledge';
import { PARCHI_TITLE } from '../../shared/rx';
import UI_STRINGS from '../../shared/i18n/ui-strings.json';

/** Everything Saathi can show or say, for preparing a language before an emergency. */
export const LANG_SOURCES: unknown[] = [UI_STRINGS, ROUTES, DRUG_FACTS, FOLK_FACTS, SAFE_PHRASES, PARCHI_TITLE];
