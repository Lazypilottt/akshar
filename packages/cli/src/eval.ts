import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { z } from 'zod';
import { readFindings, readRun } from '@akshar/capture';
import { checkedIn } from '@akshar/checkers';
import {
  FAILURE_CLASSES,
  type Engine,
  type FailureClass,
  type Finding,
  type Run,
} from '@akshar/capture/schema';

const plantSchema = z.object({
  id: z.string(),
  /** 1 to 10, in the order of FAILURE_CLASSES. */
  class: z.int().min(1).max(10),
  language: z.string(),
  route: z.string(),
  selector: z.string(),
  description: z.string(),
  /** Other classes that the same mistake also causes. */
  also: z.array(z.int()).default([]),
  /** Shows only with this font profile. Seen with another one, it is a different bug. */
  profile: z.string().optional(),
  /** Whether a run with stress text shows it: only such a run, or that one and translations. */
  mode: z.enum(['pseudo', 'both']).optional(),
});
export type Plant = z.infer<typeof plantSchema>;

export interface Score {
  class: FailureClass;
  planted: number;
  found: number;
  falseAlarms: number;
  /** Undefined when nothing was planted, or nothing reported. */
  recall: number | undefined;
  precision: number | undefined;
}

export interface Evaluation {
  scores: Score[];
  total: Omit<Score, 'class'>;
  missed: Plant[];
  falseAlarms: Finding[];
  /** Planted bugs that this run cannot show, with the reason. */
  skipped: { plant: Plant; reason: string }[];
}

const classOf = (number: number) => FAILURE_CLASSES[number - 1]!;

/**
 * Compares findings with a list of planted bugs. A finding matches a bug when route, language and
 * class are the same and the selector names the same element. Everything else is a false alarm,
 * also when it stands at a planted place but has the wrong class, or shows with fonts that should
 * hide it.
 */
export function evaluate(
  run: Pick<Run, 'routes' | 'languages' | 'mode' | 'fontProfiles' | 'screens'>,
  findings: Finding[],
  plants: Plant[],
  checked: readonly FailureClass[],
): Evaluation {
  // Stress text is made to be long, so a box that is too narrow is a risk there, not yet a bug.
  const kindOf = (plant: Plant): FailureClass => {
    const kind = classOf(plant.class);
    return run.mode === 'pseudo' && kind === 'overflow' ? 'length-risk' : kind;
  };
  const path = new Map(run.routes.map((route) => [route.id, route.path]));
  const skipped: Evaluation['skipped'] = [];
  const active = plants.filter((plant) => {
    const reason = !run.languages.includes(plant.language)
      ? 'its language is not in this run'
      : !run.routes.some((route) => route.path === plant.route)
        ? 'its screen is not in this run'
        : run.mode === 'pseudo' && !plant.mode
          ? 'stress text does not show it'
          : run.mode === 'translations' && plant.mode === 'pseudo'
            ? 'it shows only in a run with stress text'
            : plant.profile && !run.fontProfiles.includes(plant.profile)
              ? `it needs the font profile ${plant.profile}`
              : !checked.includes(kindOf(plant))
                ? 'its class has no checker yet'
                : undefined;
    if (reason) skipped.push({ plant, reason });
    return !reason;
  });

  const fontsOf = new Map(run.screens.map((screen) => [screen.id, screen.fonts]));
  const onlyWith = (profile: string, { occurrences }: Finding) =>
    occurrences.every(({ screen }) => fontsOf.get(screen) === profile);
  const at = (finding: Finding, plant: Plant) =>
    path.get(finding.route) === plant.route &&
    finding.language === plant.language &&
    finding.selector.includes(plant.selector);
  const found = new Set<Plant>();
  const right = new Map<FailureClass, number>();
  const falseAlarms: Finding[] = [];
  for (const finding of findings) {
    const here = plants.filter((plant) => at(finding, plant));
    const matches = here.filter(
      (plant) =>
        kindOf(plant) === finding.class && (!plant.profile || onlyWith(plant.profile, finding)),
    );
    if (matches.length > 0) {
      matches.forEach((plant) => found.add(plant));
      right.set(finding.class, (right.get(finding.class) ?? 0) + 1);
    } else if (!here.some((plant) => plant.also.some((n) => classOf(n) === finding.class))) {
      falseAlarms.push(finding);
    }
  }

  const score = (planted: Plant[], reported: number, wrong: number) => {
    const hits = planted.filter((plant) => found.has(plant)).length;
    return {
      planted: planted.length,
      found: hits,
      falseAlarms: wrong,
      recall: planted.length ? hits / planted.length : undefined,
      precision: reported + wrong ? reported / (reported + wrong) : undefined,
    };
  };
  const scores = checked.map((name) => ({
    class: name,
    ...score(
      active.filter((plant) => kindOf(plant) === name),
      right.get(name) ?? 0,
      falseAlarms.filter((finding) => finding.class === name).length,
    ),
  }));
  return {
    scores,
    total: score(
      active,
      [...right.values()].reduce((sum, n) => sum + n, 0),
      falseAlarms.length,
    ),
    missed: active.filter((plant) => !found.has(plant)),
    falseAlarms,
    skipped,
  };
}

/** The findings that one browser shows. */
export function findingsIn(engine: Engine, { screens }: Pick<Run, 'screens'>, findings: Finding[]) {
  const ids = new Set(screens.filter((item) => item.engine === engine).map((item) => item.id));
  return findings.flatMap((finding) => {
    const occurrences = finding.occurrences.filter((place) => ids.has(place.screen));
    return occurrences.length > 0 ? [{ ...finding, occurrences }] : [];
  });
}

/** Scores every browser of a run on its own, so that one cannot hide what another misses. */
export async function evaluateRun(
  folder: string,
  plantedFile: string,
): Promise<{ engine: Engine; evaluation: Evaluation }[]> {
  const run = await readRun(folder);
  const { plants } = z
    .object({ plants: z.array(plantSchema) })
    .parse(parse(await readFile(plantedFile, 'utf8')));
  const { findings } = await readFindings(folder);
  return run.engines.map(({ name: engine }) => ({
    engine,
    evaluation: evaluate(run, findingsIn(engine, run, findings), plants, checkedIn(run.mode)),
  }));
}

const percent = (share: number | undefined) =>
  share === undefined ? '–' : `${(share * 100).toFixed(1)} %`;

export function formatEvaluation({ scores, total, missed, falseAlarms, skipped }: Evaluation) {
  const rows = [
    ['Class', 'Planted', 'Found', 'False alarms', 'Recall', 'Precision'],
    ['---', '--:', '--:', '--:', '--:', '--:'],
    ...[...scores, { class: 'all', ...total }].map((row) => [
      row.class,
      ...[row.planted, row.found, row.falseAlarms].map(String),
      percent(row.recall),
      percent(row.precision),
    ]),
  ];
  const lines = rows.map((row) => `| ${row.join(' | ')} |`);
  lines.push('', `Missed: ${missed.length}`);
  for (const plant of missed) {
    lines.push(`- ${plant.id}, ${classOf(plant.class)}, ${plant.route}: ${plant.description}`);
  }
  lines.push('', `False alarms: ${falseAlarms.length}`);
  for (const finding of falseAlarms) {
    const { language, route, selector } = finding;
    lines.push(
      `- ${finding.class}, ${language}, ${route}, \`${selector}\`: ${finding.title}. ${finding.cause}`,
    );
  }
  if (skipped.length > 0) {
    lines.push('', `Not tested: ${skipped.length}`);
    for (const [reason, items] of Map.groupBy(skipped, (item) => item.reason)) {
      lines.push(`- ${items.length} because ${reason}`);
    }
  }
  return lines.join('\n');
}
