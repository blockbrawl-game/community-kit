// Editor types for the look-pixi vendor (`import { buildAtlas } from '@blockbrawl/mode-sdk/look-pixi'`). docs/look.md.
import type { Container, Texture } from 'pixi.js';
import type { BoardPaint, Color, TileStyle } from './look';

export interface Atlas {
  tiles: Texture[];
  board: Texture;
  glyph: Record<string, Texture>;
  size: number;
  setCellSize(px: number): boolean;
  destroy(): void;
}
export const GLYPH_NAMES: string[];
export const GLYPH_SIZE: number;
export function buildAtlas(palette: Color[], look?: { tileStyle?: TileStyle; board?: BoardPaint }, layout?: { cols?: number; rows?: number; sector?: number; rim?: number }): Atlas;
export function loadTextures<K extends string>(urls: Record<K, string>): Promise<Record<K, Texture>>;
export const ease: Record<'outCubic' | 'outBack' | 'inQuad' | 'linear', (t: number) => number>;
export function rand(a?: number, b?: number): number;
export function createTweens(): { add(ms: number, update: (k: number) => void, options?: { delay?: number; curve?: (t: number) => number; done?: () => void }): () => void; step(dt: number): void; readonly busy: boolean };
export function createParticles(max: number): { layer: Container; emit(texture: Texture, x: number, y: number, options?: object): void; step(dt: number): void; readonly busy: boolean; readonly alive: number };
export function createAmbient(spec: { count: number; fps: number }, texture: Texture, width: number, height: number): { layer: Container; fps: number; resize(w: number, h: number): void; step(dt: number): void };
export function createWinterScene(options: { app: object; atlas: Atlas }): any;
