import Link from 'next/link';
import { abs, buildMetadata } from '@/lib/seo';
import { getComparisons, getProvider, slotUrl } from '@/lib/data';
import { expectedCost, providerRtpMeans, rtpDistribution, rtpPercentileFn, rtpSlots } from '@/lib/tool-stats';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { FAQ } from '@/components/FAQ';
import { JsonLd } from '@/components/JsonLd';
import { RtpComparison, type CmpProvider, type CmpSlot } from '@/components/RtpComparison';

export const metadata = buildMetadata({
  title: ['Slot RTP Comparison: Compare Up to 4 Slots Side by Side', 'Compare Slot RTP Side by Side', 'Slot RTP Comparison'],
  description: "Compare the RTP of up to four slots side by side: house edge, cost of the same session, lower published RTP versions and each slot's rank in our database.",
  path: '/tools/rtp-comparison',
});

/** Worked example: fixed RTP levels and session lengths at €1 a spin, costs computed with the calculator formula. */
const EXAMPLE_RTPS = [94, 95.5, 96, 96.5, 97];
const EXAMPLE_SPINS = [100, 500, 1000];
const eur = (x: number) => `€${x % 1 ? x.toFixed(2) : x.toLocaleString('en-US')}`;
const pct = (x: number) => `${Number.isInteger(x) ? x : x.toFixed(2).replace(/0$/, '')}%`;

export default function RtpComparisonPage() {
  const base = rtpSlots();
  const percentile = rtpPercentileFn(base);
  const slots: CmpSlot[] = base.map((s) => ({ n: s.name, p: getProvider(s.provider)?.name ?? s.provider, ps: s.provider, u: slotUrl(s), rtp: s.rtp!, v: s.rtpVariants ?? [], pc: percentile(s.rtp!) }));
  const means = providerRtpMeans(base);
  const providers: Record<string, CmpProvider> = Object.fromEntries(means.map((p) => [p.slug, { name: p.name, n: p.n, mean: p.mean }]));
  const pairs: [string, string][] = getComparisons().map((c) => [c.a.slug, c.b.slug]);
  const dist = rtpDistribution(base);
  const withVersions = base.filter((s) => s.rtpVariants?.length).length;
  const total = dist.total.toLocaleString('en-US');

  const faq = [
    { q: 'How does the slot RTP comparison work?', a: `The slot RTP comparison takes the default RTP each provider publishes for a game, turns it into a house edge (100% minus RTP) and multiplies that house edge by your total stake (bet × spins). The result is the expected cost of the same session on each slot: at 96% RTP, 500 spins at €1 cost €20 on average. All figures are long-run averages, not predictions for one session.` },
    { q: 'Why does the slot RTP comparison list more than one RTP for some slots?', a: `Some providers, Hacksaw Gaming and Pragmatic Play among them, publish several RTP versions of the same game and each casino chooses which one to run. ${withVersions} of the ${total} slots in the comparison tool have lower published versions, and the table prices every version for the same session so the extra cost of a lower version is visible.` },
    { q: 'What does "higher than N% of the slots we list" mean in the RTP comparison?', a: `The rank in the slot RTP comparison measures a slot's default RTP against every slot in our database with a provider-published RTP (${total} slots, median ${dist.median.toFixed(2)}%). "Higher than 80%" means four in five listed slots have a lower default RTP. It says nothing about the RTP version a particular casino runs.` },
    { q: 'Does a higher RTP mean I will win more in one session?', a: 'No. A higher RTP lowers the expected cost of a slot over the long run, but one session of a few hundred spins is dominated by volatility: whether the bonus lands and how much it pays matters far more than a few tenths of a percent of RTP. Compare RTP to choose the cheaper game over time, and volatility to choose how a session will feel.' },
  ];

  return (
    <>
      <Breadcrumbs items={[{ name: 'Tools', path: '/tools' }, { name: 'Slot RTP comparison', path: '/tools/rtp-comparison' }]} />
      <h1>Slot RTP comparison</h1>
      <section className="prose">
        <p>
          Pick two to four slots and see their published <Link href="/guides/rtp-explained">RTP</Link> side by side: the house edge, what the same
          session costs on each game, every lower RTP version the provider offers casinos, and where each slot ranks among the {total} slots we
          list with an official RTP. For one slot at a time, use the <Link href="/tools/slot-cost-calculator">slot cost calculator</Link>; for the
          whole catalogue, the <Link href="/slot-database">slot RTP database</Link>.
        </p>
      </section>
      <RtpComparison slots={slots} providers={providers} pairs={pairs} total={dist.total} />
      <section className="prose">
        <h2>Worked example: what RTP costs at €1 a spin</h2>
        <p>Expected cost = bet × spins × (100% − RTP). The table applies that formula to common RTP levels; the numbers are long-run averages.</p>
        <table>
          <caption className="sr-only">Expected cost of 100, 500 and 1,000 spins at €1 by RTP</caption>
          <thead><tr><th scope="col">RTP</th><th scope="col">House edge</th>{EXAMPLE_SPINS.map((n) => <th key={n} scope="col">{n.toLocaleString('en-US')} spins</th>)}</tr></thead>
          <tbody>
            {EXAMPLE_RTPS.map((r) => (
              <tr key={r}><th scope="row">{pct(r)}</th><td>{pct(100 - r)}</td>{EXAMPLE_SPINS.map((n) => <td key={n}>{eur(expectedCost(n, r))}</td>)}</tr>
            ))}
          </tbody>
        </table>
        <ul>
          {EXAMPLE_RTPS.map((r) => (
            <li key={r}>At {pct(r)} RTP the house edge is {pct(100 - r)}, so {EXAMPLE_SPINS[0]} spins at €1 cost {eur(expectedCost(EXAMPLE_SPINS[0], r))} on average, {EXAMPLE_SPINS[1]} spins cost {eur(expectedCost(EXAMPLE_SPINS[1], r))} and {EXAMPLE_SPINS[2].toLocaleString('en-US')} spins cost {eur(expectedCost(EXAMPLE_SPINS[2], r))}.</li>
          ))}
        </ul>
        <p>Between 94% and 97% RTP the cost of the same 1,000 spins halves, which is why the RTP version a casino runs matters more than most players expect. Casinos can run lower RTP versions, so check the in-game info screen.</p>
      </section>
      <section className="prose">
        <h2>Where slot RTPs cluster</h2>
        <p>
          Across the {total} slots with a provider-published RTP in our database, the median default RTP is {dist.median.toFixed(2)}%. The rank shown in the
          comparison table comes from this distribution.
        </p>
        <table>
          <caption className="sr-only">Distribution of default RTP across the slots we list</caption>
          <thead><tr><th scope="col">Default RTP</th><th scope="col">Slots</th><th scope="col">Share</th></tr></thead>
          <tbody>{dist.buckets.map((b) => <tr key={b.label}><th scope="row">{b.label}</th><td>{b.n.toLocaleString('en-US')}</td><td>{b.share}%</td></tr>)}</tbody>
        </table>
        <p>
          The provider mean in the table is the average default RTP of that studio&apos;s slots on this site ({means.slice(0, 3).map((p) => `${p.name} ${p.mean.toFixed(2)}% across ${p.n} slots`).join(', ')}).
          Our <Link href="/guides/average-slot-rtp-by-provider">average RTP by provider</Link> analysis explains what those averages do and do not tell you.
        </p>
      </section>
      <section className="prose">
        <h2>How to read the comparison</h2>
        <ul>
          <li><strong>Default RTP</strong> is the highest version the provider publishes. Casinos may run a lower one; the game looks identical in every version.</li>
          <li><strong>House edge</strong> is 100% minus RTP: the share of all stakes the game keeps over the long run.</li>
          <li><strong>Expected cost</strong> is the house edge applied to your total stake. It is an average over millions of spins, not a forecast for your session.</li>
          <li><strong>Lower published versions</strong> show the same session priced at each RTP the provider lists. Our <Link href="/guides/how-to-check-slot-rtp">guide to checking a slot&apos;s RTP</Link> shows where to find the version you are playing.</li>
        </ul>
        <p className="notice small">Slots are games of chance. No comparison or strategy changes a slot&apos;s RTP or the odds of a win. 18+ – <Link href="/responsible-gambling">play responsibly</Link>.</p>
      </section>
      <FAQ items={faq} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Slot RTP comparison', url: abs('/tools/rtp-comparison'), applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' } }} />
    </>
  );
}
