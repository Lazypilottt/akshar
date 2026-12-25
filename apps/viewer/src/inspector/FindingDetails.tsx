import { printRule } from '@akshar/fixer/print';
import { LANGUAGES } from '@akshar/script/languages';
import { Microscope } from 'lucide-react';
import { useT } from '../i18n';
import { CloseUp, CloseUpSkeleton } from '../report/CloseUp';
import type { Finding, Occurrence, Rect, Report, Screen } from '../report/model';
import { languageName, variantLabel } from '../report/names';
import { sayFinding, sayReason } from '../report/say';
import { Badge, Button, CodeBlock, CopyField } from '../ui';
import styles from './FindingDetails.module.css';
import { Shorter } from './Shorter';

/** Texts without a letter of an Indian script have nothing for the Microscope. */
const INDIAN = new RegExp(
  `[${LANGUAGES.map((item) => `\\p{Script=${item.script}}`).join('')}]`,
  'u',
);

/** Everything about one finding: cause, fix, both languages close up, and where to find it. */
export function FindingDetails({
  finding,
  place,
  screen,
  source,
  report,
  onVariant,
  onMicroscope,
}: {
  finding: Finding;
  /** Where it happens on this screen, or undefined when it does not. */
  place: Occurrence | undefined;
  screen: Screen;
  /** The same text on the screen in the source language. */
  source: { screen: Screen; area: Rect } | 'loading' | undefined;
  report: Report;
  onVariant: (screen: Screen) => void;
  onMicroscope: () => void;
}) {
  const t = useT();
  const { cause, fix } = sayFinding(t, place?.message ?? finding.message);
  const css = report.css.get(finding.id);
  const shorter = report.shorter.get(finding.id);
  const others = [...new Set(finding.occurrences.map((item) => item.screen))]
    .filter((id) => id !== screen.id)
    .map((id) => report.screen.get(id)!);
  return (
    <div className={styles.details}>
      <div className={styles.labels}>
        <Badge tone={finding.severity}>{t(`severity.${finding.severity}`)}</Badge>
        <span>{t(`kind.${finding.class}`)}</span>
      </div>
      {!place && <p className={styles.elsewhere}>{t('inspect.here')}</p>}
      <p>{cause}</p>
      <div className={styles.fix}>
        <h3>{t('inspect.fix')}</h3>
        <p>{fix}</p>
        {css && (
          <div className={styles.css}>
            <h4>{t('fix.css')}</h4>
            <CodeBlock
              code={css.rules.map(printRule).join('\n')}
              label={t('fix.copy')}
              copied={t('fix.copied')}
            />
            {css.reasons.map((reason) => (
              <p key={reason.id}>{sayReason(t, reason)}</p>
            ))}
          </div>
        )}
      </div>
      {place && (
        <div className={styles.closeUps}>
          {source === 'loading' && (
            <figure data-pending>
              <CloseUpSkeleton area={place.area} />
              <figcaption>{languageName(t, report.run.sourceLanguage)}</figcaption>
            </figure>
          )}
          {source && source !== 'loading' && (
            <figure>
              <CloseUp
                screen={source.screen}
                area={source.area}
                label={t('inspect.closeUpText', { text: finding.sourceText ?? '' })}
              />
              <figcaption>{languageName(t, source.screen.language)}</figcaption>
            </figure>
          )}
          <figure>
            <CloseUp
              screen={screen}
              area={place.area}
              tone={place.severity}
              label={t('inspect.closeUpText', { text: finding.text })}
            />
            <figcaption>{languageName(t, screen.language)}</figcaption>
          </figure>
        </div>
      )}
      {INDIAN.test(finding.text) && (
        <Button className={styles.microscope} onClick={onMicroscope}>
          <Microscope aria-hidden="true" />
          {t('micro.open')}
        </Button>
      )}
      {shorter && <Shorter fix={shorter} report={report} />}
      <dl className={styles.facts}>
        <dt>{t(report.run.mode === 'pseudo' ? 'inspect.stressText' : 'inspect.text')}</dt>
        <dd lang={finding.language} translate="no">
          {finding.text}
        </dd>
        {finding.sourceText !== undefined && (
          <>
            <dt>
              {t('inspect.sourceText', { language: languageName(t, report.run.sourceLanguage) })}
            </dt>
            <dd lang={report.run.sourceLanguage} translate="no">
              {finding.sourceText}
            </dd>
          </>
        )}
        {finding.key !== undefined && (
          <>
            <dt>{t('inspect.key')}</dt>
            <dd>
              <code translate="no">{finding.key}</code>
            </dd>
          </>
        )}
        {finding.code && (
          <>
            <dt>{t('code.place')}</dt>
            <dd>
              <CopyField
                text={`${finding.code.file}:${finding.code.line}`}
                href={finding.code.url}
                label={t('code.copy')}
                copied={t('code.copied')}
              />
            </dd>
          </>
        )}
        <dt>{t('inspect.selector')}</dt>
        <dd>
          <CopyField
            text={finding.selector}
            label={t('inspect.copy')}
            copied={t('inspect.copied')}
          />
        </dd>
        <dt>{t('finding.id')}</dt>
        <dd>
          <CopyField text={finding.id} label={t('finding.copy')} copied={t('finding.copied')} />
        </dd>
        {others.length > 0 && (
          <>
            <dt>{t('inspect.also')}</dt>
            <dd className={styles.others}>
              {others.map((other) => (
                <button key={other.id} type="button" onClick={() => onVariant(other)}>
                  {variantLabel(t, report, other)}
                </button>
              ))}
            </dd>
          </>
        )}
      </dl>
    </div>
  );
}
