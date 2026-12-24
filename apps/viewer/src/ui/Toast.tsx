import { X } from 'lucide-react';
import { Toast as Radix } from 'radix-ui';
import { createContext, use, useCallback, useState, type ReactNode } from 'react';
import { useT } from '../i18n';
import styles from './Toast.module.css';

const ToastContext = createContext<(message: string) => void>(() => undefined);

/** Returns a function that shows a short message for a few seconds. */
export const useToast = () => use(ToastContext);

export function ToastProvider({
  children,
  initial = [],
}: {
  children: ReactNode;
  initial?: string[];
}) {
  const t = useT();
  const [toasts, setToasts] = useState(() => initial.map((message, id) => ({ id, message })));
  const show = useCallback((message: string) => {
    setToasts((current) => [...current.slice(-2), { id: Date.now() + Math.random(), message }]);
  }, []);
  return (
    <ToastContext value={show}>
      <Radix.Provider label={t('toast.label')} duration={5000}>
        {children}
        {toasts.map(({ id, message }) => (
          <Radix.Root
            key={id}
            className={styles.toast}
            onOpenChange={(open) => {
              if (!open) setToasts((current) => current.filter((toast) => toast.id !== id));
            }}
          >
            <Radix.Description>{message}</Radix.Description>
            <Radix.Close className={styles.close} aria-label={t('close')}>
              <X />
            </Radix.Close>
          </Radix.Root>
        ))}
        <Radix.Viewport className={styles.viewport} label={`${t('toast.label')} ({hotkey})`} />
      </Radix.Provider>
    </ToastContext>
  );
}
