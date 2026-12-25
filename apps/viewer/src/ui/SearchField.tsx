import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useT } from '../i18n';
import styles from './SearchField.module.css';

const PAUSE = 150;

/** A search field that reports what was typed after a short pause. */
export function SearchField({
  label,
  value,
  onChange,
  field,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  field?: RefObject<HTMLInputElement | null>;
}) {
  const t = useT();
  const [typed, setTyped] = useState(value);
  const own = useRef<HTMLInputElement>(null);
  const input = field ?? own;
  const [known, setKnown] = useState(value);
  // Follows changes from outside, such as "Clear filters" or the Back button.
  if (known !== value) {
    setKnown(value);
    setTyped(value);
  }
  useEffect(() => {
    if (typed === value) return;
    const timer = setTimeout(() => onChange(typed), PAUSE);
    return () => clearTimeout(timer);
  }, [typed, value, onChange]);
  return (
    <div className={styles.search}>
      <Search aria-hidden="true" />
      <input
        ref={input}
        type="text"
        role="searchbox"
        aria-label={label}
        placeholder={label}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          if (typed) setTyped('');
          else event.currentTarget.blur();
        }}
      />
      {typed && (
        <button
          type="button"
          aria-label={t('filter.clearSearch')}
          onClick={() => {
            setTyped('');
            input.current?.focus();
          }}
        >
          <X />
        </button>
      )}
    </div>
  );
}
