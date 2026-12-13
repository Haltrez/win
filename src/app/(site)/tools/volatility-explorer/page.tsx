import Link from 'next/link';
import { abs, buildMetadata, hasDemo } from '@/lib/seo';
import { getProvider, getSlots, slotUrl } from '@/lib/data';
import { DASH, fmtX, VOLATILITY_LABEL } from '@/lib/format';
import { volatilityStats, type VolLevelStats } from '@/lib/tool-stats';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { FAQ } from '@/components/FAQ';
import { JsonLd } from '@/components/JsonLd';
import { VolatilityExplorer, type ExpSlot } from '@/components/VolatilityExplorer';

export function generateMetadata() {
  const st = volatilityStats();
  return buildMetadata({
    title: ['Slot Volatility Explorer: What Low to Very High Means in Numbers', 'Slot Volatility Explorer: Labels in Numbers', 'Slot Volatility Explorer'],
    description: `What slot volatility labels mean in numbers: median max win, hit rate and RTP from low to very high volatility across ${st.published} provider-rated slots, by studio.`,
    path: '/tools/volatility-explorer',
  });
}

const n = (x: number) => x.toLocaleString('en-US');
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');
const hit = (l: VolLevelStats) => (l.hitRate.median != null ? `1 in ${l.hitRate.median.toFixed(1)} spins` : 'not published');
const bonus = (l: VolLevelStats) => (l.bonusRate.median != null ? `about 1 in ${Math.round(l.bonusRate.median)} spins` : 'not published');

export default function VolatilityExplorerPage() {
  const all = getSlots();
  const st = volatilityStats(all);
  const slots: ExpSlot[] = all.filter((s) => s.volatility).map((s) => ({
    n: s.name, p: getProvider(s.provider)?.name ?? s.provider, ps: s.provider, u: slotUrl(s), vol: s.volatility!,
    ...(s.volatilitySource === 'third-party' ? { tp: 1 as const } : {}),
    mw: s.maxWinSource === 'third-party' ? null : s.maxWin,
    ...(s.hitRate ? { hr: s.hitRate } : {}), ...(s.bonusRate ? { br: s.bonusRate } : {}),
    rtp: s.rtpSource === 'third-party' ? null : s.rtp, img: s.image ?? null, demo: hasDemo(s),
  }));
  const providers = [...new Set(slots.map((s) => s.ps))].map((slug) => ({ slug, name: getProvider(slug)?.name ?? slug })).sort((a, b) => a.name.localeCompare(b.name));
  const by = Object.fromEntries(st.levels.map((l) => [l.vol, l])) as Record<string, VolLevelStats>;
  const low = by.low, vh = by['very-high'];
  const rtpMedians = st.levels.map((l) => l.rtp.median).filter((x): x is number => x != null);
  const rtpLo = Math.min(...rtpMedians).toFixed(2), rtpHi = Math.max(...rtpMedians).toFixed(2);
  const small = st.levels.filter((l) => l.n < 50);
  const tpByProv = Object.entries(all.filter((s) => s.volatility && s.volatilitySource === 'third-party').reduce<Record<string, number>>((m, s) => ({ ...m, [s.provider]: (m[s.provider] ?? 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1]).map(([p, c]) => `${c} ${getProvider(p)?.name ?? p}`);

  const faq = [
    { q: 'What does slot volatility mean in numbers?', a: `Slot volatility has no industry-wide numeric definition; each provider rates its own games. Across the ${n(st.published)} slots in our database with a provider-published rating, the median max win is ${fmtX(low.maxWin.median)} for low volatility and ${fmtX(vh.maxWin.median)} for very high volatility, while the median RTP stays between ${rtpLo}% and ${rtpHi}% at every level. Volatility changes how a slot's return is paid out, not how much is paid out over the long run.` },
    { q: 'Do high volatility slots have a lower hit rate?', a: `Not necessarily. Among the slots whose provider publishes a hit rate (${list(st.hitRateProviders)}), the median is ${hit(by.medium)} at medium volatility, ${hit(by.high)} at high and ${hit(vh)} at very high. Many very volatile slots still land small wins often; their volatility sits in how rare and how large the big wins are, not in how often any win lands.` },
    { q: 'Why does the same volatility label mean different things across providers?', a: 'Because there is no shared scale. Pragmatic Play publishes a lightning-bolt rating, Hacksaw Gaming a 1 to 5 scale and Nolimit City a standard-deviation figure that we map to medium, high and very high. The volatility explorer lets you filter by one studio so that the medians you compare come from games rated on the same scale.' },
    { q: 'How many slots have a published volatility rating?', a: `${n(st.published)} of the ${n(all.length)} slots on Scatter Drop have a volatility rating published by the provider, and a further ${n(st.thirdParty)} have a rating reported by two independent slot databases, which the volatility explorer marks as such. The remaining slots show no rating rather than a guess.` },
  ];

  return (
    <>
      <Breadcrumbs items={[{ name: 'Tools', path: '/tools' }, { name: 'Slot volatility explorer', path: '/tools/volatility-explorer' }]} />
      <h1>Slot volatility explorer: what the labels mean in numbers</h1>
      <section className="prose">
        <p>
          There is no industry-wide volatility scale. Pragmatic Play uses lightning bolts, Hacksaw Gaming a 1 to 5 scale, Nolimit City a standard-deviation
          figure, and we map each studio&apos;s own rating to six labels (see <Link href="/guides/slot-volatility-explained">how providers label volatility</Link>).
          This page shows what those labels mean in numbers across the {n(st.published)} slots in our database whose provider publishes a rating: median RTP,
          median and middle-half max win, and, where a studio publishes them, hit rate and bonus frequency. Every figure is provider-published; nothing is estimated.
        </p>
        <p>
          Because each provider uses its own scale, compare within a studio where possible: pick a provider in the explorer and the medians recompute for that
          studio alone.{small.length ? ` The ${list(small.map((l) => `${VOLATILITY_LABEL[l.vol].toLowerCase()} (n=${l.n})`))} ${small.length > 1 ? 'groups are' : 'group is'} small, so treat ${small.length > 1 ? 'their' : 'its'} medians as rough guides rather than benchmarks.` : ''}
        </p>
      </section>
      <div className="table-wrap">
        <table className="cmp vx-summary">
          <caption className="sr-only">Volatility levels in numbers: slots, median RTP, max win, hit rate and bonus frequency</caption>
          <thead><tr><th scope="col">Volatility</th><th scope="col">Slots</th><th scope="col">Median RTP</th><th scope="col">Median max win</th><th scope="col">Middle half of max wins</th><th scope="col">Median hit rate</th><th scope="col">Median bonus frequency</th></tr></thead>
          <tbody>
            {st.levels.map((l) => (
              <tr key={l.vol}>
                <th scope="row">{VOLATILITY_LABEL[l.vol]}</th>
                <td>{n(l.n)}</td>
                <td>{l.rtp.median != null ? `${l.rtp.median.toFixed(2)}%` : DASH}</td>
                <td>{fmtX(l.maxWin.median)}</td>
                <td>{l.maxWin.q1 != null && l.maxWin.q3 != null ? `${fmtX(Math.round(l.maxWin.q1))} to ${fmtX(Math.round(l.maxWin.q3))}` : DASH}</td>
                <td>{l.hitRate.median != null ? <>1 in {l.hitRate.median.toFixed(1)} <span className="muted">(n={l.hitRate.n})</span></> : DASH}</td>
                <td>{l.bonusRate.median != null ? <>About 1 in {Math.round(l.bonusRate.median)} <span className="muted">(n={l.bonusRate.n})</span></> : DASH}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Slots = games whose provider publishes the rating. Max win medians use provider-published figures only. Hit rate (average spins per winning spin) is published
        by {list(st.hitRateProviders)} only and bonus frequency (average spins per bonus trigger) by {list(st.bonusRateProviders)} only, so those columns describe
        those studios&apos; games, not the whole market. A further {n(st.thirdParty)} slots ({list(tpByProv)}) carry a rating reported by independent slot databases;
        they are listed in the explorer, marked as such, but left out of the summary.
      </p>
      <section className="prose">
        <h2>What the numbers say</h2>
        <ul>
          <li>The median max win rises from {fmtX(low.maxWin.median)} at low volatility to {fmtX(vh.maxWin.median)} at very high, and the middle half of very-high-volatility max wins runs from {fmtX(Math.round(vh.maxWin.q1 ?? 0))} to {fmtX(Math.round(vh.maxWin.q3 ?? 0))}.</li>
          <li>The median RTP stays between {rtpLo}% and {rtpHi}% across all six levels: volatility changes how the return is paid out, not how much is paid out over the long run.</li>
          <li>Hit rate moves far less than max win: {hit(low)} at low volatility against {hit(vh)} at very high. Volatile slots often still pay small wins frequently; the swing comes from how rare the large wins are.</li>
          <li>Bonus frequency ({list(st.bonusRateProviders)} only): {bonus(by.medium)} at medium volatility against {bonus(by.high)} at high.</li>
        </ul>
      </section>
      <h2>Explore the rated slots</h2>
      <VolatilityExplorer slots={slots} providers={providers} />
      <section className="prose">
        <h2>How each studio&apos;s ratings are spread</h2>
        <p>
          A studio&apos;s mix says as much about its scale as about its games: a provider with no low or medium-low ratings may simply not use those labels. Counts
          are slots with a provider-published rating.
        </p>
        <table>
          <caption className="sr-only">Number of slots per volatility level, by provider</caption>
          <thead><tr><th scope="col">Provider</th>{st.levels.map((l) => <th key={l.vol} scope="col">{VOLATILITY_LABEL[l.vol]}</th>)}<th scope="col">Total</th></tr></thead>
          <tbody>
            {st.providers.map((p) => (
              <tr key={p.slug}><th scope="row"><Link href={`/providers/${p.slug}`}>{p.name}</Link></th>{st.levels.map((l) => <td key={l.vol}>{p.counts[l.vol] || DASH}</td>)}<td>{p.total}</td></tr>
            ))}
          </tbody>
        </table>
        <p>
          For the background, read <Link href="/guides/slot-volatility-explained">slot volatility explained</Link> and <Link href="/guides/hit-frequency-explained">hit frequency explained</Link>; to turn RTP into money, use the <Link href="/tools/slot-cost-calculator">slot cost calculator</Link> or the <Link href="/tools/rtp-comparison">slot RTP comparison</Link>.
        </p>
        <p className="notice small">Slots are games of chance. A volatility rating describes how a game pays, not when; every spin is independent. 18+ – <Link href="/responsible-gambling">play responsibly</Link>.</p>
      </section>
      <FAQ items={faq} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Slot volatility explorer', url: abs('/tools/volatility-explorer'), applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' } }} />
    </>
  );
}
