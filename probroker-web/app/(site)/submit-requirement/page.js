import RequirementForm from '@/components/RequirementForm';
import { SITE_URL } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return {
    title: 'Submit Your Property Requirement | AllFlats',
    description: "Tell us what you're looking for and we'll match you with the right property in Ahmedabad or Gandhinagar.",
    alternates: { canonical: `${SITE_URL}/submit-requirement/` },
  };
}

const STEPS = [
  { title: 'Tell us what you need', text: 'Type, place and budget. Takes under a minute.', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  { title: 'We find matches', text: 'Our team checks verified listings and owners for you.', icon: 'M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z' },
  { title: 'We call you', text: 'Get shortlisted properties and visit the ones you like.', icon: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z' },
];

const PERKS = ['Free, no obligation', 'Verified owners and listings', 'Your number is never shown publicly'];

function Icon({ d, className = 'w-5 h-5' }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

export default function SubmitRequirementPage() {
  return (
    <div>
      <section className="bg-brand-hero">
        <div className="container-px pt-6 pb-16 md:pt-12 md:pb-24 text-center">
          <span className="hidden sm:inline-block text-xs font-bold uppercase tracking-widest text-white/70 bg-white/10 rounded-full px-3 py-1">Free property search help</span>
          <h1 className="sm:mt-3 text-2xl md:text-4xl font-extrabold font-heading text-white">Submit Your Requirement</h1>
          <p className="mt-1.5 md:mt-3 text-sm md:text-base text-primary-100 max-w-2xl mx-auto">Tell us what you&apos;re looking for and we&apos;ll bring you matching properties, so you don&apos;t have to search alone.</p>
        </div>
      </section>

      <div className="container-px -mt-12 md:-mt-16 pb-10">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-start max-w-5xl mx-auto">
          {/* How it works */}
          <aside className="order-2 lg:order-1 space-y-4 lg:sticky lg:top-24">
            <div className="card p-6">
              <h2 className="text-base font-bold text-gray-900">How it works</h2>
              <ol className="mt-4 space-y-5">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="relative w-10 h-10 shrink-0 rounded-xl bg-primary-50 text-primary flex items-center justify-center">
                      <Icon d={s.icon} />
                      <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center">{i + 1}</span>
                    </span>
                    <div>
                      <div className="text-sm font-bold text-gray-900">{s.title}</div>
                      <div className="text-xs text-gray-500 mt-0.5">{s.text}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="card p-6">
              <ul className="space-y-2.5">
                {PERKS.map((p) => (
                  <li key={p} className="flex items-center gap-2.5 text-sm text-gray-700">
                    <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><Icon d="M5 13l4 4L19 7" className="w-3.5 h-3.5" /></span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          <div className="order-1 lg:order-2">
            <RequirementForm />
          </div>
        </div>
      </div>
    </div>
  );
}
