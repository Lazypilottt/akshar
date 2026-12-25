import { cx } from './cx';
import styles from './Kbd.module.css';

const isMac = () => typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);

const NAMES: Record<string, string> = {
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  escape: 'Esc',
  enter: 'Enter',
  shift: 'Shift',
};

/** Shows a shortcut such as "mod+k" (⌘K on a Mac, Ctrl K elsewhere) or "g w" (G, then W). */
export function Kbd({ keys, inverse = false }: { keys: string; inverse?: boolean }) {
  return (
    <kbd className={cx(styles.keys, inverse && styles.inverse)} translate="no">
      {keys.split(/(?<=.)[+ ](?=.)/).map((key, index) => (
        <span key={index} className={styles.key}>
          {key === 'mod' ? (isMac() ? '⌘' : 'Ctrl') : (NAMES[key] ?? key.toUpperCase())}
        </span>
      ))}
    </kbd>
  );
}
