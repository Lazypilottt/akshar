/// <reference types="vite/client" />
declare module '*.yaml' {
  import type { Plant } from './plants/types';
  export const plants: Plant[];
}
