import { Picture, type ProductId } from '../Picture';
import { Link, T, useConcatenated, useMessage, useShop, useWrite } from '../shop';
import { code, date, money, number, text } from '../values';
import { PRICES } from './products';

const DELIVERY = date('2026-12-24');
const LINES: [product: ProductId, quantity: number][] = [
  ['scarf', 2],
  ['honey', 1],
  ['cabinet', 1],
];
const TOTAL = LINES.reduce((sum, [product, quantity]) => sum + PRICES[product] * quantity, 0);

export function Product() {
  const message = useMessage();
  const write = useWrite();
  const { go } = useShop();
  const glued = {
    delivery: useConcatenated('product.delivery'),
    seller: useConcatenated('product.seller'),
    reviews: useConcatenated('product.reviews'),
  };
  const reviews = { n: number(36), count: number(36) };
  return (
    <article className="product">
      <Picture product="cabinet" className="product-picture" />
      <div className="product-words">
        <T as="h1" id="p.cabinet.name" />
        <T as="p" id="p.cabinet.text" className="lead" />
        <T
          as="p"
          id="price.cabinet"
          values={{ amount: money(PRICES.cabinet) }}
          className="price big"
        />
        <p className="row">
          <T id="product.stock" className="badge" />
          <T id="product.delivery" className="soft" values={{ date: DELIVERY }}>
            {glued.delivery ? message('frag.deliveryBy') + ' ' + write(DELIVERY) : undefined}
          </T>
        </p>
        <div className="row">
          <T as="button" id="product.add" className="button primary" onClick={() => go('/cart')} />
          <T as="button" id="product.buy" className="button" onClick={() => go('/checkout')} />
        </div>
        <T as="h2" id="product.about" />
        <ul className="facts">
          <T as="li" id="product.returns" values={{ n: number(7), days: number(7) }} />
          <T as="li" id="product.reviews" values={reviews}>
            {glued.reviews
              ? write(reviews.count) + ' ' + message('frag.review') + message('frag.reviewPlural')
              : undefined}
          </T>
          <T as="li" id="product.seller" values={{ seller: text('product.sellerName') }}>
            {glued.seller
              ? message('frag.soldBy') + ' ' + message('product.sellerName')
              : undefined}
          </T>
        </ul>
      </div>
    </article>
  );
}

function Sum({ id, amount, strong = false }: { id: string; amount?: number; strong?: boolean }) {
  return (
    <div className={strong ? 'sum strong' : 'sum'}>
      <T as="dt" id={`cart.${id}`} />
      {amount === undefined ? (
        <T as="dd" id="cart.free" />
      ) : (
        <T as="dd" id={`price.${id}`} values={{ amount: money(amount) }} />
      )}
    </div>
  );
}

export function Cart() {
  const message = useMessage();
  const write = useWrite();
  const glued = {
    items: useConcatenated('cart.items'),
    savings: useConcatenated('cart.savings'),
  };
  const items = { n: number(4), count: number(4) };
  return (
    <>
      <div className="title-row">
        <T as="h1" id="cart.title" />
        <T as="p" id="cart.items" className="soft" values={items}>
          {glued.items
            ? write(items.count) + ' ' + message('frag.item') + message('frag.itemPlural')
            : undefined}
        </T>
      </div>
      <div className="split">
        <ul className="lines">
          {LINES.map(([product, quantity]) => (
            <li key={product} className="line">
              <Picture product={product} className="line-picture" />
              <div className="line-words">
                <T as="h2" id={`p.${product}.name`} className="card-name" />
                <T
                  as="p"
                  id={`price.${product}`}
                  values={{ amount: money(PRICES[product]) }}
                  className="price"
                />
                <div className="row">
                  <T id="cart.quantity" className="soft" />
                  <T
                    id="cart.quantityValue"
                    values={{ count: number(quantity) }}
                    className="strong"
                  />
                  <T as="button" id="cart.remove" className="button small" />
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="panel">
          <dl>
            <Sum id="subtotal" amount={TOTAL} />
            <Sum id="delivery" />
            <Sum id="total" amount={TOTAL} strong />
          </dl>
          <T as="p" id="cart.savings" className="saving" values={{ amount: money(1250) }}>
            {glued.savings
              ? message('frag.youSave') + ' ' + write(money(1250)) + ' ' + message('frag.onOrder')
              : undefined}
          </T>
          <Link to="/checkout" className="button-frame">
            <T id="cart.checkout" className="button primary wide" />
          </Link>
        </aside>
      </div>
    </>
  );
}

export function CartEmpty() {
  return (
    <section className="empty">
      <T as="h1" id="cart.empty" />
      <T as="p" id="cart.emptyHint" className="lead" />
      <Link to="/search" className="button primary">
        <T id="home.shopAll" />
      </Link>
    </section>
  );
}

export function Checkout() {
  const { go } = useShop();
  return (
    <>
      <T as="h1" id="checkout.title" />
      <form
        className="split"
        onSubmit={(event) => {
          event.preventDefault();
          go('/done');
        }}
      >
        <div className="stack">
          <T as="h2" id="checkout.address" />
          {(['name', 'phone', 'pin'] as const).map((field) => (
            <label key={field} className="field">
              <T id={`checkout.${field}`} />
              <input type="text" inputMode={field === 'name' ? 'text' : 'numeric'} />
            </label>
          ))}
          <T as="h2" id="checkout.payment" />
          <label className="choice">
            <input type="radio" name="payment" defaultChecked />
            <span>UPI</span>
          </label>
          {(['card', 'cod'] as const).map((method) => (
            <label key={method} className="choice">
              <input type="radio" name="payment" />
              <T id={`checkout.${method}`} />
            </label>
          ))}
        </div>
        <aside className="panel">
          <dl>
            <Sum id="total" amount={TOTAL} strong />
          </dl>
          <T as="p" id="checkout.terms" className="soft" />
          <T as="button" type="submit" id="checkout.place" className="button primary wide" />
        </aside>
      </form>
    </>
  );
}

export function Done() {
  const message = useMessage();
  const write = useWrite();
  const glued = useConcatenated('done.arrives');
  return (
    <section className="empty">
      <T as="h1" id="done.title" />
      <p className="row">
        <T id="done.number" className="soft" />
        <T id="done.numberValue" values={{ number: code(1042) }} className="strong" />
      </p>
      <T as="p" id="done.arrives" className="lead" values={{ date: DELIVERY }}>
        {glued
          ? message('frag.arrivesOn') + ' ' + write(DELIVERY) + message('frag.arrivesEnd')
          : undefined}
      </T>
      <div className="row">
        <Link to="/order" className="button-frame">
          <T id="done.track" className="button primary" />
        </Link>
        <Link to="/" className="button-frame">
          <T id="done.continue" className="button" />
        </Link>
      </div>
    </section>
  );
}
