/** Puts a button that copies the code on every block of code. */
import { say } from './say';

const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const COPY = icon(
  '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
);
const DONE = icon('<path d="M20 6 9 17l-5-5"/>');
const SHOWN_MS = 2000;

for (const block of document.querySelectorAll<HTMLElement>('pre.astro-code')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button copy';
  button.setAttribute('aria-label', 'Copy the code');
  button.innerHTML = COPY;
  let timer = 0;
  button.addEventListener('click', () => {
    void navigator.clipboard.writeText(block.querySelector('code')!.innerText.trimEnd()).then(
      () => {
        button.innerHTML = DONE;
        say('Copied');
        clearTimeout(timer);
        timer = window.setTimeout(() => {
          button.innerHTML = COPY;
          say('');
        }, SHOWN_MS);
      },
      () => say('The browser did not allow it. Select the code and copy it.'),
    );
  });
  // Code that wraps has no need to be scrolled with the keyboard.
  block.removeAttribute('tabindex');
  block.append(button);
}
