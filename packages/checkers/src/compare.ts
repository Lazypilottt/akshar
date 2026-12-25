import {
  SCHEMA_VERSION,
  SEVERITIES,
  type Baseline,
  type Change,
  type CodeFinding,
  type Comparison,
  type Finding,
  type Findings,
  type Run,
  type Severity,
} from '@akshar/capture/schema';

export interface CheckedFindings {
  run: Pick<Run, 'name' | 'startedAt' | 'mode' | 'screens'>;
  findings: Pick<Findings, 'findings' | 'inCode'>;
}
export interface CompareOptions {
  accepted?: Baseline['accepted'];
  /** New findings that are this bad, or worse, are a reason to stop a build. */
  failOn?: Severity | undefined;
  /** The date of today, such as 2027-01-31. */
  today: string;
}

const ORDER = ['new', 'worse', 'same', 'fixed', 'unchecked'] as const;
const rank = (severity: Severity) => SEVERITIES.indexOf(severity);
/** All findings of a run, worst first, on screens and in the code. */
const allOf = ({ findings }: CheckedFindings) => [...findings.findings, ...findings.inCode];

/**
 * A glued sentence is one finding per language when a screen shows it, and another one when only
 * the code has it. This is the same for all of them, as long as nobody changes the sentence.
 */
const sentence = ({ code, message }: Finding | CodeFinding) => {
  const { whole } = message.params;
  return code && whole !== undefined ? `${code.file}\n${whole}` : undefined;
};
/** Tells whether a run has the same mistake of the code, only seen in the other place. */
function elsewhereIn(side: CheckedFindings | undefined) {
  const onScreens = new Set(side?.findings.findings.map(sentence));
  const inCode = new Set(side?.findings.inCode.map(sentence));
  return (finding: Finding | CodeFinding) => {
    const same = sentence(finding);
    return same !== undefined && ('occurrences' in finding ? inCode : onScreens).has(same);
  };
}

/** Says what became of every finding between two runs. Without an earlier run, all are new. */
export function compareRuns(
  before: CheckedFindings | undefined,
  after: CheckedFindings,
  { accepted = [], failOn, today }: CompareOptions,
): Comparison {
  if (before && before.run.mode !== after.run.mode) {
    throw new Error('One run shows translations and the other stress text. Compare equal runs.');
  }
  const known = new Map(accepted.map((entry) => [entry.id, entry]));
  const earlier = new Map(before ? allOf(before).map((finding) => [finding.id, finding]) : []);
  const now = new Set<string>();
  const [wasElsewhere, isElsewhere] = [elsewhereIn(before), elsewhereIn(after)];
  const changes = allOf(after).map((finding): Change => {
    const { id, severity } = finding;
    now.add(id);
    const was = earlier.get(id)?.severity ?? (wasElsewhere(finding) ? severity : undefined);
    const isWorse = was !== undefined && rank(severity) < rank(was);
    const status = was === undefined ? 'new' : isWorse ? 'worse' : 'same';
    const entry = known.get(id);
    const covers = entry !== undefined && rank(severity) >= rank(entry.severity);
    const expired = covers && entry.until < today;
    const counts = covers ? expired : status !== 'same';
    return {
      ...{ id, status, severity },
      ...(isWorse && { was }),
      ...(covers && { accepted: { reason: entry.reason, until: entry.until } }),
      ...(expired && { expired }),
      ...(counts && failOn && rank(severity) <= rank(failOn) && { fails: true }),
    };
  });
  // A finding is fixed only if every screen that had it was captured again.
  const captured = new Set(
    after.run.screens.filter(({ status }) => status === 'ok').map(({ id }) => id),
  );
  for (const finding of earlier.values()) {
    if (now.has(finding.id) || isElsewhere(finding)) continue;
    const isChecked =
      !('occurrences' in finding) ||
      finding.occurrences.every(({ screen }) => captured.has(screen));
    const status = isChecked ? 'fixed' : 'unchecked';
    changes.push({ id: finding.id, status, severity: finding.severity });
  }
  changes.sort(
    (a, b) =>
      ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || rank(a.severity) - rank(b.severity),
  );
  return {
    schemaVersion: SCHEMA_VERSION,
    ...(before && { before: { name: before.run.name, startedAt: before.run.startedAt } }),
    ...(failOn && { failOn }),
    changes,
  };
}

/** Accepted findings that are not there any more, although their screens were captured. */
export function goneFrom({ run, findings }: CheckedFindings, accepted: Baseline['accepted']) {
  const now = new Set(allOf({ run, findings }).map(({ id }) => id));
  return accepted.filter(({ id, route, language }) => {
    if (now.has(id)) return false;
    if (route === undefined) return true;
    const screens = run.screens.filter(
      (screen) => screen.route === route && screen.language === language,
    );
    return screens.length > 0 && screens.every(({ status }) => status === 'ok');
  });
}
