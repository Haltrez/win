import Image from 'next/image';
import Link from 'next/link';
import spotlight from '../../content/spotlight.json';
import { getCasinos, getProvider, getSlot, slotUrl } from '@/lib/data';
import { FEATURES } from '@/lib/config';
import { fmtRtp, fmtX, volLabel } from '@/lib/format';
import { PlayForRealLogos } from '@/components/PlayForRealLogos';

/** A paid spot. `from` and `until` are inclusive dates (YYYY-MM-DD), checked when the site is built. */
type Paid = { name: string; studio: string; line: string; image: string; url: string; from: string; until: string };

/**
 * Big game banner at the top of the homepage. Shows our own pick (content/spotlight.json `slot`),
 * unless a paid spot is running: that one is always labelled "Sponsored" and its link is rel="sponsored".
 */
export function Spotlight() {
  const today = new Date().toISOString().slice(0, 10);
  const paid = (spotlight.sponsored as Paid[]).find((x) => x.from <= today && today <= x.until);
  if (paid) {
    return (
      <section className="spot" aria-label={`Sponsored: ${paid.name}`}>
        <Image src={paid.image} alt="" fill sizes="(max-width: 700px) 50vw, 400px" className="spot-bg" aria-hidden />
        <Image src={paid.image} alt={`${paid.name} by ${paid.studio}`} width={480} height={360} priority sizes="(max-width: 700px) 92vw, 400px" className="spot-art" />
        <div className="spot-body">
          <p className="spot-k">Sponsored</p>
          <h2>{paid.name}</h2>
          <p className="spot-by">{paid.studio}</p>
          <p className="spot-line">{paid.line}</p>
          <div className="spot-cta"><a className="btn btn-primary btn-lg" href={paid.url} target="_blank" rel="sponsored nofollow noopener" data-event="spotlight_click">See the game</a></div>
        </div>
      </section>
    );
  }
  const [provider, slug] = spotlight.slot.split('/');
  const s = getSlot(provider, slug);
  if (!s?.image) return null;
  const facts = [
    s.maxWin ? ['Max win', fmtX(s.maxWin)] : null,
    s.rtp != null ? ['RTP', fmtRtp(s.rtp)] : null,
    s.volatility ? ['Volatility', volLabel(s.volatility)] : null,
  ].filter(Boolean) as [string, string][];
  const casinos = getCasinos().filter((c) => c.logo);
  return (
    <section className="spot" aria-label={`Game in the spotlight: ${s.name}`}>
      <Image src={s.image} alt="" fill sizes="(max-width: 700px) 50vw, 400px" className="spot-bg" aria-hidden />
      <Link prefetch={false} href={slotUrl(s)} className="spot-art-link" tabIndex={-1} aria-hidden>
        <Image src={s.image} alt="" width={480} height={360} priority sizes="(max-width: 700px) 92vw, 400px" className="spot-art" />
      </Link>
      <div className="spot-body">
        <p className="spot-k">In the spotlight</p>
        <h2><Link prefetch={false} href={slotUrl(s)}>{s.name}</Link></h2>
        <p className="spot-by">{getProvider(s.provider)?.name}</p>
        <dl className="spot-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div className="spot-cta"><Link prefetch={false} className="btn btn-primary btn-lg" href={slotUrl(s)}><span className="demo-play" aria-hidden /> Play free demo</Link></div>
      </div>
      {FEATURES.realMoney && casinos.length > 1 ? (
        <div className="spot-real"><PlayForRealLogos src="home-spotlight" casinos={casinos.map((c) => ({ slug: c.slug, name: c.name, logo: c.logo!, logoLight: c.logoLight, geos: c.geos, rank: c.rank }))} slot={`${s.provider}/${s.slug}`} /></div>
      ) : null}
    </section>
  );
}
