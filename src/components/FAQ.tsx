import { JsonLd } from './JsonLd';
import { faqPage } from '@/lib/schema';

/** `a` is the plain-text answer (also used for the FAQPage JSON-LD); `node` optionally renders the same text with links. */
export type FaqItem = { q: string; a: string; node?: React.ReactNode };

export function FAQ({ items, title = 'Frequently asked questions' }: { items: FaqItem[]; title?: string }) {
  if (!items.length) return null;
  return (
    <section className="faq" aria-labelledby="faq-h">
      <h2 id="faq-h">{title}</h2>
      {items.map((f) => (
        <details key={f.q}>
          <summary>{f.q}</summary>
          <p>{f.node ?? f.a}</p>
        </details>
      ))}
      <JsonLd data={faqPage(items)} />
    </section>
  );
}
