import { useEffect, useRef, type ComponentType } from 'react';
import { Beetle } from './Picture';
import { Order, Orders, Profile, Settings } from './screens/Account';
import { Home, Search, SearchNone } from './screens/Browse';
import { Cart, CartEmpty, Checkout, Done, Product } from './screens/Buy';
import { Link, SleepingPlants, T, useShop } from './shop';

const SCREENS: Record<string, ComponentType> = {
  '/': Home,
  '/search': Search,
  '/search/none': SearchNone,
  '/product': Product,
  '/cart': Cart,
  '/cart/empty': CartEmpty,
  '/checkout': Checkout,
  '/done': Done,
  '/profile': Profile,
  '/orders': Orders,
  '/order': Order,
  '/settings': Settings,
};

const NAV = [
  ['/', 'nav.home'],
  ['/search', 'nav.search'],
  ['/cart', 'nav.cart'],
  ['/orders', 'nav.orders'],
  ['/profile', 'nav.profile'],
  ['/settings', 'nav.settings'],
] as const;

export function App() {
  const { path, lang } = useShop();
  const main = useRef<HTMLElement>(null);
  const firstPath = useRef(path);
  useEffect(() => {
    document.title = `${main.current?.querySelector('h1')?.textContent} | BugBazaar`;
  }, [path, lang]);
  // After a move to another screen, keyboard and screen-reader users continue from its content.
  useEffect(() => {
    if (path !== firstPath.current) main.current?.focus();
    firstPath.current = '';
  }, [path]);
  const Screen = SCREENS[path] ?? Home;
  return (
    <>
      <SleepingPlants />
      <header className="top">
        <Link to="/" className="brand">
          <Beetle />
          <span>BugBazaar</span>
        </Link>
        <nav className="nav">
          {NAV.map(([to, id]) => (
            <Link key={to} to={to} className="nav-link">
              <T id={id} />
            </Link>
          ))}
        </nav>
      </header>
      <main className="page" key={path} ref={main} tabIndex={-1}>
        <Screen />
      </main>
      <footer className="foot">
        <T as="p" id="app.tagline" className="strong" />
        <T as="p" id="footer.note" className="soft" />
      </footer>
    </>
  );
}
