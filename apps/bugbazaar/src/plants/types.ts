export type Mechanism =
  | { mechanism: 'fixed-width' | 'spill' | 'ellipsis' | 'tight-box'; px: number }
  | { mechanism: 'fixed-height'; em: number }
  | { mechanism: 'tight-line' }
  | { mechanism: 'text'; text: string }
  | { mechanism: 'font'; family: string }
  | { mechanism: 'slice'; at: number }
  | { mechanism: 'hard-wrap'; at: number[] }
  | { mechanism: 'language'; from: string }
  | { mechanism: 'number'; style: 'western' | 'symbol-after' | 'mixed-digits' }
  | { mechanism: 'date'; style: 'us' | 'iso' | 'english-month' | 'mixed-digits' }
  | { mechanism: 'concatenated' };

export interface Plant {
  id: string;
  class: number;
  language: string;
  route: string;
  selector: string;
  description: string;
  how: Mechanism;
  /** Other classes that the same mistake causes at the same place. */
  also?: number[];
  /** Set when the bug shows only with a restricted set of system fonts. */
  profile?: 'low-end-android';
  /** Whether the bug shows in stress text: only there, or there and in the translations. */
  mode?: 'pseudo' | 'both';
}
