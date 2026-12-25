import type {WebGLRenderer} from 'three';

declare global {
  interface Window {
    __kyotoPlateUniforms?: Record<string, {value: unknown}>;
    __kyotoRenderer?: WebGLRenderer;
    __kyotoGround?: (texel: number) => {lid: string; walls: string};
    __kyotoShadowless?: () => boolean;
    __kyotoShadow?: (scale: number) => HTMLCanvasElement;
    /** Paints the named materials magenta (null gives them back); returns how many it painted. scripts/plate-room-stats.mjs MASK_GROUPS. */
    __kyotoPlateMask?: (want: {names: string[] | null; kinds: string[]} | null) => number;
  }
}
