import { useState } from 'react';
import { LANGUAGES } from '@akshar/script';
import { Picture, type ProductId } from '../Picture';
import { Link, T, useConcatenated, useMessage, useShop, useWrite } from '../shop';
import { code, date, money, number } from '../values';
import { PRICES } from './products';

export function Profile() {
  const message = useMessage();
  const write = useWrite();
  const glued = useConcatenated('profile.member');
  const since = date('2021-08-15');
  return (
    <>
      <T as="h1" id="profile.title" />
      <div className="split">
        <section className="panel">
          <T as="h2" id="profile.person" />
          <T as="p" id="profile.member" className="soft" values={{ date: since }}>
            {glued ? message('frag.memberSince') + ' ' + write(since) : undefined}
          </T>
          <div className="sum strong">
            <T id="profile.points" />
            <T id="profile.pointsValue" values={{ count: number(125400) }} />
          </div>
          <div className="row">
            <T as="button" id="profile.edit" className="button primary" />
            <T as="button" id="profile.signOut" className="button" />
          </div>
        </section>
        <section className="panel">
          <T as="h2" id="profile.addresses" />
          <T as="p" id="profile.address" values={{ house: code(12) }} />
        </section>
      </div>
    </>
  );
}

const ORDERS: { number: number; product: ProductId; status: string; placed: string }[] = [
  { number: 1042, product: 'cabinet', status: 'shipped', placed: '2026-11-18' },
  { number: 1037, product: 'brooch', status: 'delivered', placed: '2026-10-21' },
  { number: 1019, product: 'honey', status: 'cancelled', placed: '2026-08-29' },
];

export function Orders() {
  const message = useMessage();
  const write = useWrite();
  const glued = useConcatenated('orders.placed');
  return (
    <>
      <T as="h1" id="orders.title" />
      <ul className="lines">
        {ORDERS.map((order) => (
          <li key={order.number} className="line">
            <Picture product={order.product} className="line-picture" />
            <div className="line-words">
              <T as="h2" id={`p.${order.product}.name`} className="card-name" />
              <p className="row">
                <T id="order.title" values={{ number: code(order.number) }} className="strong" />
                <T id={`orders.${order.status}`} className={`badge ${order.status}`} />
              </p>
              <T as="p" id="orders.placed" className="soft" values={{ date: date(order.placed) }}>
                {glued ? message('frag.placed') + ': ' + write(date(order.placed)) : undefined}
              </T>
              <T
                as="p"
                id={`price.${order.product}`}
                values={{ amount: money(PRICES[order.product]) }}
                className="price"
              />
              <div className="row">
                <Link to="/order" className="button-frame">
                  <T id="orders.view" className="button small" />
                </Link>
                <T as="button" id="orders.again" className="button small" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Order() {
  const message = useMessage();
  const write = useWrite();
  const glued = useConcatenated('order.title');
  const values = { number: code(1042) };
  return (
    <>
      <T as="h1" id="order.title" values={values}>
        {glued
          ? message('frag.order') + message('frag.number') + ' ' + write(values.number)
          : undefined}
      </T>
      <div className="split">
        <section className="panel">
          <ol className="steps">
            <T as="li" id="order.packed" className="step past" />
            <T as="li" id="orders.shipped" className="step past" />
            <T as="li" id="order.out" className="step now" />
            <T as="li" id="orders.delivered" className="step" />
          </ol>
          <div className="row">
            <T as="button" id="order.help" className="button" />
            <T as="button" id="order.invoice" className="button" />
          </div>
        </section>
        <section className="panel gift">
          <T as="h2" id="order.gift" />
          <T as="p" id="order.giftText" />
        </section>
      </div>
    </>
  );
}

function Toggle({ id }: { id: string }) {
  const [on, setOn] = useState(true);
  return (
    <label className="toggle">
      <T id={id} />
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(event) => setOn(event.target.checked)}
      />
    </label>
  );
}

export function Settings() {
  const message = useMessage();
  const write = useWrite();
  const { lang, setLang } = useShop();
  const glued = useConcatenated('settings.saved');
  const saved = date('2026-11-30');
  return (
    <>
      <T as="h1" id="settings.title" />
      <div className="split">
        <section className="panel">
          <T as="h2" id="settings.language" />
          <div className="chips">
            {[{ code: 'en', nativeName: 'English', direction: 'ltr' }, ...LANGUAGES].map(
              (language) => (
                <button
                  key={language.code}
                  type="button"
                  className="chip"
                  lang={language.code}
                  dir={language.direction}
                  aria-pressed={language.code === lang}
                  onClick={() => setLang(language.code)}
                >
                  {language.nativeName}
                </button>
              ),
            )}
          </div>
        </section>
        <section className="panel">
          <T as="h2" id="settings.notifications" />
          <Toggle id="settings.orders" />
          <Toggle id="settings.offers" />
          <T as="h2" id="settings.textSize" />
          <div className="chips">
            <T as="button" id="settings.small" className="chip" aria-pressed="true" />
            <T as="button" id="settings.large" className="chip" aria-pressed="false" />
          </div>
          <T as="button" id="settings.save" className="button primary" />
          <T as="p" id="settings.saved" className="soft" values={{ date: saved }}>
            {glued
              ? message('frag.savedOn') + ' ' + write(saved) + ' ' + message('frag.savedEnd')
              : undefined}
          </T>
        </section>
      </div>
    </>
  );
}
