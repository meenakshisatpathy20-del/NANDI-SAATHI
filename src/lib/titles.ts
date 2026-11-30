import { ROUTES } from '../../shared/routes/routes';
import type { RouteId } from '../../shared/nlp/intent';
import { PARCHI_TITLE } from '../../shared/rx';
import type { T } from '../../shared/i18n/lang';

/** Title and icon for a case: a first-aid route, or a paper prescription. */
export function caseTitle(routeId: string, t: (x: T) => string): { icon: string; title: string } {
  if (routeId === 'parchi') return { icon: '📄', title: t(PARCHI_TITLE) };
  const r = ROUTES[routeId as RouteId];
  return r ? { icon: r.icon, title: t(r.title) } : { icon: '🩺', title: routeId };
}
