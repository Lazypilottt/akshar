/**
 * Rules for sites that are not on this machine: one page at a time, a pause between pages, and
 * robots.txt is respected. Akshar never logs in and never submits forms by itself.
 */
export const PAUSE_BETWEEN_PAGES = 1500;

export function isLocal(address: string): boolean {
  const { hostname } = new URL(address);
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '[::1]' ||
    /^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  );
}

/** Reads the rules for all robots (User-agent: *) or for akshar, following RFC 9309. */
export function parseRobots(text: string): (path: string) => boolean {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[] };
  const groups: Group[] = [];
  let group: Group | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const [, field, value] = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(raw) ?? [];
    if (!field) continue;
    const name = field.toLowerCase();
    if (name === 'user-agent') {
      if (!group || group.rules.length > 0) groups.push((group = { agents: [], rules: [] }));
      group.agents.push(value!.trim().toLowerCase());
    } else if (group && (name === 'allow' || name === 'disallow') && value!.trim()) {
      group.rules.push({ allow: name === 'allow', path: value!.trim() });
    }
  }
  const own = groups.filter((item) => item.agents.includes('akshar'));
  const rules = (own.length > 0 ? own : groups.filter((item) => item.agents.includes('*'))).flatMap(
    (item) => item.rules,
  );
  const matches = (rule: string, path: string) =>
    new RegExp(
      `^${rule
        .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
        .replaceAll('*', '.*')
        .replace(/\$(?!$)/g, '\\$')}`,
    ).test(path);
  return (path) => {
    // The longest matching rule wins; between equals, "allow" does.
    const best = rules
      .filter((rule) => matches(rule.path, path))
      .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
    return best?.allow ?? true;
  };
}

export async function robotsFor(baseURL: string): Promise<(path: string) => boolean> {
  const response = await fetch(new URL('/robots.txt', baseURL), {
    signal: AbortSignal.timeout(10_000),
  });
  // RFC 9309: no file means no rules, a server error means "do not crawl".
  if (response.status >= 500) return () => false;
  return parseRobots(response.ok ? await response.text() : '');
}
