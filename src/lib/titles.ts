import { ROUTES } from '../../shared/routes/routes';
import type { RouteId } from '../../shared/nlp/intent';
import { PARCHI_TITLE } from '../../shared/rx';

/** Title and icon for a case: a first-aid route, or a paper prescription. */
export function caseTitle(routeId: string, lang: 'hi' | 'en'): { icon: string; title: string } {
  if (routeId === 'parchi') return { icon: '📄', title: PARCHI_TITLE[lang] };
  const r = ROUTES[routeId as RouteId];
  return r ? { icon: r.icon, title: r.title[lang] } : { icon: '🩺', title: routeId };
}
