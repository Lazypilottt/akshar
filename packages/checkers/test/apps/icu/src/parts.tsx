import type { ReactNode } from 'react';

export const Link = ({ to, children }: { to: string; children: ReactNode }) => (
  <a href={to}>{children}</a>
);
export const Lock = () => <svg className="icon" />;
export const Mail = () => <svg className="icon" />;
