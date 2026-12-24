import type { ReactNode } from 'react';

export type ProductId =
  'scarf' | 'honey' | 'bangles' | 'polish' | 'brooch' | 'kite' | 'magnifier' | 'cabinet';

const ink = 'var(--draw-ink)';
const paper = 'var(--draw-paper)';
const leaf = 'var(--draw-leaf)';
const lac = 'var(--draw-lac)';
const gold = 'var(--draw-gold)';

const DRAWINGS: Record<ProductId, { tile: number; art: ReactNode }> = {
  scarf: {
    tile: 3,
    art: (
      <>
        <path d="M34 26h52v18H34z" fill={ink} />
        <path d="M36 30c14 10 34 10 48 0v14c-14 10-34 10-48 0z" fill={gold} />
        <path d="M44 42 36 96h18l6-50zM76 42l8 48H68l-8-44z" fill={gold} />
        <path d="M40 74h17M38 84h18M66 72h16M67 82h17" stroke={lac} strokeWidth="4" />
        <path d="M38 96v7m5-7v7m5-7v7m5-7v7M70 90v7m5-7v7m5-7v7" stroke={ink} strokeWidth="2" />
      </>
    ),
  },
  honey: {
    tile: 2,
    art: (
      <>
        <path d="M38 24h44v12H38z" fill={lac} />
        <path d="M36 36h48l6 12v42a10 10 0 0 1-10 10H40a10 10 0 0 1-10-10V48z" fill={paper} />
        <path d="M32 58c10-6 18 5 28 0s18-5 28 0v31a9 9 0 0 1-9 9H41a9 9 0 0 1-9-9z" fill={gold} />
        <path d="m60 64 9 5v11l-9 5-9-5V69z" fill="none" stroke={ink} strokeWidth="3" />
      </>
    ),
  },
  bangles: {
    tile: 1,
    art: (
      <>
        <ellipse cx="50" cy="62" rx="26" ry="32" fill="none" stroke={lac} strokeWidth="9" />
        <ellipse cx="60" cy="60" rx="26" ry="32" fill="none" stroke={paper} strokeWidth="7" />
        <ellipse cx="70" cy="58" rx="26" ry="32" fill="none" stroke={leaf} strokeWidth="9" />
        <g fill={gold}>
          <circle cx="70" cy="26" r="3.5" />
          <circle cx="96" cy="58" r="3.5" />
          <circle cx="70" cy="90" r="3.5" />
          <circle cx="88" cy="35" r="3" />
          <circle cx="88" cy="81" r="3" />
        </g>
      </>
    ),
  },
  polish: {
    tile: 4,
    art: (
      <>
        <ellipse cx="60" cy="80" rx="36" ry="14" fill={ink} />
        <path d="M24 60v20c0 8 16 14 36 14s36-6 36-14V60z" fill={leaf} />
        <ellipse cx="60" cy="60" rx="36" ry="14" fill={paper} />
        <ellipse cx="60" cy="60" rx="29" ry="10" fill={gold} />
        <path d="M46 58c6-4 12 4 18 0" stroke={paper} strokeWidth="3" fill="none" />
        <path d="M34 34 78 22l5 12-46 14z" fill={lac} />
      </>
    ),
  },
  brooch: {
    tile: 1,
    art: (
      <>
        <path
          d="M38 48 22 38m16 24H20m18 12-14 12m58-38 16-10M82 62h18M82 74l14 12"
          stroke={ink}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M48 28c0-14 24-14 24 0l-3 8H51z" fill={ink} />
        <ellipse cx="60" cy="66" rx="25" ry="33" fill={leaf} />
        <path d="M60 33v66" stroke={ink} strokeWidth="3" />
        <path
          d="M44 50c4-9 9-12 13-13M44 78c3 8 8 12 13 14"
          stroke={gold}
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="70" cy="58" r="4" fill={gold} />
        <circle cx="70" cy="76" r="4" fill={gold} />
      </>
    ),
  },
  kite: {
    tile: 4,
    art: (
      <>
        <path
          d="M58 52C40 14 14 26 20 46c4 14 20 16 38 12zM62 52c18-38 44-26 38-6-4 14-20 16-38 12z"
          fill={lac}
        />
        <path
          d="M58 60C40 60 28 74 36 86c8 10 20-6 22-22zM62 60c18 0 30 14 22 26-8 10-20-6-22-22z"
          fill={gold}
        />
        <circle cx="35" cy="42" r="6" fill={paper} />
        <circle cx="85" cy="42" r="6" fill={paper} />
        <path
          d="M60 34v40m0-40c-2-8-6-12-11-14m11 14c2-8 6-12 11-14"
          stroke={ink}
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M60 74c-8 12 10 16 0 32" stroke={ink} strokeWidth="2" fill="none" />
      </>
    ),
  },
  magnifier: {
    tile: 2,
    art: (
      <>
        <path d="m74 74 22 22" stroke={lac} strokeWidth="12" strokeLinecap="round" />
        <circle cx="52" cy="52" r="30" fill={paper} stroke={ink} strokeWidth="7" />
        <ellipse cx="52" cy="54" rx="9" ry="13" fill={ink} />
        <circle cx="52" cy="38" r="5" fill={ink} />
        <path
          d="m43 48-10-6m10 12H32m11 7-9 7m27-20 10-6M61 54h11m-11 7 9 7"
          stroke={ink}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </>
    ),
  },
  cabinet: {
    tile: 3,
    art: (
      <>
        <path d="M28 18h64v78H28z" fill={ink} />
        <path d="M34 96v8m52-8v8" stroke={ink} strokeWidth="6" />
        <g fill={gold}>
          <path d="M34 24h52v12H34zM34 40h52v12H34zM34 56h24v34H34zM62 56h24v34H62z" />
        </g>
        <g fill={ink}>
          <circle cx="60" cy="30" r="2.5" />
          <circle cx="60" cy="46" r="2.5" />
        </g>
        <path
          d="M46 64c-8-6-10 6 0 8 10-2 8-14 0-8zm0 8v8M74 64c-8-6-10 6 0 8 10-2 8-14 0-8zm0 8v8"
          stroke={lac}
          strokeWidth="3"
          fill={paper}
        />
      </>
    ),
  },
};

/** A drawing on a coloured tile. Decorative: the product name always stands next to it. */
export function Picture({ product, className }: { product: ProductId; className: string }) {
  const { tile, art } = DRAWINGS[product];
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      aria-hidden="true"
      style={{ background: `var(--tile-${tile})` }}
    >
      {art}
    </svg>
  );
}

export const Beetle = () => (
  <svg viewBox="0 0 32 32" className="brand-mark" aria-hidden="true">
    <path
      d="M9 13 3 9m6 8H2m7 4-5 5m19-13 6-4m-6 8h7m-7 4 5 5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M12 6c0-5 8-5 8 0l-1 3h-6zM16 9c6 0 8 5 8 10s-3 11-7 11V13h-2v17c-4 0-7-6-7-11S10 9 16 9z"
      fill="currentColor"
    />
  </svg>
);
