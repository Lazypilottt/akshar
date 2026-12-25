import type { Findings, Fixes, Run } from '@akshar/capture/schema';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { createReport, type TranslationFix } from '../report/model';
import { ToastProvider } from '../ui';
import { Shorter } from './Shorter';

/** Texts of the demo shop. The suggestions are prepared examples. */
export default { title: 'Inspector/Shorter translations' } satisfies Meta;

const HELP: TranslationFix = {
  ...{ language: 'ta', key: 'order.help', findings: ['one'] },
  ...{ source: 'Get help with this order', current: 'இந்த ஆர்டருக்கு உதவி பெறுங்கள்' },
  size: { need: 264.1, room: 193, unit: 'px' },
  candidates: [
    {
      text: 'ஆர்டருக்கு உதவி',
      size: { need: 157.7, room: 193, unit: 'px' },
      ...{ meaning: 'same', back: 'Help for the order' },
    },
    {
      text: 'உதவி பெறு',
      size: { need: 108.9, room: 193, unit: 'px' },
      ...{ meaning: 'close', back: 'Get help' },
    },
  ],
  dropped: { wide: 1, broken: 0, meaning: 1 },
};

const show = (fix: TranslationFix, chosen?: string): StoryObj => ({
  render: () => {
    const run = { name: 'BugBazaar', startedAt: chosen ?? 'none', screens: [] } as unknown as Run;
    const fixes = { css: [], provider: { name: 'Prepared examples' }, translations: [fix] };
    const report = createReport(
      run,
      { findings: [] } as unknown as Findings,
      fixes as unknown as Fixes,
    );
    return (
      <ToastProvider>
        <div style={{ maxWidth: '24rem' }}>
          <Shorter fix={fix} report={report} />
        </div>
      </ToastProvider>
    );
  },
  ...(chosen !== undefined && {
    play: ({ canvas, userEvent }) =>
      userEvent.click(canvas.getByRole('radio', { name: new RegExp(`^${chosen}`) })),
  }),
});

export const Suggestions = show(HELP);
export const Chosen = show(HELP, 'ஆர்டருக்கு உதவி');
export const NothingFits = show({
  ...{ language: 'te', key: 'cart.remove', findings: ['two'] },
  ...{ source: 'Remove', current: 'తొలగించండి' },
  size: { need: 72.6, room: 58, unit: 'px' },
  candidates: [],
  dropped: { wide: 2, broken: 1, meaning: 0 },
});
export const RightToLeftLines = show({
  ...{ language: 'ur', key: 'product.about', findings: ['three'] },
  ...{ source: 'About this product', current: 'اس چیز کے بارے میں سب کچھ' },
  size: { need: 3, room: 2, unit: 'lines' },
  candidates: [
    {
      text: 'چیز کے بارے میں',
      size: { need: 2, room: 2, unit: 'lines' },
      ...{ meaning: 'same', back: 'About the thing' },
    },
  ],
  dropped: { wide: 0, broken: 0, meaning: 0 },
});
