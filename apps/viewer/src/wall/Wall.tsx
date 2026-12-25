import { Link } from '@tanstack/react-router';
import { useVirtualizer } from '@tanstack/react-virtual';
import { SEVERITIES, THUMBNAIL_WIDTH, thumbnailShape } from '@akshar/capture/kinds';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { useT } from '../i18n';
import { useReport, useReportSource } from '../report/context';
import { variantName, type Cell, type Report, type WallRow } from '../report/model';
import type { Search } from '../report/filters';
import { findingText, languageName, nativeName } from '../report/names';
import { CloseUp } from '../report/CloseUp';
import { cx, Preview, SeverityMark } from '../ui';
import styles from './Wall.module.css';

/** The cell that was used last, so that the wall is where the reader left it. */
let lastCell = { row: 0, column: 0 };

export const ZOOM_LEVELS = 5;
/** Up to this level the pictures are too small for numbers and outlines. */
const SMALL = 1;
/** Up to this level outlines are thin, because the text below them is tiny. */
const THIN = 3;

export function Wall({
  languages,
  rows,
  zoom,
  search,
}: {
  languages: string[];
  rows: WallRow[];
  zoom: number;
  search: Search;
}) {
  const t = useT();
  const report = useReport();
  const { run } = report;
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() => ({
    row: Math.min(lastCell.row, rows.length - 1),
    column: Math.min(lastCell.column, languages.length - 1),
  }));
  const moving = useRef(false);

  const shape = useMemo(() => {
    const first = rows.flatMap((row) => row.cells).find((cell) => cell.screen)?.screen;
    const viewport = run.viewports.find((item) => item.name === first?.viewport);
    return viewport ? thumbnailShape(viewport) : 4 / 3;
  }, [rows, run]);

  // The compiler leaves this component alone, which is right: the list changes while scrolling.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 200,
    overscan: 2,
    getItemKey: (index) => rows[index]!.route.id,
  });
  // Another zoom level changes the height of every row.
  useEffect(() => virtual.measure(), [virtual, zoom, shape]);

  const current = {
    row: Math.min(active.row, rows.length - 1),
    column: Math.min(active.column, languages.length - 1),
  };
  const items = virtual.getVirtualItems();
  useEffect(() => {
    if (current.row > 0) virtual.scrollToIndex(current.row, { align: 'center' });
    // Only once, when the reader comes back to the wall.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!moving.current) return;
    const cell = scroller.current?.querySelector<HTMLElement>(
      `[data-cell="${current.row} ${current.column}"]`,
    );
    if (!cell) return; // Not drawn yet: this effect runs again once it is.
    moving.current = false;
    cell.focus({ preventScroll: true });
    cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const page = 4;
    const move: Record<string, [row: number, column: number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      PageUp: [-page, 0],
      PageDown: [page, 0],
      Home: [0, -languages.length],
      End: [0, languages.length],
    };
    const step = move[event.key];
    if (!step) return;
    event.preventDefault();
    const clamp = (value: number, max: number) => Math.min(Math.max(0, value), max);
    const next = {
      row: clamp(current.row + step[0], rows.length - 1),
      column: clamp(current.column + step[1], languages.length - 1),
    };
    moving.current = true;
    lastCell = next;
    setActive(next);
    virtual.scrollToIndex(next.row, { align: 'auto' });
  }

  return (
    <div
      ref={scroller}
      className={cx(styles.scroller, zoom <= SMALL && styles.small, zoom <= THIN && styles.thin)}
      style={
        {
          '--thumb': `var(--thumb-${zoom})`,
          '--shape': 1 / shape,
          '--columns': languages.length,
        } as CSSProperties
      }
    >
      <p id="wall-hint" className="visually-hidden">
        {t('wall.hint')}
      </p>
      {/* The grid pattern of ARIA: one tab stop, and arrow keys inside. */}
      <div
        role="grid"
        tabIndex={-1}
        aria-label={t('wall.grid')}
        aria-describedby="wall-hint"
        aria-rowcount={rows.length + 1}
        aria-colcount={languages.length}
        className={styles.grid}
        onKeyDown={onKeyDown}
      >
        <div role="row" aria-rowindex={1} className={styles.head}>
          {languages.map((language) => (
            <div key={language} role="columnheader" className={styles.language}>
              <span lang={language} className={styles.native}>
                {nativeName(language)}
              </span>
              <span className={styles.english}>
                {language === run.sourceLanguage ? t('wall.source') : languageName(language)}
              </span>
            </div>
          ))}
        </div>
        <div role="presentation" style={{ height: virtual.getTotalSize() }} className={styles.body}>
          {items.map((item) => {
            const row = rows[item.index]!;
            return (
              <div
                key={item.key}
                ref={virtual.measureElement}
                data-index={item.index}
                role="row"
                aria-rowindex={item.index + 2}
                className={styles.row}
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <div role="rowheader" className={styles.caption}>
                  <span className={styles.name}>{row.route.name}</span>
                  <span className={styles.counts}>
                    {SEVERITIES.filter((name) => row.counts[name] > 0).map((name) => (
                      <span key={name} className={styles.count}>
                        <SeverityMark tone={name} />
                        {row.counts[name]}
                        <span className="visually-hidden">{t(`severity.${name}`)}</span>
                      </span>
                    ))}
                  </span>
                </div>
                {row.cells.map((cell, column) => (
                  <div key={cell.language} role="gridcell" className={styles.cell}>
                    <WallCell
                      cell={cell}
                      row={row}
                      report={report}
                      shape={1 / shape}
                      search={search}
                      position={`${item.index} ${column}`}
                      tabbable={item.index === current.row && column === current.column}
                      onUse={() => {
                        lastCell = { row: item.index, column };
                        setActive(lastCell);
                      }}
                    />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function WallCell({
  cell,
  row,
  report,
  shape,
  search,
  position,
  tabbable,
  onUse,
}: {
  cell: Cell;
  row: WallRow;
  report: Report;
  /** Width divided by height of the picture. */
  shape: number;
  search: Search;
  position: string;
  tabbable: boolean;
  onUse: () => void;
}) {
  const t = useT();
  const { base } = useReportSource();
  const { language, screen, findings, severity } = cell;
  const names = { screen: row.route.name, language: languageName(language) };
  const missing = screen?.status !== 'ok';
  const isSource = language === report.run.sourceLanguage;
  const label = missing
    ? t('wall.cellFailed', names)
    : severity
      ? t('wall.cell', {
          ...{ ...names, n: findings.length },
          severity: t(`severity.${severity}`).toLocaleLowerCase(),
        })
      : t(isSource ? 'wall.cellSource' : cell.matches ? 'wall.cellClean' : 'wall.cellOther', names);

  // A finding may only happen on another variant than the one in the picture.
  const first = findings[0]?.occurrences.find((place) => place.screen === screen?.id);
  const target = first ? screen : report.screen.get(findings[0]?.occurrences[0]?.screen ?? '');
  const variant = target ?? screen;
  const link = (
    <Link
      to="/screen/$route/$language"
      params={{ route: cell.route, language }}
      search={{
        ...search,
        ...(variant && { variant: variantName(variant) }),
        ...(findings[0] && { finding: findings[0].id }),
      }}
      className={cx(
        styles.picture,
        severity && styles[severity],
        missing && styles.missing,
        !cell.matches && !isSource && styles.faded,
      )}
      aria-label={label}
      data-cell={position}
      tabIndex={tabbable ? 0 : -1}
      onFocus={onUse}
    >
      {missing ? (
        <span className={styles.note}>{t('wall.failed')}</span>
      ) : (
        <img
          src={`${base}thumbs/${screen.id}.webp`}
          alt=""
          width={THUMBNAIL_WIDTH}
          height={THUMBNAIL_WIDTH / shape}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      )}
      {screen && screen === target && (
        <svg
          aria-hidden="true"
          className={styles.places}
          viewBox={`0 0 ${screen.width} ${screen.width / shape}`}
        >
          {findings
            .flatMap((finding) => finding.occurrences)
            .filter((place) => place.screen === screen.id)
            .map(({ area, severity: tone }, index) => (
              <rect key={index} {...area} className={styles[tone]} />
            ))}
        </svg>
      )}
      {severity && (
        <span className={styles.badge}>
          <SeverityMark tone={severity} />
          <span className={styles.number}>{findings.length}</span>
        </span>
      )}
    </Link>
  );
  if (findings.length === 0) return link;
  return (
    <Preview trigger={link}>
      <CellPreview cell={cell} title={`${names.screen}, ${names.language}`} report={report} />
    </Preview>
  );
}

const SHOWN = 3;

export function CellPreview({
  cell,
  title,
  report,
}: {
  cell: Cell;
  title: string;
  report: Report;
}) {
  const t = useT();
  const [worst] = cell.findings;
  const place = worst?.occurrences[0];
  const screen = place && report.screen.get(place.screen);
  return (
    <div className={styles.preview}>
      <p className={styles.previewTitle}>{title}</p>
      {screen && place && (
        <CloseUp
          screen={screen}
          area={place.area}
          tone={place.severity}
          label={t('inspect.closeUpText', { text: worst.text })}
        />
      )}
      <ul className={styles.list}>
        {cell.findings.slice(0, SHOWN).map((finding) => (
          <li key={finding.id}>
            <SeverityMark tone={finding.severity} />
            <span>{findingText(finding.message).title}</span>
          </li>
        ))}
      </ul>
      {cell.findings.length > SHOWN && (
        <p className={styles.more}>{t('wall.more', { n: cell.findings.length - SHOWN })}</p>
      )}
    </div>
  );
}

/** The wall before its data is there, in the same places. */
export function WallSkeleton() {
  return (
    <div
      aria-hidden="true"
      className={styles.scroller}
      style={{ '--thumb': 'var(--thumb-3)' } as CSSProperties}
    >
      <div className={styles.skeletonBar}>
        <span className={styles.skeletonField} />
        <span className={styles.skeletonText} />
      </div>
      <div className={styles.skeletons}>
        {Array.from({ length: 40 }, (_, index) => (
          <span key={index} className={styles.skeleton} />
        ))}
      </div>
    </div>
  );
}
