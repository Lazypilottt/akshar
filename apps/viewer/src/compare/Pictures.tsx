import { useState } from 'react';
import { useT } from '../i18n';
import { useReport } from '../report/context';
import type { CodeFinding, Finding, Occurrence, Report } from '../report/model';
import { languageName, routeName, variantLabel } from '../report/names';
import { CopyField, EmptyState, Segmented } from '../ui';
import styles from './Pictures.module.css';
import { Slider, type Side } from './Slider';

/** One screen of both runs, in each size in which it has the finding. */
export function Pictures({ finding }: { finding: Finding | CodeFinding }) {
  const t = useT();
  const report = useReport();
  const [chosen, setChosen] = useState<string>();
  if (!('occurrences' in finding)) {
    const { file, line, url } = finding.code;
    return (
      <div className={styles.code}>
        <EmptyState
          title={t('compare.inCode')}
          action={
            <CopyField
              text={`${file}:${line}`}
              href={url}
              label={t('code.copy')}
              copied={t('code.copied')}
            />
          }
        />
      </div>
    );
  }
  const before = report.comparison?.before;
  const screens = [...new Set(placesOf(report, finding).concat(placesOf(before, finding)))];
  const id = chosen !== undefined && screens.includes(chosen) ? chosen : screens[0]!;
  const names = {
    screen: routeName(report.run, finding.route),
    language: languageName(t, finding.language),
  };
  const sideOf = (from: Report | undefined, folder: string, label: string): Side | undefined => {
    const screen = from?.screen.get(id);
    if (!screen?.screenshot) return undefined;
    const places = findingIn(from, finding.id)?.occurrences.filter((place) => place.screen === id);
    return {
      screen,
      folder,
      label,
      marks: places?.map(({ area, severity }) => ({ area, severity })) ?? [],
    };
  };
  const earlier = sideOf(before, 'before/', t('compare.pictureBefore', names));
  const now = sideOf(report, '', t('compare.pictureAfter', names));
  const known = before && !report.screen.has(id) ? before : report;
  return (
    <section className={styles.pictures} aria-label={t('compare.pictures')}>
      {screens.length > 1 && (
        <div className={styles.controls}>
          <Segmented
            label={t('inspect.variant')}
            value={id}
            onValueChange={setChosen}
            segments={screens.map((screen) => ({
              value: screen,
              label: variantLabel(
                t,
                known,
                (report.screen.get(screen) ?? before?.screen.get(screen))!,
              ),
            }))}
          />
        </div>
      )}
      <div
        className={styles.canvas}
        data-pictures
        // Scrolls by keyboard as well, so it needs to be a tab stop.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label={t('compare.pictures')}
      >
        {(!earlier || !now) && before && (
          <p className={styles.note}>{t(now ? 'compare.onlyAfter' : 'compare.onlyBefore')}</p>
        )}
        <Slider key={id} before={earlier} after={now} />
      </div>
    </section>
  );
}

const findingIn = (report: Report | undefined, id: string): Finding | undefined =>
  report?.findings.find((finding) => finding.id === id);
const placesOf = (report: Report | undefined, { id }: Finding): string[] =>
  findingIn(report, id)?.occurrences.map(({ screen }: Occurrence) => screen) ?? [];
