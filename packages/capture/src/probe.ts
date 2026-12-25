import type { Capture, CapturedText, FontFace, Rect } from './schema';

export interface ProbeOptions {
  /** Attribute that holds the message key, for example data-i18n. */
  keyAttribute: string | null;
  /** Attributes that make good, stable selectors, best first. */
  stableAttributes: string[];
}

type ProbeResult = Pick<Capture, 'title' | 'lang' | 'dir' | 'width' | 'height'> & {
  fontFaces: FontFace[];
  texts: Omit<CapturedText, 'fonts'>[];
  /** Style sheets from other sites, which a page may not read. The runner reads them instead. */
  unreadableSheets: string[];
};

/**
 * Runs inside the page and only reads from it. The function is sent as source text, so it may not
 * use anything from outside its own body. It leaves the text nodes in `__aksharNodes`, for the
 * runner to ask Chromium which fonts drew them.
 */
export function probe(options: ProbeOptions): ProbeResult {
  const round = (value: number) => Math.round(value * 100) / 100;
  const pageRect = (box: { left: number; top: number; width: number; height: number }): Rect => ({
    x: round(box.left + scrollX),
    y: round(box.top + scrollY),
    width: round(box.width),
    height: round(box.height),
  });

  /* Selectors: anchored at an id or a stable attribute, otherwise the path of elements. */

  const selectors = new Map<Element, string>();
  const scopeOf = (element: Element) => element.getRootNode() as Document | ShadowRoot;
  const only = (scope: ParentNode, selector: string) =>
    scope.querySelectorAll(selector).length === 1;
  function selectorOf(element: Element): string {
    const known = selectors.get(element);
    if (known) return known;
    const selector = findSelector(element);
    selectors.set(element, selector);
    return selector;
  }
  function findSelector(element: Element): string {
    const scope = scopeOf(element);
    const host = scope instanceof ShadowRoot ? `${selectorOf(scope.host)} >>> ` : '';
    // Generated ids such as radix-12, and :r1: or _r_h_ by React, change from build to build.
    const lasts = /^[a-z][a-z_-]*$/i.test(element.id) && !/_r_[a-z]+_/i.test(element.id);
    if (lasts && only(scope, `#${element.id}`)) {
      return `${host}#${element.id}`;
    }
    for (const name of options.stableAttributes) {
      const value = element.getAttribute(name);
      if (!value) continue;
      const own = `[${name}="${value.replace(/["\\]/g, '\\$&')}"]`;
      if (only(scope, own)) return host + own;
      // Repeated, as in a list: name the nearest ancestor that contains it once.
      let ancestor = element.parentElement;
      while (ancestor && only(ancestor, own)) {
        if (!ancestor.parentElement || !only(ancestor.parentElement, own)) {
          return `${selectorOf(ancestor)} ${own}`;
        }
        ancestor = ancestor.parentElement;
      }
    }
    const tag = element.localName;
    const parent = element.parentElement;
    if (!parent || tag === 'body') return host + tag;
    const twins = [...parent.children].filter((child) => child.localName === tag);
    const position = twins.length > 1 ? `:nth-of-type(${twins.indexOf(element) + 1})` : '';
    return `${selectorOf(parent)} > ${tag}${position}`;
  }

  /* Clipping: walk up the ancestors and keep the tightest area on each axis. */

  type Container = NonNullable<CapturedText['frame']>;
  type Edges = NonNullable<CapturedText['clipX']>;
  interface Box {
    clipX?: Edges;
    clipY?: Edges;
    frame?: Container;
    panel?: Container;
  }
  const parentOf = (element: Element): Element | null =>
    element.assignedSlot ??
    element.parentElement ??
    (element.getRootNode() instanceof ShadowRoot
      ? (element.getRootNode() as ShadowRoot).host
      : null);
  /**
   * Whether a box shows where it ends. A line above a part of a page, or below it, does not: a
   * text can go past the end of it, and nobody sees a mistake.
   */
  const painted = (style: CSSStyleDeclaration) => {
    const border = (side: 'Top' | 'Right' | 'Bottom' | 'Left') =>
      parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none';
    return (
      !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor) ||
      style.backgroundImage !== 'none' ||
      (border('Top') && border('Bottom')) ||
      (border('Left') && border('Right'))
    );
  };
  /** The sizes that the style sheet gives in pixels, before the browser lays out the page. */
  function fixedSize(element: Element, style: CSSStyleDeclaration): Pick<Edges, 'fixed'> {
    const map = 'computedStyleMap' in element ? element.computedStyleMap() : undefined;
    const given = {
      width: map?.get('width')?.toString(),
      height: map?.get('height')?.toString(),
      maxWidth: style.maxWidth,
      maxHeight: style.maxHeight,
    };
    const fixed = Object.entries(given)
      .filter(([, value]) => value && /^[\d.]+px$/.test(value))
      .map(([name, value]) => [name, round(parseFloat(value!))]);
    return fixed.length > 0 ? { fixed: Object.fromEntries(fixed) } : {};
  }
  const scrolls = (element: Element, style: CSSStyleDeclaration, axis: 'X' | 'Y') =>
    /auto|scroll/.test(style[`overflow${axis}`]) &&
    (axis === 'X'
      ? element.scrollWidth > element.clientWidth
      : element.scrollHeight > element.clientHeight);
  /** What a reader can scroll to. Text in it runs over nothing, wherever it is right now. */
  function scrollArea(element: Element, style: CSSStyleDeclaration, outer: DOMRect) {
    const area = { left: outer.left, top: outer.top, width: outer.width, height: outer.height };
    if (scrolls(element, style, 'X')) {
      // From right to left, scrolling begins at the right and goes below zero.
      const hidden = element.scrollWidth - element.clientWidth;
      const start = style.direction === 'rtl' ? hidden : 0;
      area.left += element.clientLeft - element.scrollLeft - start;
      area.width = element.scrollWidth;
    }
    if (scrolls(element, style, 'Y')) {
      area.top += element.clientTop - element.scrollTop;
      area.height = element.scrollHeight;
    }
    return area;
  }
  function containerOf(element: Element, style: CSSStyleDeclaration): Container {
    const outer = element.getBoundingClientRect();
    const inset = (side: 'Left' | 'Right' | 'Top' | 'Bottom') =>
      parseFloat(style[`border${side}Width`]) + parseFloat(style[`padding${side}`]);
    const inner = {
      left: outer.left + inset('Left'),
      top: outer.top + inset('Top'),
      width: Math.max(0, outer.width - inset('Left') - inset('Right')),
      height: Math.max(0, outer.height - inset('Top') - inset('Bottom')),
    };
    return {
      box: pageRect(scrollArea(element, style, outer)),
      inner: pageRect(inner),
      selector: selectorOf(element),
      ...fixedSize(element, style),
    };
  }
  /**
   * A box that sticks inside a scroll container and fills it is a window: while the reader scrolls,
   * a script moves what is in it. Long lists and large canvases are often made like this.
   */
  function isWindow(element: Element, style: CSSStyleDeclaration, axis: 'X' | 'Y') {
    if (style.position !== 'sticky') return false;
    let outer = parentOf(element);
    while (outer && !scrolls(outer, getComputedStyle(outer), axis)) outer = parentOf(outer);
    if (!outer) return false;
    const { width, height } = element.getBoundingClientRect();
    return axis === 'X'
      ? Math.abs(width - outer.clientWidth) <= 1
      : Math.abs(height - outer.clientHeight) <= 1;
  }

  const boxes = new Map<Element, Box>();
  function boxOf(start: Element): Box {
    const known = boxes.get(start);
    if (known) return known;
    const result: Box = {};
    let openX = true;
    let openY = true;
    let position = getComputedStyle(start).position;
    for (let element: Element | null = start; element; element = parentOf(element)) {
      const style = getComputedStyle(element);
      // Text in an absolutely positioned box is not cut off by a static ancestor.
      const skipped =
        element !== start &&
        ((position === 'absolute' && style.position === 'static') || position === 'fixed');
      if (skipped) continue;
      if (element !== start) position = style.position;
      const inline = style.display === 'inline' || style.display === 'contents';
      const root = element === document.documentElement || element === document.body;
      if (inline || root) continue;
      const outer = element.getBoundingClientRect();
      if (!result.frame) result.frame = containerOf(element, style);
      const scrollsX = scrolls(element, style, 'X');
      const scrollsY = scrolls(element, style, 'Y');
      const windowX = isWindow(element, style, 'X');
      const windowY = isWindow(element, style, 'Y');
      const limits = painted(style) && !windowX && !windowY;
      if (!result.panel && (limits || scrollsX || scrollsY)) {
        result.panel = containerOf(element, style);
      }
      const html = element as HTMLElement;
      const left = outer.left + element.clientLeft;
      const top = outer.top + element.clientTop;
      // clientWidth is rounded, so the borders and scroll bars are taken off the exact size.
      const right = left + outer.width - (html.offsetWidth - html.clientWidth);
      const bottom = top + outer.height - (html.offsetHeight - html.clientHeight);
      // A scroll container cuts nothing off, because the reader can scroll to it.
      if (scrollsX || windowX) openX = false;
      if (scrollsY || windowY) openY = false;
      if (openX && style.overflowX !== 'visible') {
        const from = round(left + scrollX);
        const to = round(right + scrollX);
        const selector = selectorOf(element);
        const edges = { from, to, selector, ...fixedSize(element, style) };
        result.clipX = narrower(result.clipX, edges);
      }
      if (openY && style.overflowY !== 'visible') {
        const from = round(top + scrollY);
        const to = round(bottom + scrollY);
        const selector = selectorOf(element);
        const edges = { from, to, selector, ...fixedSize(element, style) };
        result.clipY = narrower(result.clipY, edges);
      }
    }
    boxes.set(start, result);
    return result;
  }
  function narrower(inner: Edges | undefined, outer: Edges): Edges {
    if (!inner) return outer;
    const from = Math.max(inner.from, outer.from);
    const to = Math.min(inner.to, outer.to);
    const limit = outer.to < inner.to || outer.from > inner.from ? outer : inner;
    return { ...limit, from, to };
  }

  /* Text. */

  const canvas = document.createElement('canvas').getContext('2d')!;
  const range = document.createRange();
  const WHITE = /[ \t\n\r\f]/;

  function roleOf(element: Element): CapturedText['role'] {
    const near = element.closest(
      'button,[role=button],a,h1,h2,h3,h4,h5,h6,[role=heading],label,li,dt,dd',
    );
    if (!near) return 'text';
    if (near.matches('button,[role=button]')) return 'button';
    if (near.matches('a')) return 'link';
    if (near.matches('label')) return 'label';
    if (near.matches('li,dt,dd')) return 'item';
    return 'heading';
  }

  function styleOf(element: Element, normalHeight: number): CapturedText['style'] {
    const style = getComputedStyle(element);
    return {
      fontFamily: style.fontFamily,
      fontSize: parseFloat(style.fontSize),
      fontWeight: style.fontWeight,
      fontStyle: style.fontStyle,
      lineHeight: round(
        style.lineHeight === 'normal' ? normalHeight : parseFloat(style.lineHeight),
      ),
      letterSpacing: style.letterSpacing,
      textTransform: style.textTransform,
      textOverflow: ellipsisOwner(element) ? 'ellipsis' : 'clip',
      whiteSpace: style.whiteSpace,
      wordBreak: style.wordBreak,
      overflowWrap: style.overflowWrap,
      hyphens: style.hyphens,
    };
  }

  /** The block that shortens the text with an ellipsis or a line clamp, if there is one. */
  function ellipsisOwner(element: Element): Element | null {
    for (let node: Element | null = element; node; node = parentOf(node)) {
      const style = getComputedStyle(node);
      if (style.display === 'inline') continue;
      const clamp = style.getPropertyValue('-webkit-line-clamp');
      const shortens = style.textOverflow === 'ellipsis' || (clamp !== 'none' && clamp !== '');
      return shortens && style.overflowX !== 'visible' ? node : null;
    }
    return null;
  }

  function langOf(element: Element): string {
    for (let node: Element | null = element; node; node = parentOf(node)) {
      if (node.hasAttribute('lang')) return node.getAttribute('lang')!;
    }
    return '';
  }

  /**
   * Names, code, keys and quotes that stay the same in all languages. Many apps mark the whole page
   * with translate="no", only to keep translating browsers away. That says nothing about a text, so
   * an area with buttons, links or fields in it does not count.
   */
  function isAsIs(element: Element): boolean {
    if (element.closest('code, kbd, samp')) return true;
    if ((element as HTMLElement).translate) return false;
    const marked = element.closest('[translate]');
    return !marked?.querySelector('a[href], button, input, select, textarea, [role=button]');
  }

  function measure(element: Element) {
    const style = getComputedStyle(element);
    canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const metrics = canvas.measureText('x');
    return { ascent: metrics.fontBoundingBoxAscent, descent: metrics.fontBoundingBoxDescent };
  }

  /** From the top of a line's box to its baseline, by font and height of the box. */
  const baselines = new Map<string, number>();

  /**
   * Firefox makes the box of a line as tall as the tallest font in it. The first font alone then
   * does not say where the baseline is, so a hidden copy of the line does. Gives every line the
   * height of its first font, as the other browsers do.
   */
  function useFirstFont(
    element: Element,
    line: { box: { top: number; bottom: number }; start: number; end: number },
    text: string,
  ) {
    const { ascent, descent } = measure(element);
    const height = line.box.bottom - line.box.top;
    if (Math.abs(height - ascent - descent) <= 1) return;
    const key = `${canvas.font} ${Math.round(height)}`;
    if (!baselines.has(key)) {
      const copy = document.createElement('span');
      const mark = document.createElement('span');
      copy.style.cssText = `all: initial; position: absolute; visibility: hidden; white-space: pre`;
      copy.style.font = canvas.font;
      copy.lang = langOf(element);
      mark.style.cssText = 'all: initial; display: inline-block';
      copy.append(text.slice(line.start, line.end), mark);
      document.documentElement.append(copy);
      range.selectNode(copy.firstChild!);
      const box = range.getBoundingClientRect();
      const same = Math.abs(box.height - height) <= 1;
      baselines.set(key, same ? mark.getBoundingClientRect().bottom - box.top : NaN);
      copy.remove();
    }
    const baseline = baselines.get(key)!;
    // A transform can change the height, too. Then nothing is wrong with the box.
    if (Number.isNaN(baseline)) return;
    line.box.top += baseline - ascent;
    line.box.bottom = line.box.top + ascent + descent;
  }

  const visible = (element: Element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true });

  const texts: ProbeResult['texts'] = [];
  const nodes: Node[] = [];

  /**
   * Whether two letters are on one line. Where Urdu and Latin meet, Firefox gives each of them a box
   * as tall as its own font, so their tops differ although they stand on the same line.
   */
  function isSameLine(a: { top: number; bottom: number }, b: { top: number; bottom: number }) {
    if (Math.abs(a.top - b.top) <= 1) return true;
    const heights = [a.bottom - a.top, b.bottom - b.top] as const;
    if (Math.abs(heights[0] - heights[1]) <= 1) return false;
    return Math.abs(a.top + a.bottom - b.top - b.bottom) < Math.min(...heights);
  }

  /** One entry per run of neighbouring text nodes, which is what a reader sees as one string. */
  function addText(run: Text[]) {
    const element = run[0]!.parentElement ?? (run[0]!.getRootNode() as ShadowRoot).host;
    if (!element || !visible(element)) return;
    if (/^(script|style|noscript|template|title|textarea|option)$/.test(element.localName)) return;
    const { whiteSpace } = getComputedStyle(element);
    const keepsSpace = /pre|break-spaces/.test(whiteSpace) && whiteSpace !== 'pre-line';
    const keepsBreak = /pre|break-spaces/.test(whiteSpace);
    let text = '';
    /** The end of the last character that takes up space. */
    let lastWide = 0;
    const lines: {
      box: { left: number; top: number; right: number; bottom: number };
      start: number;
      end: number;
    }[] = [];
    for (const node of run) {
      const data = node.data;
      for (let i = 0; i < data.length; i++) {
        const char = data[i]!;
        const white = WHITE.test(char);
        if (white && !keepsSpace && !(keepsBreak && char === '\n')) {
          if (text !== '' && !/[ \n]$/.test(text)) text += ' ';
          continue;
        }
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getClientRects()[0];
        const at = text.length;
        text += char;
        if (!box) continue;
        if (box.width > 0) lastWide = at + 1;
        const last = lines.at(-1);
        if (last && isSameLine(last.box, box)) {
          last.end = at + 1;
          last.box.top = Math.min(last.box.top, box.top);
          last.box.bottom = Math.max(last.box.bottom, box.bottom);
          last.box.left = Math.min(last.box.left, box.left);
          last.box.right = Math.max(last.box.right, box.right);
        } else if (box.height > 0) {
          const { left, top, right, bottom } = box;
          lines.push({ box: { left, top, right, bottom }, start: at, end: at + 1 });
        }
      }
    }
    const trimmed = text.trimEnd();
    if (trimmed === '' || lines.length === 0) return;
    const shortener = ellipsisOwner(element);
    const cutAt = shortener ? endInWebKit(run, lines, lastWide) : undefined;
    const drawn = lines.filter((line) => line.start < trimmed.length);
    // Spaces between lines belong to the line before.
    drawn.forEach((line, index) => {
      line.end = drawn[index + 1]?.start ?? trimmed.length;
    });
    for (const line of drawn) useFirstFont(element, line, trimmed);
    const box = {
      left: Math.min(...drawn.map((line) => line.box.left)),
      top: Math.min(...drawn.map((line) => line.box.top)),
      right: Math.max(...drawn.map((line) => line.box.right)),
      bottom: Math.max(...drawn.map((line) => line.box.bottom)),
    };
    const size = (area: typeof box) => ({
      ...area,
      width: area.right - area.left,
      height: area.bottom - area.top,
    });
    const pageBox = pageRect(size(box));
    if (pageBox.width === 0 || pageBox.height === 0) return;
    const { clipX, clipY, frame, panel } = boxOf(element);
    // Text that is hidden on purpose, such as labels for screen readers, or slides out of view.
    const shownX = clipX
      ? Math.min(clipX.to, pageBox.x + pageBox.width) - Math.max(clipX.from, pageBox.x)
      : 3;
    const shownY = clipY
      ? Math.min(clipY.to, pageBox.y + pageBox.height) - Math.max(clipY.from, pageBox.y)
      : 3;
    if (
      shownX <= 2 ||
      shownY <= 2 ||
      pageBox.x + pageBox.width <= 0 ||
      pageBox.y + pageBox.height <= 0
    )
      return;

    const { ascent, descent } = measure(element);
    const style = styleOf(element, ascent + descent);
    const dir = getComputedStyle(element).direction as 'ltr' | 'rtl';
    const key = options.keyAttribute
      ? (element.closest(`[${options.keyAttribute}]`)?.getAttribute(options.keyAttribute) ??
        undefined)
      : undefined;
    const entry: ProbeResult['texts'][number] = {
      index: texts.length,
      text: trimmed,
      kind: 'text',
      selector: selectorOf(element),
      ...(key !== undefined && { key }),
      tag: element.localName,
      role: roleOf(element),
      lang: langOf(element),
      ...(isAsIs(element) && { asIs: true as const }),
      dir,
      box: pageBox,
      lines: drawn.map((line) => ({
        box: pageRect(size(line.box)),
        start: line.start,
        end: line.end,
      })),
      ascent: round(ascent),
      descent: round(descent),
      ...(clipX && { clipX }),
      ...(clipY && { clipY }),
      ...(frame && { frame }),
      ...(panel && { panel }),
      style,
    };
    if (shortener) {
      // An ellipsis stands inside the padding, so the content box is what limits the text.
      const { inner, box: _, ...rest } = containerOf(shortener, getComputedStyle(shortener));
      const area = { from: inner.x, to: round(inner.x + inner.width), ...rest };
      if (entry.clipX && entry.box.x + entry.box.width > area.to + 0.5) entry.clipX = area;
      if (entry.clipX && entry.box.x < area.from - 0.5) entry.clipX = area;
      const visibleEnd = cutAt ?? endOfVisible(entry, run, text);
      if (visibleEnd < trimmed.length) entry.visibleEnd = visibleEnd;
    }
    texts.push(entry);
    // The browser cannot tell the font of a node that is only white space.
    nodes.push(run.find((node) => /\S/.test(node.data)) ?? run[0]!);
  }

  /**
   * WebKit gives no width to the characters after an ellipsis, but it knows the width of the whole
   * text. Makes the last line as wide as the text is, and returns where the visible part ends.
   */
  function endInWebKit(
    run: Text[],
    lines: { box: { left: number; top: number; right: number }; end: number }[],
    lastWide: number,
  ): number | undefined {
    const line = lines.at(-1)!;
    range.setStart(run[0]!, 0);
    range.setEnd(run.at(-1)!, run.at(-1)!.data.length);
    const whole = [...range.getClientRects()].filter((r) => Math.abs(r.top - line.box.top) <= 1);
    const left = Math.min(...whole.map((rect) => rect.left));
    const right = Math.max(...whole.map((rect) => rect.right));
    const wider = Math.max(line.box.left - left, right - line.box.right) > 1;
    if (!wider || lastWide >= line.end) return undefined;
    line.box.left = Math.min(line.box.left, left);
    line.box.right = Math.max(line.box.right, right);
    return lastWide;
  }

  /** How many characters fit before the ellipsis. */
  function endOfVisible(entry: ProbeResult['texts'][number], run: Text[], text: string): number {
    const { clipX, clipY, dir } = entry;
    const line = entry.lines.findLast(
      (item) => !clipY || item.box.y + entry.ascent * 0.5 < clipY.to,
    );
    if (!line || !clipX) return entry.text.length;
    const lastLine = line === entry.lines.at(-1);
    const overflows = line.box.x < clipX.from - 0.5 || line.box.x + line.box.width > clipX.to + 0.5;
    if (lastLine && !overflows) return entry.text.length;
    if (run.length > 1 || run[0]!.data.length < text.length) return line.end;
    // Browsers round widths up to a 64th of a pixel.
    const room = Math.ceil(canvas.measureText('…').width * 64) / 64;
    const offset = run[0]!.data.indexOf(entry.text.slice(0, 1));
    let end = line.start;
    for (let i = line.start; i < line.end; i++) {
      range.setStart(run[0]!, offset + i);
      range.setEnd(run[0]!, offset + i + 1);
      const box = range.getClientRects()[0];
      if (!box) continue;
      const fits =
        dir === 'rtl'
          ? box.left + scrollX >= clipX.from + room - 0.01
          : box.right + scrollX <= clipX.to - room + 0.01;
      if (!fits) break;
      end = i + 1;
    }
    return end;
  }

  /** Placeholders and the values of input buttons, which are not text nodes. */
  function addField(input: HTMLInputElement | HTMLTextAreaElement) {
    if (!visible(input)) return;
    const button = /^(submit|button|reset)$/.test(input.type);
    const text = (button ? input.value : input.value === '' ? input.placeholder : '').trim();
    if (!text) return;
    const style = getComputedStyle(input);
    const { ascent, descent } = measure(input);
    const outer = input.getBoundingClientRect();
    const left = outer.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const right = outer.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
    const width = canvas.measureText(text).width;
    const rtl = style.direction === 'rtl';
    const { frame, panel } = boxOf(input);
    const area = {
      left: rtl ? right - width : left,
      top: outer.top + (outer.height - ascent - descent) / 2,
      width,
      height: ascent + descent,
    };
    const key = options.keyAttribute ? input.getAttribute(options.keyAttribute) : null;
    texts.push({
      index: texts.length,
      text,
      kind: button ? 'value' : 'placeholder',
      selector: selectorOf(input),
      ...(key && { key }),
      tag: input.localName,
      role: button ? 'button' : 'field',
      lang: langOf(input),
      ...(isAsIs(input) && { asIs: true as const }),
      dir: rtl ? 'rtl' : 'ltr',
      box: pageRect(area),
      lines: [],
      ascent: round(ascent),
      descent: round(descent),
      clipX: {
        from: round(left + scrollX),
        to: round(right + scrollX),
        selector: selectorOf(input),
      },
      ...(frame && { frame }),
      ...(panel && { panel }),
      style: styleOf(input, ascent + descent),
    });
    nodes.push(input);
  }

  function visit(parent: Node) {
    let run: Text[] = [];
    const flush = () => {
      if (run.length > 0) addText(run);
      run = [];
    };
    for (const node of parent.childNodes) {
      if (node instanceof Text) {
        run.push(node);
      } else if (node instanceof Element) {
        flush();
        if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) addField(node);
        else visit(node.shadowRoot ?? node);
        if (node.shadowRoot) visit(node);
      }
    }
    flush();
  }
  visit(document.body);

  /* Font faces, with their addresses, so that the font files can be matched to the text. */

  const fontFaces: FontFace[] = [];
  const unreadableSheets: string[] = [];
  function readRules(rules: CSSRuleList, base: string) {
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule) {
        const { style } = rule;
        const source = /url\((["']?)(.+?)\1\)/.exec(style.getPropertyValue('src'));
        if (!source) continue;
        fontFaces.push({
          family: style.getPropertyValue('font-family').replace(/^["']|["']$/g, ''),
          weight: style.getPropertyValue('font-weight') || '400',
          style: style.getPropertyValue('font-style') || 'normal',
          unicodeRange: style.getPropertyValue('unicode-range') || 'U+0-10FFFF',
          url: new URL(source[2]!, base).href,
        });
      } else if (rule instanceof CSSImportRule && rule.styleSheet) {
        readSheet(rule.styleSheet);
      } else if ('cssRules' in rule) {
        readRules((rule as CSSGroupingRule).cssRules, base);
      }
    }
  }
  function readSheet(sheet: CSSStyleSheet) {
    try {
      readRules(sheet.cssRules, sheet.href ?? document.baseURI);
    } catch {
      if (sheet.href) unreadableSheets.push(sheet.href);
    }
  }
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) readSheet(sheet);

  (globalThis as unknown as { __aksharNodes: Node[] }).__aksharNodes = nodes;
  const root = document.documentElement;
  return {
    title: document.title,
    lang: root.lang,
    dir: getComputedStyle(root).direction,
    width: root.scrollWidth,
    height: root.scrollHeight,
    fontFaces,
    texts,
    unreadableSheets,
  };
}

/**
 * Turns a function into a script for the page. Bundlers wrap named functions in a helper called
 * __name, which the page does not have, so the script brings its own.
 */
export const inPage = <A>(run: (argument: A) => unknown, argument: A) =>
  `(() => { const __name = (value) => value; return (${run.toString()})(${JSON.stringify(argument)}); })()`;
