import { Download } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { useT } from '../i18n';
import type { Report, Size, TranslationFix } from '../report/model';
import { languageName, listOf } from '../report/names';
import { Quote } from '../report/say';
import { Badge, Button, useToast } from '../ui';
import { download, PATCH_FILE, useChoices } from './choices';
import styles from './Shorter.module.css';

/** Shorter translations that fit. The reader picks one, and takes all picks home as a file. */
export function Shorter({ fix, report }: { fix: TranslationFix; report: Report }) {
  const t = useT();
  const toast = useToast();
  const name = useId();
  const { count, chosen, choose, patch } = useChoices(report);
  const { language, candidates, current, size, dropped } = fix;
  const provider = <Quote>{report.provider}</Quote>;
  const left = [
    dropped.wide > 0 && t('fix.wide', { n: dropped.wide }),
    dropped.broken > 0 && t('fix.broken', { n: dropped.broken }),
    dropped.meaning > 0 && t('fix.different', { n: dropped.meaning }),
  ].filter((part) => part !== false);
  const list = listOf(t, left);
  // The widest text fills the whole bar, so the bars can be compared.
  const widest = Math.max(size.need, size.room);
  const option = (text: string, itsSize: Size, isCurrent: boolean) => ({
    ...{ name, language, size: itsSize, widest, text },
    checked: (chosen(fix) ?? current) === text,
    onChoose: () => choose(fix, isCurrent ? undefined : text),
  });
  return (
    <div className={styles.section}>
      <h3>{t('fix.shorter')}</h3>
      {candidates.length === 0 ? (
        <p>{t.rich('fix.none', { name: provider })}</p>
      ) : (
        <>
          <p>
            {t.rich('fix.shorterFrom', { name: provider, language: languageName(t, language) })}
          </p>
          <div role="radiogroup" aria-label={t('fix.shorter')} className={styles.options}>
            <Option {...option(current, size, true)}>{t('fix.keep')}</Option>
            {candidates.map(({ text, size: itsSize, back, meaning }) => (
              <Option key={text} {...option(text, itsSize, false)}>
                <span>
                  {t.rich('fix.back', {
                    text: <Quote lang={report.run.sourceLanguage}>{back}</Quote>,
                  })}
                </span>
                <Badge tone={meaning === 'same' ? 'good' : 'neutral'}>{t(`fix.${meaning}`)}</Badge>
              </Option>
            ))}
          </div>
        </>
      )}
      {left.length > 0 && <p className={styles.left}>{t('fix.dropped', { list })}</p>}
      {count > 0 && (
        <div className={styles.patch}>
          <span>{t('fix.accepted', { n: count })}</span>
          <Button
            size="sm"
            onClick={() => {
              download(patch());
              toast(t('fix.downloaded', { file: PATCH_FILE }));
            }}
          >
            <Download aria-hidden="true" />
            {t('fix.download')}
          </Button>
        </div>
      )}
    </div>
  );
}

function Option({
  name,
  text,
  language,
  size: { need, room, unit },
  widest,
  checked,
  onChoose,
  children,
}: {
  name: string;
  text: string;
  language: string;
  size: Size;
  widest: number;
  checked: boolean;
  onChoose: () => void;
  children: React.ReactNode;
}) {
  const t = useT();
  const share = (value: number) => `${Math.min(100, (value / widest) * 100)}%`;
  const bar = { '--need': share(need), '--room': share(room) } as CSSProperties;
  const rounded = { need: Math.round(need), room: Math.round(room) };
  return (
    <label className={styles.option}>
      <input type="radio" name={name} checked={checked} onChange={onChoose} />
      <span className={styles.words} lang={language} dir="auto" translate="no">
        {text}
      </span>
      <span className={styles.size}>
        {unit === 'px'
          ? t('fix.px', rounded)
          : t('fix.lines', { need: rounded.need, n: rounded.room })}
      </span>
      <span
        aria-hidden="true"
        className={styles.bar}
        data-too-wide={need > room || undefined}
        style={bar}
      />
      <span className={styles.note}>{children}</span>
    </label>
  );
}
