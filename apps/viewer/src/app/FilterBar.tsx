import { SlidersHorizontal, X } from 'lucide-react';
import { FAILURE_CLASSES, SEVERITIES } from '@akshar/capture/kinds';
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { useT } from '../i18n';
import { activeFilters, toggle, withoutFilters, withValue, type Search } from '../report/filters';
import {
  countSeverities,
  filterFindings,
  filterInCode,
  type Filters,
  type ListFilter,
  type Report,
} from '../report/model';
import { useReport } from '../report/context';
import { filterValueName } from '../report/names';
import { Button, Chip, Popover, SearchField, SeverityMark } from '../ui';
import { useShortcuts } from './shortcuts';
import styles from './FilterBar.module.css';

/** Search, severity and all other filters, with what is active and how much it leaves. */
export function FilterBar({
  search,
  filters,
  shown,
  screens,
  onChange,
  children,
  both,
}: {
  search: Search;
  filters: Filters;
  /** How many findings the filters leave. */
  shown: number;
  /** How many screens show the text that is searched for. */
  screens?: number | undefined;
  onChange: (change: (search: Search) => Search) => void;
  /** Controls of the view, at the end of the bar. */
  children?: ReactNode;
  /** The findings of two runs, also those in the code. They are counted in place of the last run. */
  both?: Report;
}) {
  const t = useT();
  const loaded = useReport();
  const report = both ?? loaded;
  const { run } = report;
  const findings = useMemo(
    () => (both ? [...both.findings, ...both.inCode] : loaded.findings),
    [both, loaded],
  );
  const field = useRef<HTMLInputElement>(null);
  useShortcuts({ search: () => field.current?.focus() });
  // What each severity would show with all other filters as they are.
  const counts = useMemo(() => {
    const others = { ...filters, severity: [] };
    const inCode = both ? filterInCode(both, others) : [];
    return countSeverities([...filterFindings(report, others), ...inCode]);
  }, [report, both, filters]);
  const kinds = useMemo(() => new Set(findings.map((finding) => finding.class)), [findings]);
  const setText = useCallback(
    (text: string) => onChange((current) => withValue(current, 'text', text)),
    [onChange],
  );

  const groups: { name: ListFilter; values: readonly string[] }[] = [
    { name: 'kind', values: FAILURE_CLASSES.filter((kind) => kinds.has(kind)) },
    { name: 'language', values: run.languages },
    { name: 'route', values: run.routes.map((route) => route.id) },
    { name: 'viewport', values: run.viewports.map((viewport) => viewport.name) },
    { name: 'engine', values: run.engines.map((engine) => engine.name) },
    { name: 'fonts', values: run.fontProfiles },
  ];
  const active = activeFilters(search);
  const inPopover = active.filter(({ name }) => name !== 'severity').length;

  return (
    <section className={styles.bar} aria-label={t('filter.label')}>
      <div className={styles.controls}>
        <SearchField
          label={t('filter.search')}
          value={filters.text}
          onChange={setText}
          field={field}
        />
        <div className={styles.group}>
          {SEVERITIES.map((severity) => (
            <Chip
              key={severity}
              selected={filters.severity.includes(severity)}
              count={counts[severity]}
              icon={<SeverityMark tone={severity} />}
              onClick={() => onChange((current) => toggle(current, 'severity', severity))}
            >
              {t(`severity.${severity}`)}
            </Chip>
          ))}
        </div>
        <Popover
          label={t('filter.more')}
          trigger={
            <Button size="sm">
              <SlidersHorizontal />
              {t('filter.more')}
              {inPopover > 0 && <span className={styles.number}>{inPopover}</span>}
            </Button>
          }
        >
          <div className={styles.panel}>
            {groups
              .filter(({ values }) => values.length > 1)
              .map(({ name, values }) => (
                <fieldset key={name} className={styles.fieldset}>
                  <legend>{t(`filter.${name}`)}</legend>
                  <div className={styles.group}>
                    {values.map((value) => (
                      <Chip
                        key={value}
                        selected={(filters[name] as string[]).includes(value)}
                        translate={name === 'route' ? 'no' : undefined}
                        onClick={() => onChange((current) => toggle(current, name, value))}
                      >
                        {filterValueName(t, run, name, value)}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
              ))}
          </div>
        </Popover>
        {children && <div className={styles.end}>{children}</div>}
      </div>
      <div className={styles.summary}>
        <p role="status">
          {shown === findings.length
            ? t('summary.all', { n: findings.length })
            : t('summary.some', { shown, n: findings.length })}
          {screens !== undefined && ` ${t('summary.text', { n: screens })}`}
        </p>
        {inPopover > 0 &&
          active
            .filter(({ name }) => name !== 'severity')
            .map(({ name, value }) => {
              const label = filterValueName(t, run, name, value);
              return (
                <button
                  key={`${name} ${value}`}
                  type="button"
                  className={styles.active}
                  translate={name === 'route' ? 'no' : undefined}
                  aria-label={t('filter.remove', { name: label })}
                  onClick={() => onChange((current) => toggle(current, name, value))}
                >
                  {label}
                  <X aria-hidden="true" />
                </button>
              );
            })}
        {(active.length > 0 || filters.text) && (
          <button type="button" className={styles.clear} onClick={() => onChange(withoutFilters)}>
            {t('filter.clear')}
          </button>
        )}
      </div>
    </section>
  );
}
