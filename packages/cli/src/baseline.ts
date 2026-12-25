import { readFile, writeFile } from 'node:fs/promises';
import { readFindings, readRun } from '@akshar/capture';
import { baseline as schema, SCHEMA_VERSION, type Baseline } from '@akshar/capture/schema';
import { goneFrom } from '@akshar/checkers';

type Entry = Baseline['accepted'][number];

/** The day in the time zone of this computer, such as 2027-01-31. */
export function dayOf(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export const today = () => dayOf(new Date());
export function daysFromNow(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return dayOf(date);
}

/** The accepted findings. None when there is no such file. */
export async function readBaseline(file: string): Promise<Entry[]> {
  const text = await readFile(file, 'utf8').catch(() => undefined);
  if (text === undefined) return [];
  const result = schema.safeParse(JSON.parse(text));
  if (result.success) return result.data.accepted;
  const [issue] = result.error.issues;
  throw new Error(`${file}: ${issue!.path.join('.')} ${issue!.message}`);
}

async function writeBaseline(file: string, accepted: Entry[]) {
  // Always in the same order, so that two branches rarely change the same lines.
  const sorted = accepted.toSorted((a, b) => a.id.localeCompare(b.id));
  const content = { schemaVersion: SCHEMA_VERSION, accepted: sorted };
  await writeFile(file, `${JSON.stringify(content, null, 2)}\n`);
}

export async function readChecked(folder: string) {
  const run = await readRun(folder);
  return { run, findings: await readFindings(folder) };
}

/** Adds findings of a run to the file, or gives them a new reason and date. */
export async function accept(
  file: string,
  runFolder: string,
  { ids, reason, until }: { ids: string[] | 'all'; reason: string; until: string },
): Promise<Entry[]> {
  if (!reason.trim()) throw new Error('Say why with --reason. Others will read it later.');
  if (!schema.shape.accepted.element.shape.until.safeParse(until).success || until < today()) {
    throw new Error(`"${until}" is not a day to come. Write it like ${daysFromNow(90)}.`);
  }
  const { findings, inCode } = await readFindings(runFolder);
  const known = new Map([...findings, ...inCode].map((finding) => [finding.id, finding]));
  const added = (ids === 'all' ? [...known.keys()] : ids).map((id): Entry => {
    const finding = known.get(id);
    if (!finding) throw new Error(`The last run has no finding ${id}.`);
    const { class: kind, severity, title } = finding;
    return {
      ...{ id, class: kind, severity },
      ...('route' in finding && { route: finding.route }),
      ...(finding.language !== undefined && { language: finding.language }),
      ...{ title, reason: reason.trim(), until },
    };
  });
  const replaced = new Set(added.map((entry) => entry.id));
  const kept = (await readBaseline(file)).filter((entry) => !replaced.has(entry.id));
  await writeBaseline(file, [...kept, ...added]);
  return added;
}

/** Removes accepted findings that the last run does not have any more. */
export async function prune(file: string, runFolder: string): Promise<Entry[]> {
  const accepted = await readBaseline(file);
  const gone = goneFrom(await readChecked(runFolder), accepted);
  if (gone.length > 0) {
    await writeBaseline(
      file,
      accepted.filter((entry) => !gone.includes(entry)),
    );
  }
  return gone;
}
