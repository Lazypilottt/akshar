import type { Severity } from '@akshar/capture/kinds';
import { Container, Sprite, Texture, WebGLRenderer } from 'pixi.js';
import { columnLeft, pictureTop, visibleRows, type View, type WallLayout } from './layout';
import { widthFor, type Picture } from './pictures';
import { Textures } from './Textures';

/** A picture on the wall and the outlines on it. */
export interface Tile extends Picture {
  /** True when the filters leave nothing here. */
  faded: boolean;
  /** Where the findings are, as parts of the width of the picture. */
  marks: { x: number; y: number; width: number; height: number; severity: Severity }[];
}

export interface Look {
  /** Colours as numbers, from the design tokens. */
  background: number;
  empty: number;
  marks: Record<Severity, number>;
  faded: number;
}

/** Pictures smaller than this have no outlines, and up to the second width these are thin. */
export const MARKS_FROM = 72;
export const THICK_FROM = 160;

/** Keeps sprites from frame to frame, because making them is slower than moving them. */
class Pool {
  readonly container = new Container();
  #used = 0;

  begin() {
    this.#used = 0;
  }

  next(): Sprite {
    let sprite = this.container.children[this.#used] as Sprite | undefined;
    if (!sprite) {
      sprite = new Sprite(Texture.WHITE);
      this.container.addChild(sprite);
    }
    this.#used++;
    sprite.visible = true;
    return sprite;
  }

  end() {
    const { children } = this.container;
    for (let i = this.#used; i < children.length; i++) children[i]!.visible = false;
  }
}

/**
 * Draws the pictures of the wall and the outlines on them with the graphics card. Everything else, such as names, numbers
 * and links, is in the page, so this canvas has nothing that a screen reader would miss.
 */
export class WallCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly #renderer: WebGLRenderer;
  readonly #stage = new Container();
  readonly #pictures = new Pool();
  readonly #marks = new Pool();
  readonly #textures: Textures;
  #look: Look;

  private constructor(renderer: WebGLRenderer, textures: Textures, look: Look) {
    this.#renderer = renderer;
    this.canvas = renderer.canvas;
    this.#textures = textures;
    this.#look = look;
    this.#stage.addChild(this.#pictures.container, this.#marks.container);
  }

  static async create(options: {
    base: string;
    look: Look;
    width: number;
    height: number;
    /** A picture has arrived, so the next frame would look better. */
    onChange: () => void;
  }): Promise<WallCanvas> {
    const renderer = new WebGLRenderer();
    await renderer.init({
      ...{ width: options.width, height: options.height, resolution: devicePixelRatio },
      ...{ background: options.look.background, antialias: false },
      // Links and focus belong to the page, so the parts of PixiJS for them stay out.
      skipExtensionImports: true,
      // Textures decides itself what to keep.
      gcActive: false,
    });
    return new WallCanvas(renderer, new Textures(options.base, options.onChange), options.look);
  }

  set look(look: Look) {
    this.#look = look;
    this.#renderer.background.color = look.background;
  }

  /** Whether sharper pictures for the last frame are still on their way. */
  get waiting(): boolean {
    return this.#textures.waiting;
  }

  /** Draws one frame. Returns false while a visible picture has nothing to show yet. */
  draw(layout: WallLayout, rows: readonly (Tile | undefined)[][], view: View): boolean {
    const scale = devicePixelRatio;
    const { width, height } = this.#renderer.screen;
    if (width !== view.width || height !== view.height || this.#renderer.resolution !== scale) {
      this.#renderer.resize(view.width, view.height, scale);
    }
    /** To whole pixels of the display, so that edges stay sharp. */
    const snap = (value: number) => Math.round(value * scale) / scale;
    const { thumb } = view;
    const tall = thumb * layout.shape;
    const wanted = widthFor(thumb * scale);
    const line = thumb < MARKS_FROM ? 0 : thumb < THICK_FROM ? 1 : 2;
    let complete = true;

    this.#textures.begin();
    this.#pictures.begin();
    this.#marks.begin();
    const { first, last } = visibleRows(layout, view);
    for (let row = first; row <= last; row++) {
      const top = snap(pictureTop(layout, row, thumb) - view.y);
      const bottom = snap(pictureTop(layout, row, thumb) + tall - view.y);
      if (bottom < layout.head || top > view.height) continue;
      rows[row]?.forEach((tile, column) => {
        const left = snap(columnLeft(layout, column, thumb) - view.x);
        const right = snap(columnLeft(layout, column, thumb) + thumb - view.x);
        if (!tile || right < 0 || left > view.width) return;
        const texture = this.#textures.get(tile, wanted);
        if (!texture) complete = false;
        const sprite = this.#pictures.next();
        sprite.texture = texture ?? Texture.WHITE;
        sprite.tint = texture ? 0xffffff : this.#look.empty;
        sprite.alpha = texture && tile.faded ? this.#look.faded : 1;
        sprite.blendMode = sprite.alpha < 1 ? 'normal' : 'none';
        sprite.position.set(left, top);
        sprite.setSize(right - left, bottom - top);
        if (line > 0) this.#outline(tile, { left, top, right, bottom }, line);
      });
    }
    this.#pictures.end();
    this.#marks.end();
    this.#textures.end();
    this.#renderer.render(this.#stage);
    return complete;
  }

  #outline(
    { marks }: Tile,
    box: { left: number; top: number; right: number; bottom: number },
    line: number,
  ) {
    const wide = box.right - box.left;
    for (const mark of marks) {
      const left = box.left + mark.x * wide;
      const top = box.top + mark.y * wide;
      const right = Math.min(box.right, left + mark.width * wide);
      const bottom = Math.min(box.bottom, top + mark.height * wide);
      // Pages are taller than their pictures on the wall.
      if (top >= box.bottom) continue;
      const side = (x: number, y: number, width: number, height: number) => {
        const sprite = this.#marks.next();
        sprite.tint = this.#look.marks[mark.severity];
        sprite.position.set(x, y);
        sprite.setSize(width, height);
      };
      side(left, top, right - left, line);
      side(left, bottom - line, right - left, line);
      side(left, top, line, bottom - top);
      side(right - line, top, line, bottom - top);
    }
  }

  destroy() {
    this.#textures.destroy();
    this.#stage.destroy({ children: true });
    this.#renderer.destroy({ removeView: true });
  }
}
