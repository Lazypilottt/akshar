import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import type { FontFace } from '@akshar/capture/schema';
import { LANGUAGES } from '@akshar/script';
import { familiesOf, matchFaces } from '../src/typeset';
import { fixtures } from './fixture';

const face = (weight: string, style = 'normal'): FontFace => ({
  ...{ family: 'A', weight, style, unicodeRange: 'U+0-10FFFF', url: `${weight} ${style}` },
});
const pick = (faces: FontFace[], weight: number, style = 'normal') =>
  matchFaces(faces, weight, style).map(({ url }) => url);

test('font-family lists are read with and without quotes', () => {
  expect(familiesOf(`"Noto Sans", 'Mangal' , Nirmala UI, sans-serif`)).toEqual([
    'Noto Sans',
    'Mangal',
    'Nirmala UI',
    'sans-serif',
  ]);
});

test('the nearest weight and the right style are chosen as in CSS', () => {
  const some = [face('300'), face('400'), face('700'), face('400', 'italic')];
  expect(pick(some, 400)).toEqual(['400 normal']);
  expect(pick(some, 500)).toEqual(['400 normal']);
  expect(pick(some, 600)).toEqual(['700 normal']);
  expect(pick(some, 200)).toEqual(['300 normal']);
  expect(pick(some, 700, 'italic')).toEqual(['400 italic']);
  expect(pick([face('300'), face('900')], 700)).toEqual(['900 normal']);
  expect(pick([face('100 900'), face('400')], 650)).toEqual(['100 900 normal']);
  expect(pick([face('normal'), face('bold')], 700)).toEqual(['bold normal']);
});

describe('measured letters', () => {
  const TEXTS: Record<string, string> = {
    ...{ hi: 'कीटों ने बनाया', mr: 'सर्व उत्पादने', bn: 'সব পণ্য দেখুন', as: 'কাৰ্ট খালী আছে' },
    ...{ pa: 'ਸਾਰੇ ਉਤਪਾਦ', gu: 'બધી પ્રોડક્ટ', or: 'ସମସ୍ତ ଉତ୍ପାଦ', ta: 'எல்லாப் பொருட்களும்' },
    ...{
      te: 'అన్ని ఉత్పత్తులు',
      kn: 'ಎಲ್ಲಾ ಉತ್ಪನ್ನಗಳು',
      ml: 'എല്ലാ ഉൽപ്പന്നങ്ങളും',
      ur: 'تمام مصنوعات دیکھیں',
    },
  };
  const check = fixtures();

  test.each(LANGUAGES.map(({ name, code }) => [name, code]))(
    'reach as far as the ink on the screen in %s',
    async (_, code) => {
      const html = `<p style="font-size:40px;line-height:4;white-space:nowrap">${TEXTS[code]}</p>`;
      const { layout, picture } = await check.layout(code, html);
      const { data, info } = await sharp(picture)
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const rows = Array.from({ length: info.height }, (_, row) =>
        data.subarray(row * info.width, (row + 1) * info.width).some((value) => value < 128),
      );
      const [{ above, below }] = layout.reach() as [{ above: number; below: number }];
      const baseline = layout.text.lines[0]!.box.y + layout.text.ascent;
      expect(Math.abs(baseline - above - rows.indexOf(true))).toBeLessThan(1.5);
      expect(Math.abs(baseline + below - rows.lastIndexOf(true) - 1)).toBeLessThan(1.5);
    },
  );
});
