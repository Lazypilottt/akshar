import { FormattedMessage, defineMessages, useIntl } from 'react-intl';
import { Link, Lock, Mail } from './parts';

const messages = defineMessages({
  signIn: { id: 'account.signIn', defaultMessage: 'Sign in' },
  signOut: { id: 'account.signOut', defaultMessage: 'Sign out' },
});

/** Nothing here is wrong, although a lot of it looks a little like a glued sentence. */
export function Account({
  name,
  email,
  isActive,
}: {
  name: string;
  email: string;
  isActive: boolean;
}) {
  const intl = useIntl();
  const t = (id: string, values?: Record<string, string>) => intl.formatMessage({ id }, values);
  document.title = `${t('account.title')} | BugBazaar`;
  console.log('Opened ' + t('account.title') + ' for ' + email);
  if (!name) throw new Error('No name in ' + t('account.title'));
  return (
    <main className={'page ' + (isActive ? 'active' : '')} id={`page-${t('account.title')}`}>
      <h1>{t('account.title')}</h1>
      <p>{t('account.greeting', { name })}</p>
      <p>
        {t('account.saved')} {t('account.reload')}
      </p>
      <p>
        {t('account.email')}: {email}
      </p>
      <label>
        {t('account.email')} <small>{t('account.optional')}</small>
        <input placeholder={t('account.searchFor')} aria-label={t('account.email')} />
      </label>
      <button type="button" onClick={() => alert(t('account.saved'))}>
        <Lock /> {t('account.signIn')}
      </button>
      <button type="button">
        {intl.formatMessage(messages.signOut)} <kbd>Q</kbd>
      </button>
      <Link to={'/shop/' + name}>
        <Mail /> {t('account.back')}
      </Link>
      <FormattedMessage
        id="account.terms"
        defaultMessage="By signing in you accept our <link>terms</link>."
        values={{ link: (text) => <a href="/terms">{text}</a> }}
      />
    </main>
  );
}
