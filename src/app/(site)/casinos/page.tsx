import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/config';
import { getCasinos } from '@/lib/data';
import { buildMetadata } from '@/lib/seo';
import { SITE } from '@/lib/config';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { CasinoModule } from '@/components/CasinoModule';

export const metadata = buildMetadata({ title: `Licensed Slot Casinos (${SITE.year}) – Bonuses Compared`, description: 'Compare licensed online casinos for slots: bonuses with full terms, wagering, payout speed and licences. Filtered to casinos that accept players in your country. 18+.', path: '/casinos' });

const GAME_LINKS = [
  { href: '/casinos/blackjack', name: 'Best blackjack casinos', sub: '3:2 tables, S17, live dealers', icon: <svg width="34" height="34" viewBox="0 0 48 48" aria-hidden><rect x="9" y="8" width="22" height="32" rx="2" fill="#fff" transform="rotate(-10 20 24)" /><rect x="19" y="8" width="22" height="32" rx="2" fill="#4BB543" transform="rotate(8 30 24)" /><text x="25" y="30" fontSize="14" fontWeight="800" fill="#03140a" textAnchor="middle">A</text></svg> },
  { href: '/casinos/roulette', name: 'Best roulette casinos', sub: 'Single zero, La Partage', icon: <svg width="34" height="34" viewBox="0 0 48 48" aria-hidden><circle cx="24" cy="24" r="21" fill="#1a1f2b" stroke="#4BB543" strokeWidth="3" /><circle cx="24" cy="24" r="9" fill="#4BB543" /><circle cx="24" cy="7" r="3" fill="#fff" /></svg> },
  { href: '/casinos/baccarat', name: 'Best baccarat casinos', sub: 'Banker 0.95:1, Tie 9:1', icon: <svg width="34" height="34" viewBox="0 0 48 48" aria-hidden><rect x="6" y="10" width="17" height="26" rx="2" fill="#fff" /><rect x="25" y="10" width="17" height="26" rx="2" fill="#4BB543" /><text x="14" y="28" fontSize="12" fontWeight="800" fill="#03140a" textAnchor="middle">9</text><text x="33" y="28" fontSize="12" fontWeight="800" fill="#03140a" textAnchor="middle">8</text></svg> },
];

export default function Casinos() {
  if (!FEATURES.realMoney) notFound();
  return (
    <>
      <Breadcrumbs items={[{ name: 'Casinos', path: '/casinos' }]} />
      <h1>Licensed casinos for slots</h1>
      <section className="prose">
        <p>We only list operators that hold a licence for your region and that we have an agreement with. Every casino listed has passed our checks on licensing, bonus fairness (wagering and caps), game selection, payment speed and responsible gambling tools, and the order can reflect our commercial partnerships – <Link href="/how-we-review">see our methodology</Link> and <Link href="/affiliate-disclosure">affiliate disclosure</Link>. Bonuses always come with terms: read them before you deposit.</p>
      </section>
      <CasinoModule casinos={getCasinos()} title="Casinos available to you" context="casinos" all />
      <section>
        <h2>Casinos by game</h2>
        <div className="cards-3 casino-game-cards">
          {GAME_LINKS.map((g) => (
            <Link key={g.href} href={g.href} className="info-card">
              {g.icon}
              <span><h3>{g.name}</h3><span className="muted small">{g.sub}</span></span>
            </Link>
          ))}
        </div>
      </section>
      <p className="muted small">Looking for the offers only? See <Link href="/bonuses">all casino bonuses and promo codes</Link>.</p>
    </>
  );
}
