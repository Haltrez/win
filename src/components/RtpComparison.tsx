'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

/** One slot with a provider-published RTP: name, provider name/slug, page url, default RTP, lower versions, percentile rank. */
export type CmpSlot = { n: string; p: string; ps: string; u: string; rtp: number; v: number[]; pc: number };
export type CmpProvider = { name: string; n: number; mean: number };

const MAX = 4;
const money = (x: number) => (Math.abs(x) >= 100 ? x.toLocaleString('en-US', { maximumFractionDigits: 0 }) : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
/** "/slots/provider/slug" → "provider/slug" (the deep-link id) and the bare slug (comparison pair key). */
const idOf = (u: string) => u.replace(/^\/slots\//, '');
const slugOf = (u: string) => u.slice(u.lastIndexOf('/') + 1);

/** Up to four slots side by side: RTP, house edge, expected cost of one shared session, lower versions, percentile, provider mean. */
export function RtpComparison({ slots, providers, pairs, total }: { slots: CmpSlot[]; providers: Record<string, CmpProvider>; pairs: [string, string][]; total: number }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<CmpSlot[]>([]);
  const [bet, setBet] = useState(1);
  const [spins, setSpins] = useState(500);
  const [cur, setCur] = useState('€');
  const [loaded, setLoaded] = useState(false);

  // Deep link: ?slots=provider/slug,provider/slug (read once on mount, like the cost calculator's ?slot=).
  useEffect(() => {
    const ids = [...new Set((new URLSearchParams(location.search).get('slots') ?? '').split(',').filter(Boolean))].slice(0, MAX);
    const found = ids.map((id) => slots.find((x) => x.u === `/slots/${id}`)).filter((x): x is CmpSlot => Boolean(x));
    if (found.length) setPicked(found);
    setLoaded(true);
  }, [slots]);

  // Keep the query string in step with the selection so the page can be shared or bookmarked.
  useEffect(() => {
    if (!loaded) return;
    const sp = new URLSearchParams(location.search);
    const want = picked.map((s) => idOf(s.u)).join(',');
    if ((sp.get('slots') ?? '') === want) return;
    if (want) sp.set('slots', want); else sp.delete('slots');
    // Keep the readable provider/slug,provider/slug form (URLSearchParams would encode "/" and ",").
    const qs = sp.toString().replace(/%2F/gi, '/').replace(/%2C/gi, ',');
    history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
  }, [picked, loaded]);

  const res = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    // Exact name first, then names starting with the query, then any match – so "Gates of Olympus" beats its sequels.
    const rank = (n: string) => (n === t ? 0 : n.startsWith(t) ? 1 : 2);
    return slots.filter((s) => s.n.toLowerCase().includes(t) && !picked.includes(s))
      .sort((a, b) => rank(a.n.toLowerCase()) - rank(b.n.toLowerCase()) || a.n.length - b.n.length).slice(0, 8);
  }, [q, slots, picked]);

  const add = (s: CmpSlot) => { if (picked.length < MAX && !picked.includes(s)) setPicked([...picked, s]); setQ(''); };
  const remove = (s: CmpSlot) => setPicked(picked.filter((x) => x !== s));

  const staked = Math.max(0, bet) * Math.max(0, spins);
  const cost = (r: number) => (staked * (100 - r)) / 100;
  const best = picked.length > 1 ? Math.max(...picked.map((s) => s.rtp)) : null;
  const pair = useMemo(() => {
    if (picked.length !== 2) return null;
    const [a, b] = picked.map((s) => slugOf(s.u));
    const hit = pairs.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
    return hit ? `/compare/${hit[0]}-vs-${hit[1]}` : null;
  }, [picked, pairs]);
  const full = picked.length >= MAX;

  return (
    <div className="cmp-tool">
      <div className="calc-form">
        <label className="wb-label" htmlFor="rc-q">Add a slot ({picked.length}/{MAX})</label>
        <div className="wb-search">
          <input id="rc-q" type="search" autoComplete="off" value={q} disabled={full} onChange={(e) => setQ(e.target.value)} placeholder={full ? 'Remove a slot to add another' : 'Search a slot by name…'} />
          {res.length ? (
            <ul className="hs-list" role="listbox">
              {res.map((s) => (
                <li key={s.u}><a href={s.u} onClick={(e) => { e.preventDefault(); add(s); }}><span className="hs-name">{s.n}</span><span className="hs-prov">{s.p} · {s.rtp.toFixed(2)}%</span></a></li>
              ))}
            </ul>
          ) : null}
        </div>
        {picked.length ? (
          <ul className="cmp-chips" aria-label="Selected slots">
            {picked.map((s) => (
              <li key={s.u} className="cmp-chip">{s.n}<button type="button" onClick={() => remove(s)} aria-label={`Remove ${s.n}`}>×</button></li>
            ))}
            {picked.length > 1 ? <li><button type="button" className="linklike" onClick={() => setPicked([])}>Clear all</button></li> : null}
          </ul>
        ) : null}
        <div className="calc-grid">
          <label>Bet per spin<span className="calc-cur"><select value={cur} onChange={(e) => setCur(e.target.value)} aria-label="Currency"><option>€</option><option>$</option><option>£</option></select><input type="number" step="0.1" min={0} value={bet} aria-label="Bet per spin" onChange={(e) => setBet(Number(e.target.value))} /></span></label>
          <label>Number of spins<input type="number" step="50" min={0} value={spins} onChange={(e) => setSpins(Number(e.target.value))} /></label>
        </div>
        <p className="muted small">A fast-paced player makes roughly 400–600 spins an hour. The same bet and spins are applied to every slot.</p>
      </div>
      <div className="calc-out" aria-live="polite">
        {picked.length ? (
          <div className="table-wrap">
            <table className="cmp cmp-side">
              <caption className="sr-only">RTP comparison of the selected slots</caption>
              <thead><tr><th scope="col"><span className="sr-only">Metric</span></th>{picked.map((s) => <th key={s.u} scope="col"><Link href={s.u}>{s.n}</Link></th>)}</tr></thead>
              <tbody>
                <tr><th scope="row">Provider</th>{picked.map((s) => <td key={s.u}><Link href={`/providers/${s.ps}`}>{s.p}</Link></td>)}</tr>
                <tr><th scope="row">Default RTP</th>{picked.map((s) => <td key={s.u}><strong>{s.rtp.toFixed(2)}%</strong>{best != null && s.rtp === best ? <span className="cmp-best"> highest</span> : null}</td>)}</tr>
                <tr><th scope="row">House edge</th>{picked.map((s) => <td key={s.u}>{(100 - s.rtp).toFixed(2)}%</td>)}</tr>
                <tr><th scope="row">Expected cost of {spins.toLocaleString('en-US')} spins at {cur}{money(bet)}</th>{picked.map((s) => <td key={s.u}><strong>{cur}{money(cost(s.rtp))}</strong></td>)}</tr>
                <tr><th scope="row">Lower published RTP versions</th>{picked.map((s) => <td key={s.u}>{s.v.length ? <ul className="cmp-vers">{s.v.map((r) => <li key={r}>{r.toFixed(2)}% → {cur}{money(cost(r))}</li>)}</ul> : <span className="muted">None listed</span>}</td>)}</tr>
                <tr><th scope="row">Rank among the slots we list</th>{picked.map((s) => <td key={s.u}>Higher than {s.pc}% of the {total.toLocaleString('en-US')} slots we list</td>)}</tr>
                <tr><th scope="row">Provider&apos;s mean RTP</th>{picked.map((s) => { const p = providers[s.ps]; return <td key={s.u}>{p ? <>{p.mean.toFixed(2)}% <span className="muted">across {p.n} {p.name} slots</span></> : <span className="muted">–</span>}</td>; })}</tr>
              </tbody>
            </table>
          </div>
        ) : <p>Search for a slot above to start. Add two to four slots and the table compares them on the same bet and number of spins.</p>}
        {picked.length === 1 ? <p className="muted small">Add at least one more slot to compare.</p> : null}
        {pair ? <p><Link href={pair}>Read our full comparison: {picked[0].n} vs {picked[1].n}</Link></p> : null}
        <p className="muted small">Figures are the default/highest published RTP. Casinos can run lower RTP versions, so check the in-game info screen.</p>
        <p className="muted small">This is a long-run average. Over one session the result can be far better or far worse, especially on high-volatility slots. Only play with money you can afford to lose.</p>
      </div>
    </div>
  );
}
