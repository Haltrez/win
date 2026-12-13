'use client';
import { useEffect, useState } from 'react';
import { FEATURES } from '@/lib/config';
import { geoAllowed, geoExcluded, orderCasinos } from '@/lib/geo-match';

type C = { slug: string; name: string; geos: string[]; rank?: Record<string, number> };
const readGeo = () => { const m = document.cookie.match(/(?:^|; )geo=([^;]+)/); return m ? decodeURIComponent(m[1]) : null; };

/** One-tap real-money button: goes straight to the top casino that accepts the visitor's country. Hidden elsewhere. */
export function BestCasinoButton({ casinos, label, src, slot }: { casinos: C[]; label: string; src: string; slot?: string }) {
  const [c, setC] = useState<C | null>(null);
  useEffect(() => {
    const geo = readGeo();
    // Per-geo placement (`rank`) first, then the first casino that accepts the visitor's country.
    if (!FEATURES.geoFilter) { setC(orderCasinos(casinos, geo?.split('-')[0], geo).find((x) => !geoExcluded(x.geos, geo?.split('-')[0], geo)) ?? null); return; }
    if (!geo) return;
    const region = geo.split('-')[0];
    setC(orderCasinos(casinos, region, geo).find((x) => geoAllowed(x.geos, region, geo)) ?? null);
  }, [casinos]);
  if (!c) return null;
  return (
    <a className="btn btn-primary btn-lg best-casino" href={`/go/${c.slug}?src=${encodeURIComponent(src)}${slot ? `&slot=${encodeURIComponent(slot)}` : ''}`} target="_blank" rel="sponsored nofollow noopener" data-event="affiliate_click">
      <span>{label} <span aria-hidden>→</span></span>
      <span className="best-casino-sub">at {c.name} · 18+</span>
    </a>
  );
}
