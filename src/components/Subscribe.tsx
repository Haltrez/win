'use client';
import { useState } from 'react';

/** Newsletter box: new slots, exclusive codes and free-play offers, once a week. Posts to /api/subscribe (MailerLite, double opt-in). */
export function Subscribe({ source, compact = false, title, blurb }: { source: string; compact?: boolean; title?: string; blurb?: string }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === 'busy') return;
    setState('busy');
    const hp = (e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('input[name=website]')?.value ?? '';
    try {
      const r = await fetch('/api/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, source, website: hp }) });
      setState(r.ok ? 'done' : 'error');
    } catch { setState('error'); }
  };
  if (state === 'done') return <div className={`subscribe${compact ? ' compact' : ''}`}><p className="sub-done">Check your inbox and confirm your email to get the first issue. 18+ only.</p></div>;
  return (
    <form className={`subscribe${compact ? ' compact' : ''}`} onSubmit={submit} aria-label="Newsletter signup">
      <div className="sub-text">
        <strong>{title ?? 'New slots, exclusive codes and free-play offers'}</strong>
        <span className="muted small">{blurb ?? 'Once a week, no spam. Unsubscribe any time. 18+.'}</span>
      </div>
      <div className="sub-row">
        <input type="email" name="email" required autoComplete="email" inputMode="email" placeholder="your@email.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email address" />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="sub-hp" aria-hidden="true" />
        <button type="submit" className="btn btn-primary" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Subscribe'}</button>
      </div>
      {state === 'error' ? <p className="sub-err small">That didn&apos;t go through. Try again in a moment.</p> : null}
      <p className="muted small sub-legal">By subscribing you agree to our <a href="/privacy">privacy policy</a>. We only email about slots and casino offers we list; nothing is sold or shared.</p>
    </form>
  );
}
