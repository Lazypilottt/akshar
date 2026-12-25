import { THUMBNAIL_WIDTHS, type ThumbnailWidth } from '@akshar/capture/kinds';
import { ImageSource, Rectangle, Texture } from 'pixi.js';
import { pictureUrl, placeIn, standIns, type Picture } from './pictures';

const AT_ONCE = 6;
/** Pictures that are out of sight are kept up to this size, in bytes of video memory. */
const ROOM = 192 * 2 ** 20;

interface File {
  state: 'waiting' | 'loading' | 'loaded' | 'ready' | 'failed';
  width: ThumbnailWidth;
  image?: ImageBitmap;
  source?: ImageSource;
  textures: Texture[];
  bytes: number;
  /** The last frame that asked for it. */
  used: number;
}

/**
 * Loads the pictures of the wall as they are needed. Only what the last frame asked for is
 * loaded, a frame sends at most one new file to the graphics card, and what nobody has looked at
 * for the longest time makes room for new pictures.
 */
export class Textures {
  readonly #files = new Map<string, File>();
  readonly #base: string;
  readonly #onChange: () => void;
  readonly #stop = new AbortController();
  #frame = 0;
  #loading = 0;
  #bytes = 0;

  constructor(base: string, onChange: () => void) {
    this.#base = base;
    this.#onChange = onChange;
  }

  /** Whether pictures that the last frame asked for are still missing. */
  get waiting(): boolean {
    return [...this.#files.values()].some(
      ({ used, state }) => used === this.#frame && !/ready|failed/.test(state),
    );
  }

  begin() {
    this.#frame++;
  }

  /** The best texture that is there for a picture, and a request for the wanted one. */
  get(picture: Picture, width: ThumbnailWidth): Texture | undefined {
    const wanted = this.#ask(picture, width);
    if (wanted.state === 'ready') return this.#cut(wanted, picture);
    for (const other of standIns(width)) {
      const file = this.#files.get(pictureUrl(this.#base, picture, other));
      if (file?.state !== 'ready') continue;
      file.used = this.#frame;
      return this.#cut(file, picture);
    }
    // The smallest file comes first by far, so that nothing stays empty for long.
    const [smallest] = THUMBNAIL_WIDTHS;
    if (width !== smallest) this.#ask(picture, smallest);
    return undefined;
  }

  end() {
    this.#upload();
    this.#load();
    this.#makeRoom();
  }

  destroy() {
    this.#stop.abort();
    for (const file of this.#files.values()) this.#remove(file);
    this.#files.clear();
  }

  #ask(picture: Picture, width: ThumbnailWidth): File {
    const url = pictureUrl(this.#base, picture, width);
    let file = this.#files.get(url);
    if (!file) {
      file = { state: 'waiting', width, textures: [], bytes: 0, used: 0 };
      this.#files.set(url, file);
    }
    file.used = this.#frame;
    return file;
  }

  /** The part of a file that shows one picture. */
  #cut(file: File, picture: Picture): Texture {
    const { left } = placeIn(picture, file.width);
    const source = file.source!;
    return (file.textures[left === 0 ? 0 : picture.column] ??= new Texture({
      source,
      frame: new Rectangle(left, 0, file.width, source.height),
    }));
  }

  #load() {
    const waiting = [...this.#files]
      .filter(([, file]) => file.state === 'waiting' && file.used === this.#frame)
      .sort(([, a], [, b]) => a.width - b.width);
    for (const [url, file] of waiting) {
      if (this.#loading >= AT_ONCE) return;
      this.#loading++;
      file.state = 'loading';
      void this.#fetch(url)
        .then((image) => {
          file.image = image;
          file.state = 'loaded';
        })
        .catch(() => (file.state = 'failed'))
        .finally(() => {
          this.#loading--;
          if (!this.#stop.signal.aborted) this.#onChange();
        });
    }
  }

  async #fetch(url: string): Promise<ImageBitmap> {
    const response = await fetch(url, { signal: this.#stop.signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    // Decoded outside of the main thread.
    return createImageBitmap(await response.blob());
  }

  /** Sending a picture to the graphics card takes a few milliseconds, so it is one per frame. */
  #upload() {
    const loaded = [...this.#files.values()].filter((file) => file.state === 'loaded');
    const next = loaded.sort((a, b) => b.used - a.used || a.width - b.width)[0];
    if (!next) return;
    next.source = new ImageSource({ resource: next.image! });
    next.state = 'ready';
    next.bytes = next.image!.width * next.image!.height * 4;
    this.#bytes += next.bytes;
    this.#onChange();
  }

  #makeRoom() {
    if (this.#bytes <= ROOM) return;
    const [smallest] = THUMBNAIL_WIDTHS;
    const oldest = [...this.#files]
      .filter(([, { state, width }]) => state === 'ready' && width !== smallest)
      .filter(([, { used }]) => used < this.#frame)
      .sort(([, a], [, b]) => a.used - b.used);
    for (const [url, file] of oldest) {
      if (this.#bytes <= ROOM) return;
      this.#remove(file);
      this.#files.delete(url);
    }
  }

  #remove(file: File) {
    file.textures.forEach((texture) => texture.destroy());
    file.source?.destroy();
    file.image?.close();
    this.#bytes -= file.bytes;
  }
}
