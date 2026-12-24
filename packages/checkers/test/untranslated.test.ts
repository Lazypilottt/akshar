import { expect, test } from 'vitest';
import { brief, fixtures } from './fixture';

const check = fixtures();
const p = (text: string, attributes = '') => `<p data-key="k" ${attributes}>${text}</p>`;
const ids = async (...args: Parameters<typeof check>) =>
  brief(await check(...args)).map(([id, severity]) => `${id} ${severity}`);

test('text that is still in English', async () => {
  const problems = await check('hi', p('Cash on delivery'), p('Cash on delivery'));
  expect(brief(problems)).toEqual([['untranslated.source', 'serious', 'Cash on delivery']]);
  expect(problems[0]!.message.params).toMatchObject({ key: 'k', language: 'hi' });
});

test('text in Latin letters that is not the English text', async () => {
  expect(await ids('ta', p('Vanakkam nanbargale'), p('Hello friends'))).toEqual([
    'untranslated.latin serious',
  ]);
});

test('text in the script of another language', async () => {
  const problems = await check('bn', p('सूचनाएँ'), p('Notifications'));
  expect(problems[0]!.message).toMatchObject({
    id: 'untranslated.script',
    params: { foundScript: 'Deva', script: 'Beng' },
  });
});

test('single words that were left in another script', async () => {
  const problems = await check('te', p('మీ order మరియు invoice చూడండి'), p('See your order'));
  expect(problems[0]).toMatchObject({
    severity: 'minor',
    message: { id: 'untranslated.mixed', params: { words: 'order, invoice' } },
  });
  expect(await ids('te', p('మీ ऑर्डर చూడండి'))).toEqual(['untranslated.mixed serious']);
});

test('names, abbreviations, units and addresses may stay in Latin letters', async () => {
  const fine = [
    'BugBazaar में आपका स्वागत है',
    'UPI से भुगतान करें',
    '500 kg तक',
    '4K और A4',
    'help@example.org पर लिखें',
    'https://example.org/help देखें',
    'example.org',
    '1,45,000',
    'OTP',
    '।',
  ];
  for (const text of fine) {
    expect(await ids('hi', p(text), p(text), ['BugBazaar']), text).toEqual([]);
  }
});

test('an English month in a date is one finding, not two', async () => {
  expect(await ids('hi', p('24 December 2026 को'))).toEqual(['format.english-month minor']);
});

test('a part with its own language, and names of languages, are left alone', async () => {
  expect(await ids('hi', '<p>यह <i lang="en">terms of service</i> है</p>')).toEqual([]);
  expect(await ids('hi', '<ul><li>தமிழ்</li><li>English</li><li>বাংলা</li></ul>')).toEqual([]);
});

test('a page that forgot to say its language is still checked', async () => {
  const html = '<script>document.documentElement.lang = "en"</script>' + p('Cash on delivery');
  expect(await ids('hi', html, p('Cash on delivery'))).toEqual(['untranslated.source serious']);
});
