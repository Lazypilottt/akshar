import { FormattedMessage, FormattedNumber, useIntl } from 'react-intl';

export function Cart({
  items,
  weight,
}: {
  items: { name: string; price: number }[];
  weight: number;
}) {
  const { formatMessage, formatNumber } = useIntl();
  return (
    <section>
      <h2>
        <FormattedMessage id="cart.badge" values={{ count: items.length }} />
      </h2>
      <p>{formatMessage({ id: 'cart.count' }, { count: items.length })}</p>
      <ul>
        {items.map((item) => (
          <li key={item.name}>
            {item.name}
            <button type="button">
              {formatMessage({ id: 'cart.remove' }, { product: item.name })}
            </button>
          </li>
        ))}
      </ul>
      <dl>
        <dt>{formatMessage({ id: 'cart.total' })}</dt>
        <dd>
          <FormattedNumber value={items.reduce((sum, { price }) => sum + price, 0)} />
        </dd>
        <dt>{formatMessage({ id: 'cart.weight' })}</dt>
        <dd>{formatNumber(weight) + ' kg'}</dd>
      </dl>
    </section>
  );
}
