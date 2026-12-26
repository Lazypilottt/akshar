/** Opens the search and the list of shortcuts, and filters the search while someone types. */
import { say } from './say';
import { read, write } from './storage';

const SINGLE_KEYS = 'akshar.singleKeys';
const search = document.querySelector<HTMLDialogElement>('dialog#search')!;
const shortcuts = document.querySelector<HTMLDialogElement>('dialog#shortcuts')!;
const input = search.querySelector('input')!;
const list = search.querySelector('ul')!;
const empty = search.querySelector<HTMLElement>('.empty')!;
const items = [...list.querySelectorAll<HTMLElement>('[data-words]')].map((element) => ({
  element,
  row: element.parentElement!,
  words: element.dataset['words']!.toLowerCase(),
  part: element.dataset['part']?.toLowerCase(),
}));

let shown = items;

function filter() {
  const wanted = input.value.toLowerCase().split(/\s+/).filter(Boolean);
  // A section shows only when someone looks for a word of its own title.
  shown = items.filter(
    ({ words, part }) =>
      wanted.every((word) => words.includes(word)) &&
      (part === undefined || wanted.some((word) => part.includes(word))),
  );
  for (const item of items) {
    item.row.hidden = !shown.includes(item);
    item.element.classList.toggle('first', wanted.length > 0 && item === shown[0]);
  }
  list.hidden = shown.length === 0;
  empty.hidden = shown.length > 0;
  say(wanted.length === 0 ? '' : `${shown.length} found`);
}

function open(dialog: HTMLDialogElement) {
  if (dialog.open) return;
  search.close();
  shortcuts.close();
  if (dialog === search) {
    input.value = '';
    filter();
  }
  dialog.showModal();
}

for (const button of document.querySelectorAll<HTMLElement>('[data-open]'))
  button.addEventListener('click', () =>
    open(button.dataset['open'] === 'search' ? search : shortcuts),
  );

for (const dialog of [search, shortcuts]) {
  // The dialog has no padding, so a click on the dialog itself is one beside its content.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
}

input.addEventListener('input', filter);
list.addEventListener('click', () => search.close());
search.addEventListener('close', () => say(''));
search.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target === input) {
    event.preventDefault();
    if (input.value.trim()) shown[0]?.element.click();
    return;
  }
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step || shown.length === 0) return;
  event.preventDefault();
  const at = shown.findIndex(({ element }) => element === document.activeElement);
  const next = at + step;
  if (next < 0) input.focus();
  else shown[Math.min(next, shown.length - 1)]!.element.focus();
});

const singleKeys = document.querySelector<HTMLInputElement>('#single-keys')!;
singleKeys.checked = read(SINGLE_KEYS) !== 'off';
singleKeys.addEventListener('change', () => write(SINGLE_KEYS, singleKeys.checked ? 'on' : 'off'));

document.addEventListener('keydown', (event) => {
  if (event.altKey) return;
  if (event.ctrlKey || event.metaKey) {
    if (event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    if (search.open) search.close();
    else open(search);
    return;
  }
  // For a moment, the field of a dialog that has just closed still has the focus.
  const isTyping =
    event.target instanceof HTMLInputElement &&
    event.target.type !== 'checkbox' &&
    event.target.checkVisibility();
  if (isTyping || !singleKeys.checked) return;
  if (event.key === '/' || event.key === '?') {
    event.preventDefault();
    open(event.key === '/' ? search : shortcuts);
  }
});
