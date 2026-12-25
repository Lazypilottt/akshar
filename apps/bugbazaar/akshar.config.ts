import { defineConfig } from '@akshar/capture';
import { examples } from './shorter.ts';

// Name a model of the Claude API here to ask it instead of using the examples.
const model = process.env['AKSHAR_MODEL'];

export default defineConfig({
  name: 'BugBazaar',
  baseURL: 'http://localhost:4173',
  // SHOP_BUILD=dist-fixed checks the build without the planted bugs.
  server: { command: `pnpm preview --outDir ${process.env['SHOP_BUILD'] ?? 'dist'}` },
  routes: [
    { path: '/', name: 'Home' },
    { path: '/search', name: 'All products' },
    { path: '/search/none', name: 'Nothing found' },
    { path: '/product', name: 'Product' },
    { path: '/cart', name: 'Cart' },
    { path: '/cart/empty', name: 'Empty cart' },
    { path: '/checkout', name: 'Checkout' },
    { path: '/done', name: 'Order placed' },
    { path: '/profile', name: 'Profile' },
    { path: '/orders', name: 'Orders' },
    { path: '/order', name: 'One order' },
    { path: '/settings', name: 'Settings' },
  ],
  languages: ['hi', 'mr', 'bn', 'as', 'pa', 'gu', 'or', 'ta', 'te', 'kn', 'ml', 'ur'],
  switchLanguage: { by: 'query', name: 'lang' },
  ready: 'main h1',
  keyAttribute: 'data-i18n',
  messages: 'src/messages/{language}.json',
  code: ['src'],
  allowWords: ['BugBazaar', 'UPI'],
  fixer: model ? { provider: 'claude', model } : { provider: examples },
  // Serif system fonts, so that text that fell out of the web fonts is easy to see.
  fontProfiles: ['contrast', { name: 'low-end-android', viewports: ['phone-small'] }],
});
