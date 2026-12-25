import { Trans, useTranslation } from 'react-i18next';

export function Files({ files, name, date }) {
  const { t } = useTranslation('files');
  if (files.length === 0) {
    return (
      <p>
        {t('files.empty')} {t('files.hint')}
      </p>
    );
  }
  return (
    <>
      <h1>{t('files.title')}</h1>
      <p title={t('files.shared', { name, date })}>{t('files.count', { count: files.length })}</p>
      <Trans i18nKey="files.shared" values={{ name, date }}>
        Shared with <b>{{ name }}</b> on {{ date }}
      </Trans>
      {files.map((file) => (
        <p key={file.name} className={`file file-${file.type}`}>
          {file.name} · {t('files.size')}: {file.size} MB
        </p>
      ))}
    </>
  );
}
