import { Link } from '@tanstack/react-router';
import { SEVERITIES, stripName, thumbnailShape, type ThumbnailWidth } from '@akshar/capture/kinds';
import type { ReactNode } from 'react';
import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type Ref,
} from 'react';
import { colour, onThemeChange, pixels } from '../design/tokens';
import { useT } from '../i18n';
import { useReport, useReportSource } from '../report/context';
import { variantName, type Cell, type Report, type WallRow } from '../report/model';
import type { Search } from '../report/filters';
import { languageName, nativeName } from '../report/names';
import { Quote, sayFinding } from '../report/say';
import { CloseUp } from '../report/CloseUp';
import { cx, Preview, SeverityMark } from '../ui';
import { Camera } from './camera';
import { createLayout, linesOf, rowTop, visibleRows, type View, type WallLayout } from './layout';
import { pictureUrl, placeIn, widthFor } from './pictures';
import type { Look, Tile, WallCanvas } from './WallCanvas';
import styles from './Wall.module.css';

/** Where the reader was, so that the wall opens there again. */
let lastCell = { row: 0, column: 0 };
let lastPlace = { x: 0, y: 0 };

/** Rows of links outside of the window, so that fast scrolling finds them there. */
const EXTRA_ROWS = 1;
/** How far one press of a zoom button goes. */
const ZOOM_STEP = 1.4;

/** The canvas comes this long after the first pictures. */
const CANVAS_AFTER_MS = 100;

/**
 * Whether WebGL runs on a graphics card. Without one the processor would have to draw the canvas,
 * which is slower than letting the page show the pictures.
 */
function hasGraphicsCard(): boolean {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  // Chromium does not count its own software drawing as slow, but it says what it is.
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(names && gl.getParameter(names.UNMASKED_RENDERER_WEBGL));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/SwiftShader|llvmpipe|softpipe|software|basic render/i.test(name);
}

export interface WallHandle {
  zoom: (direction: 1 | -1) => void;
}

const wallMetrics = () => ({
  padding: pixels('--space-4'),
  head: pixels('--wall-head'),
  gapX: pixels('--space-3'),
  gapY: pixels('--space-5'),
});

const wallLook = (): Look => ({
  background: colour('--bg'),
  empty: colour('--bg-sunken'),
  marks: {
    critical: colour('--mark-critical'),
    serious: colour('--mark-serious'),
    minor: colour('--mark-minor'),
  },
  faded: pixels('--faded'),
});

/** The heights of the names above the rows. Long names need more than one line. */
function captionHeights(rows: WallRow[], width: number): number[] {
  const context = document.createElement('canvas').getContext('2d');
  const style = getComputedStyle(document.body);
  if (context) {
    context.font = `${style.getPropertyValue('--weight-bold')} ${style.fontSize} ${style.fontFamily}`;
  }
  const measure = (text: string) => context?.measureText(text).width ?? 0;
  const line = pixels('--wall-line');
  const around = 2 * pixels('--space-2');
  const count = pixels('--space-12');
  return rows.map(({ route, counts }) => {
    const shown = SEVERITIES.filter((name) => counts[name] > 0).length;
    const room = width - 2 * pixels('--space-4') - shown * count;
    return around + line * linesOf(route.name, Math.max(line, room), measure);
  });
}

/** What the canvas has to know about a cell. */
function tileOf(cell: Cell, { run, screen: screens }: Report, shape: number): Tile | undefined {
  const { screen, findings } = cell;
  if (screen?.status !== 'ok') return undefined;
  const columns = [run.sourceLanguage, ...run.languages];
  const shown = shownScreen(cell, screens);
  return {
    ...{ screen: screen.id, strip: stripName(screen) },
    ...{ column: columns.indexOf(cell.language), columns: columns.length },
    faded: isFaded(cell, run.sourceLanguage),
    marks:
      shown !== screen
        ? []
        : findings
            .flatMap((finding) => finding.occurrences)
            .filter((place) => place.screen === screen.id)
            .filter((place) => place.area.y < screen.width * shape)
            .map(({ area, severity }) => ({
              ...{ x: area.x / screen.width, y: area.y / screen.width, severity },
              ...{ width: area.width / screen.width, height: area.height / screen.width },
            })),
  };
}

const isFaded = (cell: Cell, sourceLanguage: string) =>
  !cell.matches && cell.language !== sourceLanguage;

/** The screen of the worst finding, which may be another variant than the one in the picture. */
function shownScreen({ screen, findings: [worst] }: Cell, screens: Report['screen']) {
  if (worst?.occurrences.some((place) => place.screen === screen?.id)) return screen;
  return screens.get(worst?.occurrences[0]?.screen ?? '');
}

export function Wall({
  languages,
  rows,
  thumb,
  limits,
  onZoom,
  search,
  ref,
}: {
  languages: string[];
  rows: WallRow[];
  /** The width of a picture, in pixels. */
  thumb: number;
  limits: { smallest: number; largest: number };
  /** Called when the reader has zoomed. */
  onZoom: (thumb: number) => void;
  search: Search;
  ref?: Ref<WallHandle>;
}) {
  const t = useT();
  const report = useReport();
  const { run } = report;
  const { base } = useReportSource();
  const root = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const camera = useRef<Camera>(null);
  const canvas = useRef<WallCanvas>(null);
  /** Whether the canvas shows the pictures. Otherwise the links do. */
  const [drawn, setDrawn] = useState(false);
  const [width, setWidth] = useState(() => document.documentElement.clientWidth);
  const [active, setActive] = useState(lastCell);
  /** The cell that gets the focus as soon as it is on the page. */
  const goal = useRef<{ row: number; column: number }>(null);

  const shape = useMemo(() => {
    const first = rows.flatMap((row) => row.cells).find((cell) => cell.screen)?.screen;
    const viewport = run.viewports.find((item) => item.name === first?.viewport);
    return viewport ? thumbnailShape(viewport) : 4 / 3;
  }, [rows, run]);
  const layout = useMemo(
    () =>
      createLayout(wallMetrics(), {
        ...{ columns: languages.length, shape },
        captions: captionHeights(rows, width),
      }),
    [languages, shape, rows, width],
  );
  const tiles = useMemo(
    () => rows.map((row) => row.cells.map((cell) => tileOf(cell, report, shape))),
    [rows, report, shape],
  );
  const [range, setRange] = useState(() =>
    visibleRows(layout, { ...lastPlace, width, height: innerHeight, thumb }, EXTRA_ROWS),
  );
  const current = {
    row: Math.min(active.row, rows.length - 1),
    column: Math.min(active.column, languages.length - 1),
  };

  /** Rows get their sizes here and not from React, which would be too slow for every frame. */
  const placeRows = useEffectEvent((view: View) => {
    const columns = `repeat(${layout.columns}, ${view.thumb}px)`;
    head.current!.style.gridTemplateColumns = columns;
    for (const row of layer.current!.children as Iterable<Element> as Iterable<HTMLElement>) {
      const top = rowTop(layout, Number(row.dataset['row']), view.thumb);
      row.style.transform = `translateY(${top}px)`;
      row.style.gridTemplateColumns = columns;
      (row.firstElementChild as HTMLElement).style.transform = `translateX(${view.x}px)`;
    }
  });

  /** Moves everything that can be seen, in one frame. */
  const onFrame = useEffectEvent((view: View) => {
    if (!frame.current || !layer.current || !head.current) return;
    lastPlace = view;
    frame.current.dataset['size'] =
      view.thumb < 72 ? 'small' : view.thumb < 160 ? 'medium' : 'large';
    layer.current.style.transform = `translate(${-view.x}px, ${-view.y}px)`;
    head.current.style.transform = `translateX(${-view.x}px)`;
    placeRows(view);
    const next = visibleRows(layout, view, EXTRA_ROWS);
    if (next.first !== range.first || next.last !== range.last) setRange(next);
    if (!canvas.current) return;
    const complete = canvas.current.draw(layout, tiles, view);
    if (complete && !drawn) setDrawn(true);
    frame.current.toggleAttribute('data-pending', canvas.current.waiting);
  });
  const onRest = useEffectEvent((view: View) => onZoom(view.thumb));
  const firstView = useEffectEvent(() => ({ layout, thumb, limits, place: lastPlace, current }));

  useLayoutEffect(() => {
    const { place, current: cell, ...options } = firstView();
    const scroller = root.current!;
    const made = new Camera({ scroller, content: content.current!, ...options, onFrame, onRest });
    camera.current = made;
    scroller.scrollTo({ left: place.x, top: place.y, behavior: 'instant' });
    if (cell.row > 0) made.show(cell.row, cell.column);
    const observer = new ResizeObserver(() => {
      made.resize();
      setWidth(scroller.clientWidth);
    });
    observer.observe(scroller);
    return () => {
      observer.disconnect();
      made.destroy();
    };
  }, []);
  useLayoutEffect(() => camera.current?.setLayout(layout), [layout, tiles]);
  // Rows that have just appeared.
  useLayoutEffect(() => placeRows(camera.current!.view));
  useLayoutEffect(() => {
    // The address has whole pixels. A smaller difference is not worth a jump.
    if (Math.abs((camera.current?.view.thumb ?? thumb) - thumb) >= 1) camera.current?.zoomTo(thumb);
  }, [thumb]);
  useImperativeHandle(ref, () => ({
    zoom: (direction) => {
      const now = camera.current?.view.thumb ?? thumb;
      // Zero when the reader wants less motion.
      const duration = parseFloat(getComputedStyle(document.body).getPropertyValue('--slow'));
      camera.current?.zoomTo(now * ZOOM_STEP ** direction, { duration });
    },
  }));

  useLayoutEffect(() => {
    let gone = false;
    let made: WallCanvas | undefined;
    frame.current?.toggleAttribute('data-pending', true);
    const giveUp = () => {
      canvas.current = null;
      frame.current?.toggleAttribute('data-pending', false);
      setDrawn(false);
      made?.destroy();
      made = undefined;
    };
    const start = async () => {
      if (!hasGraphicsCard()) return giveUp();
      const { WallCanvas } = await import('./WallCanvas');
      if (gone) return;
      const { width: wide = 1, height = 1 } = camera.current?.view ?? {};
      const onChange = () => camera.current?.refresh();
      made = await WallCanvas.create({ base, look: wallLook(), width: wide, height, onChange });
      if (gone) return giveUp();
      made.canvas.addEventListener('webglcontextlost', giveUp);
      made.canvas.ariaHidden = 'true';
      frame.current?.prepend(made.canvas);
      canvas.current = made;
      onChange();
    };
    // After everything that the reader waits for. When it fails, the links go on showing the pictures.
    const timer = setTimeout(() => void start().catch(giveUp), CANVAS_AFTER_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
      giveUp();
    };
  }, [base]);
  useEffect(
    () =>
      onThemeChange(() => {
        if (canvas.current) canvas.current.look = wallLook();
        camera.current?.refresh();
      }),
    [],
  );

  useEffect(() => {
    if (!goal.current) return;
    const { row, column } = goal.current;
    const cell = layer.current?.querySelector<HTMLElement>(`[data-cell="${row} ${column}"]`);
    if (!cell) return;
    goal.current = null;
    cell.focus({ preventScroll: true });
  });

  useEffect(() => {
    lastCell = active;
  }, [active]);

  const onUse = useCallback((row: number, column: number, byKeyboard: boolean) => {
    setActive({ row, column });
    if (byKeyboard) camera.current?.show(row, column);
  }, []);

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
    goal.current = next;
    setActive(next);
    camera.current?.show(next.row, next.column);
  }

  const last = Math.min(range.last, rows.length - 1);
  const shown = Array.from(
    { length: Math.max(0, last - range.first + 1) },
    (_, i) => range.first + i,
  );
  // The row with the tab stop is always there, also when the reader has scrolled away from it.
  if (current.row < range.first) shown.unshift(current.row);
  else if (current.row > last) shown.push(current.row);

  return (
    <div ref={root} className={styles.scroller}>
      <p id="wall-hint" className="visually-hidden">
        {t('wall.hint')}
      </p>
      <div ref={content} className={styles.content}>
        <div ref={frame} className={cx(styles.window, drawn && styles.drawn)}>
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
            <div role="presentation" className={styles.top}>
              <div ref={head} role="row" aria-rowindex={1} className={styles.head}>
                {languages.map((language) => (
                  <div key={language} role="columnheader" className={styles.language}>
                    <span lang={language} className={styles.native}>
                      {nativeName(language)}
                    </span>
                    <span className={styles.english}>
                      {language === run.sourceLanguage
                        ? t('wall.source')
                        : languageName(t, language)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div ref={layer} role="presentation" className={styles.layer}>
              {shown.map((index) => (
                <Row
                  key={rows[index]!.route.id}
                  row={rows[index]!}
                  index={index}
                  layout={layout}
                  report={report}
                  search={search}
                  thumb={drawn ? undefined : thumb}
                  tabStop={index === current.row ? current.column : undefined}
                  onUse={onUse}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Only rows that appear or change are drawn again, because that happens while scrolling. */
const Row = memo(function Row({
  row,
  index,
  layout,
  report,
  search,
  thumb,
  tabStop,
  onUse,
}: {
  row: WallRow;
  index: number;
  layout: WallLayout;
  report: Report;
  search: Search;
  /** The width of a picture, when the links show the pictures. */
  thumb: number | undefined;
  /** The column that the Tab key stops at. */
  tabStop: number | undefined;
  onUse: (row: number, column: number, byKeyboard: boolean) => void;
}) {
  const t = useT();
  return (
    <div role="row" aria-rowindex={index + 2} data-row={index} className={styles.row}>
      <div
        role="rowheader"
        className={styles.caption}
        style={{ height: `${layout.captions[index]}px` }}
      >
        <span className={styles.name} translate="no">
          {row.route.name}
        </span>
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
            shape={layout.shape}
            thumb={thumb}
            search={search}
            position={`${index} ${column}`}
            tabbable={column === tabStop}
            onUse={(byKeyboard) => onUse(index, column, byKeyboard)}
          />
        </div>
      ))}
    </div>
  );
});

function WallCell({
  cell,
  row,
  report,
  shape,
  thumb,
  search,
  position,
  tabbable,
  onUse,
}: {
  cell: Cell;
  row: WallRow;
  report: Report;
  /** Height divided by width of the picture. */
  shape: number;
  thumb: number | undefined;
  search: Search;
  position: string;
  tabbable: boolean;
  onUse: (byKeyboard: boolean) => void;
}) {
  const t = useT();
  const { language, screen, findings, severity } = cell;
  const names = { screen: row.route.name, language: languageName(t, language) };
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

  const variant = shownScreen(cell, report.screen) ?? screen;
  const link = (
    <Link
      to="/screen/$route/$language"
      params={{ route: cell.route, language }}
      search={{
        ...search,
        ...(variant && { variant: variantName(variant) }),
        ...(findings[0] && { finding: findings[0].id }),
      }}
      className={cx(styles.picture, severity && styles[severity], missing && styles.missing)}
      aria-label={label}
      data-cell={position}
      style={{ aspectRatio: 1 / shape }}
      tabIndex={tabbable ? 0 : -1}
      onFocus={(event) => onUse(event.currentTarget.matches(':focus-visible'))}
    >
      {missing && <span className={styles.note}>{t('wall.failed')}</span>}
      {!missing && thumb !== undefined && (
        <PagePicture cell={cell} report={report} shape={shape} thumb={thumb} />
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
      <CellPreview
        cell={cell}
        title={t.rich('inspect.title', { ...names, screen: <Quote>{names.screen}</Quote> })}
        report={report}
      />
    </Preview>
  );
}

/** The picture without the canvas. */
function PagePicture({
  cell,
  report,
  shape,
  thumb,
}: {
  cell: Cell;
  report: Report;
  shape: number;
  thumb: number;
}) {
  const { base } = useReportSource();
  const width = widthFor(thumb * devicePixelRatio);
  const [shown, setShown] = useState<ThumbnailWidth>();
  const tile = tileOf(cell, report, shape);
  if (!tile) return null;
  // A small picture comes first, because it is there in a third of the time. After that, the old
  // size stays until the new one is there.
  const sizes =
    shown === undefined ? [widthFor((thumb * devicePixelRatio) / 2)] : [...new Set([shown, width])];
  return (
    <span aria-hidden="true" className={cx(styles.page, tile.faded && styles.faded)}>
      {sizes.map((size) => {
        const { left, total } = placeIn(tile, size);
        return (
          <img
            key={size}
            src={pictureUrl(base, tile, size)}
            alt=""
            className={styles.image}
            style={{ width: `${(total / size) * 100}%`, left: `${(-left / size) * 100}%` }}
            // The next size waits until this one has been painted, so that they do not compete.
            onLoad={() => requestAnimationFrame(() => setTimeout(() => setShown(size)))}
          />
        );
      })}
      <svg className={styles.places} viewBox={`0 0 1 ${shape}`}>
        {tile.marks.map(({ severity, ...area }, index) => (
          <rect key={index} {...area} className={styles[severity]} />
        ))}
      </svg>
    </span>
  );
}

const SHOWN = 3;

export function CellPreview({
  cell,
  title,
  report,
}: {
  cell: Cell;
  title: ReactNode;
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
            <span>{sayFinding(t, finding.message).title}</span>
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
