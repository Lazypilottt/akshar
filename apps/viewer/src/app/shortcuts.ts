import { useEffect, useRef } from 'react';
import type { MessageKey } from '../i18n';

/** Every shortcut in the viewer. The `?` sheet is built from this list. */
export const SHORTCUTS = [
  { id: 'palette', keys: 'mod+k', label: 'palette.open', group: 'shortcuts.general' },
  { id: 'help', keys: '?', label: 'shortcuts.title', group: 'shortcuts.general' },
  { id: 'wall', keys: 'g w', label: 'nav.wall', group: 'shortcuts.views' },
  { id: 'findings', keys: 'g f', label: 'nav.findings', group: 'shortcuts.views' },
  { id: 'compare', keys: 'g c', label: 'nav.compare', group: 'shortcuts.views' },
  { id: 'search', keys: '/', label: 'filter.search', group: 'shortcuts.wall' },
  { id: 'zoomIn', keys: '+', label: 'wall.zoomIn', group: 'shortcuts.wall' },
  { id: 'zoomOut', keys: '-', label: 'wall.zoomOut', group: 'shortcuts.wall' },
  { id: 'next', keys: 'j', label: 'inspect.next', group: 'shortcuts.inspect' },
  { id: 'previous', keys: 'k', label: 'inspect.previous', group: 'shortcuts.inspect' },
  { id: 'nextLanguage', keys: ']', label: 'inspect.nextLanguage', group: 'shortcuts.inspect' },
  {
    id: 'previousLanguage',
    keys: '[',
    label: 'inspect.previousLanguage',
    group: 'shortcuts.inspect',
  },
] as const satisfies readonly { id: string; keys: string; label: MessageKey; group: MessageKey }[];

export type ShortcutId = (typeof SHORTCUTS)[number]['id'];
export const keysFor = (id: ShortcutId): string =>
  SHORTCUTS.find((shortcut) => shortcut.id === id)!.keys;

const SETTING = 'akshar.singleKeys';
const SEQUENCE_MS = 900;

/** WCAG 2.1.4: people must be able to turn single-character shortcuts off. */
export function singleKeysEnabled(): boolean {
  try {
    return localStorage.getItem(SETTING) !== 'off';
  } catch {
    return true;
  }
}
export function setSingleKeys(enabled: boolean): void {
  try {
    localStorage.setItem(SETTING, enabled ? 'on' : 'off');
  } catch {
    // Without storage the default stays in place.
  }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Matches one key press; `pending` is the first key of a sequence such as "g w". */
export function matchShortcut(
  event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>,
  pending: string,
  ids: readonly ShortcutId[],
): ShortcutId | undefined {
  const names: Record<string, string> = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
  };
  const key = names[event.key] ?? event.key.toLowerCase();
  if (event.altKey) return undefined;
  const pressed =
    event.metaKey || event.ctrlKey ? `mod+${key}` : pending ? `${pending} ${key}` : key;
  return SHORTCUTS.find((shortcut) => shortcut.keys === pressed && ids.includes(shortcut.id))?.id;
}

type Handlers = Partial<Record<ShortcutId, () => void>>;
const registry = new Set<{ readonly current: Handlers }>();
let pending = { key: '', at: 0 };

function onKeyDown(event: KeyboardEvent): void {
  const modified = event.metaKey || event.ctrlKey;
  if (event.defaultPrevented || event.repeat) return;
  if (!modified && (isTyping(event.target) || !singleKeysEnabled())) return;
  // Inside an open dialog only the dialog's own keys apply.
  if (!modified && document.querySelector('[role=dialog][data-state=open]')) return;

  const first = performance.now() - pending.at < SEQUENCE_MS ? pending.key : '';
  pending = { key: event.key.length === 1 ? event.key.toLowerCase() : '', at: performance.now() };
  for (const handlers of [...registry].reverse()) {
    const ids = Object.keys(handlers.current) as ShortcutId[];
    const id = matchShortcut(event, first, ids) ?? matchShortcut(event, '', ids);
    if (!id) continue;
    event.preventDefault();
    pending = { key: '', at: 0 };
    handlers.current[id]?.();
    return;
  }
}

/** Installs the one key listener of the app. Returns the function that removes it. */
export function installShortcuts(): () => void {
  addEventListener('keydown', onKeyDown);
  return () => removeEventListener('keydown', onKeyDown);
}

/** Runs handlers while the component is mounted. The most recently mounted one wins. */
export function useShortcuts(handlers: Handlers): void {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    registry.add(latest);
    return () => void registry.delete(latest);
  }, []);
}
