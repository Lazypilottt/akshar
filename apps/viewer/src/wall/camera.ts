import {
  clampView,
  contentHeight,
  contentWidth,
  reveal,
  zoomAt,
  type View,
  type WallLayout,
} from './layout';

/** How far the pointer moves before pressing a link becomes dragging the wall, in pixels. */
const DRAG_FROM = 5;
/** Share of the speed that is left after a millisecond when the reader lets go of the wall. */
const FRICTION = 0.995;
/** The speed of the hand is what it did in this time before it let go. */
const THROW_MS = 80;
/** Pixels per millisecond at which the wall stands still. */
const SLOWEST = 0.02;
/** One notch of a mouse wheel changes the size by about a sixth, as in maps. */
const WHEEL_ZOOM = 0.0015;
/** Zooming with the wheel has ended when nothing came for this long. */
const REST_MS = 160;

type Point = { x: number; y: number };
type Motion = (now: number) => boolean;

/**
 * Moves the window over the wall. Scrolling stays native: wheel, touch, scroll bars and keys work
 * as everywhere else. The camera adds zooming and dragging, and reports every frame, so that the
 * canvas and the links move together.
 */
export class Camera {
  readonly limits: { smallest: number; largest: number };
  #view: View = { x: 0, y: 0, width: 0, height: 0, thumb: 0 };
  #layout: WallLayout;
  #motion: Motion | undefined;
  #frame = 0;
  #rest = 0;
  readonly #scroller: HTMLElement;
  readonly #content: HTMLElement;
  readonly #onFrame: (view: View) => void;
  readonly #onRest: (view: View) => void;
  readonly #stop = new AbortController();

  constructor(options: {
    scroller: HTMLElement;
    /** Gives the scroller its scroll bars. */
    content: HTMLElement;
    layout: WallLayout;
    thumb: number;
    limits: { smallest: number; largest: number };
    onFrame: (view: View) => void;
    /** Called when zooming has ended. */
    onRest: (view: View) => void;
  }) {
    this.#scroller = options.scroller;
    this.#content = options.content;
    this.#layout = options.layout;
    this.limits = options.limits;
    this.#onFrame = options.onFrame;
    this.#onRest = options.onRest;
    this.#view.thumb = options.thumb;
    this.#listen();
    this.resize();
  }

  get view(): View {
    return this.#view;
  }

  /** Whether a motion that the reader started is still running. */
  get moving(): boolean {
    return this.#motion !== undefined;
  }

  destroy() {
    this.#stop.abort();
    cancelAnimationFrame(this.#frame);
    clearTimeout(this.#rest);
  }

  setLayout(layout: WallLayout) {
    this.#layout = layout;
    this.#go(this.#view);
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.#scroller;
    this.#go({ ...this.#view, width, height });
  }

  /** Draws again without moving, for example when a picture has arrived. */
  refresh = () => this.#schedule();

  show(row: number, column: number) {
    this.#motion = undefined;
    this.#go(reveal(this.#layout, this.#view, row, column));
  }

  /** Changes the size of the pictures, around the middle unless there is a better place. */
  zoomTo(thumb: number, { at, duration = 0 }: { at?: Point; duration?: number } = {}) {
    const { width, height } = this.#view;
    const point = at ?? { x: width / 2, y: height / 2 };
    const from = this.#view.thumb;
    const to = this.#limit(thumb);
    if (duration <= 0) {
      this.#motion = undefined;
      this.#go(zoomAt(this.#layout, this.#view, to, point));
      return;
    }
    let start: number | undefined;
    this.#motion = (now) => {
      start ??= now;
      const part = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - part) ** 3;
      this.#go(zoomAt(this.#layout, this.#view, from * (to / from) ** eased, point));
      if (part === 1) this.#rested();
      return part < 1;
    };
    this.#schedule();
  }

  #limit(thumb: number) {
    return Math.min(this.limits.largest, Math.max(this.limits.smallest, thumb));
  }

  #rested() {
    clearTimeout(this.#rest);
    this.#onRest(this.#view);
  }

  /** Takes a new view and moves the scroll bars along. */
  #go(view: View) {
    const next = clampView(this.#layout, view);
    this.#view = next;
    const { style } = this.#content;
    style.width = `${contentWidth(this.#layout, next.thumb)}px`;
    style.height = `${contentHeight(this.#layout, next.thumb)}px`;
    this.#scroller.scrollTo({ left: next.x, top: next.y, behavior: 'instant' });
    this.#schedule();
  }

  #schedule() {
    if (this.#frame || this.#stop.signal.aborted) return;
    this.#frame = requestAnimationFrame((now) => {
      this.#frame = 0;
      if (this.#motion && !this.#motion(now)) this.#motion = undefined;
      this.#onFrame(this.#view);
      if (this.#motion) this.#schedule();
    });
  }

  #listen() {
    const scroller = this.#scroller;
    const { signal } = this.#stop;
    const on = <K extends keyof HTMLElementEventMap>(
      name: K,
      act: (event: HTMLElementEventMap[K]) => void,
      options: AddEventListenerOptions = {},
    ) => scroller.addEventListener(name, act, { ...options, signal });
    const inside = (point: { clientX: number; clientY: number }): Point => {
      const box = scroller.getBoundingClientRect();
      return { x: point.clientX - box.left, y: point.clientY - box.top };
    };

    on('scroll', () => {
      const { scrollLeft: x, scrollTop: y } = scroller;
      // The browser rounds what the camera has set. Only a real difference comes from the reader.
      if (Math.abs(x - this.#view.x) < 1 && Math.abs(y - this.#view.y) < 1) return;
      this.#view = { ...this.#view, x, y };
      this.#schedule();
    });

    on(
      'wheel',
      (event) => {
        // Pinching on a touchpad arrives as a wheel with the Ctrl key.
        if (!event.ctrlKey && !event.metaKey) {
          this.#motion = undefined;
          return;
        }
        event.preventDefault();
        const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
        const step = Math.min(100, Math.max(-100, pixels * (Math.abs(pixels) < 30 ? 4 : 1)));
        this.zoomTo(this.#view.thumb * Math.exp(-step * WHEEL_ZOOM), { at: inside(event) });
        clearTimeout(this.#rest);
        this.#rest = window.setTimeout(() => this.#rested(), REST_MS);
      },
      { passive: false },
    );

    let pinch: { distance: number; thumb: number } | undefined;
    const distance = ({ touches: [a, b] }: TouchEvent) =>
      Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
    on('touchstart', (event) => {
      if (event.touches.length !== 2) return;
      pinch = { distance: distance(event), thumb: this.#view.thumb };
    });
    on(
      'touchmove',
      (event) => {
        if (!pinch || event.touches.length !== 2) return;
        event.preventDefault();
        const [a, b] = event.touches;
        const middle = {
          clientX: (a!.clientX + b!.clientX) / 2,
          clientY: (a!.clientY + b!.clientY) / 2,
        };
        this.zoomTo((pinch.thumb * distance(event)) / pinch.distance, { at: inside(middle) });
      },
      { passive: false },
    );
    on('touchend', () => {
      if (pinch) this.#rested();
      pinch = undefined;
    });

    let drag: { from: Point; view: View; id: number; dragging: boolean } | undefined;
    let last: { x: number; y: number; time: number }[] = [];
    const recent = ({ timeStamp }: Event) => last.filter(({ time }) => timeStamp - time < THROW_MS);
    on('pointerdown', (event) => {
      this.#motion = undefined;
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      // The scroll bars belong to the browser.
      const { x, y } = inside(event);
      if (x > scroller.clientWidth || y > scroller.clientHeight) return;
      drag = { from: { x, y }, view: this.#view, id: event.pointerId, dragging: false };
      last = [];
    });
    on('pointermove', (event) => {
      if (!drag) return;
      const { x, y } = inside(event);
      const [dx, dy] = [x - drag.from.x, y - drag.from.y];
      if (!drag.dragging) {
        if (Math.hypot(dx, dy) < DRAG_FROM) return;
        drag.dragging = true;
        scroller.setPointerCapture(drag.id);
        scroller.dataset['dragging'] = '';
      }
      last = [...recent(event), { x, y, time: event.timeStamp }];
      this.#go({ ...this.#view, x: drag.view.x - dx, y: drag.view.y - dy });
    });
    const drop = (event: PointerEvent) => {
      if (drag?.dragging) {
        delete scroller.dataset['dragging'];
        // The click that follows belongs to the drag, not to a link.
        const swallow = (click: Event) => {
          click.preventDefault();
          click.stopPropagation();
        };
        addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => removeEventListener('click', swallow, { capture: true }));
        const [first] = recent(event);
        const time = event.timeStamp - (first?.time ?? 0);
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (first && time > 0 && !calm) {
          const { x, y } = inside(event);
          this.#glide((first.x - x) / time, (first.y - y) / time);
        }
      }
      drag = undefined;
    };
    on('pointerup', drop);
    on('pointercancel', drop);
    // A link that is dragged would otherwise start a drag of its address.
    on('dragstart', (event) => event.preventDefault());
  }

  /** Goes on with the speed of the hand and slows down. */
  #glide(speedX: number, speedY: number) {
    let previous: number | undefined;
    this.#motion = (now) => {
      const time = now - (previous ?? now);
      previous = now;
      const { x, y } = this.#view;
      this.#go({ ...this.#view, x: x + speedX * time, y: y + speedY * time });
      const kept = FRICTION ** time;
      speedX *= kept;
      speedY *= kept;
      return Math.hypot(speedX, speedY) > SLOWEST;
    };
    this.#schedule();
  }
}
