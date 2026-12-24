import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
} from '@tanstack/react-router';
import { useT, type MessageKey } from '../i18n';
import { EmptyState } from '../ui';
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

function NoReport({ title }: { title: MessageKey }) {
  const t = useT();
  return (
    <Page title={t(title)} hideTitle>
      <EmptyState title={t('state.noReport')} detail="akshar run && akshar report">
        <p>{t('state.noReportText')}</p>
      </EmptyState>
    </Page>
  );
}

const rootRoute = createRootRoute({ component: Shell, notFoundComponent: NotFound });
const wall = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => <NoReport title="nav.wall" />,
});
const findings = createRoute({
  getParentRoute: () => rootRoute,
  path: '/findings',
  component: () => <NoReport title="nav.findings" />,
});

/** The view lives in the URL hash, so deep links work on any static file server. */
export const createAppRouter = () =>
  createRouter({
    routeTree: rootRoute.addChildren([wall, findings]),
    history: createHashHistory(),
    defaultViewTransition: true,
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
