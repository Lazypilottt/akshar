import type { CDPSession, Page } from 'playwright';
import type { CapturedText, FontFace } from './schema';

type UsedFont = CapturedText['fonts'][number];

/** Asks Chromium which fonts really drew each text node that the probe left behind. */
export async function usedFonts(session: CDPSession, count: number): Promise<UsedFont[][]> {
  const { result } = await session.send('Runtime.evaluate', { expression: '__aksharNodes' });
  const properties = await session.send('Runtime.getProperties', {
    objectId: result.objectId!,
    ownProperties: true,
  });
  await session.send('DOM.getDocument', { depth: 0 });
  const nodes = properties.result.filter((property) => /^\d+$/.test(property.name));
  const fonts = await Promise.all(
    nodes.slice(0, count).map(async ({ value }) => {
      const { nodeId } = await session.send('DOM.requestNode', { objectId: value!.objectId! });
      const used = await session.send('CSS.getPlatformFontsForNode', { nodeId });
      return used.fonts
        .map((font) => ({
          family: font.familyName,
          postScriptName: font.postScriptName,
          source: font.isCustomFont ? ('web' as const) : ('system' as const),
          glyphs: font.glyphCount,
        }))
        .sort((a, b) => b.glyphs - a.glyphs || a.postScriptName.localeCompare(b.postScriptName));
    }),
  );
  await session.send('Runtime.releaseObject', { objectId: result.objectId! });
  return fonts;
}

/** Remembers every font file and style sheet a page loads. Works in all three engines. */
export function watchFonts(page: Page) {
  const files = new Map<string, Promise<Buffer | undefined>>();
  const sheets = new Map<string, Promise<string>>();
  page.on('response', (response) => {
    const type = response.request().resourceType();
    if (type === 'font' && response.ok()) {
      // A frame that asks for the same font again gets it from memory, and then the browser has no
      // body to give. The first answer has it.
      const before = files.get(response.url());
      files.set(
        response.url(),
        response.body().catch(() => before),
      );
    } else if (type === 'stylesheet' && response.ok()) {
      const before = sheets.get(response.url());
      sheets.set(
        response.url(),
        response.text().catch(() => before ?? ''),
      );
    }
  });
  return { files, sheets };
}

/** Reads @font-face rules from the text of a style sheet that the page itself may not read. */
export function parseFontFaces(css: string, base: string): FontFace[] {
  const faces: FontFace[] = [];
  for (const [, body] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const value = (name: string) =>
      new RegExp(`(?:^|[;\\s])${name}\\s*:\\s*([^;]+)`).exec(body!)?.[1]?.trim();
    const url = /url\((["']?)(.+?)\1\)/.exec(value('src') ?? '')?.[2];
    const family = value('font-family')?.replace(/^["']|["']$/g, '');
    if (!url || !family) continue;
    faces.push({
      family,
      weight: value('font-weight') ?? '400',
      style: value('font-style') ?? 'normal',
      unicodeRange: value('unicode-range') ?? 'U+0-10FFFF',
      url: new URL(url, base).href,
    });
  }
  return faces;
}
