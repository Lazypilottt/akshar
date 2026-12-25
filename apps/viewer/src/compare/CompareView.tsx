import { Link } from '@tanstack/react-router';
import { groupChanges } from '@akshar/checkers/changes';
import { Fragment, useEffect, useMemo, useRef } from 'react';
import { FilterBar } from '../app/FilterBar';
import { Page } from '../app/Page';
import { useShortcuts } from '../app/shortcuts';
import { useSearchState } from '../app/useSearchState';
import { useT, type MessageKey } from '../i18n';
import { useReport } from '../report/context';
import { withValue } from '../report/filters';
import {
  filterFindings,
  filterInCode,
  variantName,
  withEarlier,
  type Change,
  type CodeFinding,
  type Finding,
} from '../report/model';
import { dateOf, dayOf, languageName, routeName } from '../report/names';
import { Quote, sayFinding } from '../report/say';
import { Badge, CopyField, cx, EmptyState, Segmented, SeverityMark, SplitPane } from '../ui';
import styles from './CompareView.module.css';
import { Pictures } from './Pictures';

type Group = 'new' | 'fixed' | 'same' | 'accepted' | 'unchecked';
interface Item {
  change: Change;
  finding: Finding | CodeFinding;
}

/** What changed since an earlier run: the findings in groups, and each screen before and after. */
export function CompareView() {
  const t = useT();
  const report = useReport();
  const { comparison } = report;
  const { search, filters, setSearch } = useSearchState();
  const both = useMemo(() => withEarlier(report), [report]);
  const groups = useMemo(() => {
    const onScreens = filterFindings(both, filters);
    const shown = [...onScreens, ...filterInCode(both, filters)];
    const known = new Map(shown.map((finding) => [finding.id, finding]));
    const items = (changes: Change[]) =>
      changes.flatMap((change): Item[] => {
        const finding = known.get(change.id);
        return finding ? [{ change, finding }] : [];
      });
    const { fresh, worse, expired, ...rest } = groupChanges(comparison?.changes ?? []);
    return {
      new: items([...fresh, ...worse, ...expired]),
      fixed: items(rest.fixed),
      same: items(rest.same),
      accepted: items(rest.accepted),
      unchecked: items(rest.unchecked),
    } satisfies Record<Group, Item[]>;
  }, [both, comparison, filters]);

  // A link to one finding opens its group. Otherwise the first one that has anything.
  const names = Object.keys(groups) as Group[];
  const linked = names.find((name) =>
    groups[name].some(({ change }) => change.id === search.finding),
  );
  const group =
    names.find((name) => name === search.show) ??
    linked ??
    names.find((name) => groups[name].length > 0) ??
    'new';
  const items = groups[group];
  const selected = items.find(({ change }) => change.id === search.finding) ?? items[0];
  const open = (item: Item | undefined) => {
    if (item) {
      setSearch((current) =>
        withValue(
          withValue(withValue(current, 'finding', item.change.id), 'show', group),
          'variant',
          '',
        ),
      );
    }
  };
  const step = (by: number) => open(items[items.indexOf(selected!) + by]);
  useShortcuts({ next: () => step(1), previous: () => step(-1) });

  if (!comparison) {
    return (
      <Page title={t('nav.compare')} hideTitle>
        <EmptyState title={t('compare.none')} detail={<Quote>akshar compare</Quote>}>
          <p>{t('compare.noneText')}</p>
        </EmptyState>
      </Page>
    );
  }
  const total = names.reduce((sum, name) => sum + groups[name].length, 0);
  const { since } = comparison;
  return (
    <Page title={t('nav.compare')} hideTitle fill>
      <FilterBar both={both} search={search} filters={filters} shown={total} onChange={setSearch} />
      <div className={styles.bar}>
        <Segmented
          label={t('compare.group')}
          value={group}
          onValueChange={(value) =>
            setSearch((current) => withValue(withValue(current, 'finding', ''), 'show', value))
          }
          segments={names
            .filter((name) => name !== 'unchecked' || groups.unchecked.length > 0)
            .map((name) => ({
              value: name,
              label: (
                <>
                  {t(`compare.${name}`)} <span className={styles.count}>{groups[name].length}</span>
                </>
              ),
            }))}
        />
        <p className={styles.since}>
          {since ? t('compare.since', { date: dateOf(t, since) }) : t('compare.sinceNone')}
        </p>
      </div>
      {selected ? (
        <div className={styles.split}>
          <SplitPane
            label={t('compare.resize')}
            initial={62}
            start={<Pictures key={selected.change.id} finding={selected.finding} />}
            end={<List items={items} selected={selected} onOpen={open} />}
          />
        </div>
      ) : (
        <div className={styles.empty}>
          <EmptyState title={t('compare.empty')}>
            <p>
              {t(
                total < comparison.changes.length || group === 'unchecked'
                  ? 'compare.emptyFilter'
                  : EMPTY[group],
              )}
            </p>
          </EmptyState>
        </div>
      )}
    </Page>
  );
}

const EMPTY = {
  new: 'compare.emptyNew',
  fixed: 'compare.emptyFixed',
  same: 'compare.emptySame',
  accepted: 'compare.emptyAccepted',
} satisfies Partial<Record<Group, MessageKey>>;

function List({
  items,
  selected,
  onOpen,
}: {
  items: Item[];
  selected: Item;
  onOpen: (item: Item) => void;
}) {
  const t = useT();
  const list = useRef<HTMLOListElement>(null);
  const { id } = selected.change;
  useEffect(() => {
    const pane = list.current?.closest('[data-pane]');
    const item = list.current?.querySelector('[aria-expanded="true"]');
    if (!pane || !item) return;
    const offset = item.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    if (offset < 0 || offset > pane.clientHeight / 2) pane.scrollTop += offset;
  }, [id]);
  return (
    <section className={styles.panel} aria-label={t('compare.panel')}>
      <ol ref={list} className={styles.list}>
        {items.map((item) => (
          <Entry
            key={item.change.id}
            item={item}
            isOpen={item === selected}
            onOpen={() => onOpen(item)}
          />
        ))}
      </ol>
    </section>
  );
}

function Entry({ item, isOpen, onOpen }: { item: Item; isOpen: boolean; onOpen: () => void }) {
  const t = useT();
  const { run, screen } = useReport();
  const { change, finding } = item;
  const { title, cause, fix } = sayFinding(t, finding.message);
  const where = [
    t(`kind.${finding.class}`),
    'route' in finding && <Quote>{routeName(run, finding.route)}</Quote>,
    finding.language !== undefined && languageName(t, finding.language),
    !('occurrences' in finding) && <Quote>{`${finding.code.file}:${finding.code.line}`}</Quote>,
  ].filter((part) => part !== false);
  const place = 'occurrences' in finding ? finding.occurrences[0] : undefined;
  // The screens of the last run can be opened. Those of the earlier one are only here.
  const shown = place && change.status !== 'fixed' && screen.get(place.screen);
  return (
    <li className={cx(styles.item, isOpen && styles.open)}>
      <h2 className={styles.heading}>
        <button type="button" aria-expanded={isOpen} className={styles.toggle} onClick={onOpen}>
          <SeverityMark tone={change.severity} />
          <span className={styles.name}>
            <span className="visually-hidden">{t(`severity.${change.severity}`)}: </span>
            {title}
            <span className={styles.where}>
              {where.map((part, index) => (
                <Fragment key={index}>
                  {index > 0 && ', '}
                  {part}
                </Fragment>
              ))}
            </span>
          </span>
        </button>
      </h2>
      {isOpen && (
        <div className={styles.details}>
          {(change.was ?? change.expired) && (
            <p className={styles.badges}>
              {change.was && (
                <Badge tone={change.severity}>
                  {t('compare.was', { severity: t(`severity.${change.was}`).toLowerCase() })}
                </Badge>
              )}
              {change.expired && <Badge tone="serious">{t('compare.expired')}</Badge>}
            </p>
          )}
          <p>{cause}</p>
          {change.status !== 'fixed' && change.status !== 'unchecked' && <p>{fix}</p>}
          {change.status === 'unchecked' && <p>{t('compare.uncheckedText')}</p>}
          {change.accepted && (
            <p className={styles.accepted}>
              {t.rich('compare.acceptedUntil', {
                date: dayOf(t, change.accepted.until),
                reason: <Quote>{change.accepted.reason}</Quote>,
              })}
            </p>
          )}
          {change.status !== 'fixed' && (
            <p className={styles.id}>
              {t('finding.id')}
              <CopyField text={change.id} label={t('finding.copy')} copied={t('finding.copied')} />
            </p>
          )}
          {shown && 'route' in finding && (
            <Link
              to="/screen/$route/$language"
              params={{ route: finding.route, language: finding.language }}
              search={{ variant: variantName(shown), finding: finding.id }}
            >
              {t('compare.inspect')}
            </Link>
          )}
        </div>
      )}
    </li>
  );
}
