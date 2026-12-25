import { Copy } from 'lucide-react';
import { IconButton } from './Button';
import styles from './CopyField.module.css';
import { useCopy } from './useCopy';

/** A piece of code with a button that copies it. With an address it is a link as well. */
export function CopyField({
  text,
  label,
  copied,
  href,
}: {
  text: string;
  /** Says what the button copies, and what was copied. */
  label: string;
  copied: string;
  href?: string | undefined;
}) {
  const copy = useCopy();
  return (
    <span className={styles.field}>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer">
          <code translate="no">{text}</code>
        </a>
      ) : (
        <code translate="no">{text}</code>
      )}
      <IconButton size="sm" label={label} onClick={() => void copy(text, copied)}>
        <Copy />
      </IconButton>
    </span>
  );
}
