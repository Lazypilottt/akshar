import { plants } from '../../planted.yaml';
import type { Plant } from './types';

/**
 * The build-time switch makes the fixed build ("off"), or one with some kinds of bugs only, by
 * their numbers ("1,2,8"). ?plants=off turns the bugs off in any build.
 */
const built = import.meta.env['VITE_PLANTS'] as string | undefined;
export const plantsOn =
  built !== 'off' && new URLSearchParams(location.search).get('plants') !== 'off';
const kinds = built?.split(',').map(Number);

const byPlace = new Map<string, Plant>();
if (plantsOn) {
  for (const plant of plants) {
    if (kinds && !kinds.includes(plant.class)) continue;
    byPlace.set(`${plant.language} ${plant.route} ${plant.selector}`, plant);
  }
}

/**
 * The CSS mistakes on one screen, for all languages. The English shop has them as well, but they
 * show only when somebody gives the page another language, as a run with stress text does.
 */
export const plantsFor = (route: string) =>
  [...byPlace.values()].filter((plant) => plant.route === route);

export const findPlant = (lang: string, route: string, id: string) =>
  byPlace.get(`${lang} ${route} [data-i18n="${id}"]`);
