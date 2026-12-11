/** Heights are in CSS pixels. Cluster centres follow the paper width, but individual flakes do not stretch. */
export const FOIL_HEIGHT = { head: 144, tail: 94 };
export type FoilEdge = keyof typeof FOIL_HEIGHT;

type Cluster = { position: number; spread: number; falloff: number; dust: number; cut: number; large: number };
const CLUSTERS: Record<FoilEdge, readonly Cluster[]> = {
  head: [
    { position: 12, spread: 42, falloff: .19, dust: 33, cut: 11, large: 2 },
    { position: 26, spread: 32, falloff: .26, dust: 25, cut: 7, large: 1 },
    { position: 57, spread: 39, falloff: .22, dust: 30, cut: 9, large: 1 },
    { position: 87, spread: 49, falloff: .23, dust: 41, cut: 14, large: 2 },
  ],
  tail: [
    { position: 13, spread: 43, falloff: .20, dust: 35, cut: 12, large: 2 },
    { position: 41, spread: 34, falloff: .25, dust: 24, cut: 7, large: 1 },
    { position: 70, spread: 31, falloff: .21, dust: 26, cut: 6, large: 1 },
    { position: 86, spread: 43, falloff: .24, dust: 34, cut: 11, large: 2 },
  ],
};
const SEED = 0x120c4461;
const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const UINT32_RANGE = 2 ** 32;
const MAX_CUT_ASPECT = 1.3;
const MAX_CUT_TURN = Math.PI / 9;
const DUST_SPREAD = 1.35; // Dust surrounds the cut foil rather than repeating its footprint.
const CUT_RANGE = { min: 4, max: 9 };
const LARGE_RANGE = { min: CUT_RANGE.max, max: 11 };
const DUST_RANGE = { min: 1, max: 2.5 };
const EDGE_INSET = Math.ceil(LARGE_RANGE.max / Math.SQRT2); // Keeps rotating corners inside the band.

function flakePath(x: number, y: number, width: number, height: number, angle: number): string {
  const a = width / 2, b = height / 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const points = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([dx, dy]) =>
    `${(x + dx * cos - dy * sin).toFixed(2)} ${(y + dx * sin + dy * cos).toFixed(2)}`);
  return `M${points[0]}L${points.slice(1).join(' ')}Z`;
}

export function makeVolumeFoil(seed = SEED) {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, LCG_MULTIPLIER) + LCG_INCREMENT) >>> 0;
    return state / UINT32_RANGE;
  };

  const field = (edge: FoilEdge) => {
    const height = FOIL_HEIGHT[edge];
    const clouds = CLUSTERS[edge].map(cluster => {
      // Sample a truncated exponential. Stratifying the samples leaves sparse outliers in each cloud.
      const decayLength = height * cluster.falloff;
      const depthRange = height - 2 * EDGE_INSET;
      const cumulative = -Math.expm1(-depthRange / decayLength);
      const particles = (count: number, sizes: typeof CUT_RANGE, kind: 'dust' | 'cut' | 'large') =>
        Array.from({ length: count }, (_, index) => {
          const fraction = kind === 'large' ? random() * .2 : (index + random()) / count;
          const depth = EDGE_INSET - Math.log1p(-fraction * cumulative) * decayLength;
          const x = (random() - random()) * cluster.spread * (kind === 'dust' ? DUST_SPREAD : 1);
          const y = edge === 'head' ? depth : height - depth;
          const size = sizes.min + random() * (sizes.max - sizes.min);
          const short = Math.max(sizes.min, size / (1 + random() * (MAX_CUT_ASPECT - 1)));
          const angle = (random() * 2 - 1) * MAX_CUT_TURN;
          return flakePath(x, y, size, short, angle);
        }).join('');
      return {
        position: cluster.position,
        dust: particles(cluster.dust, DUST_RANGE, 'dust'),
        cut: particles(cluster.cut - cluster.large, CUT_RANGE, 'cut'),
        large: particles(cluster.large, LARGE_RANGE, 'large'),
      };
    });
    return { height, clouds };
  };

  return { head: field('head'), tail: field('tail') };
}

// Build the paths once. The artwork follows the paper without running code on scroll.
export const volumeFoil = makeVolumeFoil();
