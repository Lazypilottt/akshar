import { Copy } from 'lucide-react';
import { IconButton } from './Button';
import styles from './CodeBlock.module.css';
import { useCopy } from './useCopy';

/** Several lines of code with a button that copies them. */
export function CodeBlock({
  code,
  label,
  copied,
}: {
  code: string;
  /** Says what the button copies, and what was copied. */
  label: string;
  copied: string;
}) {
  const copy = useCopy();
  return (
    <div className={styles.block}>
      <pre className={styles.code}>
        <code translate="no">{code}</code>
      </pre>
      <IconButton
        size="sm"
        label={label}
        className={styles.copy}
        onClick={() => void copy(code, copied)}
      >
        <Copy />
      </IconButton>
    </div>
  );
}
