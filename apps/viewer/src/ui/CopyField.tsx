import { Copy } from 'lucide-react';
import { useT } from '../i18n';
import { IconButton } from './Button';
import styles from './CopyField.module.css';
import { useToast } from './Toast';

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
  const t = useT();
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast(copied);
    } catch {
      toast(t('copy.failed'));
    }
  };
  return (
    <span className={styles.field}>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer">
          <code>{text}</code>
        </a>
      ) : (
        <code>{text}</code>
      )}
      <IconButton size="sm" label={label} onClick={() => void copy()}>
        <Copy />
      </IconButton>
    </span>
  );
}
