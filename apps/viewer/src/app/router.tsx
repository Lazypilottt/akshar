import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  type RouterHistory,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useT, type MessageKey } from '../i18n';
import { useReportSource } from '../report/context';
import { parseSearch, stringifySearch, validateSearch } from '../report/filters';
import { Quote } from '../report/say';
import { InspectorSkeleton } from '../inspector/InspectorSkeleton';
import { EmptyState, ErrorState } from '../ui';
import { WallSkeleton } from '../wall/Wall';
import { WallView } from '../wall/WallView';
import { CompareView, FindingsView, Inspector } from './lazy';
import { Page } from './Page';
import { Shell } from './Shell';

function NotFound() {
  const t = useT();
  return (
    <Page title={t('state.notFound')} hideTitle>
      <EmptyState title={t('state.notFound')} action={<Link to="/">{t('state.toWall')}</Link>}>
        <p>{t('state.notFoundText')}</p>
      </EmptyState>
    </Page>
  );
}

function Loading({ title, skeleton }: { title: MessageKey; skeleton: ReactNode }) {
  const t = useT();
  return (
    <Page title={t(title)} hideTitle fill>
      <p role="status" className="visually-hidden">
        {t('state.loading')}
      </p>
      {skeleton}
    </Page>
  );
}

/** Shows a view once the report is there, and otherwise says what is the matter. */
function WithReport({
  title,
  skeleton = <WallSkeleton />,
  children,
}: {
  title: MessageKey;
  skeleton?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const { state } = useReportSource();
  switch (state.status) {
    case 'ready':
      return children;
    case 'loading':
      return <Loading title={title} skeleton={skeleton} />;
    case 'none':
      return (
        <Page title={t(title)} hideTitle>
          <EmptyState title={t('state.noReport')} detail={<Quote>akshar run</Quote>}>
            <p>{t('state.noReportText')}</p>
          </EmptyState>
        </Page>
      );
    case 'version':
      return (
        <Page title={t(title)} hideTitle>
          <ErrorState
            title={t('state.version')}
            detail={t('state.versionDetail', { found: state.found })}
          >
            <p>{t('state.versionText')}</p>
          </ErrorState>
        </Page>
      );
    case 'broken':
      return (
        <Page title={t(title)} hideTitle>
          <ErrorState title={t('state.broken')} detail={<Quote>{state.detail}</Quote>}>
            <p>{t('state.brokenText')}</p>
          </ErrorState>
        </Page>
      );
  }
}

const rootRoute = createRootRoute({
  component: Shell,
  notFoundComponent: NotFound,
  validateSearch,
});
const wall = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => (
    <WithReport title="nav.wall">
      <WallView />
    </WithReport>
  ),
});
const findings = createRoute({
  getParentRoute: () => rootRoute,
  path: '/findings',
  pendingComponent: () => <Loading title="nav.findings" skeleton={<WallSkeleton />} />,
  component: () => (
    <WithReport title="nav.findings">
      <FindingsView />
    </WithReport>
  ),
});
const compare = createRoute({
  getParentRoute: () => rootRoute,
  path: '/compare',
  pendingComponent: () => <Loading title="nav.compare" skeleton={<InspectorSkeleton />} />,
  component: () => (
    <WithReport title="nav.compare" skeleton={<InspectorSkeleton />}>
      <CompareView />
    </WithReport>
  ),
});
const inspector = createRoute({
  getParentRoute: () => rootRoute,
  path: '/screen/$route/$language',
  pendingComponent: () => <Loading title="nav.inspector" skeleton={<InspectorSkeleton />} />,
  component: () => (
    <WithReport title="nav.inspector" skeleton={<InspectorSkeleton />}>
      <Inspector />
    </WithReport>
  ),
});

/** The view lives in the URL hash, so deep links work on any static file server. */
export const createAppRouter = (history: RouterHistory = createHashHistory()) =>
  createRouter({
    routeTree: rootRoute.addChildren([wall, findings, compare, inspector]),
    history,
    // Pages fade into each other. The first one just appears: a page takes no clicks while it fades.
    defaultViewTransition: { types: ({ fromLocation }) => (fromLocation ? [] : false) },
    parseSearch,
    stringifySearch,
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
