import { Picture, type ProductId } from '../Picture';
import { Link, T, useConcatenated, useMessage, useWrite } from '../shop';
import { money, number, text } from '../values';
import { PRICES, PRODUCTS } from './products';

function ProductCard({
  product,
  heading,
  withText = false,
}: {
  product: ProductId;
  heading: 'h2' | 'h3';
  withText?: boolean;
}) {
  return (
    <li className="card">
      <Link to="/product" className="card-link">
        <Picture product={product} className="card-picture" />
        <T as={heading} id={`p.${product}.name`} className="card-name" />
      </Link>
      {withText && <T as="p" id={`p.${product}.text`} className="card-text" />}
      <T
        as="p"
        id={`price.${product}`}
        values={{ amount: money(PRICES[product]) }}
        className="price"
      />
    </li>
  );
}

export function Home() {
  const message = useMessage();
  const write = useWrite();
  const glued = useConcatenated('home.offerText');
  const amount = write(money(499));
  return (
    <>
      <section className="hero">
        <div className="hero-words">
          <T as="h1" id="home.title" />
          <T as="p" id="home.intro" className="lead" />
          <Link to="/search" className="button primary">
            <T id="home.shopAll" />
          </Link>
        </div>
        <Picture product="brooch" className="hero-picture" />
      </section>
      <section>
        <T as="h2" id="home.featured" />
        <ul className="grid">
          {(['scarf', 'bangles', 'kite', 'magnifier'] as const).map((product) => (
            <ProductCard key={product} product={product} heading="h3" />
          ))}
        </ul>
      </section>
      <section className="offer">
        <T as="h2" id="home.offerTitle" />
        <T as="p" id="home.offerText" values={{ amount: money(499) }}>
          {glued
            ? message('frag.freeAbove') + ' ' + amount + ' ' + message('frag.orders')
            : undefined}
        </T>
      </section>
      <section className="letter">
        <T as="h2" id="home.letter" />
        <form className="letter-form" onSubmit={(event) => event.preventDefault()}>
          <label className="field">
            <T id="home.email" />
            <input type="email" autoComplete="email" />
          </label>
          <T as="button" id="home.subscribe" className="button" />
        </form>
      </section>
    </>
  );
}

export function Search() {
  const message = useMessage();
  const write = useWrite();
  const glued = useConcatenated('search.count');
  const values = { n: number(PRODUCTS.length), count: number(PRODUCTS.length) };
  return (
    <>
      <div className="title-row">
        <T as="h1" id="search.title" />
        <T as="p" id="search.count" className="soft" values={values}>
          {glued
            ? write(values.count) + ' ' + message('frag.product') + message('frag.plural')
            : undefined}
        </T>
      </div>
      <div className="chips">
        <T as="button" id="search.crafts" className="chip" aria-pressed="true" />
        <T as="button" id="search.food" className="chip" aria-pressed="false" />
        <T as="button" id="search.tools" className="chip" aria-pressed="false" />
        <T as="button" id="search.sort" className="button small" />
      </div>
      <ul className="grid">
        {PRODUCTS.map((product) => (
          <ProductCard key={product} product={product} heading="h2" withText />
        ))}
      </ul>
    </>
  );
}

export function SearchNone() {
  return (
    <section className="empty">
      <T as="h1" id="search.none" values={{ query: text('p.kite.name') }} />
      <T as="p" id="search.noneHint" className="lead" />
      <Link to="/search" className="button primary">
        <T id="home.shopAll" />
      </Link>
    </section>
  );
}
