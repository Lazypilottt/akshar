import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { pairTexts } from '@akshar/checkers/pair';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Microscope } from '../app/lazy';
import { Page } from '../app/Page';
import { keysFor, useShortcuts } from '../app/shortcuts';
import { useSearchState } from '../app/useSearchState';
import { useT } from '../i18n';
import { useCapture, useReport } from '../report/context';
import { validateSearch, withoutMicroscope, withValue } from '../report/filters';
import {
  filterFindings,
  inEveryBrowser,
  onlyIn,
  variantName,
  variantsOf,
  type Finding,
  type Screen,
} from '../report/model';
import { engineName, engineNames, languageName, routeName, sizeLabel } from '../report/names';
import { Quote, sayFinding } from '../report/say';
import {
  Badge,
  cx,
  EmptyState,
  ErrorState,
  IconButton,
  Segmented,
  SeverityMark,
  SplitPane,
} from '../ui';
import { FindingDetails } from './FindingDetails';
import { Shot, type Mark } from './Shot';
import styles from './Inspector.module.css';

export function Inspector() {
  const t = useT();
  const report = useReport();
  const { run } = report;
  const { route = '', language = '' } = useParams({ strict: false });
  const navigate = useNavigate();
  const { search, filters, setSearch } = useSearchState();
  const [actualSize, setActualSize] = useState(false);

  // Moving to the next finding walks through what the filters leave, screen after screen.
  const findings = useMemo(() => filterFindings(report, filters), [report, filters]);
  const variants = variantsOf(report, route, language);
  const screen = variants.find((item) => variantName(item) === search.variant) ?? variants[0];
  const here = useMemo(
    () => findings.filter((item) => item.route === route && item.language === language),
    [findings, route, language],
  );
  const selected =
    here.find((item) => item.id === search.finding) ??
    here.find((item) => item.occurrences.some((place) => place.screen === screen?.id)) ??
    here[0];
  const position = selected ? findings.indexOf(selected) : -1;

  const open = (finding: Finding) => {
    // Stays on the same variant when the finding is there as well.
    const place =
      finding.occurrences.find(
        (item) => variantName(report.screen.get(item.screen)!) === search.variant,
      ) ?? finding.occurrences[0]!;
    void navigate({
      to: '/screen/$route/$language',
      params: { route: finding.route, language: finding.language },
      search: (previous: Record<string, unknown>) => ({
        ...withoutMicroscope(validateSearch(previous)),
        variant: variantName(report.screen.get(place.screen)!),
        finding: finding.id,
      }),
      replace: true,
      viewTransition: false,
    });
  };
  const step = (by: number) => {
    const next = findings[position < 0 ? 0 : position + by];
    if (next) open(next);
  };
  const languages = [run.sourceLanguage, ...run.languages];
  const goTo = (code: string | undefined) => {
    if (!code) return;
    void navigate({
      to: '/screen/$route/$language',
      params: { route, language: code },
      search: (previous: Record<string, unknown>) =>
        withoutMicroscope(withValue(validateSearch(previous), 'finding', '')),
      replace: true,
      viewTransition: false,
    });
  };
  const at = languages.indexOf(language);
  useShortcuts({
    next: () => step(1),
    previous: () => step(-1),
    nextLanguage: () => goTo(languages[at + 1]),
    previousLanguage: () => goTo(languages[at - 1]),
  });

  const names = { screen: routeName(run, route), language: languageName(t, language) };
  if (!screen) {
    return (
      <Page title={t('state.noScreen')} hideTitle>
        <ErrorState title={t('state.noScreen')} action={<Link to="/">{t('state.toWall')}</Link>}>
          <p>{t('state.noScreenText')}</p>
        </ErrorState>
      </Page>
    );
  }

  return (
    <Page title={t('inspect.title', names)} hideTitle fill>
      <div className={styles.bar}>
        <Link to="/" search={wallSearch(search)} className={styles.back}>
          <ArrowLeft aria-hidden="true" />
          {t('inspect.toWall')}
        </Link>
        <div className={styles.where}>
          {/* The heading of the page says the same and takes the focus. */}
          <span className={styles.title} aria-hidden="true">
            {t.rich('inspect.title', { ...names, screen: <Quote>{names.screen}</Quote> })}
          </span>
          <IconButton
            size="sm"
            label={t('inspect.previousLanguage')}
            shortcut={keysFor('previousLanguage')}
            disabled={at <= 0}
            onClick={() => goTo(languages[at - 1])}
          >
            <ChevronLeft />
          </IconButton>
          <IconButton
            size="sm"
            label={t('inspect.nextLanguage')}
            shortcut={keysFor('nextLanguage')}
            disabled={at === languages.length - 1}
            onClick={() => goTo(languages[at + 1])}
          >
            <ChevronRight />
          </IconButton>
        </div>
        {findings.length > 0 && (
          <div className={styles.steps}>
            {position >= 0 && (
              <span role="status">
                {t('inspect.position', { index: position + 1, n: findings.length })}
              </span>
            )}
            <IconButton
              size="sm"
              label={t('inspect.previous')}
              shortcut={keysFor('previous')}
              disabled={position <= 0}
              onClick={() => step(-1)}
            >
              <ChevronUp />
            </IconButton>
            <IconButton
              size="sm"
              label={t('inspect.next')}
              shortcut={keysFor('next')}
              disabled={position === findings.length - 1}
              onClick={() => step(1)}
            >
              <ChevronDown />
            </IconButton>
          </div>
        )}
      </div>
      <div className={styles.split}>
        <SplitPane
          label={t('inspect.resize')}
          initial={62}
          start={
            <Pictures
              screen={screen}
              variants={variants}
              findings={here}
              selected={selected}
              show={search.show ?? 'both'}
              actualSize={actualSize}
              onActualSize={setActualSize}
              onShow={(value) =>
                setSearch((current) => withValue(current, 'show', value === 'both' ? '' : value))
              }
              onVariant={(variant) =>
                setSearch((current) => {
                  const next = withValue(current, 'variant', variantName(variant));
                  // Choosing one browser ends the comparison. Another size does not.
                  return variant.engine === screen.engine && current.show === 'browsers'
                    ? next
                    : withValue(next, 'show', next.show === 'browsers' ? '' : (next.show ?? ''));
                })
              }
              onSelect={(id) => open(here.find((item) => item.id === id)!)}
            />
          }
          end={
            <Panel
              screen={screen}
              findings={here}
              selected={selected}
              onOpen={open}
              onVariant={(variant) =>
                setSearch((current) => withValue(current, 'variant', variantName(variant)))
              }
              onMicroscope={(finding) =>
                setSearch((current) =>
                  withValue(withValue(current, 'finding', finding.id), 'syllable', 'main'),
                )
              }
            />
          }
        />
      </div>
      {selected && search.syllable !== undefined && (
        <Suspense>
          <Microscope
            finding={selected}
            chosen={search.syllable}
            step={Number(search.step ?? 1) - 1}
            onChange={(syllable, step) =>
              setSearch((current) => ({ ...current, syllable, step: String(step + 1) }))
            }
            onClose={() => setSearch(withoutMicroscope)}
          />
        </Suspense>
      )}
    </Page>
  );
}

/** What belongs to the inspector does not go back to the wall. */
const wallSearch = (search: ReturnType<typeof validateSearch>) => {
  const { variant: _, finding: __, show: ___, ...rest } = withoutMicroscope(search);
  return rest;
};

function useSourceScreen(screen: Screen): Screen | undefined {
  const report = useReport();
  const { sourceLanguage } = report.run;
  if (screen.language === sourceLanguage) return undefined;
  return variantsOf(report, screen.route, sourceLanguage).find(
    (item) => variantName(item) === variantName(screen) && item.status === 'ok',
  );
}

function Pictures({
  screen,
  variants,
  findings,
  selected,
  show,
  actualSize,
  onActualSize,
  onShow,
  onVariant,
  onSelect,
}: {
  screen: Screen;
  variants: Screen[];
  findings: Finding[];
  selected: Finding | undefined;
  show: string;
  actualSize: boolean;
  onActualSize: (actual: boolean) => void;
  onShow: (value: string) => void;
  onVariant: (screen: Screen) => void;
  onSelect: (id: string) => void;
}) {
  const t = useT();
  const report = useReport();
  const source = useSourceScreen(screen);
  const name = routeName(report.run, screen.route);
  const marksOn = ({ id }: Screen) =>
    findings.flatMap((finding, index): Mark[] =>
      finding.occurrences
        .filter((place) => place.screen === id)
        .map((place) => ({ finding, number: index + 1, place })),
    );
  const common = { routeName: name, onSelect, actualSize };
  // Phone screens stand side by side. Wide screens would become too small to read, so the
  // English one stands below.
  const { viewports } = report.run;
  const browsers = inEveryBrowser(report, screen);
  const sizes = variants.filter((item) => item.engine === screen.engine);
  const comparing = show === 'browsers' && browsers.length > 1;
  const differing = findings.filter((finding) => onlyIn(finding, browsers)).length;
  const viewport = viewports.find((item) => item.name === screen.viewport);
  const wide = viewport !== undefined && viewport.width > viewport.height;
  const inBrowsers = () =>
    browsers.map((item) =>
      item.status === 'failed' ? (
        <ErrorState
          key={item.id}
          title={t('inspect.failedIn', { browser: engineName(item.engine) })}
          detail={<Quote>{item.error}</Quote>}
        />
      ) : (
        <Shot
          key={item.id}
          {...common}
          browser
          screen={item}
          marks={marksOn(item).map((mark) => ({
            ...mark,
            everywhere: !onlyIn(mark.finding, browsers),
          }))}
          selected={selected?.id}
        />
      ),
    );
  const inLanguages = [
    source && show !== 'target' && (
      <Shot key="source" {...common} screen={source} marks={[]} selected={undefined} />
    ),
    (show !== 'source' || !source) && (
      <Shot
        key="target"
        {...common}
        screen={screen}
        marks={marksOn(screen)}
        selected={selected?.id}
      />
    ),
  ];
  return (
    <section className={styles.pictures} aria-label={t('inspect.pictures')}>
      <div className={styles.controls}>
        {sizes.length > 1 && (
          <Segmented
            label={t('inspect.variant')}
            value={variantName(screen)}
            onValueChange={(value) => onVariant(sizes.find((item) => variantName(item) === value)!)}
            segments={sizes.map((item) => ({
              value: variantName(item),
              label: sizeLabel(t, report, item),
            }))}
          />
        )}
        {browsers.length > 1 && (
          <Segmented
            label={t('inspect.browser')}
            value={comparing ? 'browsers' : screen.engine}
            onValueChange={(value) => {
              const item = browsers.find(({ engine }) => engine === value);
              if (item) onVariant(item);
              else onShow('browsers');
            }}
            segments={[
              ...browsers.map(({ engine }) => ({ value: engine, label: engineName(engine) })),
              { value: 'browsers', label: t('inspect.compare') },
            ]}
          />
        )}
        {source && !comparing && (
          <Segmented
            label={t('inspect.show')}
            value={show === 'browsers' ? 'both' : show}
            onValueChange={onShow}
            segments={[
              { value: 'both', label: t('inspect.both') },
              { value: 'target', label: languageName(t, screen.language) },
              { value: 'source', label: languageName(t, source.language) },
            ]}
          />
        )}
        <Segmented
          label={t('inspect.size')}
          value={actualSize ? 'actual' : 'fit'}
          onValueChange={(value) => onActualSize(value === 'actual')}
          segments={[
            { value: 'fit', label: t('inspect.fit') },
            { value: 'actual', label: t('inspect.actual') },
          ]}
        />
      </div>
      {comparing && (
        <p className={styles.differ}>
          {differing > 0
            ? t('inspect.differ', { n: differing })
            : t(
                browsers.every((item) => item.status === 'ok')
                  ? 'inspect.sameEverywhere'
                  : 'inspect.sameElsewhere',
              )}
        </p>
      )}
      {/* Scrolls by keyboard as well, so it needs to be a tab stop. */}
      <div
        className={styles.canvas}
        data-pictures
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label={t('inspect.pictures')}
      >
        {screen.status === 'failed' && !comparing ? (
          <ErrorState title={t('inspect.failed')} detail={<Quote>{screen.error}</Quote>} />
        ) : (
          <div className={cx(styles.pair, wide && styles.stacked)}>
            {comparing ? inBrowsers() : wide ? inLanguages.toReversed() : inLanguages}
          </div>
        )}
      </div>
    </section>
  );
}

function Panel({
  screen,
  findings,
  selected,
  onOpen,
  onVariant,
  onMicroscope,
}: {
  screen: Screen;
  findings: Finding[];
  selected: Finding | undefined;
  onOpen: (finding: Finding) => void;
  onVariant: (screen: Screen) => void;
  onMicroscope: (finding: Finding) => void;
}) {
  const t = useT();
  const report = useReport();
  const list = useRef<HTMLOListElement>(null);
  const browsers = inEveryBrowser(report, screen);
  const sourceScreen = useSourceScreen(screen);
  const capture = useCapture(screen.capture && screen.id);
  const sourceCapture = useCapture(sourceScreen?.id);
  const place = selected?.occurrences.find((item) => item.screen === screen.id);
  const sourceText = useMemo(() => {
    const text = place && capture?.texts[place.text];
    return text && sourceCapture ? pairTexts(sourceCapture)(text, capture) : undefined;
  }, [place, capture, sourceCapture]);
  const loading = capture === undefined || sourceCapture === undefined;

  const id = selected?.id;
  useEffect(() => {
    const pane = list.current?.closest('[data-pane]');
    const item = list.current?.querySelector('[aria-expanded="true"]');
    if (!pane || !item) return;
    // Only the panel scrolls, and only when the open finding starts outside of it.
    const offset = item.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    if (offset < 0 || offset > pane.clientHeight / 2) pane.scrollTop += offset;
  }, [id]);

  if (findings.length === 0) {
    const language = languageName(t, screen.language);
    const isSource = screen.language === report.run.sourceLanguage;
    const failed = screen.status === 'failed';
    return (
      <section className={styles.panel} aria-label={t('inspect.panel')}>
        <EmptyState title={t(failed ? 'inspect.notChecked' : 'inspect.clean')}>
          <p>
            {failed
              ? t('inspect.notCheckedText')
              : t(isSource ? 'inspect.sourceClean' : 'inspect.cleanText', { language })}
          </p>
        </EmptyState>
      </section>
    );
  }
  return (
    <section className={styles.panel} aria-label={t('inspect.panel')}>
      <ol ref={list} className={styles.findings}>
        {findings.map((finding, index) => {
          const isOpen = finding.id === selected?.id;
          const some = onlyIn(finding, browsers);
          return (
            <li key={finding.id} className={cx(styles.finding, isOpen && styles.open)}>
              <h2 className={styles.heading}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  className={styles.toggle}
                  onClick={() => onOpen(finding)}
                >
                  <span className={styles.number}>{index + 1}</span>
                  <SeverityMark tone={finding.severity} />
                  <span className={styles.name}>
                    <span className="visually-hidden">{t(`severity.${finding.severity}`)}: </span>
                    {sayFinding(t, finding.message).title}
                    {some && (
                      <span className={styles.some}>
                        <Badge tone="accent">
                          {t('inspect.onlyIn', { browsers: engineNames(t, some) })}
                        </Badge>
                      </span>
                    )}
                  </span>
                </button>
              </h2>
              {isOpen && (
                <FindingDetails
                  finding={finding}
                  place={place}
                  screen={screen}
                  source={
                    sourceText && sourceScreen
                      ? { screen: sourceScreen, area: sourceText.box }
                      : loading
                        ? 'loading'
                        : undefined
                  }
                  report={report}
                  onVariant={onVariant}
                  onMicroscope={() => onMicroscope(finding)}
                />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
