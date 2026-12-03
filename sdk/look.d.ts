// Editor types for the look vendor (`import { look } from '@blockbrawl/mode-sdk/look'`). docs/look.md.

export type Color = string;
export type TileStyle = 'bevel' | 'glow' | 'gem' | 'flat';
export interface BoardPaint { rim: Color; bed: Color; light: Color; dark: Color }
export interface Hud { text?: Color; dim?: Color; accent?: Color; card?: Color }
export interface Fx { particle?: string; burst?: number; shake?: number; shards?: boolean; ring?: boolean; rise?: boolean; confetti?: boolean; ambient?: { kind: string; count?: number; fps?: number } | null }
export interface Theme {
  name: string;
  /** The page behind the board: a gradient from the first color to the second. */
  background: [Color, Color];
  board: { tint: number; paint?: BoardPaint };
  shadow: { alpha: number; offset: number } | null;
  /** Tile colors, as #rrggbb. */
  palette: Color[];
  tileStyle?: TileStyle;
  hud: Hud;
  snowCaps?: boolean;
  fx: Fx;
}
export interface Loadout { board?: string; background?: string; block?: string; effect?: string }
export interface ImageInfo { src: string; w: number; h: number; slice?: [number, number, number, number] }
export interface BoardOptions { cols?: number; rows?: number; sector?: number; rim?: number; paint?: BoardPaint }

export const look: {
  /** Installs the HUD classes (.bb-btn, .bb-popup, .bb-icon--<name>, ...), the image custom properties and the font, and follows the player's cosmetics. */
  start(options?: { base?: string }): Promise<void>;
  readonly theme: Theme;
  readonly loadout: Loadout;
  onChange(listener: (theme: Theme) => void): () => void;
  setBase(id: string): void;
  readonly pack: { name: string; version: string };
  image(name: string): string;
  icon(name: string): string;
  imageInfo(name: string): ImageInfo | null;
  names(): string[];
  paintTile(g: CanvasRenderingContext2D, x: number, y: number, px: number, color: Color, style?: TileStyle): void;
  paintBoard(g: CanvasRenderingContext2D, cellPx: number, options?: BoardOptions): { width: number; height: number; rim: number };
  shade(hex: Color, amount: number): string;
  readonly font: string;
};

export const FONT: string;
export const BOARD_RIM: number;
export const CLASSIC_BOARD: BoardPaint;
export const SLOTS: string[];
export const TILE_STYLES: TileStyle[];
export const THEMES: Record<string, Theme>;
export const THEME_IDS: string[];
export const CATALOG: { board: Record<string, BoardPaint>; background: Record<string, { background: [Color, Color]; hud: Hud }>; block: Record<string, { style: TileStyle; palette: Color[] }>; effect: Record<string, Fx> };
export function cleanLoadout(raw: unknown): Loadout;
export function composeTheme(base: Theme, loadout?: Loadout): Theme;
export function image(name: string): string;
export function icon(name: string): string;
export function imageInfo(name: string): ImageInfo | null;
export function paintTile(g: CanvasRenderingContext2D, x: number, y: number, px: number, color: Color, style?: TileStyle): void;
export function paintBoard(g: CanvasRenderingContext2D, cellPx: number, options?: BoardOptions): { width: number; height: number; rim: number };
export function boardSize(cellPx: number, options?: BoardOptions): { width: number; height: number; rim: number };
export function shade(hex: Color, amount: number): string;
