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
    '/home/aditya/school',
    'C:\\Users\\aditya',
    '1,45,000',
    'OTP',
    '।',
  ];
  for (const text of fine) {
    expect(await ids('hi', p(text), p(text), ['BugBazaar']), text).toEqual([]);
  }
  expect(await ids('ml', p('BugBazaarൽ തിരയുക'), p(''), ['BugBazaar'])).toEqual([]);
  expect(await ids('ml', p('BugBazaars തിരയുക'), p(''), ['BugBazaar'])).toHaveLength(1);
  const command = p('अब “akshar run” चलाएँ');
  expect(await ids('hi', command, command, ['Akshar', 'akshar run'])).toEqual([]);
});

test('an English month in a date is one finding, not two', async () => {
  expect(await ids('hi', p('24 December 2026 को'))).toEqual(['format.english-month minor']);
});

test('a part with its own language, and names of languages, are left alone', async () => {
  expect(await ids('hi', '<p>यह <i lang="en">terms of service</i> है</p>')).toEqual([]);
  expect(await ids('hi', '<ul><li>தமிழ்</li><li>English</li><li>বাংলা</li></ul>')).toEqual([]);
  for (const name of ['Deutsch', 'Español', 'العَرَبِيَّة', 'தமிழ் (இலங்கை)']) {
    expect(await ids('hi', p(name)), name).toEqual([]);
  }
  // A name that is not in the list, alone and in a menu of languages.
  expect(await ids('hi', p('Bahasa Indonesia'))).toHaveLength(1);
  const menu = ['தமிழ்', 'Deutsch', 'Bahasa Indonesia', 'मराठी', 'Chinyanja'];
  const links = menu.map((name) => `<li><a href="#">${name}</a></li>`).join('');
  expect(await ids('hi', `<ul>${links}</ul>`)).toEqual([]);
});

test('what the page marks as not to be translated is left alone, but still has to fit', async () => {
  const quote = (text: string) => `<p>खोज: <q translate="no">${text}</q></p>`;
  // Not translated, a wrong format, a mark without a letter, and a text cut inside a syllable.
  for (const text of ['Cash on delivery', '₹145,000', 'संग्रह के िलए', 'भुगतान क्…']) {
    expect(await ids('hi', `<p>खोज: ${text}</p>`), text).toHaveLength(1);
    expect(await ids('hi', quote(text)), text).toEqual([]);
  }
  expect(await ids('hi', `<p translate="no"><b>Cash</b></p>`)).toEqual([]);
  expect(await ids('hi', `<p translate="no"><b translate="yes">Cash</b></p>`)).toEqual([
    'untranslated.latin serious',
  ]);
  const narrow = '<p translate="no" style="width:60px;overflow:hidden;white-space:nowrap">';
  expect(await ids('hi', `${narrow}Cash on delivery</p>`)).toEqual(['overflow.cut serious']);
});

test('a page that forgot to say its language is still checked', async () => {
  const html = '<script>document.documentElement.lang = "en"</script>' + p('Cash on delivery');
  expect(await ids('hi', html, p('Cash on delivery'))).toEqual(['untranslated.source serious']);
});
