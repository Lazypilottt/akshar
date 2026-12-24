import { expect, it } from 'vitest';
import { matchShortcut, SHORTCUTS } from '../src/app/shortcuts';

const press = (key: string, modifiers = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...modifiers,
});
const ids = SHORTCUTS.map((shortcut) => shortcut.id);

it('matches single keys, sequences and modifier keys', () => {
  expect(matchShortcut(press('?'), '', ids)).toBe('help');
  expect(matchShortcut(press('w'), 'g', ids)).toBe('wall');
  expect(matchShortcut(press('w'), '', ids)).toBeUndefined();
  expect(matchShortcut(press('k', { metaKey: true }), '', ids)).toBe('palette');
  expect(matchShortcut(press('k', { ctrlKey: true }), 'g', ids)).toBe('palette');
});

it('never gives two shortcuts the same keys', () => {
  expect(new Set(SHORTCUTS.map((shortcut) => shortcut.keys)).size).toBe(SHORTCUTS.length);
});
