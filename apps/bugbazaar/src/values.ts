/** Typed message parameters, so that one place decides how each kind is written. */
export type Value =
  | { kind: 'money'; value: number }
  | { kind: 'number'; value: number }
  /** Order numbers, PIN codes and house numbers: local digits, no grouping. */
  | { kind: 'code'; value: number }
  | { kind: 'date'; iso: string }
  | { kind: 'text'; id: string };

export const money = (value: number): Value => ({ kind: 'money', value });
export const number = (value: number): Value => ({ kind: 'number', value });
export const code = (value: number): Value => ({ kind: 'code', value });
export const date = (iso: string): Value => ({ kind: 'date', iso });
export const text = (id: string): Value => ({ kind: 'text', id });
