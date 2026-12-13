import Link from 'next/link';
import { SITE } from '@/lib/config';
import { getProvider, getSlotsForCasino } from '@/lib/data';
import { SlotRail } from './SlotCard';
import { fmtDate } from '@/lib/format';
import { abs } from '@/lib/seo';
import { webPage } from '@/lib/schema';
import type { Casino } from '@/lib/types';
import { Breadcrumbs } from './Breadcrumbs';
import { CasinoModule } from './CasinoModule';
import { FAQ } from './FAQ';
import { JsonLd } from './JsonLd';

const names = new Intl.DisplayNames(['en'], { type: 'region' });
const country = (code: string) => { try { return names.of(code) ?? code; } catch { return code; } };

/** Plain-English availability from the geos list (never a promise – the card decides per visitor). */
export function availability(c: Casino): { kind: 'most' | 'only'; list: string[] } {
  const plain = c.geos.filter((g) => !g.startsWith('!') && !g.startsWith('@') && g !== '*' && !g.includes('-'));
  const excluded = c.geos.filter((g) => g.startsWith('!') && !g.includes('-')).map((g) => g.slice(1));
  if (c.geos.includes('*')) return { kind: 'most', list: excluded.slice(0, 12).map(country) };
  return { kind: 'only', list: plain.map(country) };
}

export const casinoTitle = (c: Casino) => {
  const o = c.offer?.default ?? { title: c.bonus.default };
  return [`${c.name} Bonus & Review ${SITE.year}: ${o.title}`, `${c.name} Bonus & Review ${SITE.year}`, `${c.name} Review`];
};
export const casinoDescription = (c: Casino) => {
  const o = c.offer?.default ?? { title: c.bonus.default };
  const bits = [`${c.name} bonus: ${o.title}${o.sub ? `, ${o.sub.replace(/\.$/, '')}` : ''}`];
  if (c.trust?.wagering) bits.push(`wagering ${c.trust.wagering}`);
  if (c.trust?.payout) bits.push(c.trust.payout.toLowerCase());
  if (c.promoCode) bits.push(`promo code ${c.promoCode}`);
  const tail = '. What we checked and how to claim it. 18+.';
  let body = bits.join(', ');
  if (body.length + tail.length > 158) body = body.slice(0, 158 - tail.length).replace(/[,\s]+\S*$/, '');
  return body + tail;
};

export function CasinoReviewPage({ c }: { c: Casino }) {
  const o = c.offer?.default ?? { title: c.bonus.default };
  const t = c.trust;
  const avail = availability(c);
  const studios = c.providers.map(getProvider).filter(Boolean).slice(0, 12);
  const slots = getSlotsForCasino(c.providers, 8);
  const year = new Date().getFullYear();
  const faq = [
    { q: `What is the ${c.name} welcome offer?`, a: `${o.title}${o.sub ? ` – ${o.sub}` : ''}.${t?.wagering ? ` Wagering: ${t.wagering}.` : ''}${c.promoCode ? ` Enter the promo code ${c.promoCode} when you register.` : ' No promo code is needed; the offer is applied through our link.'} ${c.terms}` },
    { q: `Is ${c.name} licensed?`, a: t?.regulator ? `${c.name} lists a ${t.regulator} licence${c.licenses?.[0] ? ` (${c.licenses[0]})` : ''}. We checked this on the operator's site${t.checked ? ` on ${fmtDate(t.checked)}` : ''}; licences can change, so check the footer of the casino before you deposit.` : `${c.name} states its licence in the footer of its site. We don't list regulators we couldn't confirm, so check there before you deposit.` },
    ...(t?.kyc ? [{ q: `Does ${c.name} ask for ID verification?`, a: `${t.kyc}, according to ${c.name}'s terms. Having a photo ID and a proof of address ready avoids a delay on the first payout.` }] : []),
    { q: `How fast are ${c.name} withdrawals?`, a: t?.payout ? `${t.payout}, according to the operator's own published terms and our check. Your first withdrawal can take longer if identity verification is requested.` : `${c.name} publishes its withdrawal times in its banking section; we only quote figures we could confirm.` },
    { q: `Which countries does ${c.name} accept?`, a: avail.kind === 'most' ? `Most countries. Not accepted: ${avail.list.join(', ')}${c.geos.filter((g) => g.startsWith('!')).length > 12 ? ' and others' : ''}. The card above shows whether it accepts players where you are.` : `Only players from ${avail.list.join(', ')}. The card above shows whether that includes you.` },
    ...(slots.length ? [{ q: `Which slots can I play at ${c.name}?`, a: `${c.name} carries games from ${studios.map((p) => p!.name).join(', ')}, including ${slots.slice(0, 4).map((s) => s.name).join(', ')}. Every one of them has a free official demo on Scatter Drop, so you can try the game here before playing it at ${c.name}.` }] : []),
    { q: `Can I try the slots first?`, a: `Yes. Every slot on Scatter Drop has a free official demo. Play a game here first, then use the ${c.name} link if you want to play it for real.` },
  ];
  return (
    <>
      <Breadcrumbs items={[{ name: 'Casinos', path: '/casinos' }, { name: c.name, path: `/casinos/${c.slug}` }]} />
      <h1>{c.name} bonus and review {year}</h1>
      <p className="lede">{o.title}{o.sub ? ` – ${o.sub.replace(/\.$/, '')}` : ''}. {c.facts?.length ? c.facts.join(' · ') + '.' : ''}</p>
      <CasinoModule casinos={[c]} title={`${c.name} offer`} context={`casino:${c.slug}`} all />
      <section className="prose">
        <h2>The offer at a glance</h2>
        <dl className="feature-list">
          <div><dt>Welcome offer</dt><dd>{o.title}{o.sub ? ` – ${o.sub}` : ''}</dd></div>
          {c.promoCode ? <div><dt>Promo code</dt><dd><code>{c.promoCode}</code></dd></div> : null}
          {t?.wagering ? <div><dt>Wagering</dt><dd>{t.wagering}</dd></div> : null}
          {t?.minDeposit ? <div><dt>Min deposit</dt><dd>{t.minDeposit}</dd></div> : null}
          {t?.maxCashout ? <div><dt>Max bonus cashout</dt><dd>{t.maxCashout}</dd></div> : null}
        </dl>
        <p className="muted small">Terms: {c.terms}</p>

        <h2>Trust checklist</h2>
        <p>The things players say they check before they deposit: who regulates the casino, how fast it pays, what it asks for before paying out, and how you reach a human. Everything below comes from {c.name}&apos;s own site, not from us.</p>
        <dl className="feature-list trust-list">
          <div><dt>Licence</dt><dd>{t?.regulator ? t.regulator : 'Stated in the casino footer; we could not confirm it, so check before you deposit'}</dd></div>
          {t?.since ? <div><dt>Running since</dt><dd>{t.since} ({year - t.since} {year - t.since === 1 ? 'year' : 'years'})</dd></div> : null}
          <div><dt>Withdrawals</dt><dd>{t?.payout ?? 'See the casino\'s banking page'}</dd></div>
          <div><dt>ID verification</dt><dd>{t?.kyc ?? 'Not stated up front; expect a request before a larger withdrawal'}</dd></div>
          {t?.payments?.length ? <div><dt>Payments</dt><dd>{t.payments.join(', ')}</dd></div> : null}
          <div><dt>Support</dt><dd>{t?.support ?? 'See the casino\'s help page'}</dd></div>
          <div><dt>Last checked</dt><dd>{t?.checked ? fmtDate(t.checked) : 'Not yet'}</dd></div>
        </dl>
        <p className="muted small">{t?.checked ? `Facts checked ${fmtDate(t.checked)} on the operator's site. ` : ''}<Link href="/how-we-review">How we rate casinos</Link>.</p>

        <h2>How to claim the {c.name} bonus</h2>
        <ol>
          <li>Press the green button above. It opens {c.name}&apos;s registration page.</li>
          <li>Create an account{c.promoCode ? <> and enter the promo code <strong>{c.promoCode}</strong> where it asks for one</> : null}.</li>
          {/no deposit/i.test(o.title + ' ' + (o.sub ?? '')) ? (
            <li>No deposit is needed: the bonus is credited to the new account according to {c.name}&apos;s terms.</li>
          ) : (
            <li>Make your first deposit{t?.minDeposit ? ` (minimum ${t.minDeposit})` : ''}. The offer is applied to that deposit{c.sweeps ? ' or first purchase' : ''}.</li>
          )}
          <li>Read the bonus terms before you play{t?.wagering ? `: ${t.wagering}` : ''}. Check which games count and the maximum bet while a bonus is active.</li>
        </ol>

        {(c.pros?.length || c.cons?.length) ? (
          <div className="proscons">
            {c.pros?.length ? <div className="pros"><h3>Good</h3><ul>{c.pros.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
            {c.cons?.length ? <div className="cons"><h3>Watch out for</h3><ul>{c.cons.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
          </div>
        ) : null}

        <h2>Where {c.name} is available</h2>
        <p>{avail.kind === 'most' ? <>Most countries. Not accepted: {avail.list.join(', ')}{c.geos.filter((g) => g.startsWith('!')).length > 12 ? ' and others' : ''}.</> : <>Players from {avail.list.join(', ')}.</>} The card at the top of this page shows whether {c.name} accepts players where you are.</p>

        {studios.length ? (
          <>
            <h2>{c.name} slots</h2>
            <p>{c.name} carries slots from {studios.map((p) => p!.name).join(', ')}. The games below are popular picks from those studios, each with a free official demo on Scatter Drop: try one here first, then play the same game at {c.name}.</p>
            <ul className="inline-links">{studios.map((p) => <li key={p!.slug}><Link href={`/providers/${p!.slug}`}>All {p!.name} slots</Link></li>)}</ul>
          </>
        ) : null}
      </section>
      {slots.length ? <SlotRail slots={slots} label={`Popular slots at ${c.name}`} /> : null}
      <FAQ items={faq} title={`${c.name} FAQ`} />
      <p className="notice small">18+. Real-money play involves risk – you can lose your stake. Set deposit limits before you play and <Link href="/responsible-gambling">play responsibly</Link>. We may earn a commission if you sign up through our link; this never affects what we write.</p>
      <JsonLd data={webPage(`/casinos/${c.slug}`, `${c.name} bonus and review`, abs('/opengraph-image'))} />
    </>
  );
}
