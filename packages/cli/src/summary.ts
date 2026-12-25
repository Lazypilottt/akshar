import {
  SEVERITIES,
  type Change,
  type CodeFinding,
  type Comparison,
  type Finding,
  type Run,
} from '@akshar/capture/schema';
import { renderMessage } from '@akshar/checkers';
import { groupChanges } from '@akshar/checkers/changes';
import { en } from '@akshar/checkers/messages';

/** Longer lists stand in the report. GitHub allows 65,536 characters in a comment. */
const MOST_NEW = 10;
const MOST_FIXED = 20;

/**
 * Texts of the app stand in the comment, so nothing in them may work as Markdown or HTML, call a
 * person by @name, or link to an issue by #number.
 */
export const plain = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]|~]/g, '\\$&')
    .replace(/[@#]/g, '$&<!-- -->');

export interface SummaryInput {
  comparison: Comparison;
  run: Pick<Run, 'screens' | 'routes'>;
  /** Findings of both runs by their id. The newer run comes first. */
  findings: Map<string, Finding | CodeFinding>;
  gone: number;
  /** Address of the report, ending in a slash, when it is on a server. */
  reportURL?: string | undefined;
  /** Address and size of the picture of a finding. */
  pictures?: Map<string, { url: string; width: number }>;
}

const count = (n: number, one: string, other: string) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : other}`;
const date = (iso: string) =>
  `${new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(iso))} UTC`;

const place = (finding: Finding | CodeFinding, routes: Run['routes']) => {
  const names = en.languages as Record<string, string>;
  const where = [
    finding.severity,
    ...('route' in finding
      ? [routes.find(({ id }) => id === finding.route)?.name ?? finding.route]
      : []),
    ...(finding.language !== undefined ? [names[finding.language] ?? finding.language] : []),
  ];
  return where.join(', ');
};

/** What a comment on a pull request says, in Markdown. */
export function summarize(input: SummaryInput): string {
  const { comparison, run, findings, gone, reportURL, pictures } = input;
  const { before, failOn, changes } = comparison;
  const groups = groupChanges(changes);
  const news = [...groups.fresh, ...groups.worse, ...groups.expired];
  const failing = changes.filter(({ fails }) => fails).length;
  const failed = run.screens.filter(({ status }) => status === 'failed').length;
  const lines: string[] = [
    `## Akshar: ${news.length === 0 ? 'no new findings' : count(news.length, 'new finding', 'new findings')}`,
    '',
    '|  | Critical | Serious | Minor |',
    '| --- | ---: | ---: | ---: |',
  ];
  const row = (name: string, group: Change[], always = false) => {
    if (group.length === 0 && !always) return;
    const cells = SEVERITIES.map((severity) => group.filter((c) => c.severity === severity).length);
    lines.push(`| ${name} | ${cells.join(' | ')} |`);
  };
  row('**New**', groups.fresh, true);
  row('**Worse than before**', groups.worse);
  row('**Accepted until a day that is over**', groups.expired);
  row('Fixed', groups.fixed, before !== undefined);
  row('Unchanged', groups.same, before !== undefined);
  row('Accepted', groups.accepted);
  row('Not checked this time', groups.unchecked);
  lines.push(
    '',
    before
      ? `Compared with the run of ${date(before.startedAt)}.`
      : 'There is no earlier run to compare with, so everything that is not accepted counts as new. `akshar baseline accept --all --reason "..."` accepts what is there today.',
  );
  if (failed > 0) {
    lines.push(
      '',
      `**${count(failed, 'screen', 'screens')} of ${run.screens.length} could not be captured.** The findings may be incomplete.`,
    );
  }
  if (failOn !== undefined && failing > 0) {
    const [first] = news.filter(({ fails }) => fails);
    lines.push(
      '',
      `**The check fails**, because ${count(failing, 'of them is', 'of them are')} ${failOn === 'critical' ? 'critical' : `${failOn} or worse`}. Fix ${failing === 1 ? 'it' : 'them'}, or accept a finding for a while, with a reason:`,
      '',
      '```bash',
      `akshar baseline accept ${first!.id} --reason "..."`,
      '```',
    );
  }
  if (reportURL) lines.push('', `[Open the report](${reportURL}#/compare)`);

  if (news.length > 0) lines.push('', '### New');
  for (const change of news.slice(0, MOST_NEW)) {
    const finding = findings.get(change.id)!;
    const { title, cause, fix } = renderMessage(finding.message);
    const link = `${reportURL}#/compare?finding=${change.id}`;
    const heading = reportURL ? `[${plain(title)}](${link})` : plain(title);
    const notes = [
      change.was && `was ${change.was} before`,
      change.expired &&
        `accepted until ${change.accepted!.until}: ${plain(change.accepted!.reason)}`,
      finding.code && plain(`${finding.code.file}:${finding.code.line}`),
      `\`${change.id}\``,
    ].filter(Boolean);
    lines.push(
      '',
      `**${heading}**<br>`,
      `${place(finding, run.routes).replace(/^./, (first) => first.toUpperCase())}. ${notes.join(', ')}`,
      '',
      `${plain(cause)} ${plain(fix)}`,
    );
    const picture = pictures?.get(change.id);
    if (picture) {
      const alt = plain(title).replaceAll('"', '&quot;');
      lines.push('', `<img src="${picture.url}" width="${picture.width}" alt="${alt}">`);
    }
  }
  if (news.length > MOST_NEW) {
    lines.push('', `And ${news.length - MOST_NEW} more, which stand in the report.`);
  }
  if (groups.fixed.length > 0) {
    lines.push('', `<details><summary>Fixed: ${groups.fixed.length}</summary>`, '');
    for (const { id } of groups.fixed.slice(0, MOST_FIXED)) {
      const finding = findings.get(id)!;
      lines.push(`- ${plain(finding.title)} (${place(finding, run.routes)})`);
    }
    if (groups.fixed.length > MOST_FIXED) {
      lines.push(`- and ${groups.fixed.length - MOST_FIXED} more`);
    }
    lines.push('', '</details>');
  }
  if (gone > 0) {
    lines.push(
      '',
      `${count(gone, 'accepted finding is', 'accepted findings are')} gone. \`akshar baseline prune\` takes ${gone === 1 ? 'it' : 'them'} out of the list.`,
    );
  }
  return `${lines.join('\n')}\n`;
}
