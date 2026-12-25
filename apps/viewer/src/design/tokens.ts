/** Design tokens for code that measures or draws: the values that the style sheet gives them now. */

/** A size in CSS pixels. Tokens are in rem, so it follows the reader's font size. */
export function pixels(token: `--${string}`): number {
  const style = getComputedStyle(document.documentElement);
  const value = style.getPropertyValue(token);
  return parseFloat(value) * (value.trim().endsWith('rem') ? parseFloat(style.fontSize) : 1);
}

/** A colour of the active theme as a number, 0xRRGGBB. */
export function colour(token: `--${string}`): number {
  const probe = document.createElement('span');
  probe.style.color = `var(${token})`;
  document.documentElement.append(probe);
  const parts =
    getComputedStyle(probe)
      .color.match(/\d+(\.\d+)?/g)
      ?.map(Number) ?? [];
  probe.remove();
  return parts.slice(0, 3).reduce((sum, part) => sum * 256 + part, 0);
}

/** Calls back when the colours have changed, whether the reader or the system changed them. */
export function onThemeChange(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const system = matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', listener);
  return () => {
    observer.disconnect();
    system.removeEventListener('change', listener);
  };
}
