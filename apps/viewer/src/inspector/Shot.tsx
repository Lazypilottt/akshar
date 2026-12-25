import { useEffect, useRef } from 'react';
import { useT } from '../i18n';
import { useReportSource } from '../report/context';
import type { Finding, Occurrence, Screen } from '../report/model';
import { engineName, languageName, nativeName } from '../report/names';
import { findingText } from '../report/say';
import { cx } from '../ui';
import styles from './Shot.module.css';

export interface Mark {
  finding: Finding;
  /** Position in the list of findings, shown on the picture and in the panel. */
  number: number;
  place: Occurrence;
  /** When browsers are compared: whether all of them have this finding. */
  everywhere?: boolean;
}

/** Scrolls the pictures until a mark is visible. A picture that just came starts there. */
export function showInPane(mark: Element, isNew = false) {
  const pane = mark.closest('[data-pictures]');
  if (!pane) return;
  const area = mark.getBoundingClientRect();
  const view = pane.getBoundingClientRect();
  if (area.top >= view.top && area.bottom <= view.bottom) return;
  // Only the pictures scroll. scrollIntoView would also move the page on small screens.
  const top = pane.scrollTop + area.top - view.top - view.height / 2 + area.height / 2;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  pane.scrollTo({ top, behavior: calm || isNew ? 'instant' : 'smooth' });
}

/** A screenshot with one outline per finding, at its exact place. */
export function Shot({
  screen,
  routeName,
  marks,
  selected,
  onSelect,
  actualSize,
  browser = false,
}: {
  screen: Screen;
  routeName: string;
  marks: Mark[];
  selected: string | undefined;
  onSelect: (finding: string) => void;
  actualSize: boolean;
  /** Names the browser in place of the language. */
  browser?: boolean;
}) {
  const t = useT();
  const { base } = useReportSource();
  const figure = useRef<HTMLElement>(null);
  useEffect(() => {
    const mark = figure.current?.querySelector('[aria-pressed="true"]');
    if (mark) showInPane(mark);
  }, [selected, screen.id]);
  const language = languageName(t, screen.language);
  const percent = (value: number, whole: number) => `${(value / whole) * 100}%`;
  return (
    <figure
      ref={figure}
      data-actual={actualSize || undefined}
      className={cx(styles.figure, actualSize && styles.actual, browser && styles.compared)}
    >
      <figcaption className={styles.caption}>
        {browser ? (
          <span>{engineName(screen.engine)}</span>
        ) : (
          <span lang={screen.language}>{nativeName(screen.language)}</span>
        )}
        {!browser && nativeName(screen.language) !== language && (
          <span className={styles.english}>{language}</span>
        )}
      </figcaption>
      <div
        className={styles.frame}
        style={{ width: screen.width, aspectRatio: `${screen.width} / ${screen.height}` }}
      >
        {/* Decoded in the background, a tall picture stays partly unpainted in Chromium. */}
        <img
          src={`${base}${screen.screenshot}`}
          width={screen.width}
          height={screen.height}
          alt={t(browser ? 'inspect.pictureIn' : 'inspect.picture', {
            ...{ screen: routeName, language, browser: engineName(screen.engine) },
          })}
          decoding="sync"
        />
        {marks.map(({ finding, number, place, everywhere }, index) => (
          <button
            key={`${finding.id} ${index}`}
            type="button"
            className={cx(styles.mark, styles[place.severity], everywhere && styles.everywhere)}
            aria-pressed={finding.id === selected}
            aria-label={`${number}. ${findingText(t, place.message).title}`}
            onClick={() => onSelect(finding.id)}
            style={{
              left: percent(place.area.x, screen.width),
              top: percent(place.area.y, screen.height),
              width: percent(place.area.width, screen.width),
              height: percent(place.area.height, screen.height),
            }}
          >
            <span className={styles.number}>{number}</span>
          </button>
        ))}
      </div>
      {screen.cropped && <p className={styles.note}>{t('inspect.cropped')}</p>}
    </figure>
  );
}
