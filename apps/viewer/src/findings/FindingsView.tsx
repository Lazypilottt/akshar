import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { FilterBar } from '../app/FilterBar';
import { Page } from '../app/Page';
import { useSearchState } from '../app/useSearchState';
import { useT } from '../i18n';
import { useReport } from '../report/context';
import { withoutFilters, type Search } from '../report/filters';
import { filterFindings, filterInCode, variantName, type Finding } from '../report/model';
import { languageName, routeName, variantLabel } from '../report/names';
import { Notices } from '../report/Notices';
import { Quote, sayFinding } from '../report/say';
import { Badge, Button, EmptyState } from '../ui';
import styles from './FindingsView.module.css';
import { InCode } from './InCode';

/** Enough for most runs; longer lists grow on request, so that the page opens fast. */
const STEP = 100;

/** The same findings as on the wall, as a table that works well with a screen reader. */
export function FindingsView() {
  const t = useT();
  const report = useReport();
  const { search, filters, setSearch } = useSearchState();
  const findings = useMemo(() => filterFindings(report, filters), [report, filters]);
  const inCode = useMemo(() => filterInCode(report, filters), [report, filters]);
  const [limit, setLimit] = useState(STEP);
  const rest = findings.length - limit;
  return (
    <Page title={t('nav.findings')} hideTitle fill>
      <FilterBar search={search} filters={filters} shown={findings.length} onChange={setSearch} />
      <Notices />
      {findings.length > 0 ? (
        <div className={styles.scroller}>
          {inCode.length > 0 && <InCode findings={inCode} isOpen={false} />}
          <table className={styles.table}>
            <caption className="visually-hidden">{t('findings.table')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('findings.finding')}</th>
                <th scope="col">{t('filter.kind')}</th>
                <th scope="col">{t('filter.route')}</th>
                <th scope="col">{t('filter.language')}</th>
                <th scope="col">{t('findings.where')}</th>
              </tr>
            </thead>
            <tbody>
              {findings.slice(0, limit).map((finding) => (
                <Row key={finding.id} finding={finding} search={search} />
              ))}
            </tbody>
          </table>
          {rest > 0 && (
            <p className={styles.more}>
              <Button onClick={() => setLimit(limit + STEP)}>
                {t('findings.showMore', { n: Math.min(STEP, rest) })}
              </Button>
            </p>
          )}
        </div>
      ) : inCode.length > 0 ? (
        <div className={styles.scroller}>
          <InCode findings={inCode} isOpen />
        </div>
      ) : (
        report.findings.length > 0 && (
          <div className={styles.empty}>
            <EmptyState
              title={t('filter.none')}
              action={
                <Button onClick={() => setSearch(withoutFilters)}>{t('filter.clear')}</Button>
              }
            >
              <p>{t('filter.noneText', { n: report.findings.length })}</p>
            </EmptyState>
          </div>
        )
      )}
    </Page>
  );
}

function Row({ finding, search }: { finding: Finding; search: Search }) {
  const t = useT();
  const report = useReport();
  const { title, cause } = sayFinding(t, finding.message);
  const screens = [...new Set(finding.occurrences.map((place) => place.screen))].map((id) =>
    report.screen.get(id)!,
  );
  const route = routeName(report.run, finding.route);
  const language = languageName(t, finding.language);
  return (
    <tr>
      <td>
        <div className={styles.finding}>
          <Badge tone={finding.severity}>{t(`severity.${finding.severity}`)}</Badge>
          <Link
            to="/screen/$route/$language"
            params={{ route: finding.route, language: finding.language }}
            search={{ ...search, variant: variantName(screens[0]!), finding: finding.id }}
            className={styles.title}
          >
            {title}
          </Link>
          <p className={styles.cause}>{cause}</p>
          {/* Takes the place of the other columns where there is no room for them. */}
          <p className={styles.meta} aria-hidden="true">
            <Quote>{route}</Quote>, {language}
          </p>
        </div>
      </td>
      <td>{t(`kind.${finding.class}`)}</td>
      <td translate="no">{route}</td>
      <td>{language}</td>
      <td className={styles.where}>
        {screens.map((screen) => variantLabel(t, report, screen)).join('; ')}
      </td>
    </tr>
  );
}
