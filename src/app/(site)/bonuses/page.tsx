import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FEATURES, SITE } from '@/lib/config';
import { getCasinos } from '@/lib/data';
import { buildMetadata } from '@/lib/seo';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { CasinoModule } from '@/components/CasinoModule';
import { FAQ } from '@/components/FAQ';
import { Subscribe } from '@/components/Subscribe';
import { JsonLd } from '@/components/JsonLd';
import { webPage } from '@/lib/schema';
import { abs } from '@/lib/seo';

export const metadata = buildMetadata({
  title: [`Casino Bonuses & Promo Codes ${SITE.year}: Every Offer We List`, `Casino Bonuses & Promo Codes ${SITE.year}`, 'Casino Bonuses & Promo Codes'],
  description: 'Every welcome bonus, rakeback deal and promo code from the casinos we work with, in one list: wagering, payout speed and the code to enter at sign-up. Updated weekly. 18+.',
  path: '/bonuses',
});

const FAQS = [
  { q: 'Which bonus is actually the best?', a: 'The one with the lowest wagering requirement for the amount you plan to deposit. A 100% match with no wagering beats a 500% match with 40x wagering for almost every player. Rakeback deals pay a share of every bet back with no wagering at all.' },
  { q: 'How do I use a promo code?', a: 'Enter it in the "promo code" or "bonus code" field during registration, before your first deposit. Codes shown here are tied to the offer on the card; if a field is missing, the bonus is applied automatically through our link.' },
  { q: 'Why can\'t I see some casinos?', a: 'Each casino only accepts players from certain countries. The cards at the top are the ones available where you are; the full list below shows every partner for information.' },
  { q: 'What is wagering?', a: 'How many times you must bet the bonus (or bonus plus deposit) before you can withdraw winnings from it. 35x on a $100 bonus means $3,500 in bets. Always check which games count and the maximum bet while wagering.' },
];

export default function Bonuses() {
  if (!FEATURES.realMoney) notFound();
  const all = getCasinos();
  return (
    <>
      <Breadcrumbs items={[{ name: 'Bonuses', path: '/bonuses' }]} />
      <h1>Casino bonuses and promo codes</h1>
      <section className="prose">
        <p>Every offer from the casinos we work with, in one place. The cards at the top are the casinos that accept players in your country; the full list underneath shows every partner. For how to read bonus terms, see <Link href="/guides">our guides</Link>, and check each casino&apos;s own terms before you deposit.</p>
      </section>
      <CasinoModule casinos={all} title="Bonuses available to you" context="bonuses" all />
      <Subscribe source="bonuses" />
      <section>
        <h2>All offers at a glance</h2>
        <div className="table-wrap">
          <table className="stats bonus-table">
            <thead><tr><th>Casino</th><th>Offer</th><th>Promo code</th><th>Wagering</th><th>Payouts</th><th>ID check</th></tr></thead>
            <tbody>
              {all.map((c) => {
                const o = c.offer?.default ?? { title: c.bonus.default };
                return (
                  <tr key={c.slug}>
                    <td><Link href={`/casinos#${c.slug}`}>{c.name}</Link></td>
                    <td>{o.title}{o.sub ? <span className="muted small"> – {o.sub}</span> : null}</td>
                    <td>{c.promoCode ? <code>{c.promoCode}</code> : <span className="muted">Not needed</span>}</td>
                    <td>{c.trust?.wagering ?? <span className="muted">See casino</span>}</td>
                    <td>{c.trust?.payout ?? <span className="muted">See casino</span>}</td>
                    <td>{c.trust?.kyc ?? <span className="muted">Not stated</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small">Checked against each casino&apos;s site. Offers change; the casino&apos;s own terms apply. 18+ – <Link href="/responsible-gambling">play responsibly</Link>.</p>
      </section>
      <FAQ items={FAQS} title="Bonus FAQ" />
      <JsonLd data={webPage('/bonuses', 'Casino bonuses and promo codes', abs('/opengraph-image'))} />
    </>
  );
}
