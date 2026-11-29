'use client';
import { useEffect, useRef } from 'react';
import { CONSENT_COUNTRIES } from '@/lib/consent';

const KEY = 'age_ok';

/**
 * Runs inline before first paint (see layout): marks <html data-age="ok"> for visitors who already confirmed,
 * so the server-rendered gate is hidden by CSS without a flash. Also marks data-consent="ask" when the visitor is in a
 * consent country (or unknown) and hasn't chosen yet – the gate then shows the two combined buttons.
 */
export const AGE_GATE_BOOT = `try{var d=document.documentElement;if(document.cookie.indexOf('${KEY}=1')>-1||localStorage.getItem('${KEY}')==='1')d.dataset.age='ok';
var m=document.cookie.match(/(?:^|; )geo=([^;]+)/);var cc=m?decodeURIComponent(m[1]).split('-')[0]:'';var ch=null;try{ch=localStorage.getItem('ga_consent')}catch(e){}
if(!ch&&(!cc||'${CONSENT_COUNTRIES}'.split(',').indexOf(cc)>-1))d.dataset.consent='ask'}catch(e){}`;

/**
 * 18+ confirmation, rendered in the HTML (not after hydration) so it paints immediately. Where cookie consent is
 * needed, the two choices are combined into the same step ("I'm 18+ · Accept cookies" / "I'm 18+ · Essential only"),
 * so nobody sees two pop-ups. Page content stays in the DOM and crawlable; data-nosnippet keeps the gate text out of
 * search snippets. Declining the age check routes to a help page.
 */
export function AgeGate() {
  const btn = useRef<HTMLButtonElement>(null);
  const btn2 = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = document.documentElement.dataset;
    if (d.age !== 'ok') (d.consent === 'ask' ? btn2 : btn).current?.focus();
  }, []);
  const accept = (consent?: 'granted' | 'denied') => {
    document.cookie = `${KEY}=1; max-age=${60 * 60 * 24 * 90}; path=/; samesite=lax`;
    try { localStorage.setItem(KEY, '1'); } catch {}
    if (consent) {
      try { localStorage.setItem('ga_consent', consent); } catch {}
      (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.('consent', 'update', { analytics_storage: consent });
      delete document.documentElement.dataset.consent;
    }
    document.documentElement.dataset.age = 'ok';
  };
  return (
    <div className="agegate" role="dialog" aria-modal="true" aria-labelledby="ag-h" data-nosnippet="">
      <div className="agegate-box">
        <p className="badge-18 big">18+</p>
        <h2 id="ag-h">Are you 18 or older?</h2>
        <p>This site contains information about casino slot games. You must be 18 or over (or the legal gambling age in your country, if higher) to continue.</p>
        <p className="ag-cookie muted small">We use Google Analytics cookies to count visits. No ads, no tracking across sites. <a href="/privacy">Privacy &amp; cookies</a></p>
        <div className="agegate-actions ag-plain">
          <button ref={btn} className="btn btn-primary" onClick={() => accept()}>I am 18 or older</button>
        </div>
        <div className="agegate-actions ag-consent">
          <button ref={btn2} className="btn btn-primary" onClick={() => accept('granted')}>I&apos;m 18+ · Accept cookies</button>
          <button className="btn btn-outline" onClick={() => accept('denied')}>I&apos;m 18+ · Essential only</button>
        </div>
        <p className="muted small">Gambling can be addictive. Please play responsibly. <a href="https://www.gamblingtherapy.org/" rel="noopener">I am under 18</a></p>
      </div>
    </div>
  );
}
