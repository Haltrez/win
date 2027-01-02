import Link from 'next/link';
import { FEATURES, RG, SITE } from '@/lib/config';
import { getCasinos, getProviders, getSlotsByProvider } from '@/lib/data';
import { getCategory } from '@/lib/categories';

export function Footer() {
  const providers = getProviders().map((p) => ({ p, n: getSlotsByProvider(p.slug).length })).sort((a, b) => b.n - a.n).slice(0, 6).map((x) => x.p);
  const cats = ['best-slots', 'new-slots', 'high-rtp-slots', 'highest-max-win-slots', 'low-volatility-slots', 'megaways-slots', 'bonus-buy-slots'].map(getCategory).filter(Boolean) as NonNullable<ReturnType<typeof getCategory>>[];
  return (
    <footer className="site-footer">
      <div className="container">
        <section className="rg-banner" aria-labelledby="rg-h">
          <h2 id="rg-h"><span className="badge-18">{RG.minAge}+</span> Play responsibly</h2>
          <p>
            Gambling should be entertainment, not a way to make money. Only gamble with money you can afford to lose, set deposit
            and time limits, and take breaks. If gambling stops being fun, use self-exclusion and talk to a support service.
          </p>
          <ul className="rg-links">
            {RG.resources.map((r) => (
              <li key={r.url}><a href={r.url} target="_blank" rel="noopener">{r.name}</a></li>
            ))}
          </ul>
        </section>
        <div className="footer-cols">
          <div>
            <p className="footer-h">Providers</p>
            <ul>{providers.map((p) => <li key={p.slug}><Link prefetch={false} href={`/providers/${p.slug}`}>{p.name} slots</Link></li>)}</ul>
          </div>
          <div>
            <p className="footer-h">Best slots</p>
            <ul>{cats.map((c) => <li key={c.slug}><Link prefetch={false} href={`/best/${c.slug}`}>{c.slug === 'best-slots' ? 'Top-rated slots' : c.title.replace(/^Best /, '').replace(/\s+\d{4}$/, '')}</Link></li>)}</ul>
          </div>
          <div>
            <p className="footer-h">Guides</p>
            <ul>
              <li><Link prefetch={false} href="/biggest-slot-wins">Biggest slot wins ever</Link></li>
              <li><Link prefetch={false} href="/slot-database">Slot RTP database</Link></li>
              <li><Link prefetch={false} href="/new">New this week</Link></li>
              <li><Link prefetch={false} href="/widgets">Free slot widget</Link></li>
              <li><Link prefetch={false} href="/tools/slot-finder">Slot finder</Link></li>
              <li><Link prefetch={false} href="/tools/slot-cost-calculator">Slot cost calculator</Link></li>
              <li><Link prefetch={false} href="/tools/rtp-comparison">Slot RTP comparison</Link></li>
              <li><Link prefetch={false} href="/tools/volatility-explorer">Slot volatility explorer</Link></li>
              <li><Link prefetch={false} href="/guides/rtp-explained">RTP explained</Link></li>
              <li><Link prefetch={false} href="/glossary">Slot glossary</Link></li>
              <li><Link prefetch={false} href="/guides/slot-volatility-explained">Volatility guide</Link></li>
              <li><Link prefetch={false} href="/guides/how-max-win-works">How max win works</Link></li>
              <li><Link prefetch={false} href="/guides/bankroll-management-for-slots">Bankroll management</Link></li>
              <li><Link prefetch={false} href="/compare">Slot comparisons</Link></li>
            </ul>
          </div>
          <div>
            <p className="footer-h">{SITE.name}</p>
            <ul>
              <li><Link prefetch={false} href="/about">About us</Link></li>
              <li><Link prefetch={false} href="/how-we-review">How we review</Link></li>
              {FEATURES.realMoney ? <li><Link prefetch={false} href="/affiliate-disclosure">Affiliate disclosure</Link></li> : null}
              <li><Link prefetch={false} href="/responsible-gambling">Responsible gambling</Link></li>
              <li><Link prefetch={false} href="/privacy">Privacy &amp; cookies</Link></li>
              <li><Link prefetch={false} href="/terms">Terms</Link></li>
              <li><Link prefetch={false} href="/contact">Contact</Link></li>
              <li><Link prefetch={false} href="/advertise">Advertise</Link></li>
              <li><a href={`mailto:${SITE.contacts.partners}`}>{SITE.contacts.partners}</a></li>
            </ul>
          </div>
        </div>
        {FEATURES.realMoney ? (
          <p className="legal partners-line">
            Casino partners: {getCasinos().map((c) => c.name).join(' · ')}. <Link prefetch={false} href="/affiliate-disclosure">Affiliate disclosure</Link>
          </p>
        ) : null}
        <p className="legal" data-nosnippet="">
          {SITE.name} is an independent information site. We do not operate gambling services and you cannot gamble for real money on this
          site. Demos use play money only.{FEATURES.realMoney ? ' Some links are affiliate links: we may earn a commission if you sign up with a casino, at no extra cost to you – this never affects our review scores. Casino availability and bonuses depend on your country; check each casino\'s terms. Real-money play involves risk: you can lose your stake.' : ''} Online gambling is restricted or illegal in some jurisdictions; check
          your local laws. You must be {RG.minAge}+ (or the legal age in your country, if higher) to gamble.
        </p>
        <p className="legal">© {SITE.year} {SITE.name}. Game names and trademarks belong to their respective owners.</p>
      </div>
    </footer>
  );
}
