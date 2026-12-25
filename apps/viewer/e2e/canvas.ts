import type { Page } from '@playwright/test';

/**
 * The wall uses WebGL only with a graphics card. Here it may use the processor, so that the tests
 * reach the canvas on every computer.
 */
export const allowCanvas = (page: Page) =>
  page.addInitScript(() => {
    const { prototype } = WebGL2RenderingContext;
    const original = prototype.getParameter as (name: number) => unknown;
    const { UNMASKED_RENDERER_WEBGL } = document
      .createElement('canvas')
      .getContext('webgl2')!
      .getExtension('WEBGL_debug_renderer_info')!;
    prototype.getParameter = function (this: WebGL2RenderingContext, name: number) {
      return name === UNMASKED_RENDERER_WEBGL ? 'Graphics card' : original.call(this, name);
    };
  });
