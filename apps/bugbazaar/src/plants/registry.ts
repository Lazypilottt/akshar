import { plants } from '../../planted.yaml';
import type { Plant } from './types';

/** The build-time switch makes the fixed build; ?plants=off turns the bugs off in any build. */
export const plantsOn =
  import.meta.env['VITE_PLANTS'] !== 'off' &&
  new URLSearchParams(location.search).get('plants') !== 'off';

const byPlace = new Map<string, Plant>();
if (plantsOn) {
  for (const plant of plants) {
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
