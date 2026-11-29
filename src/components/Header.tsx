import Link from 'next/link';
import { FEATURES, NAV, NAV_CTA, SITE } from '@/lib/config';
import { MobileNav } from './MobileNav';
import { HeaderSearch } from './HeaderSearch';

const Heart = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="currentColor"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.3 3.2 5 6.6 5c1.9 0 3.4 1 4.4 2.4C12 6 13.5 5 15.4 5 18.8 5 21 8.3 20.5 11.8 19.5 16.4 12 21 12 21z"/></svg>;

export function Header() {
  const mobile: { href: string; label: string }[] = [
    ...NAV.flatMap((n): { href: string; label: string }[] => ('menu' in n ? [{ href: n.href, label: n.label }, ...n.menu.filter((m) => m.href !== n.href).map((m) => ({ href: m.href, label: `· ${m.label}` }))] : [{ href: n.href, label: n.label }])),
    ...(FEATURES.realMoney ? [{ href: NAV_CTA.href, label: NAV_CTA.label }] : []),
    { href: '/favorites', label: 'Favourites' },
  ];
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link prefetch={false} href="/" className="logo" aria-label={`${SITE.name} home`}>
          <svg className="logo-mark" width="26" height="26" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 9C32 9 15 29 15 40a17 17 0 0 0 34 0C49 29 32 9 32 9Z" fill="currentColor"/><circle cx="50" cy="15" r="3" fill="currentColor"/><circle cx="14" cy="18" r="2.2" fill="currentColor"/></svg>
          <span>Scatter <span className="logo-accent">Drop</span></span>
        </Link>
        <nav aria-label="Main" className="main-nav">
          <ul className="nav-desktop">
            {NAV.map((n) => 'menu' in n ? (
              <li key={n.href} className="has-menu">
                <Link prefetch={false} href={n.href} aria-haspopup="true">{n.label} <span className="caret" aria-hidden>▾</span></Link>
                <ul className="sub-menu">{n.menu.map((m) => <li key={m.href}><Link prefetch={false} href={m.href}>{m.label}</Link></li>)}</ul>
              </li>
            ) : (
              <li key={n.href}><Link prefetch={false} href={n.href}>{n.label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="header-tools">
          <HeaderSearch />
          <Link prefetch={false} href="/favorites" className="icon-btn" aria-label="Your favourite slots"><Heart /></Link>
          {FEATURES.realMoney ? <Link prefetch={false} href={NAV_CTA.href} className="btn btn-outline btn-sm nav-cta">{NAV_CTA.label} →</Link> : null}
          <MobileNav items={mobile} />
        </div>
      </div>
    </header>
  );
}
