import { Minus, Plus } from 'lucide-react';
import { useMemo, useRef, useSyncExternalStore } from 'react';
import { pixels } from '../design/tokens';
import { FilterBar } from '../app/FilterBar';
import { Page } from '../app/Page';
import { keysFor, useShortcuts } from '../app/shortcuts';
import { useSearchState } from '../app/useSearchState';
import { useT } from '../i18n';
import { useReport, useTextMatches } from '../report/context';
import { withoutFilters, withValue } from '../report/filters';
import { buildWall, filterFindings } from '../report/model';
import { Button, EmptyState, IconButton, Segmented } from '../ui';
import { Notices } from '../report/Notices';
import { fittingThumb } from './layout';
import { Wall, type WallHandle } from './Wall';
import styles from './WallView.module.css';

function onResize(listener: () => void) {
  addEventListener('resize', listener);
  return () => removeEventListener('resize', listener);
}

/** The width of the pictures at which all languages stand next to each other in the window. */
const useFittingThumb = (columns: number) =>
  useSyncExternalStore(onResize, () => {
    const metrics = { padding: pixels('--space-4'), gapX: pixels('--space-3') };
    const width = fittingThumb(metrics, columns, document.documentElement.clientWidth);
    // Smaller pictures say too little on their own, larger ones are for a closer look.
    return Math.floor(Math.min(pixels('--thumb-4'), Math.max(pixels('--thumb-2'), width)));
  });

export function WallView() {
  const t = useT();
  const report = useReport();
  const { search, filters, setSearch } = useSearchState();
  const findings = useMemo(() => filterFindings(report, filters), [report, filters]);
  const withText = useTextMatches(filters.text);
  const worstFirst = search.order !== 'app';
  const { languages, rows } = useMemo(
    () => buildWall(report, filters, findings, { worstFirst, withText }),
    [report, filters, findings, worstFirst, withText],
  );
  const wall = useRef<WallHandle>(null);
  const fitting = useFittingThumb(languages.length);
  const limits = { smallest: pixels('--thumb-1'), largest: pixels('--thumb-5') };
  const thumb = Math.min(limits.largest, Math.max(limits.smallest, Number(search.zoom) || fitting));
  const onZoom = (value: number) => {
    const next = Math.round(value);
    setSearch((current) => withValue(current, 'zoom', next === fitting ? '' : String(next)));
  };
  useShortcuts({ zoomIn: () => wall.current?.zoom(1), zoomOut: () => wall.current?.zoom(-1) });

  return (
    <Page title={t('nav.wall')} hideTitle fill>
      <FilterBar
        search={search}
        filters={filters}
        shown={findings.length}
        screens={withText?.size}
        onChange={setSearch}
      >
        <Segmented
          label={t('wall.order')}
          value={worstFirst ? 'worst' : 'app'}
          onValueChange={(value) =>
            setSearch((current) => withValue(current, 'order', value === 'app' ? 'app' : ''))
          }
          segments={[
            { value: 'worst', label: t('wall.worst') },
            { value: 'app', label: t('wall.app') },
          ]}
        />
        <div className={styles.zoom}>
          <IconButton
            size="sm"
            label={t('wall.zoomOut')}
            shortcut={keysFor('zoomOut')}
            disabled={thumb <= limits.smallest}
            onClick={() => wall.current?.zoom(-1)}
          >
            <Minus />
          </IconButton>
          <IconButton
            size="sm"
            label={t('wall.zoomIn')}
            shortcut={keysFor('zoomIn')}
            disabled={thumb >= limits.largest}
            onClick={() => wall.current?.zoom(1)}
          >
            <Plus />
          </IconButton>
        </div>
      </FilterBar>
      <Notices />
      {rows.length > 0 ? (
        <Wall
          ref={wall}
          languages={languages}
          rows={rows}
          thumb={thumb}
          limits={limits}
          onZoom={onZoom}
          search={search}
        />
      ) : (
        <div className={styles.empty}>
          <EmptyState
            title={t('filter.none')}
            action={<Button onClick={() => setSearch(withoutFilters)}>{t('filter.clear')}</Button>}
          >
            <p>{t('filter.noneText', { n: report.findings.length })}</p>
          </EmptyState>
        </div>
      )}
    </Page>
  );
}
