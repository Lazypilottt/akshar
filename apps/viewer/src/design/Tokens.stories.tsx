import type { Meta, StoryObj } from '@storybook/react-vite';

export default { title: 'Foundations/Tokens' } satisfies Meta;

const swatch = (name: string, on: string) => (
  <div
    key={name}
    style={{ padding: 'var(--space-3)', background: `var(--${name})`, color: `var(--${on})` }}
  >
    {name}
  </div>
);
const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(calc(2.5 * var(--space-16)), 1fr))',
  gap: 'var(--space-2)',
};

export const Colours: StoryObj = {
  render: () => (
    <div style={grid}>
      {['bg', 'bg-raised', 'bg-sunken', 'bg-hover', 'bg-active'].map((n) => swatch(n, 'text'))}
      {swatch('bg-inverse', 'text-inverse')}
      {swatch('accent', 'on-accent')}
      {swatch('accent-soft', 'accent')}
      {['critical', 'serious', 'minor', 'good'].map((n) => swatch(n, 'on-severity'))}
      {['critical', 'serious', 'minor', 'good'].map((n) => swatch(`${n}-soft`, n))}
    </div>
  ),
};

export const TypeScale: StoryObj = {
  render: () => (
    <div>
      {['2xl', 'xl', 'lg', 'md', 'sm', 'xs'].map((size) => (
        <p key={size} style={{ fontSize: `var(--text-${size})` }}>
          Every letter, every language <code>--text-{size}</code>
        </p>
      ))}
    </div>
  ),
};

const SAMPLES: [string, string][] = [
  ['hi', 'हर अक्षर, हर भाषा: क्षत्रिय'],
  ['mr', 'प्रत्येक अक्षर, प्रत्येक भाषा'],
  ['bn', 'প্রতিটি অক্ষর, প্রতিটি ভাষা'],
  ['as', 'প্ৰতিটো আখৰ, প্ৰতিটো ভাষা'],
  ['pa', 'ਹਰ ਅੱਖਰ, ਹਰ ਭਾਸ਼ਾ'],
  ['gu', 'દરેક અક્ષર, દરેક ભાષા'],
  ['or', 'ପ୍ରତ୍ୟେକ ଅକ୍ଷର, ପ୍ରତ୍ୟେକ ଭାଷା'],
  ['ta', 'ஒவ்வொரு எழுத்தும், ஒவ்வொரு மொழியும்'],
  ['te', 'ప్రతి అక్షరం, ప్రతి భాష'],
  ['kn', 'ಪ್ರತಿ ಅಕ್ಷರ, ಪ್ರತಿ ಭಾಷೆ'],
  ['ml', 'ഓരോ അക്ഷരവും, ഓരോ ഭാഷയും'],
  ['ur', 'ہر حرف، ہر زبان'],
];

export const Scripts: StoryObj = {
  render: () => (
    <div style={{ fontSize: 'var(--text-xl)' }}>
      {SAMPLES.map(([lang, text]) => (
        <p key={lang} lang={lang} dir={lang === 'ur' ? 'rtl' : 'ltr'}>
          {text}
        </p>
      ))}
    </div>
  ),
};
