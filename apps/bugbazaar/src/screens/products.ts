import type { ProductId } from '../Picture';

export const PRICES: Record<ProductId, number> = {
  scarf: 2450,
  honey: 640,
  bangles: 350,
  polish: 280,
  brooch: 890,
  kite: 220,
  magnifier: 460,
  cabinet: 145000,
};
export const PRODUCTS = Object.keys(PRICES) as ProductId[];
