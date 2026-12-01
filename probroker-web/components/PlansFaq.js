import Link from 'next/link';
import { PLANS_FAQ } from '@/lib/plansFaq';

// "Frequently asked questions" under the plans on /plans. Built on <details>, so every answer is in
// the page HTML (good for search engines) and opens without any JavaScript. The first one starts open.
export default function PlansFaq() {
  return (
    <section aria-labelledby="plans-faq-title" className="mt-16 md:mt-20 max-w-3xl mx-auto">
      <h2 id="plans-faq-title" className="text-[19px] md:text-2xl font-extrabold font-heading tracking-tight text-white text-center">
        Frequently asked questions
      </h2>
      <p className="mt-2 text-center text-[13px] text-white/60">Everything you need to know about AllFlats plans and contacting owners directly.</p>

      <div className="mt-8 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.04]">
        {PLANS_FAQ.map((f, i) => (
          <details key={f.question} open={i === 0} className="group px-5 md:px-6">
            <summary className="flex items-center justify-between gap-4 py-3 md:py-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <h3 className="text-xs md:text-[13px] font-semibold text-white">{f.question}</h3>
              <svg className="w-4 h-4 shrink-0 text-white/50 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <p className="pb-4 -mt-1 text-[11px] md:text-xs leading-relaxed text-white/65">{f.answer}</p>
          </details>
        ))}
      </div>

      <p className="mt-6 text-center text-[11px] text-white/50">
        Still have a question? <Link href="/contact/" className="font-semibold text-primary-300 hover:underline">Contact our team</Link>
      </p>
    </section>
  );
}
