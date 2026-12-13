import { getProvider, getProviders, getSlots } from './data';
import type { Slot, Volatility } from './types';

/**
 * Build-time statistics for the data tools (/tools/rtp-comparison, /tools/volatility-explorer).
 * Every figure is derived from content/ at build time; nothing here is typed in by hand.
 * Only provider-published values enter the maths: RTP/volatility/max win marked 'third-party' are left out
 * (the same rule the slot cost calculator applies to RTP).
 */

/** Slots with a provider-published RTP – the only RTPs we do arithmetic with. */
export const rtpSlots = () => getSlots().filter((s) => s.rtp != null && s.rtpSource !== 'third-party');

/** Expected cost of a session: total stake × house edge. Same formula as the cost calculator. */
export const expectedCost = (staked: number, rtp: number) => (staked * (100 - rtp)) / 100;

const asc = (xs: number[]) => [...xs].sort((a, b) => a - b);

/** Linear-interpolated quantile (p in 0..1); null for an empty sample. */
export function quantile(xs: number[], p: number): number | null {
  if (!xs.length) return null;
  const s = asc(xs);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
export const median = (xs: number[]) => quantile(xs, 0.5);
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Round to 2 decimals (RTP-style figures). */
const r2 = (x: number) => Math.round(x * 100) / 100;

export type ProviderRtp = { slug: string; name: string; n: number; mean: number };
/** Mean provider-published RTP per studio, most slots first. */
export function providerRtpMeans(slots: Slot[] = rtpSlots()): ProviderRtp[] {
  const by = new Map<string, number[]>();
  for (const s of slots) by.set(s.provider, [...(by.get(s.provider) ?? []), s.rtp!]);
  return [...by.entries()]
    .map(([slug, xs]) => ({ slug, name: getProvider(slug)?.name ?? slug, n: xs.length, mean: r2(mean(xs)!) }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

export type RtpBucket = { label: string; min: number | null; max: number | null; n: number; share: number };
/** How default RTPs are spread: fixed bands, counted at build time. `max` is exclusive. */
export function rtpDistribution(slots: Slot[] = rtpSlots()): { total: number; median: number; buckets: RtpBucket[] } {
  const bands: [string, number | null, number | null][] = [
    ['Below 94%', null, 94],
    ['94% to 94.99%', 94, 95],
    ['95% to 95.99%', 95, 96],
    ['96% to 96.49%', 96, 96.5],
    ['96.5% to 96.99%', 96.5, 97],
    ['97% and above', 97, null],
  ];
  const rtps = slots.map((s) => s.rtp!);
  const total = rtps.length;
  const buckets = bands.map(([label, min, max]) => {
    const n = rtps.filter((x) => (min == null || x >= min) && (max == null || x < max)).length;
    return { label, min, max, n, share: total ? Math.round((n / total) * 1000) / 10 : 0 };
  });
  return { total, median: r2(median(rtps) ?? 0), buckets };
}

/**
 * Percentile rank: the share of listed slots (provider-published RTP) whose default RTP is strictly lower,
 * as a whole percent (floored, so the top slot reads 99%, never "higher than 100%").
 */
export function rtpPercentileFn(slots: Slot[] = rtpSlots()): (rtp: number) => number {
  const sorted = asc(slots.map((s) => s.rtp!));
  const total = sorted.length;
  return (rtp) => {
    if (!total) return 0;
    let lo = 0, hi = total;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < rtp) lo = m + 1; else hi = m; }
    return Math.floor((lo / total) * 100);
  };
}

export const VOL_LEVELS: Volatility[] = ['low', 'medium-low', 'medium', 'medium-high', 'high', 'very-high'];

export type VolLevelStats = {
  vol: Volatility;
  /** Slots whose provider publishes this rating. */
  n: number;
  /** Slots with this rating reported by independent slot databases (listed in the explorer, not in the medians). */
  thirdParty: number;
  rtp: { n: number; median: number | null };
  maxWin: { n: number; median: number | null; q1: number | null; q3: number | null };
  hitRate: { n: number; median: number | null; providers: string[] };
  bonusRate: { n: number; median: number | null; providers: string[] };
};
export type VolProviderRow = { slug: string; name: string; counts: Record<Volatility, number>; total: number };
export type VolatilityStats = {
  /** Slots with any volatility label (provider or third-party). */
  labelled: number;
  /** Slots whose provider publishes a volatility rating. */
  published: number;
  thirdParty: number;
  levels: VolLevelStats[];
  providers: VolProviderRow[];
  /** Studios that publish a hit rate / bonus frequency anywhere in the catalogue. */
  hitRateProviders: string[];
  bonusRateProviders: string[];
};

const names = (slugs: Iterable<string>) => [...new Set(slugs)].map((p) => getProvider(p)?.name ?? p).sort();

/** Per-level and per-provider volatility statistics from provider-published figures only. */
export function volatilityStats(all: Slot[] = getSlots()): VolatilityStats {
  const labelled = all.filter((s) => s.volatility);
  const pub = labelled.filter((s) => s.volatilitySource !== 'third-party');
  const levels = VOL_LEVELS.map((vol): VolLevelStats => {
    const g = pub.filter((s) => s.volatility === vol);
    const rtp = g.filter((s) => s.rtp != null && s.rtpSource !== 'third-party').map((s) => s.rtp!);
    const mw = g.filter((s) => s.maxWin != null && s.maxWinSource !== 'third-party').map((s) => s.maxWin!);
    const hr = g.filter((s) => s.hitRate);
    const br = g.filter((s) => s.bonusRate);
    const m = (xs: number[]) => { const v = median(xs); return v == null ? null : r2(v); };
    return {
      vol,
      n: g.length,
      thirdParty: labelled.filter((s) => s.volatility === vol && s.volatilitySource === 'third-party').length,
      rtp: { n: rtp.length, median: m(rtp) },
      maxWin: { n: mw.length, median: median(mw), q1: quantile(mw, 0.25), q3: quantile(mw, 0.75) },
      hitRate: { n: hr.length, median: m(hr.map((s) => s.hitRate!)), providers: names(hr.map((s) => s.provider)) },
      bonusRate: { n: br.length, median: m(br.map((s) => s.bonusRate!)), providers: names(br.map((s) => s.provider)) },
    };
  });
  const providers = getProviders()
    .map((p): VolProviderRow => {
      const counts = Object.fromEntries(VOL_LEVELS.map((v) => [v, 0])) as Record<Volatility, number>;
      for (const s of pub) if (s.provider === p.slug) counts[s.volatility!]++;
      return { slug: p.slug, name: p.name, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
    })
    .filter((p) => p.total)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return {
    labelled: labelled.length,
    published: pub.length,
    thirdParty: labelled.length - pub.length,
    levels,
    providers,
    hitRateProviders: names(all.filter((s) => s.hitRate).map((s) => s.provider)),
    bonusRateProviders: names(all.filter((s) => s.bonusRate).map((s) => s.provider)),
  };
}
