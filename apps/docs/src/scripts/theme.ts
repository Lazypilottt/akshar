/** The switch between light and dark. The demo report on the same address uses the same setting. */
import { write } from './storage';

const root = document.documentElement;

for (const button of document.querySelectorAll('[data-theme-switch]')) {
  button.addEventListener('click', () => {
    const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const next = (root.dataset['theme'] ?? system) === 'dark' ? 'light' : 'dark';
    root.dataset['theme'] = next;
    write('akshar.theme', next);
  });
}
