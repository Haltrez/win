/**
 * Casino geo matching (client-safe).
 * geos entries: '*' = every country, 'DE' = a country, 'CA-ON' = a region,
 * '!US' = explicitly excluded (wins over '*').
 */
export function geoAllowed(geos: string[], country?: string | null, region?: string | null): boolean {
  if (!country) return false;
  const regionKey = region ? (region.includes('-') ? region : `${country}-${region}`) : '';
  if (geos.includes(`!${country}`) || (regionKey && geos.includes(`!${regionKey}`))) return false;
  return geos.includes('*') || geos.includes(country) || Boolean(regionKey && geos.includes(regionKey));
}

/** True when the visitor's country/region is explicitly excluded ('!US'). Applies even when geo filtering is off. */
export function geoExcluded(geos: string[], country?: string | null, region?: string | null): boolean {
  // '@strict': shown only where the list allows it (e.g. US-only sweepstakes brands), even with geo filtering off.
  if (geos.includes('@strict')) return !geoAllowed(geos, country, region);
  if (!country) return false;
  const regionKey = region ? (region.includes('-') ? region : `${country}-${region}`) : '';
  return geos.includes(`!${country}`) || Boolean(regionKey && geos.includes(`!${regionKey}`));
}

/**
 * Per-geo placement for a visitor: the casino's `rank` entry for the full geo ("CA-ON"), else the country ("CA"),
 * else "default" – the same key chain bonus/offer use. `undefined` when the country is unknown or nothing matches,
 * so the server HTML and the first client render always keep the default (rating) order.
 */
export function rankFor(rank: Record<string, number> | undefined, country?: string | null, region?: string | null): number | undefined {
  if (!rank || !country) return undefined;
  const regionKey = region ? (region.includes('-') ? region : `${country}-${region}`) : '';
  for (const k of [regionKey, country, 'default']) {
    const v = k ? rank[k] : undefined;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return undefined;
}

/**
 * Orders casinos for a visitor: ranked casinos first in ascending `rankFor`, everything else in the incoming order
 * (stable sort). Returns the same object references (a sorted copy, never clones) because callers compare by identity.
 * Call it after geo filtering; with no country it returns the list unchanged.
 */
export function orderCasinos<T extends { rank?: Record<string, number> }>(list: T[], country?: string | null, region?: string | null): T[] {
  if (!country) return list;
  const key = (c: T) => rankFor(c.rank, country, region) ?? Infinity;
  return [...list].sort((a, b) => { const ka = key(a), kb = key(b); return ka < kb ? -1 : ka > kb ? 1 : 0; });
}
