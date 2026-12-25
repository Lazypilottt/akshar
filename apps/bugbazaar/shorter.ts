import { NoAnswer, type Provider } from '@akshar/capture';
import type { Meaning } from '@akshar/capture/schema';

type Example = [text: string, back: string, meaning: Meaning];

/**
 * Shorter translations for the texts that do not fit, prepared by a machine in advance. No model is
 * asked during a run, and no fluent reader has checked them yet. They show what `akshar fix` does without a key, and how to
 * connect a service of your own. Some are too long on purpose, because models suggest such texts
 * as well.
 */
const EXAMPLES: Record<string, Example[]> = {
  // Hindi, Punjabi, Gujarati: Sign out
  'साइन आउट करें': [
    ['साइन आउट', 'Sign out', 'same'],
    ['लॉग आउट', 'Log out', 'same'],
    ['लॉग आउट करें', 'Log out', 'same'],
  ],
  'ਸਾਈਨ ਆਉਟ ਕਰੋ': [
    ['ਸਾਈਨ ਆਉਟ', 'Sign out', 'same'],
    ['ਲੌਗ ਆਉਟ', 'Log out', 'same'],
    ['ਬਾਹਰ', 'Outside', 'different'],
  ],
  'સાઇન આઉટ કરો': [
    ['સાઇન આઉટ', 'Sign out', 'same'],
    ['લૉગ આઉટ', 'Log out', 'same'],
  ],
  // Marathi: Buy now
  'आत्ता खरेदी करा': [
    ['आत्ता घ्या', 'Take it now', 'close'],
    ['खरेदी करा', 'Buy', 'close'],
    ['लगेच खरेदी करा', 'Buy at once', 'same'],
  ],
  // Bengali: Save changes
  'পরিবর্তন সংরক্ষণ করুন': [
    ['সংরক্ষণ করুন', 'Save', 'close'],
    ['সেভ করুন', 'Save', 'close'],
    ['পরিবর্তন সেভ করুন', 'Save changes', 'same'],
  ],
  // Assamese: Add to cart
  'কাৰ্টত যোগ কৰক': [
    ['কাৰ্টত থওক', 'Put in the cart', 'same'],
    ['যোগ কৰক', 'Add', 'close'],
  ],
  // Odia, Urdu: Sort by price
  'ମୂଲ୍ୟ ଅନୁସାରେ ସଜାନ୍ତୁ': [
    ['ମୂଲ୍ୟ କ୍ରମ', 'Price order', 'same'],
    ['ଦାମ ଅନୁସାରେ', 'By price', 'close'],
  ],
  'قیمت کے لحاظ سے ترتیب': [
    ['بلحاظ قیمت', 'By price', 'close'],
    ['ترتیب: قیمت', 'Order: price', 'same'],
    ['قیمت سے ترتیب', 'Order by price', 'same'],
  ],
  // Tamil: Get help with this order
  'இந்த ஆர்டருக்கு உதவி பெறு': [
    ['ஆர்டருக்கு உதவி', 'Help for the order', 'same'],
    ['உதவி பெறு', 'Get help', 'close'],
    ['இந்த ஆர்டருக்கு உதவி', 'Help for this order', 'same'],
  ],
  // Telugu: Remove
  తొలగించండి: [
    ['తీసేయండి', 'Take away', 'same'],
    ['తొలగించు', 'Remove', 'same'],
  ],
  // Kannada: Track order
  'ಆರ್ಡರ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ': [
    ['ಟ್ರ್ಯಾಕ್ ಮಾಡಿ', 'Track', 'close'],
    ['ಆರ್ಡರ್ ಟ್ರ್ಯಾಕ್', 'Order track', 'close'],
  ],
  // Malayalam: See all products
  'എല്ലാ ഉൽപ്പന്നങ്ങളും കാണുക': [
    ['എല്ലാം കാണുക', 'See all', 'close'],
    ['എല്ലാ ഉൽപ്പന്നങ്ങളും', 'All products', 'same'],
    ['ഉൽപ്പന്നങ്ങൾ', 'Products', 'close'],
  ],
};
const ALL = Object.values(EXAMPLES).flat();

function find<T>(value: T | undefined): T {
  if (value === undefined) throw new NoAnswer('There is no example for this text.');
  return value;
}

export const examples: Provider = {
  name: 'Prepared examples',
  shorten: ({ current, tooLong }) => {
    const texts = find(EXAMPLES[current]).map(([text]) => text);
    return Promise.resolve(texts.filter((text) => !tooLong.includes(text)));
  },
  translateBack: ({ texts }) =>
    Promise.resolve(texts.map((text) => find(ALL.find((item) => item[0] === text))[1])),
  compare: ({ texts }) =>
    Promise.resolve(texts.map((back) => find(ALL.find((item) => item[1] === back))[2])),
};
