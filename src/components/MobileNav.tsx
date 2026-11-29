'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

export type MobileItem = { href: string; label: string; children?: { href: string; label: string }[] };

/** Phone menu: full-width panel that scrolls, closes on navigation, outside tap and Escape. Groups (Guides) open on tap instead of listing everything. */
export function MobileNav({ items }: { items: MobileItem[] }) {
  const [open, setOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen(false); setOpenGroup(null); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="nav-mobile" ref={ref}>
      <button className="nav-toggle" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((o) => !o)}>
        <span aria-hidden>{open ? '✕' : '☰'}</span> Menu
      </button>
      <nav id="mobile-menu" className={`nav-panel${open ? ' open' : ''}`} aria-label="Mobile">
        <ul>
          {items.map((n) => n.children ? (
            <li key={n.href} className={`nav-group${openGroup === n.href ? ' open' : ''}`}>
              <button type="button" className="nav-group-btn" aria-expanded={openGroup === n.href} onClick={() => setOpenGroup((g) => (g === n.href ? null : n.href))}>
                {n.label} <span className="caret" aria-hidden>▾</span>
              </button>
              <ul className="nav-sub">
                {n.children.map((c) => <li key={c.href}><Link prefetch={false} href={c.href} aria-current={pathname === c.href ? 'page' : undefined}>{c.label}</Link></li>)}
              </ul>
            </li>
          ) : (
            <li key={n.href}><Link prefetch={false} href={n.href} aria-current={pathname === n.href ? 'page' : undefined}>{n.label}</Link></li>
          ))}
          {/* A form, not a link: crawlers and SEO tools don't follow it, so the ever-changing redirect isn't reported as a link. */}
          <li><form action="/random" method="get"><button type="submit" className="nav-panel-btn">▶ Play a random demo</button></form></li>
        </ul>
      </nav>
    </div>
  );
}
