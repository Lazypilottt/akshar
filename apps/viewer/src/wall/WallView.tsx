import { Minus, Plus } from 'lucide-react';
import { useMemo } from 'react';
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
import { useFittingZoom } from './useFittingZoom';
import { Wall, ZOOM_LEVELS } from './Wall';
import styles from './WallView.module.css';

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
  const fitting = useFittingZoom(languages.length);
  const zoom = Math.min(ZOOM_LEVELS, Math.max(1, Number(search.zoom) || fitting));
  const setZoom = (level: number) => {
    const next = Math.min(ZOOM_LEVELS, Math.max(1, level));
    setSearch((current) => withValue(current, 'zoom', next === fitting ? '' : String(next)));
  };
  useShortcuts({ zoomIn: () => setZoom(zoom + 1), zoomOut: () => setZoom(zoom - 1) });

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
            disabled={zoom === 1}
            onClick={() => setZoom(zoom - 1)}
          >
            <Minus />
          </IconButton>
          <IconButton
            size="sm"
            label={t('wall.zoomIn')}
            shortcut={keysFor('zoomIn')}
            disabled={zoom === ZOOM_LEVELS}
            onClick={() => setZoom(zoom + 1)}
          >
            <Plus />
          </IconButton>
        </div>
      </FilterBar>
      <Notices />
      {rows.length > 0 ? (
        <Wall languages={languages} rows={rows} zoom={zoom} search={search} />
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
