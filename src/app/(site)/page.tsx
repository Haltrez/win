import Link from 'next/link';
import { RecentSlots } from '@/components/RecentSlots';
import { getGuides, getProviders, getSlots, getSlotsByProvider, getCasinos } from '@/lib/data';
import { getCategories, getCategorySlots } from '@/lib/categories';
import { abs, buildMetadata } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';
import { webPage } from '@/lib/schema';
import { FEATURES, SITE, guideArt } from '@/lib/config';
import { SlotThumb } from '@/components/SlotThumb';
import { Subscribe } from '@/components/Subscribe';
import { TableArt } from '@/components/TableArt';
import { SlotRail } from '@/components/SlotCard';
import { CasinoModule } from '@/components/CasinoModule';
import { Spotlight } from '@/components/Spotlight';
import { ProviderLogo } from '@/components/ProviderLogo';

export const metadata = buildMetadata({
  title: `Free Slots, Blackjack & Roulette: ${Math.floor(getSlots().length / 10) * 10}+ Demos (${SITE.year}) | ${SITE.name}`,
  absoluteTitle: true,
  description: `Play ${getSlots().length} official slot demos plus free blackjack, roulette, baccarat and video poker, no sign-up. RTP, max win and basic strategy for every game. 18+.`,
  path: '/',
});

const QUICK: [string, string, string][] = [
  ['/best/best-slots', 'Top rated', '★'],
  ['/best/new-slots', 'New', '✦'],
  ['/best/high-rtp-slots', 'High RTP', '%'],
  ['/best/highest-max-win-slots', 'Max wins', '⚡'],
  ['/best/megaways-slots', 'Megaways', '▦'],
  ['/biggest-slot-wins', 'Big wins', '🏆'],
  ['/table-games/blackjack', 'Blackjack', '♠'],
  ['/table-games/roulette', 'Roulette', '◎'],
  ['/guides/crazy-time-explained', 'Live game shows', '▶'],
];

function Section({ title, href, linkText, children }: { title: string; href: string; linkText: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="section-head"><h2>{title}</h2><Link prefetch={false} href={href}>{linkText} →</Link></div>
      {children}
    </section>
  );
}

export default function Home() {
  const slots = getSlots();
  const newest = slots.slice(0, 10);
  const top = getCategorySlots(getCategories().find((c) => c.slug === 'best-slots')!).slice(0, 10);
  const maxWin = getCategorySlots(getCategories().find((c) => c.slug === 'highest-max-win-slots')!).slice(0, 10);
  const highRtp = getCategorySlots(getCategories().find((c) => c.slug === 'high-rtp-slots')!).slice(0, 10);
  const providers = getProviders().map((p) => ({ p, n: getSlotsByProvider(p.slug).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const guides = ['how-slots-work', 'rtp-explained', 'slot-volatility-explained'].map((g) => getGuides().find((x) => x.slug === g)).filter(Boolean);
  return (
    <>
      <JsonLd data={webPage('/', `${SITE.name}: free slot demos, blackjack and roulette`, abs('/opengraph-image'), 'Popular slot artwork with the Scatter Drop logo')} />
      <Spotlight />
      <section className="hero hero-split">
        <div className="hero-main">
        <h1>Play free: {slots.length.toLocaleString()} slot demos, blackjack, roulette and more</h1>
        <p>
          Official slot demos and our own free table games – no sign-up, no deposit – with the numbers that matter: RTP, volatility, max win,
          basic strategy and how every bonus actually works. Then, when you&apos;re ready, the casinos we trust for real play.
        </p>
        <div className="hero-cta">
          <Link prefetch={false} className="btn btn-primary btn-lg" href="/slots"><span className="demo-play" aria-hidden /> Play {slots.length.toLocaleString()} free demos</Link>
          <form action="/random" method="get" className="random-form"><button type="submit" className="btn btn-outline btn-lg">Random demo</button></form>
          <Link prefetch={false} className="btn btn-outline btn-lg" href="/tools/slot-finder">Find my slot</Link>
        </div>
        </div>
        <ul className="quick" aria-label="Popular lists">
          {QUICK.map(([href, label, icon]) => <li key={href}><Link prefetch={false} href={href}><span className="quick-ico" aria-hidden>{icon}</span>{label}</Link></li>)}
        </ul>
        <dl className="stat-strip">
          <div><dt>Games</dt><dd>{slots.length.toLocaleString()}</dd></div>
          <div><dt>Demos</dt><dd>{slots.filter((x) => x.demoUrl).length.toLocaleString()}</dd></div>
          <div><dt>Studios</dt><dd>{providers.length}</dd></div>
        </dl>
      </section>

      <RecentSlots />
      <section className="ways" aria-label="Three ways to play">
        <Link prefetch={false} href="/slots" className="way">
          <span className="way-art way-art-slots" aria-hidden>{top.slice(0, 3).map((x) => <SlotThumb key={x.slug} slot={x} />)}</span>
          <span className="way-body"><span className="way-k">Slot demos</span><strong>{slots.filter((x) => x.demoUrl || x.demoLink).length.toLocaleString()} official demos</strong><span className="muted small">Same maths as the real game, play money only.</span></span>
        </Link>
        <Link prefetch={false} href="/table-games" className="way">
          <span className="way-art way-art-tables" aria-hidden>{TableArt.blackjack}{TableArt.roulette}</span>
          <span className="way-body"><span className="way-k">Table games</span><strong>5 free tables with strategy hints</strong><span className="muted small">Blackjack, roulette, baccarat, video poker, hold&apos;em.</span></span>
        </Link>
        {FEATURES.realMoney ? (
          <Link prefetch={false} href="/casinos" className="way">
            <span className="way-art way-art-casinos" aria-hidden>{getCasinos().filter((c) => c.logo).slice(0, 4).map((c) => (
              // eslint-disable-next-line @next/next/no-img-element
              <span key={c.slug} className={c.logoLight ? 'light' : undefined}><img src={c.logo} alt="" loading="lazy" width={120} height={36} /></span>
            ))}</span>
            <span className="way-body"><span className="way-k">Play for real</span><strong>{getCasinos().length} casinos we work with</strong><span className="muted small">Bonuses and payout times checked, filtered to your country.</span></span>
          </Link>
        ) : null}
      </section>
      <Section title="Top-rated slots" href="/best/best-slots" linkText="See all"><SlotRail slots={top} ranked label="Top-rated slots" /></Section>
      <CasinoModule casinos={getCasinos()} title="Top casino bonuses" context="home" />
      <Subscribe source="home" />
      <Section title="New releases" href="/best/new-slots" linkText="All new slots"><SlotRail slots={newest} label="New releases" /></Section>
      <Section title="Biggest max wins" href="/best/highest-max-win-slots" linkText="Highest max wins"><SlotRail slots={maxWin} label="Biggest max wins" /></Section>
      <Section title="Highest RTP" href="/best/high-rtp-slots" linkText="All high RTP slots"><SlotRail slots={highRtp} label="Highest RTP slots" /></Section>

      <Section title="Providers" href="/providers" linkText="All providers">
        <ul className="logo-tiles">
          {providers.map(({ p, n }) => (
            <li key={p.slug}>
              <Link prefetch={false} href={`/providers/${p.slug}`} aria-label={`${p.name} – ${n} ${n === 1 ? 'slot' : 'slots'}`}>
                <ProviderLogo p={p} size="md" />
                <span className="logo-tile-meta"><span className="name">{p.name}</span> <span className="count">{n} {n === 1 ? 'slot' : 'slots'}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>


      <Section title="Learn how slots work" href="/guides" linkText="All guides">
        <div className="cards-3">
          {guides.map((g) => (
            <article key={g!.slug} className="info-card guide-card">
              <Link prefetch={false} href={`/guides/${g!.slug}`} className="guide-thumb" aria-hidden tabIndex={-1}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={guideArt(g!.slug)} alt="" width={760} height={399} loading="lazy" />
              </Link>
              <h3><Link prefetch={false} href={`/guides/${g!.slug}`}>{g!.title}</Link></h3>
              <p className="muted small">{g!.description}</p>
            </article>
          ))}
        </div>
      </Section>

    </>
  );
}
