'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

/** One rated slot: name, provider name/slug, url, volatility, third-party flag, provider-published max win / hit rate / bonus rate / RTP, image, demo. */
export type ExpSlot = { n: string; p: string; ps: string; u: string; vol: string; tp?: 1; mw: number | null; hr?: number; br?: number; rtp: number | null; img: string | null; demo: boolean };

const VOL: Record<string, string> = { low: 'Low', 'medium-low': 'Medium-low', medium: 'Medium', 'medium-high': 'Medium-high', high: 'High', 'very-high': 'Very high' };
const SORT: Record<string, { label: string; cmp: (a: ExpSlot, b: ExpSlot) => number }> = {
  demo: { label: 'Free demo first', cmp: (a, b) => Number(b.demo) - Number(a.demo) || (b.rtp ?? 0) - (a.rtp ?? 0) || a.n.localeCompare(b.n) },
  mw: { label: 'Max win, highest first', cmp: (a, b) => (b.mw ?? -1) - (a.mw ?? -1) || a.n.localeCompare(b.n) },
  rtp: { label: 'RTP, highest first', cmp: (a, b) => (b.rtp ?? -1) - (a.rtp ?? -1) || a.n.localeCompare(b.n) },
  hr: { label: 'Hit rate, most frequent wins first', cmp: (a, b) => (a.hr ?? 1e9) - (b.hr ?? 1e9) || a.n.localeCompare(b.n) },
};
const PAGE = 36;
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Filter the rated catalogue by studio and volatility; medians of the current selection update live. */
export function VolatilityExplorer({ slots, providers }: { slots: ExpSlot[]; providers: { slug: string; name: string }[] }) {
  const [prov, setProv] = useState('');
  const [vol, setVol] = useState('');
  const [demoOnly, setDemoOnly] = useState(false);
  const [sort, setSort] = useState('demo');
  const [shown, setShown] = useState(PAGE);

  // Deep link: ?vol=high&provider=bgaming (read once on mount).
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const v = sp.get('vol'), p = sp.get('provider');
    if (v && VOL[v]) setVol(v);
    if (p && providers.some((x) => x.slug === p)) setProv(p);
  }, [providers]);

  const list = useMemo(() => {
    return slots.filter((s) => (!prov || s.ps === prov) && (!vol || s.vol === vol) && (!demoOnly || s.demo)).sort(SORT[sort].cmp);
  }, [slots, prov, vol, demoOnly, sort]);
  const stats = useMemo(() => {
    // Provider-rated volatility only, so the tiles agree with the server-rendered summary table (volatilityStats()).
    const base = list.filter((s) => !s.tp);
    const mw = base.filter((s) => s.mw != null).map((s) => s.mw!), hr = base.filter((s) => s.hr).map((s) => s.hr!), rtp = base.filter((s) => s.rtp != null).map((s) => s.rtp!);
    return { mw: median(mw), mwN: mw.length, hr: median(hr), hrN: hr.length, rtp: median(rtp), rtpN: rtp.length, demo: list.filter((s) => s.demo).length };
  }, [list]);
  const visible = list.slice(0, shown);
  const change = (f: () => void) => { f(); setShown(PAGE); };

  return (
    <div className="vx">
      <div className="db-filters">
        <select value={prov} onChange={(e) => change(() => setProv(e.target.value))} aria-label="Provider"><option value="">All providers</option>{providers.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select>
        <select value={vol} onChange={(e) => change(() => setVol(e.target.value))} aria-label="Volatility"><option value="">All volatility levels</option>{Object.entries(VOL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">{Object.entries(SORT).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        <label className="vx-check"><input type="checkbox" checked={demoOnly} onChange={(e) => change(() => setDemoOnly(e.target.checked))} /> Free demo only</label>
        {prov || vol || demoOnly ? <button type="button" className="linklike" onClick={() => change(() => { setProv(''); setVol(''); setDemoOnly(false); })}>Clear filters</button> : null}
      </div>
      <p className="db-count" aria-live="polite"><strong>{list.length.toLocaleString('en-US')}</strong> {list.length === 1 ? 'slot matches' : 'slots match'}{vol ? ` · ${VOL[vol]} volatility` : ''}{prov ? ` · ${providers.find((p) => p.slug === prov)?.name}` : ''}</p>
      {list.length ? (
        <dl className="stat-tiles vx-tiles">
          <div><dt>Median max win</dt><dd>{stats.mw != null ? `${stats.mw.toLocaleString('en-US')}x` : '–'}</dd><dd className="vx-n">{stats.mwN} provider-rated with a published figure</dd></div>
          <div><dt>Median RTP</dt><dd>{stats.rtp != null ? `${stats.rtp.toFixed(2)}%` : '–'}</dd><dd className="vx-n">{stats.rtpN} provider-rated with a published RTP</dd></div>
          <div><dt>Median hit rate</dt><dd>{stats.hr != null ? `1 in ${stats.hr.toFixed(1)}` : '–'}</dd><dd className="vx-n">{stats.hrN ? `${stats.hrN} provider-rated publish one` : 'not published by these studios'}</dd></div>
          <div><dt>Free demo</dt><dd>{stats.demo.toLocaleString('en-US')}</dd><dd className="vx-n">playable on this site</dd></div>
        </dl>
      ) : null}
      <ul className="finder-results">
        {visible.map((s) => (
          <li key={s.u}>
            <Link href={s.u} prefetch={false}>
              {s.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.img} alt="" width={160} height={120} loading="lazy" />
              ) : <span className="finder-noimg" />}
              <span className="finder-name">{s.n}</span>
              <span className="finder-meta">{s.p} · {VOL[s.vol]}{s.tp ? <span className="muted"> (reported by independent slot databases)</span> : null}</span>
              <span className="finder-meta">{s.rtp != null ? `${s.rtp.toFixed(2)}% RTP` : 'RTP not published'}{s.mw != null ? ` · ${s.mw.toLocaleString('en-US')}x` : ''}{s.hr ? ` · 1 in ${s.hr}` : ''}{s.demo ? ' · Free demo' : ''}</span>
            </Link>
          </li>
        ))}
      </ul>
      {list.length > shown ? <p><button type="button" className="btn btn-ghost" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more of {list.length.toLocaleString('en-US')}</button></p> : null}
      {!list.length ? <p className="muted">No slot matches these filters. Try another provider or volatility level.</p> : null}
    </div>
  );
}
