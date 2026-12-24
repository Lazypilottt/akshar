import type { ReactNode } from 'react';

/** Lays story samples out in a wrapping row. Only stories use it. */
export const Row = ({ children, column = false }: { children: ReactNode; column?: boolean }) => (
  <div
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      flexDirection: column ? 'column' : 'row',
      alignItems: column ? 'stretch' : 'center',
      gap: 'var(--space-3)',
    }}
  >
    {children}
  </div>
);
