import type { Shaping } from '@akshar/capture/schema';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n';
import type { Finding } from '../report/model';
import { Quote } from '../report/say';
import { Button, cx, EmptyState, IconButton, Segmented, Skeleton } from '../ui';
import { Dialog } from '../ui/Dialog';
import { arrange, changedKeys, type Syllable } from './layout';
import { Stage } from './Stage';
import { useShaping } from './useShaping';
import { codeOf, describeStep, isolate, showCharacter, showSyllable } from './words';
import styles from './Microscope.module.css';

/** Shows how a font builds one syllable of a finding, from the characters to the shapes. */
export function Microscope({
  finding,
  onClose,
  ...choice
}: Choice & { finding: Finding; onClose: () => void }) {
  const file = useShaping(finding.language);
  return <MicroscopeDialog {...{ file, finding, onClose, ...choice }} />;
}

interface Choice {
  /** The place of the syllable in the list of the finding. Anything else opens the main one. */
  chosen: string;
  /** From 0. */
  step: number;
  onChange: (syllable: string, step: number) => void;
}

export function MicroscopeDialog({
  file,
  onClose,
  ...props
}: Choice & {
  /** Undefined while it is loading, null when the report has none. */
  file: Shaping | null | undefined;
  finding: Finding;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <Dialog open wide title={t('micro.title')} onOpenChange={(open) => !open && onClose()}>
      {file === undefined ? <Loading /> : <Content file={file} {...props} />}
    </Dialog>
  );
}

function Loading() {
  const t = useT();
  return (
    <>
      <p role="status" className="visually-hidden">
        {t('micro.loading')}
      </p>
      <div className={styles.content}>
        <Skeleton height="var(--space-6)" width="var(--measure)" />
        <Skeleton height="var(--control)" width="var(--measure)" />
        <div className={styles.columns}>
          <div className={styles.view}>
            <Skeleton height="var(--stage-height)" />
            <Skeleton height="var(--control)" />
            <Skeleton height="var(--caption-height)" />
            <Skeleton height="var(--thumb-1)" />
          </div>
          <Skeleton height="var(--stage-height)" />
        </div>
      </div>
    </>
  );
}

function Content({
  file,
  finding,
  chosen,
  step,
  onChange,
}: Choice & { file: Shaping | null; finding: Finding }) {
  const t = useT();
  const entry = file?.findings[finding.id];
  if (!file || !entry) {
    return (
      <EmptyState title={t('micro.none')}>
        <p>{t('micro.noneText')}</p>
      </EmptyState>
    );
  }
  const at = entry.syllables[Number(chosen)] === undefined ? entry.start : Number(chosen);
  const syllable = file.syllables[entry.syllables[at]!]!;
  const isArabic = syllable.script === 'Arab';
  const font = syllable.font === undefined ? undefined : file.fonts[syllable.font];
  return (
    <div className={styles.content}>
      {font && (
        <p className={styles.intro}>
          {t.rich(isArabic ? 'micro.introJoined' : 'micro.intro', {
            font: <Quote>{font.family}</Quote>,
            text: <Quote lang={finding.language}>{isolate(finding.text)}</Quote>,
          })}
        </p>
      )}
      {entry.syllables.length > 1 && (
        <Segmented
          label={t(isArabic ? 'micro.joined' : 'micro.syllables')}
          dir={isArabic ? 'rtl' : 'ltr'}
          value={String(at)}
          onValueChange={(value) => onChange(value, 0)}
          segments={entry.syllables.map((index, place) => ({
            value: String(place),
            label: (
              <span lang={finding.language} className={styles.syllable}>
                {showSyllable(file.syllables[index]!.text)}
              </span>
            ),
          }))}
        />
      )}
      {syllable.steps.length === 0 ? (
        <EmptyState title={t('micro.unknownFont')}>
          <p>{t('micro.unknownFontText')}</p>
        </EmptyState>
      ) : (
        <Steps
          key={at}
          {...{ syllable, file }}
          language={finding.language}
          step={Math.min(syllable.steps.length - 1, Math.max(0, Math.trunc(step) || 0))}
          onStep={(next) => onChange(String(at), next)}
        />
      )}
    </div>
  );
}

/**
 * Text with marks on a dotted circle in it. The circle belongs to all scripts, so browsers draw it
 * with the text before it, and the mark then gets a second circle. In a box of its own it does not.
 */
function Sentence({ text }: { text: string }) {
  return (
    <p>
      {text.split(/(\u25cc\p{M}+)/u).map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className={styles.mark}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </p>
  );
}

/** How long a step stays while it plays. Long enough to read a sentence. */
const PLAY_MS = 2400;

function Steps({
  syllable,
  file,
  language,
  step,
  onStep,
}: {
  syllable: Syllable;
  file: Shaping;
  language: string;
  step: number;
  onStep: (step: number) => void;
}) {
  const t = useT();
  const id = useId();
  const [playing, setPlaying] = useState(false);
  const last = syllable.steps.length - 1;
  const arrangement = useMemo(() => arrange(syllable, file), [syllable, file]);
  const words = useMemo(
    () => syllable.steps.map((_, index) => describeStep(t, syllable, index)),
    [t, syllable],
  );
  const onNext = useRef(onStep);
  useEffect(() => {
    onNext.current = onStep;
  });
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      onNext.current(step + 1);
      if (step + 1 === last) setPlaying(false);
    }, PLAY_MS);
    return () => clearTimeout(timer);
  }, [playing, step, last]);

  const go = (to: number) => {
    setPlaying(false);
    onStep(to);
  };
  const play = () => {
    if (step === last) onStep(0);
    setPlaying(!playing);
  };
  const { title, text, rules } = words[step]!;
  const changed = changedKeys(syllable, step);
  const { glyphs } = syllable.steps[step]!;
  const active = new Set(glyphs.filter(({ key }) => changed.has(key)).flatMap(({ of }) => of));
  const position = { step: step + 1, n: last + 1, title };
  const shapes = glyphs
    .map(({ of }) => of.map((at) => showCharacter(syllable.characters[at]!.char)).join('+') || '◌')
    .join(', ');
  return (
    <div className={styles.columns}>
      <div className={styles.view}>
        <Stage
          {...{ arrangement, file, step }}
          joinerOf={(at) => showCharacter(syllable.characters[at]!.char)}
          label={t('micro.stage', { ...position, shapes })}
        />
        <div className={styles.controls}>
          <Button variant="primary" onClick={play}>
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {t(playing ? 'micro.pause' : 'micro.play')}
          </Button>
          <IconButton
            label={t('micro.previous')}
            disabled={step === 0}
            onClick={() => go(step - 1)}
          >
            <ChevronLeft />
          </IconButton>
          <input
            type="range"
            className={styles.slider}
            min={0}
            max={last}
            value={step}
            aria-label={t('micro.step')}
            aria-valuetext={t('micro.stepOf', position)}
            onChange={(event) => go(Number(event.target.value))}
          />
          <IconButton label={t('micro.next')} disabled={step === last} onClick={() => go(step + 1)}>
            <ChevronRight />
          </IconButton>
        </div>
        <div className={styles.caption} role="status">
          <h3>{t('micro.stepOf', position)}</h3>
          <Sentence text={text} />
          {rules.length > 0 && (
            <p className={styles.rules}>
              {t('micro.rules', { n: rules.length })}{' '}
              {rules.map((rule) => (
                <code key={rule} translate="no">
                  {rule}
                </code>
              ))}
            </p>
          )}
        </div>
        <section aria-labelledby={`${id}-characters`}>
          <h3 id={`${id}-characters`} className={styles.heading}>
            {t('micro.characters')}
          </h3>
          <ul className={styles.characters} dir={syllable.script === 'Arab' ? 'rtl' : 'ltr'}>
            {syllable.characters.map(({ char, role, missing }, index) => (
              <li key={index} className={cx(styles.character, active.has(index) && styles.active)}>
                <span lang={language} className={styles.letter}>
                  {showCharacter(char)}
                </span>
                <span>
                  <code translate="no">{codeOf(char)}</code>
                  <span className={styles.role}>
                    {t(`role.${role}`)}
                    {missing && `, ${t('micro.missing')}`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section aria-labelledby={`${id}-steps`}>
        <h3 id={`${id}-steps`} className={styles.heading}>
          {t('micro.steps')}
        </h3>
        <ol className={styles.steps}>
          {words.map((item, index) => (
            <li key={index}>
              <button
                type="button"
                className={styles.step}
                aria-current={index === step ? 'step' : undefined}
                onClick={() => go(index)}
              >
                <span className={styles.number}>{index + 1}</span>
                {item.title}
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
